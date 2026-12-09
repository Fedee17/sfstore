-- Prices in dollars (owner decision 09/12/2026). A product with a USD cost and its own profit percentage gets its
-- cash price from the MEP seller rate: cost × MEP × (1 + %), whole pesos rounded up, saved as an approved cash price;
-- the list (card) price is cash / 0,75 rounded up, and the peso cost follows the dollar too. For now only the Apple
-- chargers are loaded. Products without a USD cost keep their manual peso prices, untouched.
-- The scheduled job calls apply_usd_pricing every 30 minutes. A rate more than 10% away from the last applied one is
-- held (nothing changes, the job reports it); so is anything malformed. Orders keep the price they were created with.
-- Every price/cost change is recorded by products_change_history. Rollback: drop the two functions, the table and
-- the two columns; prices stay where they were last set.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

alter table public.products add column cost_usd numeric(10,2) check (cost_usd > 0);
alter table public.products add column markup_percent numeric(7,2) check (markup_percent >= 0 and markup_percent <= 10000);
alter table public.products add constraint products_usd_pricing_complete check ((cost_usd is null) = (markup_percent is null));
comment on column public.products.cost_usd is 'USD cost. With markup_percent, the MEP job sets price, transfer_price and cost.';

create table public.usd_rates (
  id bigint generated always as identity primary key,
  rate numeric(12,2) not null check (rate between 100 and 100000),
  quoted_at timestamptz not null,
  applied_at timestamptz not null default clock_timestamp(),
  products_changed integer not null check (products_changed >= 0)
);
alter table public.usd_rates enable row level security;
revoke all on public.usd_rates from public, anon, authenticated;
grant select, insert on public.usd_rates to service_role;

-- Reprices every USD product with p_rate. Returns {status: applied|held, rate, previous, changed}.
create function public.apply_usd_pricing(p_rate numeric, p_quoted_at timestamptz) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  v_previous numeric;
  v_row public.products%rowtype;
  v_cash numeric;
  v_list numeric;
  v_cost numeric;
  v_changed integer := 0;
begin
  if p_rate is null or p_rate <> round(p_rate, 2) or p_rate not between 100 and 100000
    or p_quoted_at is null or p_quoted_at > clock_timestamp() + interval '1 hour' then
    raise exception 'USD_RATE_INVALID';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('usd-pricing', 0));
  select rate into v_previous from public.usd_rates order by id desc limit 1;
  if v_previous is not null and abs(p_rate / v_previous - 1) > 0.10 then
    return jsonb_build_object('status', 'held', 'rate', p_rate, 'previous', v_previous, 'changed', 0);
  end if;
  perform 1 from public.products where cost_usd is not null order by id for update;
  for v_row in select * from public.products where cost_usd is not null order by id loop
    v_cash := ceil(round(v_row.cost_usd * p_rate * (1 + v_row.markup_percent / 100), 2));
    v_list := ceil(round(v_cash / 0.75, 2));
    v_cost := round(v_row.cost_usd * p_rate, 2);
    if v_row.price is distinct from v_list or v_row.transfer_price is distinct from v_cash
      or v_row.cash_price_approved_at is null or v_row.cost is distinct from v_cost then
      update public.products set price = v_list, transfer_price = v_cash, cost = v_cost,
        cash_price_approved_at = clock_timestamp() where id = v_row.id;
      v_changed := v_changed + 1;
    end if;
  end loop;
  insert into public.usd_rates(rate, quoted_at, products_changed) values (p_rate, p_quoted_at, v_changed);
  return jsonb_build_object('status', 'applied', 'rate', p_rate, 'previous', v_previous, 'changed', v_changed);
end $$;

-- Admin: set (or clear, with nulls) a product's USD cost and percentage, priced at once with the last applied rate.
-- Clearing leaves its last prices as manual peso prices.
create function public.set_product_usd_pricing(p_product uuid, p_cost_usd numeric, p_markup numeric) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  v_rate numeric;
  v_cash numeric;
  v_list numeric;
begin
  if p_product is null or ((p_cost_usd is null) <> (p_markup is null))
    or (p_cost_usd is not null and (p_cost_usd <= 0 or p_cost_usd <> round(p_cost_usd, 2) or p_cost_usd > 99999999.99
      or p_markup < 0 or p_markup > 10000 or p_markup <> round(p_markup, 2))) then
    raise exception 'USD_PRICING_INVALID';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('usd-pricing', 0));
  perform 1 from public.products where id = p_product and historical_identity = false and family_id is null for update;
  if not found then raise exception 'USD_PRICING_PRODUCT_INVALID'; end if;
  if p_cost_usd is null then
    update public.products set cost_usd = null, markup_percent = null where id = p_product;
    return jsonb_build_object('status', 'cleared');
  end if;
  select rate into v_rate from public.usd_rates order by id desc limit 1;
  if v_rate is null then raise exception 'USD_RATE_MISSING'; end if;
  v_cash := ceil(round(p_cost_usd * v_rate * (1 + p_markup / 100), 2));
  v_list := ceil(round(v_cash / 0.75, 2));
  update public.products set cost_usd = p_cost_usd, markup_percent = p_markup, price = v_list, transfer_price = v_cash,
    cost = round(p_cost_usd * v_rate, 2), cash_price_approved_at = clock_timestamp() where id = p_product;
  return jsonb_build_object('status', 'priced', 'rate', v_rate, 'cash', v_cash, 'list', v_list);
end $$;

revoke all on function public.apply_usd_pricing(numeric, timestamptz) from public, anon, authenticated;
revoke all on function public.set_product_usd_pricing(uuid, numeric, numeric) from public, anon, authenticated;
grant execute on function public.apply_usd_pricing(numeric, timestamptz) to service_role;
grant execute on function public.set_product_usd_pricing(uuid, numeric, numeric) to service_role;
commit;
