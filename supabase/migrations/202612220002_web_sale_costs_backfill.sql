-- Web orders already created get a known cost (owner decision 22/12/2026: every perfume has its cost loaded; use the
-- cost each product has today, as 202611290007 did for store sales).
-- Scope: channel 'web', not a historical import, without metadata.cost_snapshot_policy (orders created after
-- 202612220001 already have it). Store sales, orders from the panel and historical imports are not touched.
--   * A line without cost gets the product's current cost when it is above 0; otherwise it stays unknown.
--   * A line that already has a cost keeps it (it is the cost of the day of the sale, copied by the checkout).
--   * The order gets cost_snapshot_policy 'current_product_cost_at_sale_v1', cost_source 'owner_current_cost_20261222'
--     and the previous policy in cost_policy_before_owner_fix, so Informes counts its costed lines.
-- Only order_items.unit_cost_snapshot and orders.metadata change; totals, payments, dates and stock do not.
-- web_sale_costs_backup_20261222 keeps every line of those orders as it was. Requires 202612220001.
-- Preview without writing: reports/web-sale-costs-read-only.sql. Rollback: reports/web-sale-costs-rollback.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

do $guard$ begin
  if position($a$'cost_snapshot_policy','current_product_cost_at_sale_v1'$a$
      in pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure)) = 0 then
    raise exception 'WEB_SALE_COSTS_BACKFILL_BASE_MISSING: aplicá antes 202612220001';
  end if;
  if to_regclass('public.web_sale_costs_backup_20261222') is not null then
    raise exception 'WEB_SALE_COSTS_BACKFILL_ALREADY_APPLIED';
  end if;
end $guard$;

lock table public.orders, public.order_items in share row exclusive mode;

-- Backup first: one row per line of every order in scope, with the cost it will get (null = unchanged).
create table public.web_sale_costs_backup_20261222 as
select o.id as order_id, o.order_number, i.id as item_id, i.product_id, i.quantity,
  i.unit_cost_snapshot as previous_unit_cost, o.metadata->>'cost_snapshot_policy' as previous_policy,
  case when i.unit_cost_snapshot is null and p.cost > 0 then p.cost end as new_unit_cost
from public.orders o
join public.order_items i on i.order_id = o.id
left join public.products p on p.id = i.product_id
where o.channel = 'web' and not o.historical_import and o.metadata->>'cost_snapshot_policy' is null;
alter table public.web_sale_costs_backup_20261222 add primary key (item_id);
alter table public.web_sale_costs_backup_20261222 enable row level security;
revoke all on public.web_sale_costs_backup_20261222 from public, anon, authenticated, service_role;

do $data$
declare
  v_lines integer;
  v_orders integer;
  v_expected_lines integer;
  v_expected_orders integer;
begin
  select count(*) filter (where new_unit_cost is not null), count(distinct order_id)
    into v_expected_lines, v_expected_orders from public.web_sale_costs_backup_20261222;

  -- Checkout lines are frozen by guard_checkout_item; only this cost column is written while it is off.
  alter table public.order_items disable trigger guard_checkout_item;
  update public.order_items i set unit_cost_snapshot = b.new_unit_cost
  from public.web_sale_costs_backup_20261222 b
  where i.id = b.item_id and b.new_unit_cost is not null and i.unit_cost_snapshot is null;
  get diagnostics v_lines = row_count;
  alter table public.order_items enable trigger guard_checkout_item;

  update public.orders o set metadata = o.metadata
    || jsonb_build_object('cost_snapshot_policy', 'current_product_cost_at_sale_v1', 'cost_source', 'owner_current_cost_20261222',
      'cost_policy_before_owner_fix', coalesce(o.metadata->>'cost_snapshot_policy', 'none'))
  where o.id in (select order_id from public.web_sale_costs_backup_20261222);
  get diagnostics v_orders = row_count;

  -- Fail closed: the counts close, every line holds its previous cost or the new one, nothing else is tagged,
  -- no web order is left without a policy and the checkout guard is back on.
  if v_lines <> v_expected_lines or v_orders <> v_expected_orders then
    raise exception 'WEB_SALE_COSTS_BACKFILL_COUNT_MISMATCH: lines %/% orders %/%', v_lines, v_expected_lines, v_orders, v_expected_orders;
  end if;
  if exists (select 1 from public.web_sale_costs_backup_20261222 b join public.order_items i on i.id = b.item_id
      where i.unit_cost_snapshot is distinct from coalesce(b.previous_unit_cost, b.new_unit_cost))
    or (select count(*) from public.orders where metadata->>'cost_source' = 'owner_current_cost_20261222') <> v_expected_orders
    or exists (select 1 from public.orders o where o.channel = 'web' and not o.historical_import
      and o.metadata->>'cost_snapshot_policy' is null and exists (select 1 from public.order_items i where i.order_id = o.id))
    or exists (select 1 from pg_trigger where tgrelid = 'public.order_items'::regclass and tgname = 'guard_checkout_item' and tgenabled <> 'O')
  then raise exception 'WEB_SALE_COSTS_BACKFILL_POSTCHECK_FAILED'; end if;
  raise notice 'Pedidos web marcados: %; líneas completadas con el costo actual: %; siguen sin costo: %', v_orders, v_lines,
    (select count(*) from public.web_sale_costs_backup_20261222 where previous_unit_cost is null and new_unit_cost is null);
end $data$;
commit;
