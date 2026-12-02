begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- The recorded price of one product can be lower than the suggested price.
-- Combo pricing retains its floor so the existing allocation cannot create a negative component.
do $migration$
declare
  definition text := pg_get_functiondef('public.apply_store_sale_agreed_prices(jsonb,jsonb)'::regprocedure);
  original text := 'v_base is null or v_agreed < v_base or v_agreed <= 0';
  revised text := $condition$v_base is null
       or (v_agreed < v_base and v_result->v_first->'comboSnapshot' is distinct from 'null'::jsonb)
       or v_agreed <= 0$condition$;
begin
  if (length(definition) - length(replace(definition, original, ''))) <> length(original) then
    raise exception 'STORE_SALE_ACTUAL_PRICE_CONTRACT_CHANGED';
  end if;
  execute replace(definition, original, revised);
end
$migration$;

commit;
