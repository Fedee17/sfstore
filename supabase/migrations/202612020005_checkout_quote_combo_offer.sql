-- «Combinalo con» 5% OFF with a manually quoted shipping (pending item, 02/12/2026).
-- The quote request refused the offer line (CHECKOUT_INVALID_ITEMS) and, without it, the accepted order never
-- matched the quoted cart (CHECKOUT_SHIPPING_QUOTE_CHANGED). Now the quote keeps the offerId, the approval prices
-- the offered unit with the same discount, and the accepted order consumes the offer as before.
-- price_checkout_combo_offers validates and discounts without consuming; apply_checkout_combo_offers locks the
-- offers, reuses it and marks them used, so the three steps share one pricing rule.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create function public.price_checkout_combo_offers(p_buyer_id uuid, p_items jsonb, p_lines jsonb, p_price_mode text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  item record;
  offer public.checkout_combo_offers%rowtype;
  result jsonb := p_lines;
  pos integer;
begin
  if p_price_mode <> 'contado' then return result; end if;
  for item in select value, ordinality - 1 idx from jsonb_array_elements(p_items) with ordinality where value ? 'offerId' loop
    select * into offer from public.checkout_combo_offers where id = (item.value->>'offerId')::uuid;
    if not found or offer.buyer_id <> p_buyer_id or offer.product_id <> (item.value->>'productId')::uuid
      or offer.expires_at <= clock_timestamp()
      or (offer.used_order_id is not null and exists (select 1 from public.checkout_operations
        where order_id = offer.used_order_id and state not in ('expired', 'cancelled')))
    then raise exception 'CHECKOUT_OFFER_UNAVAILABLE'; end if;
    select ordinality - 1 into pos from jsonb_array_elements(result) with ordinality
      where (value->>'originIndex')::integer = item.idx and value->'comboSnapshot' = 'null'::jsonb;
    if pos is null or (result->pos->>'quantity')::integer <> 1 then raise exception 'CHECKOUT_OFFER_UNAVAILABLE'; end if;
    result := jsonb_set(result, array[pos::text, 'unitPrice'],
      to_jsonb(round((result->pos->>'unitPrice')::numeric * (100 - offer.discount_percent) / 100, 2)));
  end loop;
  return result;
end $$;

create or replace function public.apply_checkout_combo_offers(p_buyer_id uuid, p_order_id uuid, p_items jsonb, p_lines jsonb, p_price_mode text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  offers uuid[];
  result jsonb;
begin
  if p_price_mode <> 'contado' then return p_lines; end if;
  select array_agg((value->>'offerId')::uuid order by (value->>'offerId')::uuid) into offers
    from jsonb_array_elements(p_items) where value ? 'offerId';
  if offers is null then return p_lines; end if;
  perform 1 from public.checkout_combo_offers where id = any(offers) order by id for update;
  result := public.price_checkout_combo_offers(p_buyer_id, p_items, p_lines, p_price_mode);
  update public.checkout_combo_offers set used_order_id = p_order_id, used_at = clock_timestamp() where id = any(offers);
  return result;
end $$;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'QUOTE_COMBO_OFFER_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.request_checkout_shipping_quote(uuid,uuid,jsonb)'::regprocedure);
  -- Same offerId rule as create_checkout_atomic: one unit of a single (non-combo) product.
  definition := pg_temp.patch_once(definition,
    $a$if jsonb_typeof(line) is distinct from 'object' or (line-array['productId','quantity','comboConnector'])<>'{}'::jsonb$a$,
    $a$if jsonb_typeof(line) is distinct from 'object' or (line-array['productId','quantity','comboConnector','offerId'])<>'{}'::jsonb
   or (line ? 'offerId' and (line ? 'comboConnector' or line->>'quantity' <> '1'
     or coalesce(line->>'offerId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))$a$);
  -- The offer must be usable by this buyer when the quote is requested; it is consumed only by the accepted order.
  definition := pg_temp.patch_once(definition,
    $a$perform public.resolve_commercial_lines(normalized->'items',true,'web');$a$,
    $a$perform public.price_checkout_combo_offers(p_buyer_id,normalized->'items',public.resolve_commercial_lines((select jsonb_agg(value-'offerId' order by ordinality) from jsonb_array_elements(normalized->'items') with ordinality),true,'web'),'contado');$a$);
  execute definition;

  definition := pg_get_functiondef('public.approve_checkout_shipping_quote(uuid,uuid,numeric)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$from jsonb_array_elements(public.resolve_commercial_lines(quote.request->'items',true,'web'));$a$,
    $a$from jsonb_array_elements(public.price_checkout_combo_offers(quote.buyer_id,quote.request->'items',public.resolve_commercial_lines((select jsonb_agg(value-'offerId' order by ordinality) from jsonb_array_elements(quote.request->'items') with ordinality),true,'web'),'contado'));$a$);
  execute definition;
end;
$migration$;

revoke all on function public.price_checkout_combo_offers(uuid,jsonb,jsonb,text) from public, anon, authenticated;
grant execute on function public.price_checkout_combo_offers(uuid,jsonb,jsonb,text) to service_role;
revoke all on function public.apply_checkout_combo_offers(uuid,uuid,jsonb,jsonb,text) from public, anon, authenticated;
grant execute on function public.apply_checkout_combo_offers(uuid,uuid,jsonb,jsonb,text) to service_role;

commit;
