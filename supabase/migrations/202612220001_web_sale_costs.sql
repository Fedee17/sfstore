-- Web sales (Mercado Pago and transfer checkout) count for the profit in Informes, like store sales (owner 22/12/2026).
-- create_checkout_atomic already copies products.cost into order_items.unit_cost_snapshot (since 202610200001), but the
-- order never got metadata.cost_snapshot_policy, and the report only trusts a cost under that policy, so every web line
-- showed as «sin costo guardado». Now each new web order gets 'current_product_cost_at_sale_v1' (same as
-- create_store_sale_atomic) and each line keeps the product's cost at that moment; a cost of 0 or no cost is stored as
-- null (unknown). A charger combo line keeps the combo product's own cost, the same rule as the store sale.
-- Function only: no order, line, price or stock is written here. Existing web orders are left as they are (the ones
-- without a policy are cancelled or tests, owner 22/12/2026).
-- Rollback: reports/sale-costs-rollback.sql (puts back the previous body).
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- Production may store the body with CRLF: compare with LF only (same as 202612100002).
create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  source := replace(source, E'\r\n', E'\n');
  anchor := replace(anchor, E'\r\n', E'\n');
  replacement := replace(replacement, E'\r\n', E'\n');
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'WEB_SALE_COSTS_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure);
  if position('cost_snapshot_policy' in definition) > 0 then
    raise exception 'WEB_SALE_COSTS_BASE_CONTRACT_CHANGED: already applied';
  end if;
  -- The order says how its line costs were taken.
  definition := pg_temp.patch_once(definition,
    $a$'reservation_seconds',86400));$a$,
    $a$'reservation_seconds',86400,'cost_snapshot_policy','current_product_cost_at_sale_v1'));$a$);
  -- A cost of 0 is not a known cost.
  definition := pg_temp.patch_once(definition,
    $a$(line->>'listPrice')::numeric,product.cost,nullif(line->'comboSnapshot','null'::jsonb));$a$,
    $a$(line->>'listPrice')::numeric,nullif(product.cost,0),nullif(line->'comboSnapshot','null'::jsonb));$a$);
  execute definition;
end;
$migration$;

revoke all on function public.create_checkout_atomic(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.create_checkout_atomic(uuid,uuid,jsonb) to service_role;

-- Fail closed: the checkout writes the policy and the cost, once each, and stays private.
do $verify$
declare definition text := pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure);
begin
  if position($a$'cost_snapshot_policy','current_product_cost_at_sale_v1'$a$ in definition) = 0
    or position($a$(line->>'listPrice')::numeric,nullif(product.cost,0),$a$ in definition) = 0
    or has_function_privilege('anon', 'public.create_checkout_atomic(uuid,uuid,jsonb)', 'execute')
    or has_function_privilege('authenticated', 'public.create_checkout_atomic(uuid,uuid,jsonb)', 'execute')
  then raise exception 'WEB_SALE_COSTS_NOT_APPLIED'; end if;
end;
$verify$;
commit;
