-- Owner decision 09/12/2026: four charger combos, pata argentina / pata común × cable USB-C a USB-C / USB-C a Lightning.
-- No stock of their own: a combo is available while both pieces are (least of the two stocks, as before).
-- Price follows the pieces, which float with the MEP dollar: cash = 90 % of both cash prices, whole pesos rounded up;
-- list = cash / 0,75 in whole pesos, rounded down, so contado = list × 0,75 rounded up, as every product. This replaces the fixed, manually approved combo price, which every dollar move would void.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
do $guard$ begin
  if to_regclass('public.component_combo_discounts') is not null then
    raise exception 'CHARGER_COMBOS_ALREADY_APPLIED: nada que hacer, la migración ya estaba aplicada';
  end if;
end $guard$;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'CHARGER_COMBO_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

-- 1. A combo recipe no longer needs a converted purchase SKU or a legacy cable: pata común never had either.
alter table public.component_recipes
  alter column source_product drop not null,
  alter column legacy_cable_product drop not null;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.component_guard()'::regprocedure);
  definition := pg_temp.patch_once(definition,
    'and not historical_identity)<>6',
    'and not historical_identity)<>(select count(*) from unnest(array[new.source_product,new.head_product,new.cable_cc_product,new.cable_lightning_product,new.presentation_product,new.legacy_cable_product]) x where x is not null)');
  execute definition;
end $migration$;

-- 2. The discount per recipe is the only stored commercial input; prices are derived from the pieces.
create table public.component_combo_discounts (
  recipe_id uuid primary key references public.component_recipes(id),
  percent numeric(5,2) not null check (percent > 0 and percent < 50),
  created_at timestamptz not null default now()
);
alter table public.component_combo_discounts enable row level security;
revoke all on public.component_combo_discounts from public, anon, authenticated;
grant select, insert, update, delete on public.component_combo_discounts to service_role;

create function public.component_combo_cash_price(p_head uuid, p_cable uuid, p_percent numeric) returns numeric
language sql stable set search_path = pg_catalog, public as $$
  select ceil(round((public.commercial_cash_unit_price(h.price, h.transfer_price, h.cash_price_approved_at)
    + public.commercial_cash_unit_price(c.price, c.transfer_price, c.cash_price_approved_at)) * (100 - p_percent) / 100, 2))
  from public.products h, public.products c
  where h.id = p_head and c.id = p_cable and h.price > 0 and c.price > 0
