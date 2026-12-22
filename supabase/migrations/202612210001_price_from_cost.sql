-- Prices from the cost (owner decision 21/12/2026). Each product can have its own profit percentage (markup_percent).
-- With a cost and a %, its cash price (transfer, money in account, one payment) is cost × (1 + %) rounded up to the
-- hundred, and its list price (installments) is that cash price plus the cost of collecting with Mercado Pago, the
-- rule of lib/products/commercial-pricing.ts (listPriceFromCash). The database keeps both in step by itself: whenever
-- the cost, the % or a price of such a product changes, by any path (purchase confirmation, charger conversion and its
-- reversal, product editor, quick edit, MEP job, SQL Editor), an AFTER trigger rewrites both prices and approves the
-- cash price. Products without a % keep their manual prices; combo presentations keep their derived price.
-- Also: the MEP job and the dollar page write only the cost (the trigger prices); «Volver a pesos» keeps the %;
-- combos use the same list rule; bulk price adjustments refuse products with a %; the history records the %.
-- Functions, constraint and trigger only: product data moves in 202612210002_price_from_cost_data.sql.
-- Rollback: reports/precio-por-porcentaje-rollback.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

do $guard$ begin
  if to_regprocedure('public.cash_price_from_cost(numeric,numeric)') is not null then
    raise exception 'PRICE_FROM_COST_ALREADY_APPLIED';
  end if;
  if not exists (select 1 from pg_constraint where conname = 'component_offer_publications_hundreds') then
    raise exception 'PRICE_FROM_COST_BASE_MISSING: aplicá antes 202612090003';
  end if;
end $guard$;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'PRICE_FROM_COST_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

-- 1. Exact integer math, the same as cashPriceFromCost and listPriceFromCash (a test sweeps both).
-- Cash: cost in cents × (10000 + % in hundredths), up to $100.
create function public.cash_price_from_cost(p_cost numeric, p_markup numeric) returns numeric
language sql immutable strict parallel safe set search_path = pg_catalog as $$
  select div(round(p_cost * 100) * (10000 + round(p_markup * 100)) + 99999999, 100000000) * 100
  where p_cost > 0 and p_markup >= 0
$$;

-- List: keeps after the 15 % installment budget (850000 ppm) what the cash price keeps after one Mercado Pago payment
-- (981124 ppm = 1 − 1,56 % − IVA), up to $300 (30000 cents; 25500000000 = 850000 × 30000); never below the cash price.
create function public.list_price_from_cash(p_cash numeric) returns numeric
language sql immutable strict parallel safe set search_path = pg_catalog as $$
  select greatest(div(round(p_cash * 100) * 981124 + 25499999999, 25500000000), div(round(p_cash * 100) + 29999, 30000)) * 300
  where p_cash > 0
$$;

-- 2. The trigger. A no-op when the prices already match, so its own update ends the chain.
create function public.derive_product_prices_from_cost() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
declare
  v_cash numeric;
  v_list numeric;
begin
  if pg_trigger_depth() > 4 then raise exception 'PRICE_FROM_COST_RECURSION'; end if;
  if exists (select 1 from public.component_recipes r where r.presentation_product = new.id) then return null; end if;
  v_cash := public.cash_price_from_cost(new.cost, new.markup_percent);
  v_list := public.list_price_from_cash(v_cash);
  if v_list is null or v_list > 9999999999 then raise exception 'PRICE_FROM_COST_OUT_OF_RANGE'; end if;
  if new.price = v_list and new.transfer_price = v_cash and new.cash_price_approved_at is not null
    and (new.family_id is null or new.list_price_override = v_list)
    and (new.compare_at_price is null or new.compare_at_price > v_list) then
    return null;
  end if;
  -- A family SKU carries its own list as an override (validate_product_variant); a struck-through price at or below
  -- the list would not be a discount.
  update public.products set price = v_list, transfer_price = v_cash, cash_price_approved_at = clock_timestamp(),
    list_price_override = case when family_id is null then null else v_list end,
    compare_at_price = case when compare_at_price > v_list then compare_at_price end
  where id = new.id;
  return null;
end $$;

