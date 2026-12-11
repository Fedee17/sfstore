-- Owner decision 10/12/2026: the cards of the Mates section show characteristic chips («1 L», «Acero inoxidable»).
-- They are stored as product_attributes rows named 'caracteristica', one per chip, loaded by SQL.
-- The admin atomic save only replaces its managed names, so it keeps these rows untouched.
--
-- This migration only adds 'caracteristica' to the explicit public attribute list (202610300001, extended by
-- 202612010001), in the restrictive policy and in public_catalog_skus. Schema only: no product data is written.
-- Apply manually after review. Until applied, the rows stay private and the cards show the admin fields instead.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- Fail closed: the boundary must be the one left by 202612010001.
do $preflight$
begin
  if not exists (select 1 from pg_policy where polrelid = 'public.product_attributes'::regclass
      and polname = 'catalog_public_attribute_names' and not polpermissive)
    or position('matero_accessory_type' in pg_get_viewdef('public.public_catalog_skus'::regclass, true)) = 0
    or position('caracteristica' in pg_get_viewdef('public.public_catalog_skus'::regclass, true)) > 0
    or not (select reloptions @> array['security_barrier=true','security_invoker=true'] from pg_class where oid = 'public.public_catalog_skus'::regclass) then
    raise exception 'CARD_FEATURE_BOUNDARY_PREFLIGHT_CHANGED';
  end if;
end;
$preflight$;

-- Same explicit list as 202612010001 plus 'caracteristica'. Unknown names stay private.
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
  'matero_accessory_type',
  'caracteristica'
 ]::text[]),false));

-- Same projection as 202612010001; only the attribute list changes.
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
  'matero_accessory_type',
  'caracteristica'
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
  or position('caracteristica' in pg_get_viewdef('public.public_catalog_skus'::regclass, true)) = 0
  or position('matero_accessory_type' in pg_get_viewdef('public.public_catalog_skus'::regclass, true)) = 0
 then raise exception 'CARD_FEATURE_BOUNDARY_POSTCHECK_FAILED'; end if;
end $$;
commit;
