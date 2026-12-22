-- Prices from the cost, data (owner decision 21/12/2026: every list the first day). Requires 202612210001.
-- 1. Every peso product with a cost and a cash price above it gets the % that reproduces today's cash price rounded
--    up to the hundred: the shortest one (whole, else one decimal, else two) that cash_price_from_cost turns into it.
--    The trigger then prices it: its cash price goes up by at most $99 and its list follows the Mercado Pago rule.
--    Without a cost, at or below cost, or with no % that lands exactly on it: it stays manual, without a %.
-- 2. Dollar products are repriced from their peso cost and their %.
-- 3. Every other product keeps the cash price charged today (stored as approved) and gets its list from it with the
--    Mercado Pago rule. A family's base price follows when all its SKU that inherit it share one cash price.
-- 4. Charger combos: list from their cash price with the same rule.
-- A struck-through price at or below the new list is erased. Historical identities and combo presentations are not
-- touched. products_change_history records every change; price_from_cost_backup_* keep the previous values for
-- reports/precio-por-porcentaje-rollback.sql. Preview without writing: reports/precio-por-porcentaje-impacto-read-only.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '120s';

do $guard$ begin
  if not exists (select 1 from pg_trigger where tgname = 'products_derive_prices_from_cost') then
    raise exception 'PRICE_FROM_COST_DATA_BASE_MISSING: aplicá antes 202612210001';
  end if;
  if to_regclass('public.price_from_cost_backup_products') is not null then
    raise exception 'PRICE_FROM_COST_DATA_ALREADY_APPLIED';
  end if;
end $guard$;

lock table public.product_families, public.products in share row exclusive mode;

create table public.price_from_cost_backup_families as
  select id, base_price from public.product_families;
create table public.price_from_cost_backup_products as
  select id, price, transfer_price, cash_price_approved_at, compare_at_price, list_price_override, markup_percent
  from public.products where historical_identity = false;
alter table public.price_from_cost_backup_families enable row level security;
alter table public.price_from_cost_backup_products enable row level security;
revoke all on public.price_from_cost_backup_families, public.price_from_cost_backup_products
  from public, anon, authenticated, service_role;

create temp table price_from_cost_plan on commit drop as
select b.id, b.family_id, b.cost, b.cash_now, b.target, m.markup
from (
  select p.id, p.family_id, p.cost, c.cash_now, ceil(c.cash_now / 100) * 100 as target
  from public.products p
  cross join lateral (select public.commercial_cash_unit_price(p.price, p.transfer_price, p.cash_price_approved_at) cash_now) c
  where p.historical_identity = false and p.price > 0 and p.cost_usd is null and p.markup_percent is null
    and not exists (select 1 from public.component_recipes r where r.presentation_product = p.id)
) b
left join lateral (
  select round(x.pct, 2) markup
  from generate_series(0, 2) d
  cross join (values (0), (1)) k(k)
  cross join lateral (select floor((b.target / b.cost - 1) * 100 * power(10::numeric, d)) / power(10::numeric, d)
    + k.k * power(10::numeric, -d) pct) x
  where b.cost > 0 and b.cash_now > b.cost and x.pct between 0 and 10000
    and public.cash_price_from_cost(b.cost, x.pct) = b.target
  order by d, k.k limit 1
) m on true;

do $data$
declare
  v_rid uuid;
  v_wrong integer;
  v_markup integer;
  v_manual integer;
begin
  -- 1. The % (the trigger prices each product, family SKU included).
  update public.products p set markup_percent = x.markup from price_from_cost_plan x where x.id = p.id and x.markup is not null;

  -- 2. Dollar products, from their peso cost and their %.
  update public.products set markup_percent = markup_percent where cost_usd is not null and historical_identity = false;

  -- 3. The rest: same cash price, list with the Mercado Pago rule. Families first (their trigger moves the SKU that
  --    inherit the base price; step 3 then stores and approves each SKU's cash price).
  update public.product_families f set base_price = l.list
  from (select x.family_id, min(public.list_price_from_cash(x.cash_now)) list
        from price_from_cost_plan x join public.products p on p.id = x.id
        where x.markup is null and x.family_id is not null and p.list_price_override is null
        group by x.family_id having count(distinct x.cash_now) = 1) l
  where f.id = l.family_id and f.base_price is distinct from l.list;

  update public.products p set price = l.list, transfer_price = x.cash_now, cash_price_approved_at = clock_timestamp(),
    list_price_override = case when p.family_id is null then null
      when p.list_price_override is null and f.base_price = l.list then null else l.list end,
    compare_at_price = case when p.compare_at_price > l.list then p.compare_at_price end
  from price_from_cost_plan x
  cross join lateral (select public.list_price_from_cash(x.cash_now) list) l
  left join public.product_families f on f.id = x.family_id
  where x.id = p.id and x.markup is null;

  -- 4. Every combo.
  for v_rid in select recipe_id from public.component_combo_discounts order by recipe_id loop
    perform public.refresh_component_offer_publication(v_rid);
  end loop;

  -- Fail closed: every price is where the rule puts it.
  select count(*) into v_wrong
  from public.products p
  left join price_from_cost_plan x on x.id = p.id
  left join public.product_families f on f.id = p.family_id
  where p.historical_identity = false and p.price > 0
    and not exists (select 1 from public.component_recipes r where r.presentation_product = p.id)
    and (p.cash_price_approved_at is null
      or p.price <> public.list_price_from_cash(p.transfer_price)
      or (p.compare_at_price is not null and p.compare_at_price <= p.price)
      or (p.family_id is not null and p.price <> coalesce(p.list_price_override, f.base_price))
      or (p.markup_percent is not null and p.cost > 0 and p.transfer_price <> public.cash_price_from_cost(p.cost, p.markup_percent))
      or (x.markup is not null and (p.markup_percent <> x.markup or p.transfer_price <> x.target))
      or (x.id is not null and x.markup is null and (p.markup_percent is not null or p.transfer_price <> x.cash_now)));
  if v_wrong > 0 then raise exception 'PRICE_FROM_COST_DATA_MISMATCH: % productos', v_wrong; end if;
  if exists (select 1 from public.component_offer_publications
    where combo_list_price <> public.list_price_from_cash(combo_transfer_price)) then
    raise exception 'PRICE_FROM_COST_DATA_COMBO_MISMATCH';
  end if;

  select count(*) filter (where markup is not null), count(*) filter (where markup is null) into v_markup, v_manual
  from price_from_cost_plan;
  raise notice 'Con %% de ganancia: %; manuales con lista recalculada: %', v_markup, v_manual;
end $data$;

notify pgrst, 'reload schema';
commit;