create trigger products_derive_prices_from_cost
  after insert or update of cost, markup_percent, price, transfer_price, cash_price_approved_at, list_price_override,
    compare_at_price, family_id on public.products
  for each row when (new.markup_percent is not null and new.cost > 0 and new.historical_identity = false)
  execute function public.derive_product_prices_from_cost();

-- 3. A % no longer needs a USD cost (a USD cost still needs its %).
alter table public.products drop constraint products_usd_pricing_complete;
alter table public.products add constraint products_usd_pricing_complete check (cost_usd is null or markup_percent is not null);
comment on column public.products.markup_percent is 'Profit %. With a cost, products_derive_prices_from_cost sets price and transfer_price.';
comment on column public.products.cost_usd is 'USD cost. The MEP job sets cost from it; markup_percent then prices the product.';

-- 4. The history records the %.
alter table public.product_change_events drop constraint product_change_events_field_check;
alter table public.product_change_events add constraint product_change_events_field_check
  check (field in ('price', 'transfer_price', 'compare_at_price', 'cost', 'markup_percent', 'status', 'web_visible', 'commercial_blocked'));

create or replace function public.record_product_changes() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  v_role text := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role';
begin
  insert into public.product_change_events(product_id, field, old_value, new_value, source)
  select new.id, c.field, c.old_value, c.new_value, case when v_role = 'service_role' then 'app' else 'database' end
  from (values
    ('price', old.price::text, new.price::text),
    ('transfer_price', old.transfer_price::text, new.transfer_price::text),
    ('compare_at_price', old.compare_at_price::text, new.compare_at_price::text),
    ('cost', old.cost::text, new.cost::text),
    ('markup_percent', old.markup_percent::text, new.markup_percent::text),
    ('status', old.status::text, new.status::text),
    ('web_visible', old.web_visible::text, new.web_visible::text),
    ('commercial_blocked', old.commercial_blocked::text, new.commercial_blocked::text)
  ) as c(field, old_value, new_value)
  where c.old_value is distinct from c.new_value;
  return null;
end $$;
revoke all on function public.record_product_changes() from public, anon, authenticated, service_role;

drop trigger products_change_history on public.products;
create trigger products_change_history
  after update of price, transfer_price, compare_at_price, cost, markup_percent, status, web_visible, commercial_blocked
  on public.products for each row execute function public.record_product_changes();

-- 5. Dollars: the MEP job and the dollar page write the peso cost; the trigger prices. A move over 10 % is still held.
create or replace function public.apply_usd_pricing(p_rate numeric, p_quoted_at timestamptz) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  v_previous numeric;
  v_row public.products%rowtype;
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
    v_cost := round(v_row.cost_usd * p_rate, 2);
    if v_row.cost is distinct from v_cost then
      update public.products set cost = v_cost where id = v_row.id;
      v_changed := v_changed + 1;
    end if;
  end loop;
  insert into public.usd_rates(rate, quoted_at, products_changed) values (p_rate, p_quoted_at, v_changed);
  return jsonb_build_object('status', 'applied', 'rate', p_rate, 'previous', v_previous, 'changed', v_changed);
end $$;

-- Clearing («Volver a pesos») drops only the USD cost: the peso cost stays fixed and the % keeps pricing it.
create or replace function public.set_product_usd_pricing(p_product uuid, p_cost_usd numeric, p_markup numeric) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  v_rate numeric;
  v_row public.products%rowtype;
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
    update public.products set cost_usd = null where id = p_product;
    return jsonb_build_object('status', 'cleared');
  end if;
  select rate into v_rate from public.usd_rates order by id desc limit 1;
  if v_rate is null then raise exception 'USD_RATE_MISSING'; end if;
  update public.products set cost_usd = p_cost_usd, markup_percent = p_markup, cost = round(p_cost_usd * v_rate, 2)
  where id = p_product;
  select * into v_row from public.products where id = p_product;
  return jsonb_build_object('status', 'priced', 'rate', v_rate, 'cash', v_row.transfer_price, 'list', v_row.price);
end $$;

revoke all on function public.apply_usd_pricing(numeric, timestamptz) from public, anon, authenticated;
revoke all on function public.set_product_usd_pricing(uuid, numeric, numeric) from public, anon, authenticated;
grant execute on function public.apply_usd_pricing(numeric, timestamptz) to service_role;
grant execute on function public.set_product_usd_pricing(uuid, numeric, numeric) to service_role;

