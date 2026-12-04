-- Owner decision (04/12/2026): web orders always pay with Mercado Pago, including a manually quoted shipping.
-- The quotation is requested for Mercado Pago at the cash price (one payment) and the accepted order is paid there.
-- Installments stay out of quotations: the approved total is the cash price plus shipping.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'CHECKOUT_MP_QUOTE_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.request_checkout_shipping_quote(uuid,uuid,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$(p_request-array['customer','shipping','paymentMethod','items'])<>'{}'::jsonb$a$,
    $a$(p_request-array['customer','shipping','paymentMethod','priceMode','items'])<>'{}'::jsonb$a$);
  definition := pg_temp.patch_once(definition,
    $a$or p_request->>'paymentMethod' is distinct from 'transfer'$a$,
    $a$or not ((coalesce(p_request->>'paymentMethod','') = 'transfer' and not p_request ? 'priceMode')
      or (coalesce(p_request->>'paymentMethod','') = 'mercadopago' and coalesce(p_request->>'priceMode','') = 'contado'))$a$);
  definition := pg_temp.patch_once(definition,
    $a$for line in select value from jsonb_array_elements(p_request->'items') loop$a$,
    $a$if p_request->>'paymentMethod' = 'mercadopago' and not public.mercadopago_payments_enabled() then raise exception 'CHECKOUT_PAYMENT_METHOD_DISABLED'; end if;
 for line in select value from jsonb_array_elements(p_request->'items') loop$a$);
  execute definition;

  definition := pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$manually quoted shipping stays transfer-only.$a$,
    $a$a manually quoted shipping is paid in one payment at the cash price.$a$);
  definition := pg_temp.patch_once(definition,
    $a$(not public.mercadopago_payments_enabled() or approved.id is not null$a$,
    $a$(not public.mercadopago_payments_enabled() or (approved.id is not null and p_request->>'priceMode' is distinct from 'contado')$a$);
  execute definition;
end;
$migration$;

-- Fail closed: both functions carry the new rule.
do $verify$
begin
  if position($a$coalesce(p_request->>'priceMode','') = 'contado'))$a$ in pg_get_functiondef('public.request_checkout_shipping_quote(uuid,uuid,jsonb)'::regprocedure)) = 0
    or position($a$(approved.id is not null and p_request->>'priceMode' is distinct from 'contado')$a$ in pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure)) = 0
  then raise exception 'CHECKOUT_MP_QUOTE_NOT_APPLIED'; end if;
end;
$verify$;
commit;