$$;
revoke all on function public.component_combo_cash_price(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.component_combo_cash_price(uuid, uuid, numeric) to service_role;

-- 3. The public publication is the single price source for the store, the cart and checkout.
-- Every price is whole pesos (owner 09/12): list = trunc(cash / 0,75), and checkout charges ceil(list × 0,75) = cash.
alter table public.component_offer_publications drop constraint component_offer_publications_check1;
create or replace function public.refresh_component_offer_publication(p_recipe uuid) returns void
language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  perform 1 from public.component_recipes where id = p_recipe for update;
  delete from public.component_offer_publications where recipe_id = p_recipe;
  insert into public.component_offer_publications
    (recipe_id, connector, name, head_product, cable_product, presentation_product, combo_list_price, combo_transfer_price, price_version)
  select r.id, c.connector,
    'Cargador iPhone ' || coalesce(nullif(lower(btrim(split_part(h.name, ' - ', 2))), ''), 'completo') || ' + cable ' || c.label,
    r.head_product, c.product_id, r.presentation_product, trunc(x.cash / 0.75), x.cash,
    md5(concat_ws('|', r.id, c.connector, d.percent, h.price, h.transfer_price, h.cash_price_approved_at,
      p.price, p.transfer_price, p.cash_price_approved_at))::uuid
  from public.component_recipes r
  join public.component_combo_discounts d on d.recipe_id = r.id
  cross join lateral (values ('cc', r.cable_cc_product, 'USB-C a USB-C'), ('lightning', r.cable_lightning_product, 'USB-C a Lightning'))
    c(connector, product_id, label)
  join public.products h on h.id = r.head_product
  join public.products p on p.id = c.product_id
  cross join lateral (select public.component_combo_cash_price(h.id, p.id, d.percent) cash) x
  where r.id = p_recipe and x.cash > 0;
end $$;

create function public.refresh_component_offers_on_price() returns trigger
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare rid uuid;
begin
  if (new.price, new.transfer_price, new.cash_price_approved_at) is distinct from (old.price, old.transfer_price, old.cash_price_approved_at) then
    for rid in select id from public.component_recipes
      where new.id in (head_product, cable_cc_product, cable_lightning_product) order by id loop
      perform public.refresh_component_offer_publication(rid);
    end loop;
  end if;
  return null;
end $$;
revoke all on function public.refresh_component_offers_on_price() from public, anon, authenticated;
grant execute on function public.refresh_component_offers_on_price() to service_role;
create trigger component_offer_price_refresh after update of price, transfer_price, cash_price_approved_at on public.products
  for each row execute function public.refresh_component_offers_on_price();
create trigger sync_public_component_discount after insert or update or delete on public.component_combo_discounts
  for each row execute function public.sync_component_offer_publication();

-- 4. The fixed price and its manual approval are gone; drop what only served them. Their tables stay as history.
drop trigger component_price_readiness on public.products;
drop function public.component_price_changed();
drop trigger sync_public_component_pricing on public.component_combo_pricing;
drop trigger clear_public_component_pricing on public.component_combo_pricing;
drop trigger sync_public_component_approval on public.component_recipe_price_approvals;
drop trigger clear_public_component_approval on public.component_recipe_price_approvals;
drop function public.approve_component_prices(uuid, uuid, uuid, jsonb);
drop function public.configure_component_combo_price(uuid, uuid, uuid, numeric, numeric, boolean);

-- 5. Checkout and store sales price the combo from its publication, in the same transaction that locked the pieces.
do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.resolve_commercial_lines(jsonb,boolean,text)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    'select * into rule from public.component_combo_pricing where recipe_id=r.id and enabled for share;',
    'select o.recipe_id,o.price_version,o.combo_list_price,o.combo_transfer_price,true into rule from public.component_offer_publications o where o.recipe_id=r.id and o.connector=item->>''comboConnector'';');
  definition := pg_temp.patch_once(definition,
    'if not found or not r.prices_approved then raise exception ''COMBO_NOT_AVAILABLE''; end if;',
    'if not found then raise exception ''COMBO_NOT_AVAILABLE''; end if;');
  definition := pg_temp.patch_once(definition,
    '''name'',r.name,',
    '''name'',(select o.name from public.component_offer_publications o where o.recipe_id=r.id and o.connector=item->>''comboConnector''),');
  definition := pg_temp.patch_once(definition, '''combo_once_25_v1''', '''combo_pieces_discount_v1''');
  definition := pg_temp.patch_once(definition,
    'head_list:=round(rule.list_price*head.price/(head.price+cable.price),2);',
    'head_list:=round(rule.list_price*head.price/(head.price+cable.price));');
  execute definition;
end $migration$;

-- 6. The two recipes and their 10 % discount. The pieces are found by slug and checked, never guessed.
do $migration$
declare
  v_cc uuid; v_lightning uuid; v_head record; v_recipe public.component_recipes%rowtype; v_presentation uuid;
begin
  select id into strict v_cc from public.products where slug = 'sfstore-cable-usbc-usbc-cargador';
  select id into strict v_lightning from public.products where slug = 'sfstore-cable-usbc-lightning-cargador';
  for v_head in select p.*, v.recipe_name from public.products p
    join (values ('cabezal-iphone', 'Cargador iPhone pata argentina'), ('cabezal-iphone-pata-comun', 'Cargador iPhone pata común')) v(slug, recipe_name)
      on v.slug = p.slug order by p.slug loop
    select * into v_recipe from public.component_recipes where head_product = v_head.id;
    if found then
      if v_recipe.cable_cc_product <> v_cc or v_recipe.cable_lightning_product <> v_lightning then
        raise exception 'CHARGER_COMBO_RECIPE_MISMATCH: %', v_head.slug;
      end if;
    else
      v_presentation := gen_random_uuid();
      insert into public.products
      select (jsonb_populate_record(null::public.products, to_jsonb(p) || jsonb_build_object(
        'id', v_presentation, 'slug', 'conjunto-' || p.slug, 'name', v_head.recipe_name, 'sku', null, 'stock', 0,
        'commercial_blocked', true, 'web_visible', false, 'featured', false, 'family_id', null,
        'cost_usd', null, 'markup_percent', null, 'created_at', now(), 'updated_at', now()))).*
      from public.products p where p.id = v_head.id;
      insert into public.component_recipes (name, head_product, cable_cc_product, cable_lightning_product, presentation_product)
      values (v_head.recipe_name, v_head.id, v_cc, v_lightning, v_presentation) returning * into v_recipe;
    end if;
    insert into public.component_combo_discounts (recipe_id, percent) values (v_recipe.id, 10)
      on conflict (recipe_id) do nothing;
  end loop;
  if (select count(*) from public.component_combo_discounts) <> 2 then raise exception 'CHARGER_COMBO_HEADS_NOT_FOUND'; end if;
end $migration$;

-- Checked after every publication was rebuilt above: a leftover price with cents aborts the whole migration.
alter table public.component_offer_publications add constraint component_offer_publications_whole_pesos
  check (combo_list_price = trunc(combo_list_price) and combo_transfer_price = ceil(combo_list_price * 0.75));

notify pgrst, 'reload schema';
commit;
