-- Orders from the panel (encargos, channel 'order') count for the profit in Informes (owner 22/12/2026: every product has
-- its cost loaded). save_customer_order, the only function that creates or rewrites their lines, never stored a cost
-- nor the order's cost_snapshot_policy, so a delivered and paid encargo showed as «sin costo guardado».
-- 1. save_customer_order: each line stores the product's cost at that moment (0 or no cost = null, unknown) and the
--    order gets 'current_product_cost_at_sale_v1', the policy of store and web sales. Editing an encargo rewrites its
--    lines, so the cost is taken again at the edit; an edited order loses the backfill tag below (its costs are its own).
-- 2. Existing encargos (channel 'order', not historical, without a policy): lines without cost get the product's current
--    cost when it is above 0; lines with a cost keep it. The order gets the policy, cost_source
--    'owner_current_cost_20261222' and the previous policy, as 202611290007 did for store sales.
--    customer_order_costs_backup_20261222 keeps every line of those orders as it was, before anything is written.
-- Only order_items.unit_cost_snapshot and orders.metadata change; totals, payments, dates and stock do not.
-- Web orders without a policy (cancelled or tests) are out of scope. Requires 202612220001.
-- Preview without writing: reports/customer-order-costs-read-only.sql. Rollback: reports/sale-costs-rollback.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

do $guard$ begin
  if position($a$'cost_snapshot_policy','current_product_cost_at_sale_v1'$a$
      in pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure)) = 0 then
    raise exception 'CUSTOMER_ORDER_COSTS_BASE_MISSING: aplicá antes 202612220001';
  end if;
  if to_regclass('public.customer_order_costs_backup_20261222') is not null
    or position('cost_snapshot_policy' in pg_get_functiondef('public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb)'::regprocedure)) > 0 then
    raise exception 'CUSTOMER_ORDER_COSTS_ALREADY_APPLIED';
  end if;
end $guard$;

-- Production may store the body with CRLF: compare with LF only (same as 202612100002).
create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  source := replace(source, E'\r\n', E'\n');
  anchor := replace(anchor, E'\r\n', E'\n');
  replacement := replace(replacement, E'\r\n', E'\n');
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'CUSTOMER_ORDER_COSTS_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

-- 1. The function.
do $function$
declare definition text;
begin
  definition := pg_get_functiondef('public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$jsonb_build_object('source', 'sfstore_admin_order', 'created_by', p_created_by),$a$,
    $a$jsonb_build_object('source', 'sfstore_admin_order', 'created_by', p_created_by,
        'cost_snapshot_policy', 'current_product_cost_at_sale_v1'),$a$);
  definition := pg_temp.patch_once(definition,
    $a$      notes = nullif(btrim(p_notes), ''), subtotal = v_total, total = v_total,
      payment_status = v_payment_status where id = p_order_id;$a$,
    $a$      notes = nullif(btrim(p_notes), ''), subtotal = v_total, total = v_total,
      payment_status = v_payment_status,
      metadata = (coalesce(metadata, '{}'::jsonb) - 'cost_source' - 'cost_policy_before_owner_fix')
        || jsonb_build_object('cost_snapshot_policy', 'current_product_cost_at_sale_v1')
    where id = p_order_id;$a$);
  definition := pg_temp.patch_once(definition,
    $a$    unit_price, quantity, subtotal
  )
  select v_order_id, product.id, product.name, product.slug, category.name,
    round(item.unit_price, 2), item.quantity::integer,
    round(item.unit_price * item.quantity, 2)
  from jsonb_to_recordset(p_items)$a$,
    $a$    unit_price, quantity, subtotal, unit_cost_snapshot
  )
  select v_order_id, product.id, product.name, product.slug, category.name,
    round(item.unit_price, 2), item.quantity::integer,
    round(item.unit_price * item.quantity, 2), nullif(product.cost, 0)
  from jsonb_to_recordset(p_items)$a$);
  execute definition;
end;
$function$;

revoke all on function public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb) to service_role;

