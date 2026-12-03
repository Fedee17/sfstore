-- Owner decision 02/12/2026 (option A): the cash (one-payment) price is charged in whole pesos, rounded up, the same
-- amount the product cards and the cart already show. Before, the store showed $ 6.413 and charged $ 6.412,50 with a
-- «Descuento por redondeo»; now it charges $ 6.413. List prices (installments) are unchanged.
-- One rule, applied where each cash amount is born: commercial_cash_unit_price (web, store sales, public catalog),
-- the component combo cash price and the 5% «Combinalo con» offer. Orders already created keep their amounts.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create or replace function public.commercial_cash_unit_price(p_list numeric, p_stored numeric, p_approved_at timestamptz)
returns numeric language sql immutable set search_path = pg_catalog as $$
  select ceil(case when p_approved_at is not null and p_stored > 0 and p_stored <= p_list and p_stored = round(p_stored, 2)
    then p_stored else round(p_list * 0.75, 2) end)
$$;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'WHOLE_PESO_CASH_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  -- Component combo: whole cash price, and a whole head share so every order line is in whole pesos as well.
  definition := pg_get_functiondef('public.resolve_commercial_lines(jsonb,boolean,text)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    'final:=case when p_discounted then round(rule.list_price*0.75,2) else rule.list_price end;',
    'final:=case when p_discounted then ceil(rule.list_price*0.75) else rule.list_price end;');
  definition := pg_temp.patch_once(definition,
    'head_final:=round(final*head.price/(head.price+cable.price),2);',
    'head_final:=round(final*head.price/(head.price+cable.price));');
  execute definition;

  definition := pg_get_functiondef('public.price_checkout_combo_offers(uuid,jsonb,jsonb,text)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$to_jsonb(round((result->pos->>'unitPrice')::numeric * (100 - offer.discount_percent) / 100, 2))$a$,
    $a$to_jsonb(ceil((result->pos->>'unitPrice')::numeric * (100 - offer.discount_percent) / 100))$a$);
  execute definition;
end;
$migration$;

-- Fail closed: every product and every published SKU now has a whole cash price.
do $verify$
begin
  if exists (select 1 from public.products
      where public.commercial_cash_unit_price(price, transfer_price, cash_price_approved_at)
        <> trunc(public.commercial_cash_unit_price(price, transfer_price, cash_price_approved_at))) then
    raise exception 'WHOLE_PESO_CASH_PRICE_HAS_CENTS';
  end if;
  if exists (select 1 from public.public_catalog_cash_prices where cash_price <> trunc(cash_price)) then
    raise exception 'WHOLE_PESO_PUBLIC_PRICE_HAS_CENTS';
  end if;
end;
$verify$;
commit;
