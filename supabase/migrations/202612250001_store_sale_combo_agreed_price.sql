begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Owner 25/12/2026: a combo can be sold below its suggested price, like any single product.
-- The agreed price is split between the two pieces in the same proportion as the suggested one (the last piece takes
-- the rounding), so neither can end up at zero or below. finalPrice, the refund reference, follows the price charged.
do $guard$
begin
  if strpos(pg_get_functiondef('public.apply_store_sale_agreed_prices(jsonb,jsonb)'::regprocedure),
      'v_agreed < v_base and v_result->v_first->''comboSnapshot'' is distinct from ''null''::jsonb') = 0 then
    raise exception 'STORE_SALE_COMBO_PRICE_CONTRACT_CHANGED';
  end if;
end
$guard$;

create or replace function public.apply_store_sale_agreed_prices(p_priced jsonb, p_items jsonb)
returns jsonb language plpgsql immutable security invoker
set search_path = pg_catalog, public as $$
declare
  v_result jsonb := p_priced;
  v_line record;
  v_piece record;
  v_base numeric;
  v_agreed numeric;
  v_left numeric;
  v_last integer;
  v_unit numeric;
begin
  for v_line in select value, ordinality - 1 as idx
    from jsonb_array_elements(p_items) with ordinality loop
    if not (v_line.value ? 'sale_unit_price') then continue; end if;
    if jsonb_typeof(v_line.value->'sale_unit_price') is distinct from 'number' then
      raise exception 'STORE_SALE_CUSTOM_PRICE_INVALID';
    end if;
    v_agreed := (v_line.value->>'sale_unit_price')::numeric;
    select sum((value->>'unitPrice')::numeric), max(ordinality - 1)::integer
      into v_base, v_last from jsonb_array_elements(v_result) with ordinality
      where (value->>'originIndex')::integer = v_line.idx;
    if v_base is null or v_base <= 0 or v_agreed <= 0
       or v_agreed > 9999999999.99 or v_agreed <> round(v_agreed, 2) then
      raise exception 'STORE_SALE_CUSTOM_PRICE_INVALID';
    end if;
    v_left := v_agreed;
    for v_piece in select value, (ordinality - 1)::integer as pos
      from jsonb_array_elements(v_result) with ordinality
      where (value->>'originIndex')::integer = v_line.idx order by ordinality loop
      -- Whole pesos when the agreed price is whole.
      v_unit := case when v_piece.pos = v_last then v_left
        else round((v_piece.value->>'unitPrice')::numeric * v_agreed / v_base,
          case when v_agreed = trunc(v_agreed) then 0 else 2 end) end;
      if v_unit <= 0 then raise exception 'STORE_SALE_CUSTOM_PRICE_INVALID'; end if;
      v_left := v_left - v_unit;
      v_result := jsonb_set(v_result, array[v_piece.pos::text, 'unitPrice'], to_jsonb(v_unit));
      if jsonb_typeof(v_piece.value->'comboSnapshot') = 'object' then
        v_result := jsonb_set(v_result, array[v_piece.pos::text, 'comboSnapshot', 'finalPrice'], to_jsonb(v_agreed));
      end if;
    end loop;
  end loop;
  return v_result;
end;
$$;

commit;