-- 2. Existing encargos. Backup first: one row per line, with the cost it will get (null = unchanged).
lock table public.orders, public.order_items in share row exclusive mode;

create table public.customer_order_costs_backup_20261222 as
select o.id as order_id, o.order_number, i.id as item_id, i.product_id, i.quantity,
  i.unit_cost_snapshot as previous_unit_cost, o.metadata->>'cost_snapshot_policy' as previous_policy,
  case when i.unit_cost_snapshot is null and p.cost > 0 then p.cost end as new_unit_cost
from public.orders o
join public.order_items i on i.order_id = o.id
left join public.products p on p.id = i.product_id
where o.channel = 'order' and not o.historical_import and o.metadata->>'cost_snapshot_policy' is null;
alter table public.customer_order_costs_backup_20261222 add primary key (item_id);
alter table public.customer_order_costs_backup_20261222 enable row level security;
revoke all on public.customer_order_costs_backup_20261222 from public, anon, authenticated, service_role;

do $data$
declare
  v_lines integer;
  v_orders integer;
  v_expected_lines integer;
  v_expected_orders integer;
  definition text := pg_get_functiondef('public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb)'::regprocedure);
begin
  select count(*) filter (where new_unit_cost is not null), count(distinct order_id)
    into v_expected_lines, v_expected_orders from public.customer_order_costs_backup_20261222;

  update public.order_items i set unit_cost_snapshot = b.new_unit_cost
  from public.customer_order_costs_backup_20261222 b
  where i.id = b.item_id and b.new_unit_cost is not null and i.unit_cost_snapshot is null;
  get diagnostics v_lines = row_count;

  update public.orders o set metadata = coalesce(o.metadata, '{}'::jsonb)
    || jsonb_build_object('cost_snapshot_policy', 'current_product_cost_at_sale_v1', 'cost_source', 'owner_current_cost_20261222',
      'cost_policy_before_owner_fix', coalesce(o.metadata->>'cost_snapshot_policy', 'none'))
  where o.id in (select order_id from public.customer_order_costs_backup_20261222);
  get diagnostics v_orders = row_count;

  -- Fail closed: the counts close, every line holds its previous cost or the new one, nothing else is tagged, no encargo
  -- with lines is left without a policy, and the function writes the cost and the policy and stays private.
  if v_lines <> v_expected_lines or v_orders <> v_expected_orders then
    raise exception 'CUSTOMER_ORDER_COSTS_COUNT_MISMATCH: lines %/% orders %/%', v_lines, v_expected_lines, v_orders, v_expected_orders;
  end if;
  if exists (select 1 from public.customer_order_costs_backup_20261222 b join public.order_items i on i.id = b.item_id
      where i.unit_cost_snapshot is distinct from coalesce(b.previous_unit_cost, b.new_unit_cost))
    or (select count(*) from public.orders where metadata->>'cost_source' = 'owner_current_cost_20261222') <> v_expected_orders
    or exists (select 1 from public.orders o where o.channel = 'order' and not o.historical_import
      and o.metadata->>'cost_snapshot_policy' is null and exists (select 1 from public.order_items i where i.order_id = o.id))
    or position('round(item.unit_price * item.quantity, 2), nullif(product.cost, 0)' in definition) = 0
    or position(replace($a$'created_by', p_created_by,
        'cost_snapshot_policy', 'current_product_cost_at_sale_v1')$a$, E'\r\n', E'\n') in replace(definition, E'\r\n', E'\n')) = 0
    or has_function_privilege('anon', 'public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb)', 'execute')
    or has_function_privilege('authenticated', 'public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb)', 'execute')
  then raise exception 'CUSTOMER_ORDER_COSTS_POSTCHECK_FAILED'; end if;
  raise notice 'Encargos marcados: %; líneas completadas con el costo actual: %; siguen sin costo: %', v_orders, v_lines,
    (select count(*) from public.customer_order_costs_backup_20261222 where previous_unit_cost is null and new_unit_cost is null);
end $data$;
commit;
