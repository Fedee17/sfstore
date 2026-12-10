-- Rollback of 202612100001_simple_product_web_visible.sql. Roll back the application first: once this runs, a save
-- that still sends web_visible is rejected (PRODUCT_INVALID_FIELDS). Stored visibility values are kept.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'WEB_VISIBLE_ROLLBACK_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $rollback$
declare definition text;
begin
  definition := pg_get_functiondef('public.save_product_atomic_internal(uuid,text,uuid,text,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$'cash_price_approved', 'volume_managed', 'web_visible'))$a$,
    $a$'cash_price_approved', 'volume_managed'))$a$);
  definition := pg_temp.patch_once(definition,
    $a$if p_payload->'product' ? 'web_visible'
    and jsonb_typeof(p_payload->'product'->'web_visible') is distinct from 'boolean' then
    raise exception 'PRODUCT_INVALID_FIELDS';
  end if;
  if jsonb_typeof(p_payload->'product'->'featured') <> 'boolean' then$a$,
    $a$if jsonb_typeof(p_payload->'product'->'featured') <> 'boolean' then$a$);
  definition := pg_temp.patch_once(definition,
    $a$    if p_payload->'product' ? 'web_visible' and v_old.family_id is not null then
      raise exception 'PRODUCT_INVALID_FIELDS';
    end if;
    update public.products set$a$,
    $a$    update public.products set$a$);
  definition := pg_temp.patch_once(definition,
    $a$
      web_visible = case when p_payload->'product' ? 'web_visible' then v_product.web_visible else web_visible end,$a$,
    '');
  definition := pg_temp.patch_once(definition,
    $a$      price, transfer_price, compare_at_price, cost, sku, featured, status, web_visible)$a$,
    $a$      price, transfer_price, compare_at_price, cost, sku, featured, status)$a$);
  definition := pg_temp.patch_once(definition,
    $a$v_product.status,
      coalesce((p_payload->'product'->>'web_visible')::boolean, true));$a$,
    $a$v_product.status);$a$);
  execute definition;
end;
$rollback$;
commit;
