-- Characteristics of the Mates-section cards («1 L», «Acero inoxidable») become editable from «Editar producto»
-- (owner request 11/12/2026). They stay product_attributes rows named 'caracteristica' (public since 202612110001).
-- Function only: no product, price, stock or attribute data is written by this migration.
-- Requires 202612100001_simple_product_web_visible (patched anchors).
--
-- Version compatibility: the rows are replaced only when the request declares the field (product.card_features_managed
-- = true, sent by the form that renders it). A save without the declaration (older admin build, another category)
-- keeps the stored characteristics; a 'caracteristica' row without it is rejected.
-- Rules: Mates-section categories only, at most 4, each trimmed and up to 30 characters (lib/catalog/mate-card-features.ts).
-- A family SKU shares them: a declared save replaces them on every non-historical SKU of its family.
-- Rollback: roll back the application first; the function then just never receives the optional key.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'CARD_FEATURES_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.save_product_atomic_internal(uuid,text,uuid,text,jsonb)'::regprocedure);
  if position('card_features_managed' in definition) > 0 then
    raise exception 'CARD_FEATURES_BASE_CONTRACT_CHANGED: already applied';
  end if;
  -- The declaration is an optional product key and may only be true.
  definition := pg_temp.patch_once(definition,
    $a$'cash_price_approved', 'volume_managed', 'web_visible'))$a$,
    $a$'cash_price_approved', 'volume_managed', 'web_visible', 'card_features_managed'))$a$);
  definition := pg_temp.patch_once(definition,
    $a$if jsonb_typeof(p_payload->'product'->'featured') <> 'boolean' then$a$,
    $a$if p_payload->'product' ? 'card_features_managed'
    and p_payload->'product'->'card_features_managed' is distinct from 'true'::jsonb then
    raise exception 'PRODUCT_INVALID_FIELDS';
  end if;
  if jsonb_typeof(p_payload->'product'->'featured') <> 'boolean' then$a$);
  -- A characteristic is free text: declared save, Mates-section category, trimmed, one chip long.
  definition := pg_temp.patch_once(definition,
    $a$(v_name not in ('Marca', 'Tipo') and not coalesce((v_allowed->v_name) ? v_value, false)) then$a$,
    $a$(v_name not in ('Marca', 'Tipo') and not coalesce((v_allowed->v_name) ? v_value, false)
        and not (v_name = 'caracteristica' and p_payload->'product' ? 'card_features_managed'
          and v_category_slug in ('mates', 'termos', 'vasos-termicos', 'bombillas', 'accesorios-materos')
          and v_value = btrim(v_value) and char_length(v_value) <= 30)) then$a$);
  -- Several characteristics per product, never the same one twice.
  definition := pg_temp.patch_once(definition,
    $a$where a->>'name' not in ('olfactory_family', 'occasion', 'material', 'use_case')$a$,
    $a$where a->>'name' not in ('olfactory_family', 'occasion', 'material', 'use_case', 'caracteristica')$a$);
  -- Only a declared save replaces them, on the product and on the rest of its family.
  definition := pg_temp.patch_once(definition,
    $a$  if p_payload->'product' ? 'volume_managed' then
    delete from public.product_attributes where product_id = p_product_id and name = 'contenido';
  end if;$a$,
    $a$  if p_payload->'product' ? 'volume_managed' then
    delete from public.product_attributes where product_id = p_product_id and name = 'contenido';
  end if;
  if (select count(*) from jsonb_array_elements(v_attributes) a where a->>'name' = 'caracteristica') > 4 then
    raise exception 'PRODUCT_INVALID_ATTRIBUTE';
  end if;
  if p_payload->'product' ? 'card_features_managed' then
    delete from public.product_attributes where name = 'caracteristica' and product_id = p_product_id;
    if v_old.family_id is not null then
      delete from public.product_attributes where name = 'caracteristica' and product_id in (
        select sibling.id from public.products sibling
        where sibling.family_id = v_old.family_id and sibling.id <> p_product_id and not sibling.historical_identity);
      insert into public.product_attributes(product_id, name, value, sort_order)
        select sibling.id, a.value->>'name', a.value->>'value', coalesce((a.value->>'sort_order')::integer, 200)
        from public.products sibling cross join jsonb_array_elements(v_attributes) a
        where sibling.family_id = v_old.family_id and sibling.id <> p_product_id and not sibling.historical_identity
          and a.value->>'name' = 'caracteristica';
    end if;
  end if;$a$);
  execute definition;
end;
$migration$;
commit;
