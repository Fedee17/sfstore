-- Owner decision 01/12: products of the category «Accesorios Materos» (slug accesorios-materos) carry a «Subcategoría»,
-- stored as product_attributes.name = 'matero_accessory_type' and chosen in the admin product form. Schema/function only:
-- no product, price, stock or attribute data is written.
--
-- 1. save_product_atomic_internal accepts that attribute for accesorios-materos only, with the same values as
--    MATERO_ACCESSORY_TYPE_OPTIONS (lib/catalog/attribute-config.ts), single value, and manages it like the other catalog
--    attributes (a save without it removes it; changing category drops it).
-- 2. The public attribute boundary (202610300001) adds the name to its explicit list, in the restrictive policy and in
--    public_catalog_skus, so the storefront «Subcategoría» filter can read it. Everything else is unchanged.
-- Apply manually after review. Until applied, saving a subcategory fails with PRODUCT_INVALID_ATTRIBUTE (nothing saved)
-- and the storefront shows no «Subcategoría» filter.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- Fail closed: an existing row with this name would be dropped by the next save, and the boundary must be the one
-- created by 202610300001 (restrictive policy present, list not yet extended).
do $preflight$
begin
  if exists (select 1 from public.product_attributes where name = 'matero_accessory_type') then
    raise exception 'MATERO_ACCESSORY_TYPE_ROWS_PRESENT';
  end if;
  if not exists (select 1 from pg_policy where polrelid = 'public.product_attributes'::regclass
      and polname = 'catalog_public_attribute_names' and not polpermissive)
    or position('''acrílico''' in pg_get_viewdef('public.public_catalog_skus'::regclass, true)) = 0
    or position('matero_accessory_type' in pg_get_viewdef('public.public_catalog_skus'::regclass, true)) > 0
    or not (select reloptions @> array['security_barrier=true','security_invoker=true'] from pg_class where oid = 'public.public_catalog_skus'::regclass) then
    raise exception 'MATERO_ACCESSORY_BOUNDARY_PREFLIGHT_CHANGED';
  end if;
end;
$preflight$;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'MATERO_ACCESSORY_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.save_product_atomic_internal(uuid,text,uuid,text,jsonb)'::regprocedure);
  -- Managed: replaced on every save, like mate_type/material/color/use_case.
  definition := pg_temp.patch_once(definition,
    $a$'mate_type', 'material', 'color', 'use_case'];$a$,
    $a$'mate_type', 'material', 'color', 'use_case', 'matero_accessory_type'];$a$);
  -- Allowed values: the same list as MATERO_ACCESSORY_TYPE_OPTIONS, Accesorios Materos only.
  definition := pg_temp.patch_once(definition,
    $a$    else '{}'::jsonb end;$a$,
    $a$    when 'accesorios-materos' then '{"matero_accessory_type":["bombillones","materas","yerbas","latas-de-yerba","dispenser-de-yerba","despolvilladores","porta-mate","combos-materos"]}'::jsonb
    else '{}'::jsonb end;$a$);
  execute definition;
end;
$migration$;

-- Same explicit list as 202610300001 plus 'matero_accessory_type'. Unknown names stay private.
alter policy catalog_public_attribute_names on public.product_attributes
using (coalesce(lower(btrim(name)) = any(array[
  'marca',
  'tipo',
  'categoría comercial',
  'commercial_category',
  'olfactory_family',
  'familia olfativa',
  'familia / estilo olfativo',
  'intensity',
  'intensidad',
  'occasion',
  'ocasión',
  'momento',
  'momento de uso',
  'gender',
  'género',
  'genero',
  'decant_available',
  'mate_type',
  'tipo de mate',
  'material',
  'color',
  'use_case',
  'uso',
  'contenido',
  'volumen',
  'capacidad',
  'boca',
  'diseño',
  'acrílico',
  'matero_accessory_type'
 ]::text[]),false));

-- Same projection as 202610300001; only the attribute list changes.
create or replace view public.public_catalog_skus with (security_barrier=true,security_invoker=true) as
select p.id,p.name,p.slug,p.short_description,p.description,p.price,p.stock,p.featured,p.updated_at,p.sku,
 p.status,p.historical_identity,p.category_id,p.family_id,p.commercial_label,
 f.name family_name,f.slug family_slug,
 jsonb_build_object('id',c.id,'name',c.name,'slug',c.slug,'is_active',c.is_active) categories,
 c.slug category_slug,
 coalesce((select jsonb_agg(jsonb_build_object('url',i.url,'alt',i.alt,'sort_order',i.sort_order,'is_primary',i.is_primary) order by i.is_primary desc,i.sort_order,i.id)
   from public.product_images i where i.product_id=p.id),'[]'::jsonb) product_images,
 coalesce((select jsonb_agg(jsonb_build_object('name',a.name,'value',a.value,'sort_order',a.sort_order) order by a.sort_order,a.id)
   from public.product_attributes a where a.product_id=p.id and coalesce(lower(btrim(a.name)) = any(array[
  'marca',
  'tipo',
  'categoría comercial',
  'commercial_category',
  'olfactory_family',
  'familia olfativa',
  'familia / estilo olfativo',
  'intensity',
  'intensidad',
  'occasion',
  'ocasión',
  'momento',
  'momento de uso',
  'gender',
  'género',
  'genero',
  'decant_available',
  'mate_type',
  'tipo de mate',
  'material',
  'color',
  'use_case',
  'uso',
  'contenido',
  'volumen',
  'capacidad',
  'boca',
  'diseño',
  'acrílico',
  'matero_accessory_type'
 ]::text[]),false)),'[]'::jsonb) product_attributes,
 coalesce((select jsonb_object_agg(o.name,v.label) from public.product_family_options o
   join public.product_family_option_values v on v.option_id=o.id
   where o.family_id=p.family_id and p.variant_choices->>o.id::text=v.id::text),'{}'::jsonb) variant_options
from public.products p join public.categories c on c.id=p.category_id
left join public.product_families f on f.id=p.family_id
where p.status='active' and not p.historical_identity and p.web_visible and not p.commercial_blocked and c.is_active;

-- Fail closed if the public contract loses its invoker/barrier properties or the new name.
do $$ begin
 if not (select reloptions @> array['security_barrier=true','security_invoker=true'] from pg_class where oid='public.public_catalog_skus'::regclass)
  or position('matero_accessory_type' in pg_get_viewdef('public.public_catalog_skus'::regclass, true)) = 0
 then raise exception 'MATERO_ACCESSORY_BOUNDARY_POSTCHECK_FAILED'; end if;
end $$;
commit;
