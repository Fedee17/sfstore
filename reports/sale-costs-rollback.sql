-- Rollback of supabase/migrations/202612220002_customer_order_costs.sql and 202612220001_web_sale_costs.sql.
-- 1. The encargo lines the backfill costed go back to having no cost (only if they still hold that cost), the encargos it
--    tagged get their previous cost policy back, and the backup table is dropped.
-- 2. save_customer_order and create_checkout_atomic go back to their previous bodies.
-- Orders created or edited after the migrations keep the cost and policy they got then.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

do $guard$ begin
  if to_regclass('public.customer_order_costs_backup_20261222') is null then
    raise exception 'SALE_COSTS_ROLLBACK_BACKUP_MISSING';
  end if;
end $guard$;

lock table public.orders, public.order_items in share row exclusive mode;

do $data$
declare
  v_lines integer;
  v_expected integer;
begin
  select count(*) into v_expected from public.customer_order_costs_backup_20261222 b
  join public.order_items i on i.id = b.item_id
  where b.new_unit_cost is not null and i.unit_cost_snapshot = b.new_unit_cost;

  update public.order_items i set unit_cost_snapshot = b.previous_unit_cost
  from public.customer_order_costs_backup_20261222 b
  where i.id = b.item_id and b.new_unit_cost is not null and i.unit_cost_snapshot = b.new_unit_cost;
  get diagnostics v_lines = row_count;

  update public.orders set metadata = case when metadata->>'cost_policy_before_owner_fix' = 'none'
      then metadata - 'cost_snapshot_policy'
      else jsonb_set(metadata, '{cost_snapshot_policy}', to_jsonb(metadata->>'cost_policy_before_owner_fix')) end
    - 'cost_source' - 'cost_policy_before_owner_fix'
  where metadata->>'cost_source' = 'owner_current_cost_20261222';

  if v_lines <> v_expected or exists (select 1 from public.orders where metadata->>'cost_source' = 'owner_current_cost_20261222')
  then raise exception 'SALE_COSTS_ROLLBACK_POSTCHECK_FAILED'; end if;
end $data$;

drop table public.customer_order_costs_backup_20261222;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  source := replace(source, E'\r\n', E'\n');
  anchor := replace(anchor, E'\r\n', E'\n');
  replacement := replace(replacement, E'\r\n', E'\n');
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'SALE_COSTS_ROLLBACK_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $function$
declare definition text;
begin
  definition := pg_get_functiondef('public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$jsonb_build_object('source', 'sfstore_admin_order', 'created_by', p_created_by,
        'cost_snapshot_policy', 'current_product_cost_at_sale_v1'),$a$,
    $a$jsonb_build_object('source', 'sfstore_admin_order', 'created_by', p_created_by),$a$);
  definition := pg_temp.patch_once(definition,
    $a$      payment_status = v_payment_status,
      metadata = (coalesce(metadata, '{}'::jsonb) - 'cost_source' - 'cost_policy_before_owner_fix')
        || jsonb_build_object('cost_snapshot_policy', 'current_product_cost_at_sale_v1')
    where id = p_order_id;$a$,
    $a$      payment_status = v_payment_status where id = p_order_id;$a$);
  definition := pg_temp.patch_once(definition,
    $a$    unit_price, quantity, subtotal, unit_cost_snapshot
  )$a$,
    $a$    unit_price, quantity, subtotal
  )$a$);
  definition := pg_temp.patch_once(definition,
    $a$round(item.unit_price * item.quantity, 2), nullif(product.cost, 0)$a$,
    $a$round(item.unit_price * item.quantity, 2)$a$);
  execute definition;

  definition := pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$'reservation_seconds',86400,'cost_snapshot_policy','current_product_cost_at_sale_v1'));$a$,
    $a$'reservation_seconds',86400));$a$);
  definition := pg_temp.patch_once(definition,
    $a$(line->>'listPrice')::numeric,nullif(product.cost,0),nullif(line->'comboSnapshot','null'::jsonb));$a$,
    $a$(line->>'listPrice')::numeric,product.cost,nullif(line->'comboSnapshot','null'::jsonb));$a$);
  execute definition;

  if position('cost_snapshot_policy' in pg_get_functiondef('public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb)'::regprocedure)) > 0
    or position('cost_snapshot_policy' in pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure)) > 0 then
    raise exception 'SALE_COSTS_ROLLBACK_FUNCTION_NOT_RESTORED';
  end if;
end $function$;

revoke all on function public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb),
  public.create_checkout_atomic(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb),
  public.create_checkout_atomic(uuid,uuid,jsonb) to service_role;
commit;
