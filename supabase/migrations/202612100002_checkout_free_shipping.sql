-- Owner decision (10/12/2026): Andreani shipping is free when the cart reaches $ 175.000 at the cash price, whatever
-- the payment. The checkout sends the rate key of 64 zeros with carrier Andreani and no rate or quotation is needed;
-- create_checkout_atomic accepts it only for an eligible cart and records a shipping cost of 0. Every other rate,
-- quotation and order is unchanged. The amount must match brand.delivery.freeShippingFrom in lib/brand.ts.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create or replace function public.checkout_free_shipping_threshold() returns numeric
language sql immutable set search_path = pg_catalog as $$ select 175000::numeric $$;

-- Cash price of the cart without follow-up offers (an offer only lowers a line, so this never rejects a cart that the
-- store showed as eligible).
create or replace function public.checkout_free_shipping_eligible(p_items jsonb) returns boolean
language sql stable security invoker set search_path = pg_catalog, public as $$
  select coalesce(sum((line->>'unitPrice')::numeric * (line->>'quantity')::integer), 0) >= public.checkout_free_shipping_threshold()
    from jsonb_array_elements(public.resolve_commercial_lines(
      (select jsonb_agg(value - 'offerId' order by ordinality) from jsonb_array_elements(p_items) with ordinality), true, 'web')) line
$$;

revoke all on function public.checkout_free_shipping_threshold(), public.checkout_free_shipping_eligible(jsonb) from public, anon, authenticated;
grant execute on function public.checkout_free_shipping_threshold(), public.checkout_free_shipping_eligible(jsonb) to service_role;

-- The stored body may carry Windows line endings (CRLF) and this anchor spans two lines, so both sides are compared
-- with LF only (same as 202611070001).
create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  source := replace(source, E'\r\n', E'\n');
  anchor := replace(anchor, E'\r\n', E'\n');
  replacement := replace(replacement, E'\r\n', E'\n');
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'CHECKOUT_FREE_SHIPPING_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$    null; -- The private approved quote defines this exact cart's shipping cost.
  elsif p_request#>>'{shipping,method}'='shipping' then$a$,
    $a$    null; -- The private approved quote defines this exact cart's shipping cost.
  elsif p_request#>>'{shipping,method}'='shipping' and p_request#>>'{shipping,quoteKey}'=repeat('0',64) then
    -- Owner decision 10/12/2026: free Andreani shipping from the threshold, at the cash price.
    if p_request#>>'{shipping,carrier}' is distinct from 'Andreani' or not public.checkout_free_shipping_eligible(normalized->'items')
    then raise exception 'CHECKOUT_SHIPPING_QUOTE_CHANGED'; end if;
    delivery:=jsonb_build_object('method','shipping','carrier','Andreani','fee',0,'allowedDestinations',jsonb_build_array(jsonb_build_object('province',p_request#>>'{shipping,province}','city',p_request#>>'{shipping,city}','postalCode',p_request#>>'{shipping,postalCode}')));
  elsif p_request#>>'{shipping,method}'='shipping' then$a$);
  execute definition;
end;
$migration$;

-- Fail closed: the checkout carries the free shipping branch and the threshold is the agreed one.
do $verify$
begin
  if position('checkout_free_shipping_eligible(normalized->''items'')' in pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure)) = 0
    or public.checkout_free_shipping_threshold() <> 175000
  then raise exception 'CHECKOUT_FREE_SHIPPING_NOT_APPLIED'; end if;
end;
$verify$;
commit;
