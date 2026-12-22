-- Rollback of supabase/migrations/202612220002_web_sale_costs_backfill.sql and 202612220001_web_sale_costs.sql.
-- 1. The lines the backfill costed go back to having no cost (only if they still hold that cost), the orders it tagged
--    get their previous cost policy back, and the backup table is dropped.
-- 2. create_checkout_atomic goes back to its previous body (no policy on new web orders, cost copied as is).
-- Web orders created after 202612220001 keep the cost and policy they were born with.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

do $guard$ begin
  if to_regclass('public.web_sale_costs_backup_20261222') is null then
    raise exception 'WEB_SALE_COSTS_ROLLBACK_BACKUP_MISSING';
  end if;
end $guard$;

lock table public.orders, public.order_items in share row exclusive mode;

do $data$
declare
  v_lines integer;
  v_expected integer;
begin
  select count(*) into v_expected from public.web_sale_costs_backup_20261222 b
  join public.order_items i on i.id = b.item_id
  where b.new_unit_cost is not null and i.unit_cost_snapshot = b.new_unit_cost;

  alter table public.order_items disable trigger guard_checkout_item;
  update public.order_items i set unit_cost_snapshot = b.previous_unit_cost
  from public.web_sale_costs_backup_20261222 b
  where i.id = b.item_id and b.new_unit_cost is not null and i.unit_cost_snapshot = b.new_unit_cost;
  get diagnostics v_lines = row_count;
  alter table public.order_items enable trigger guard_checkout_item;

  update public.orders set metadata = case when metadata->>'cost_policy_before_owner_fix' = 'none'
      then metadata - 'cost_snapshot_policy'
      else jsonb_set(metadata, '{cost_snapshot_policy}', to_jsonb(metadata->>'cost_policy_before_owner_fix')) end
    - 'cost_source' - 'cost_policy_before_owner_fix'
  where metadata->>'cost_source' = 'owner_current_cost_20261222';

  if v_lines <> v_expected
    or exists (select 1 from public.orders where metadata->>'cost_source' = 'owner_current_cost_20261222')
    or exists (select 1 from pg_trigger where tgrelid = 'public.order_items'::regclass and tgname = 'guard_checkout_item' and tgenabled <> 'O')
  then raise exception 'WEB_SALE_COSTS_ROLLBACK_POSTCHECK_FAILED'; end if;
end $data$;

drop table public.web_sale_costs_backup_20261222;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  source := replace(source, E'\r\n', E'\n');
  anchor := replace(anchor, E'\r\n', E'\n');
  replacement := replace(replacement, E'\r\n', E'\n');
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'WEB_SALE_COSTS_ROLLBACK_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $function$
declare definition text;
begin
  definition := pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$'reservation_seconds',86400,'cost_snapshot_policy','current_product_cost_at_sale_v1'));$a$,
    $a$'reservation_seconds',86400));$a$);
  definition := pg_temp.patch_once(definition,
    $a$(line->>'listPrice')::numeric,nullif(product.cost,0),nullif(line->'comboSnapshot','null'::jsonb));$a$,
    $a$(line->>'listPrice')::numeric,product.cost,nullif(line->'comboSnapshot','null'::jsonb));$a$);
  execute definition;
  if position('cost_snapshot_policy' in pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure)) > 0 then
    raise exception 'WEB_SALE_COSTS_ROLLBACK_FUNCTION_NOT_RESTORED';
  end if;
end $function$;

revoke all on function public.create_checkout_atomic(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.create_checkout_atomic(uuid,uuid,jsonb) to service_role;
commit;