-- 6. Combos: list from their cash price with the same rule (refreshed by the data migration).
do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.refresh_component_offer_publication(uuid)'::regprocedure);
  definition := pg_temp.patch_once(definition, 'ceil(x.cash / 0.75 / 100) * 100, x.cash,', 'public.list_price_from_cash(x.cash), x.cash,');
  execute definition;

  -- 7. «Editar producto» saves the % (optional key: a save without it keeps the stored one).
  definition := pg_get_functiondef('public.save_product_atomic_internal(uuid,text,uuid,text,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$'web_visible', 'card_features_managed'))$a$,
    $a$'web_visible', 'card_features_managed', 'markup_percent'))$a$);
  definition := pg_temp.patch_once(definition,
    $a$  if jsonb_typeof(p_payload->'product'->'featured') <> 'boolean' then$a$,
    $a$  if p_payload->'product' ? 'markup_percent' and p_payload->'product'->'markup_percent' <> 'null'::jsonb
    and (jsonb_typeof(p_payload->'product'->'markup_percent') <> 'number'
      or (p_payload->'product'->>'markup_percent')::numeric not between 0 and 10000
      or (p_payload->'product'->>'markup_percent')::numeric <> round((p_payload->'product'->>'markup_percent')::numeric, 2)) then
    raise exception 'PRODUCT_INVALID_MONEY';
  end if;
  if jsonb_typeof(p_payload->'product'->'featured') <> 'boolean' then$a$);
  definition := pg_temp.patch_once(definition,
    $a$      compare_at_price = v_product.compare_at_price, cost = v_product.cost,$a$,
    $a$      compare_at_price = v_product.compare_at_price, cost = v_product.cost,
      markup_percent = case when p_payload->'product' ? 'markup_percent' then v_product.markup_percent else markup_percent end,$a$);
  definition := pg_temp.patch_once(definition,
    $a$      price, transfer_price, compare_at_price, cost, sku, featured, status, web_visible)$a$,
    $a$      price, transfer_price, compare_at_price, cost, sku, featured, status, web_visible, markup_percent)$a$);
  definition := pg_temp.patch_once(definition,
    $a$coalesce((p_payload->'product'->>'web_visible')::boolean, true));$a$,
    $a$coalesce((p_payload->'product'->>'web_visible')::boolean, true), v_product.markup_percent);$a$);
  execute definition;

  -- 8. Bulk adjustments never move a price that comes from the cost and its %.
  definition := pg_get_functiondef('public.bulk_adjust_product_prices(jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    'if not found or v_row.historical_identity is distinct from false or v_row.family_id is not null',
    'if not found or v_row.historical_identity is distinct from false or v_row.family_id is not null or v_row.markup_percent is not null');
  execute definition;
  definition := pg_get_functiondef('public.bulk_adjust_family_prices(jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    'if not found or v_row.family_id is distinct from v_family.id or v_row.historical_identity is distinct from false',
    'if not found or v_row.family_id is distinct from v_family.id or v_row.historical_identity is distinct from false or v_row.markup_percent is not null');
  execute definition;
end $migration$;

revoke all on function public.cash_price_from_cost(numeric, numeric) from public, anon, authenticated;
revoke all on function public.list_price_from_cash(numeric) from public, anon, authenticated;
revoke all on function public.derive_product_prices_from_cost() from public, anon, authenticated, service_role;
grant execute on function public.cash_price_from_cost(numeric, numeric) to service_role;
grant execute on function public.list_price_from_cash(numeric) to service_role;

-- 9. Fail closed: the formulas give the owner's figures before anything depends on them.
do $verify$ begin
  if public.cash_price_from_cost(1000, 40) <> 1400 or public.cash_price_from_cost(1000.01, 40) <> 1500
    or public.cash_price_from_cost(999.99, 0) <> 1000 or public.list_price_from_cash(38200) <> 44100
    or public.list_price_from_cash(13500) <> 15600 or public.list_price_from_cash(100) <> 300
    or not exists (select 1 from pg_trigger where tgname = 'products_derive_prices_from_cost' and tgrelid = 'public.products'::regclass) then
    raise exception 'PRICE_FROM_COST_VERIFICATION_FAILED';
  end if;
end $verify$;

notify pgrst, 'reload schema';
commit;
