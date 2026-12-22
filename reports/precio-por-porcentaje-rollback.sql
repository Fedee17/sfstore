-- Rollback of 202612210002_price_from_cost_data.sql and 202612210001_price_from_cost.sql (roll back the app first).
-- Puts back every family base price and every product's list, cash, approval, struck-through price, list override and
-- % as they were right before the data migration (price_from_cost_backup_*). A price changed after it is overwritten
-- too: review product_change_events first. Products created later keep their prices and lose their %.
-- Then restores the previous functions (dollars, combos, product save, bulk adjustments, history) and drops the new
-- ones. The history keeps the «markup_percent» events already recorded (its field check stays wide enough for them).
begin;
set local lock_timeout = '3s';
set local statement_timeout = '120s';

do $guard$ begin
  if to_regclass('public.price_from_cost_backup_products') is null or to_regclass('public.price_from_cost_backup_families') is null then
    raise exception 'PRICE_FROM_COST_ROLLBACK_BACKUP_MISSING';
  end if;
end $guard$;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'PRICE_FROM_COST_ROLLBACK_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

drop trigger products_derive_prices_from_cost on public.products;
lock table public.product_families, public.products in share row exclusive mode;

-- 1. Data.
update public.product_families f set base_price = b.base_price
from public.price_from_cost_backup_families b where b.id = f.id and f.base_price is distinct from b.base_price;

update public.products p set price = b.price, transfer_price = b.transfer_price, cash_price_approved_at = b.cash_price_approved_at,
  compare_at_price = b.compare_at_price, list_price_override = b.list_price_override, markup_percent = b.markup_percent
from public.price_from_cost_backup_products b
where b.id = p.id and (p.price, p.transfer_price, p.cash_price_approved_at, p.compare_at_price, p.list_price_override, p.markup_percent)
  is distinct from (b.price, b.transfer_price, b.cash_price_approved_at, b.compare_at_price, b.list_price_override, b.markup_percent);

update public.products set markup_percent = null where cost_usd is null and markup_percent is not null;
alter table public.products drop constraint products_usd_pricing_complete;
alter table public.products add constraint products_usd_pricing_complete check ((cost_usd is null) = (markup_percent is null));
comment on column public.products.markup_percent is null;
comment on column public.products.cost_usd is 'USD cost. With markup_percent, the MEP job sets price, transfer_price and cost.';

-- 2. Dollars as in 202612090003.
create or replace function public.apply_usd_pricing(p_rate numeric, p_quoted_at timestamptz) returns jsonb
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
    v_cash := ceil(round(v_row.cost_usd * p_rate * (1 + v_row.markup_percent / 100), 2) / 100) * 100;
    v_list := ceil(round(v_cash / 0.75, 2) / 100) * 100;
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

create or replace function public.set_product_usd_pricing(p_product uuid, p_cost_usd numeric, p_markup numeric) returns jsonb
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
  v_cash := ceil(round(p_cost_usd * v_rate * (1 + p_markup / 100), 2) / 100) * 100;
  v_list := ceil(round(v_cash / 0.75, 2) / 100) * 100;
  update public.products set cost_usd = p_cost_usd, markup_percent = p_markup, price = v_list, transfer_price = v_cash,
    cost = round(p_cost_usd * v_rate, 2), cash_price_approved_at = clock_timestamp() where id = p_product;
  return jsonb_build_object('status', 'priced', 'rate', v_rate, 'cash', v_cash, 'list', v_list);
end $$;

-- 3. History as in 202611290001.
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
  after update of price, transfer_price, compare_at_price, cost, status, web_visible, commercial_blocked on public.products
  for each row execute function public.record_product_changes();

-- 4. Combos, product save and bulk adjustments back to their previous text.
do $rollback$
declare definition text; v_rid uuid;
begin
  definition := pg_get_functiondef('public.refresh_component_offer_publication(uuid)'::regprocedure);
  definition := pg_temp.patch_once(definition, 'public.list_price_from_cash(x.cash), x.cash,', 'ceil(x.cash / 0.75 / 100) * 100, x.cash,');
  execute definition;
  for v_rid in select recipe_id from public.component_combo_discounts order by recipe_id loop
    perform public.refresh_component_offer_publication(v_rid);
  end loop;

  definition := pg_get_functiondef('public.save_product_atomic_internal(uuid,text,uuid,text,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$'web_visible', 'card_features_managed', 'markup_percent'))$a$,
    $a$'web_visible', 'card_features_managed'))$a$);
  definition := pg_temp.patch_once(definition,
    $a$  if p_payload->'product' ? 'markup_percent' and p_payload->'product'->'markup_percent' <> 'null'::jsonb
    and (jsonb_typeof(p_payload->'product'->'markup_percent') <> 'number'
      or (p_payload->'product'->>'markup_percent')::numeric not between 0 and 10000
      or (p_payload->'product'->>'markup_percent')::numeric <> round((p_payload->'product'->>'markup_percent')::numeric, 2)) then
    raise exception 'PRODUCT_INVALID_MONEY';
  end if;
$a$, '');
  definition := pg_temp.patch_once(definition,
    $a$
      markup_percent = case when p_payload->'product' ? 'markup_percent' then v_product.markup_percent else markup_percent end,$a$, '');
  definition := pg_temp.patch_once(definition,
    $a$      price, transfer_price, compare_at_price, cost, sku, featured, status, web_visible, markup_percent)$a$,
    $a$      price, transfer_price, compare_at_price, cost, sku, featured, status, web_visible)$a$);
  definition := pg_temp.patch_once(definition,
    $a$coalesce((p_payload->'product'->>'web_visible')::boolean, true), v_product.markup_percent);$a$,
    $a$coalesce((p_payload->'product'->>'web_visible')::boolean, true));$a$);
  execute definition;

  definition := pg_get_functiondef('public.bulk_adjust_product_prices(jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition, ' or v_row.family_id is not null or v_row.markup_percent is not null', ' or v_row.family_id is not null');
  execute definition;
  definition := pg_get_functiondef('public.bulk_adjust_family_prices(jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition, ' or v_row.historical_identity is distinct from false or v_row.markup_percent is not null',
    ' or v_row.historical_identity is distinct from false');
  execute definition;
end $rollback$;

-- 5. The new functions and the backups.
drop function public.derive_product_prices_from_cost();
drop function public.cash_price_from_cost(numeric, numeric);
drop function public.list_price_from_cash(numeric);
drop table public.price_from_cost_backup_products, public.price_from_cost_backup_families;

notify pgrst, 'reload schema';
commit;
