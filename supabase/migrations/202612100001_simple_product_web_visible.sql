-- Web visibility of a simple product from «Editar producto» (owner decision 10/12/2026).
-- Function only: no product, price, stock or visibility data is written by this migration.
-- Requires 202611280001_perfume_volume_attribute (patched anchors).
--
-- Version compatibility: web_visible is an optional product key. A save without it (older admin build, family SKU
-- editor) keeps the stored visibility. A family SKU never takes it here: its visibility stays on the family page.
-- A new product without the key keeps the column default (visible).
-- Rollback: reports/simple-product-web-visible-rollback.sql (roll back the application first).
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'WEB_VISIBLE_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.save_product_atomic_internal(uuid,text,uuid,text,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$'cash_price_approved', 'volume_managed'))$a$,
    $a$'cash_price_approved', 'volume_managed', 'web_visible'))$a$);
  definition := pg_temp.patch_once(definition,
    $a$if jsonb_typeof(p_payload->'product'->'featured') <> 'boolean' then$a$,
    $a$if p_payload->'product' ? 'web_visible'
    and jsonb_typeof(p_payload->'product'->'web_visible') is distinct from 'boolean' then
    raise exception 'PRODUCT_INVALID_FIELDS';
  end if;
  if jsonb_typeof(p_payload->'product'->'featured') <> 'boolean' then$a$);
  definition := pg_temp.patch_once(definition,
    $a$    update public.products set
      category_id = v_product.category_id, name = v_product.name, slug = v_product.slug,$a$,
    $a$    if p_payload->'product' ? 'web_visible' and v_old.family_id is not null then
      raise exception 'PRODUCT_INVALID_FIELDS';
    end if;
    update public.products set
      category_id = v_product.category_id, name = v_product.name, slug = v_product.slug,$a$);
  definition := pg_temp.patch_once(definition,
    $a$      sku = v_product.sku, featured = v_product.featured, status = v_product.status,$a$,
    $a$      sku = v_product.sku, featured = v_product.featured, status = v_product.status,
      web_visible = case when p_payload->'product' ? 'web_visible' then v_product.web_visible else web_visible end,$a$);
  definition := pg_temp.patch_once(definition,
    $a$      price, transfer_price, compare_at_price, cost, sku, featured, status)$a$,
    $a$      price, transfer_price, compare_at_price, cost, sku, featured, status, web_visible)$a$);
  definition := pg_temp.patch_once(definition,
    $a$v_product.compare_at_price, v_product.cost, v_product.sku, v_product.featured, v_product.status);$a$,
    $a$v_product.compare_at_price, v_product.cost, v_product.sku, v_product.featured, v_product.status,
      coalesce((p_payload->'product'->>'web_visible')::boolean, true));$a$);
  execute definition;
end;
$migration$;
commit;
