-- Owner decision 09/12/2026: every price that floats with the dollar is rounded UP to the hundred.
-- Pieces: cash = cost × MEP × (1 + %) up to the hundred; list = cash / 0,75 up to the hundred.
-- Combos: cash = 90 % of both pieces' cash up to the hundred; list = cash / 0,75 up to the hundred.
-- Because both prices are rounded on their own, a combo charges its stored cash price, no longer ceil(list × 0,75).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
do $guard$ begin
  if to_regclass('public.component_offer_publications') is null
    or not exists (select 1 from pg_constraint where conname = 'component_offer_publications_whole_pesos') then
    raise exception 'ROUND_HUNDREDS_ALREADY_APPLIED_OR_BASE_MISSING: aplicá antes 202612090002, o ya estaba aplicada';
  end if;
end $guard$;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'ROUND_HUNDREDS_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

-- 1. The MEP job and the admin price products with a USD cost up to the hundred.
do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.apply_usd_pricing(numeric,timestamptz)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    'v_cash := ceil(round(v_row.cost_usd * p_rate * (1 + v_row.markup_percent / 100), 2));',
    'v_cash := ceil(round(v_row.cost_usd * p_rate * (1 + v_row.markup_percent / 100), 2) / 100) * 100;');
  definition := pg_temp.patch_once(definition,
    'v_list := ceil(round(v_cash / 0.75, 2));',
    'v_list := ceil(round(v_cash / 0.75, 2) / 100) * 100;');
  execute definition;

  definition := pg_get_functiondef('public.set_product_usd_pricing(uuid,numeric,numeric)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    'v_cash := ceil(round(p_cost_usd * v_rate * (1 + p_markup / 100), 2));',
    'v_cash := ceil(round(p_cost_usd * v_rate * (1 + p_markup / 100), 2) / 100) * 100;');
  definition := pg_temp.patch_once(definition,
    'v_list := ceil(round(v_cash / 0.75, 2));',
    'v_list := ceil(round(v_cash / 0.75, 2) / 100) * 100;');
  execute definition;
end $migration$;

-- 2. Combos: cash and list up to the hundred.
create or replace function public.component_combo_cash_price(p_head uuid, p_cable uuid, p_percent numeric) returns numeric
language sql stable set search_path = pg_catalog, public as $$
  select ceil(round((public.commercial_cash_unit_price(h.price, h.transfer_price, h.cash_price_approved_at)
    + public.commercial_cash_unit_price(c.price, c.transfer_price, c.cash_price_approved_at)) * (100 - p_percent) / 100, 2) / 100) * 100
  from public.products h, public.products c
  where h.id = p_head and c.id = p_cable and h.price > 0 and c.price > 0
$$;

alter table public.component_offer_publications drop constraint component_offer_publications_whole_pesos;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.refresh_component_offer_publication(uuid)'::regprocedure);
  definition := pg_temp.patch_once(definition, 'trunc(x.cash / 0.75), x.cash,', 'ceil(x.cash / 0.75 / 100) * 100, x.cash,');
  execute definition;

  -- Checkout and store sales charge the combo's stored cash price; the split per piece stays in whole pesos.
  definition := pg_get_functiondef('public.resolve_commercial_lines(jsonb,boolean,text)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    'final:=case when p_discounted then ceil(rule.list_price*0.75) else rule.list_price end;',
    'final:=case when p_discounted then rule.transfer_target else rule.list_price end;');
  execute definition;
end $migration$;

-- 3. Reprice now with the last applied MEP rate (the pieces' price triggers refresh their combos).
do $reprice$
declare v_rate numeric;
begin
  select rate into v_rate from public.usd_rates order by id desc limit 1;
  if v_rate is null then
    if exists (select 1 from public.products where cost_usd is not null) then raise exception 'USD_RATE_MISSING'; end if;
    return;
  end if;
  update public.products p set transfer_price = x.cash, price = ceil(round(x.cash / 0.75, 2) / 100) * 100,
    cash_price_approved_at = clock_timestamp()
  from (select id, ceil(round(cost_usd * v_rate * (1 + markup_percent / 100), 2) / 100) * 100 cash
        from public.products where cost_usd is not null) x
  where p.id = x.id;
end $reprice$;

-- Every combo, even one whose pieces did not move.
do $refresh$
declare rid uuid;
begin
  for rid in select recipe_id from public.component_combo_discounts order by recipe_id loop
    perform public.refresh_component_offer_publication(rid);
  end loop;
end $refresh$;

alter table public.component_offer_publications add constraint component_offer_publications_hundreds
  check (combo_list_price = ceil(combo_list_price / 100) * 100 and combo_transfer_price = ceil(combo_transfer_price / 100) * 100
    and combo_transfer_price <= combo_list_price);

notify pgrst, 'reload schema';
commit;
