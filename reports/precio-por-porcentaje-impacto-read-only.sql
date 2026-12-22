-- READ ONLY. What 202612210002_price_from_cost_data.sql would change, to run BEFORE applying 202612210001/2.
-- Same math as public.cash_price_from_cost and public.list_price_from_cash, written inline (they do not exist yet).
-- 1) Summary, one row. 2) Detail, one row per product that changes.

-- 1) Summary.
with plan as (
  select p.id, p.name, p.family_id, p.cost, p.price, p.compare_at_price, p.cost_usd is not null as usd,
    coalesce(p.markup_percent, m.markup) as markup, c.cash_now, ceil(c.cash_now / 100) * 100 as target
  from public.products p
  cross join lateral (select public.commercial_cash_unit_price(p.price, p.transfer_price, p.cash_price_approved_at) cash_now) c
  left join lateral (
    select round(x.pct, 2) markup
    from generate_series(0, 2) d
    cross join (values (0), (1)) k(k)
    cross join lateral (select floor((ceil(c.cash_now / 100) * 100 / p.cost - 1) * 100 * power(10::numeric, d)) / power(10::numeric, d)
      + k.k * power(10::numeric, -d) pct) x
    where p.cost_usd is null and p.cost > 0 and c.cash_now > p.cost and x.pct between 0 and 10000
      and div(round(p.cost * 100) * (10000 + round(x.pct * 100)) + 99999999, 100000000) * 100 = ceil(c.cash_now / 100) * 100
    order by d, k.k limit 1
  ) m on true
  where p.historical_identity = false and p.price > 0
    and not exists (select 1 from public.component_recipes r where r.presentation_product = p.id)
), priced as (
  select plan.*, case when markup is null then cash_now
    else div(round(cost * 100) * (10000 + round(markup * 100)) + 99999999, 100000000) * 100 end as cash_new
  from plan
), listed as (
  select priced.*, greatest(div(round(cash_new * 100) * 981124 + 25499999999, 25500000000), div(round(cash_new * 100) + 29999, 30000)) * 300 as list_new
  from priced
)
select
  count(*) as productos,
  count(*) filter (where markup is not null and not usd) as con_porcentaje_nuevo,
  count(*) filter (where usd) as en_dolares,
  count(*) filter (where markup is null and cost is null) as manuales_sin_costo,
  count(*) filter (where markup is null and cost > 0 and cash_now <= cost) as manuales_contado_hasta_costo,
  count(*) filter (where markup is null and cost > 0 and cash_now > cost) as manuales_sin_porcentaje_exacto,
  count(*) filter (where cash_new > cash_now) as contados_que_suben,
  max(cash_new - cash_now) filter (where not usd) as suba_maxima_contado_pesos,
  count(*) filter (where cash_new < cash_now) as contados_que_bajan,
  count(*) filter (where list_new <> price) as listas_que_cambian,
  count(*) filter (where list_new < price) as listas_que_bajan,
  count(*) filter (where list_new > price) as listas_que_suben,
  round(avg(list_new - price) filter (where list_new <> price)) as cambio_promedio_lista_pesos,
  round(avg((list_new / price - 1) * 100) filter (where list_new <> price), 2) as cambio_promedio_lista_pct,
  count(*) filter (where compare_at_price is not null and compare_at_price <= list_new) as tachados_que_se_borran,
  (select count(*) from public.component_offer_publications o
    where o.combo_list_price <> greatest(div(round(o.combo_transfer_price * 100) * 981124 + 25499999999, 25500000000),
      div(round(o.combo_transfer_price * 100) + 29999, 30000)) * 300) as combos_con_lista_distinta
from listed;

-- 2) Detail: every product whose %, cash, list or struck-through price changes.
with plan as (
  select p.id, p.name, p.family_id, p.cost, p.price, p.compare_at_price, p.cost_usd is not null as usd,
    coalesce(p.markup_percent, m.markup) as markup, c.cash_now
  from public.products p
  cross join lateral (select public.commercial_cash_unit_price(p.price, p.transfer_price, p.cash_price_approved_at) cash_now) c
  left join lateral (
    select round(x.pct, 2) markup
    from generate_series(0, 2) d
    cross join (values (0), (1)) k(k)
    cross join lateral (select floor((ceil(c.cash_now / 100) * 100 / p.cost - 1) * 100 * power(10::numeric, d)) / power(10::numeric, d)
      + k.k * power(10::numeric, -d) pct) x
    where p.cost_usd is null and p.cost > 0 and c.cash_now > p.cost and x.pct between 0 and 10000
      and div(round(p.cost * 100) * (10000 + round(x.pct * 100)) + 99999999, 100000000) * 100 = ceil(c.cash_now / 100) * 100
    order by d, k.k limit 1
  ) m on true
  where p.historical_identity = false and p.price > 0
    and not exists (select 1 from public.component_recipes r where r.presentation_product = p.id)
), priced as (
  select plan.*, case when markup is null then cash_now
    else div(round(cost * 100) * (10000 + round(markup * 100)) + 99999999, 100000000) * 100 end as cash_new
  from plan
), listed as (
  select priced.*, greatest(div(round(cash_new * 100) * 981124 + 25499999999, 25500000000), div(round(cash_new * 100) + 29999, 30000)) * 300 as list_new
  from priced
)
select name as producto, case when usd then 'dólar' when family_id is not null then 'familia' else '' end as tipo,
  cost as costo, markup as porcentaje, cash_now as contado_hoy, cash_new as contado_nuevo, price as lista_hoy, list_new as lista_nueva,
  case when compare_at_price <= list_new then compare_at_price end as tachado_que_se_borra
from listed
where markup is not null or cash_new <> cash_now or list_new <> price or compare_at_price <= list_new
order by name;
