-- «Pago confirmado» follow-up (owner request 02/12/2026, approved mockup):
-- 1) Shipment tracking for paid web orders. Checkout orders are immutable outside status/payment, so dispatch data
--    lives in its own table. The administrator records «despachado» (with the carrier's code for shipping orders)
--    and «entregado»; the buyer receipt reads them.
-- 2) «Combinalo con» 5% OFF: one offer per paid order, chosen by the store, for 1 unit of one product, only for the
--    buyer of that order, valid 24 h from the payment and once. The discount is applied here, on the stored cash
--    price, never trusted from the browser. Installments (financiado) ignore the offer and do not consume it.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table public.checkout_order_shipments (
  order_id uuid primary key references public.orders(id) on delete restrict,
  tracking_code text check (tracking_code is null or tracking_code ~ '^[A-Za-z0-9-]{4,40}$'),
  dispatched_at timestamptz,
  delivered_at timestamptz,
  updated_by uuid not null,
  updated_at timestamptz not null default clock_timestamp(),
  check (delivered_at is null or dispatched_at is not null)
);
alter table public.checkout_order_shipments enable row level security;
comment on table public.checkout_order_shipments is
  'Dispatch and delivery of paid web orders. Shipping orders need the carrier tracking code; pickup orders use dispatched_at as «listo para retirar».';

-- p_event: 'dispatched' (shipping: sent with p_tracking_code; pickup: ready to pick up) or 'delivered'.
create function public.record_checkout_shipment(p_order_id uuid, p_admin_id uuid, p_event text, p_tracking_code text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  ord public.orders%rowtype;
  op public.checkout_operations%rowtype;
  shipment public.checkout_order_shipments%rowtype;
  code text := nullif(upper(trim(coalesce(p_tracking_code, ''))), '');
begin
  -- Administrator identity is verified by getUser + allowlist in the service-only caller.
  if p_admin_id is null or p_event not in ('dispatched', 'delivered') then raise exception 'CHECKOUT_SHIPMENT_INVALID'; end if;
  select * into ord from public.orders where id = p_order_id for update;
  if not found then raise exception 'CHECKOUT_SHIPMENT_NOT_FOUND'; end if;
  select * into op from public.checkout_operations where order_id = p_order_id;
  if not found or op.state <> 'confirmed' or ord.payment_status <> 'paid' then raise exception 'CHECKOUT_SHIPMENT_NOT_PAID'; end if;
  select * into shipment from public.checkout_order_shipments where order_id = p_order_id for update;
  if p_event = 'dispatched' then
    if ord.shipping_method = 'shipping' and (code is null or code !~ '^[A-Z0-9-]{4,40}$') then raise exception 'CHECKOUT_SHIPMENT_TRACKING_REQUIRED'; end if;
    if ord.shipping_method <> 'shipping' then code := null; end if;
    if shipment.delivered_at is not null then raise exception 'CHECKOUT_SHIPMENT_ALREADY_DELIVERED'; end if;
    insert into public.checkout_order_shipments(order_id, tracking_code, dispatched_at, updated_by)
      values (p_order_id, code, clock_timestamp(), p_admin_id)
      on conflict (order_id) do update set tracking_code = excluded.tracking_code, updated_by = excluded.updated_by,
        updated_at = clock_timestamp(), dispatched_at = coalesce(public.checkout_order_shipments.dispatched_at, excluded.dispatched_at);
  else
    if shipment.dispatched_at is null then raise exception 'CHECKOUT_SHIPMENT_NOT_DISPATCHED'; end if;
    if shipment.delivered_at is not null then raise exception 'CHECKOUT_SHIPMENT_ALREADY_DELIVERED'; end if;
    update public.checkout_order_shipments set delivered_at = clock_timestamp(), updated_by = p_admin_id, updated_at = clock_timestamp()
      where order_id = p_order_id;
  end if;
  insert into public.checkout_audit(order_id, actor_id, event, details)
    values (p_order_id, p_admin_id, 'shipment_' || p_event, jsonb_build_object('trackingCode', code));
  select * into strict shipment from public.checkout_order_shipments where order_id = p_order_id;
  return jsonb_build_object('trackingCode', shipment.tracking_code, 'dispatchedAt', shipment.dispatched_at, 'deliveredAt', shipment.delivered_at);
end $$;

create table public.checkout_combo_offers (
  id uuid primary key default gen_random_uuid(),
  source_order_id uuid not null unique references public.orders(id) on delete restrict,
  buyer_id uuid not null,
  product_id uuid not null references public.products(id) on delete restrict,
  discount_percent numeric(5,2) not null default 5 check (discount_percent = 5),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  -- The order is inserted later in the same checkout transaction.
  used_order_id uuid unique references public.orders(id) on delete restrict deferrable initially deferred,
  used_at timestamptz,
  check ((used_order_id is null) = (used_at is null))
);
alter table public.checkout_combo_offers enable row level security;
create index checkout_combo_offers_buyer on public.checkout_combo_offers(buyer_id, expires_at);

-- Idempotent: returns the order's offer, creating it the first time for an in-stock product outside the order.
-- Returns null once the 24 h from the payment are over and no offer exists.
create function public.ensure_checkout_combo_offer(p_order_id uuid, p_buyer_id uuid, p_product_id uuid)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  offer public.checkout_combo_offers%rowtype;
  paid_moment timestamptz;
begin
  if p_order_id is null or p_buyer_id is null or p_product_id is null then raise exception 'CHECKOUT_OFFER_INVALID'; end if;
  perform 1 from public.checkout_operations op join public.orders o on o.id = op.order_id
    where op.order_id = p_order_id and op.buyer_id = p_buyer_id and op.state = 'confirmed' and o.payment_status = 'paid';
  if not found then raise exception 'CHECKOUT_OFFER_INVALID'; end if;
  perform pg_advisory_xact_lock(hashtextextended('checkout-offer:' || p_order_id::text, 0));
  select * into offer from public.checkout_combo_offers where source_order_id = p_order_id;
  if not found then
    select min(coalesce(p.paid_at, p.created_at)) into paid_moment from public.order_payments p where p.order_id = p_order_id and p.status = 'approved';
    if paid_moment is null or paid_moment + interval '24 hours' <= clock_timestamp() then return null; end if;
    perform 1 from public.products where id = p_product_id and status = 'active' and stock > 0
      and not exists (select 1 from public.order_items where order_id = p_order_id and product_id = p_product_id);
    if not found then raise exception 'CHECKOUT_OFFER_PRODUCT_INVALID'; end if;
    insert into public.checkout_combo_offers(source_order_id, buyer_id, product_id, expires_at)
      values (p_order_id, p_buyer_id, p_product_id, paid_moment + interval '24 hours') returning * into offer;
  end if;
  return jsonb_build_object('id', offer.id, 'productId', offer.product_id, 'discountPercent', offer.discount_percent,
    'expiresAt', offer.expires_at, 'used', offer.used_order_id is not null and exists (
      select 1 from public.checkout_operations where order_id = offer.used_order_id and state not in ('expired', 'cancelled')));
end $$;

-- Called by create_checkout_atomic. p_items keep the order of the priced lines (originIndex).
create function public.apply_checkout_combo_offers(p_buyer_id uuid, p_order_id uuid, p_items jsonb, p_lines jsonb, p_price_mode text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  item record;
  offer public.checkout_combo_offers%rowtype;
  result jsonb := p_lines;
  pos integer;
begin
  for item in select value, ordinality - 1 idx from jsonb_array_elements(p_items) with ordinality where value ? 'offerId' loop
    if p_price_mode <> 'contado' then continue; end if;
    select * into offer from public.checkout_combo_offers where id = (item.value->>'offerId')::uuid for update;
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
    update public.checkout_combo_offers set used_order_id = p_order_id, used_at = clock_timestamp() where id = offer.id;
  end loop;
  return result;
end $$;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'COMBO_OFFER_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure);
  -- offerId: one unit of a single (non-combo) product.
  definition := pg_temp.patch_once(definition,
    $a$if jsonb_typeof(line) <> 'object' or (line - array['productId','quantity','comboConnector']) <> '{}'::jsonb$a$,
    $a$if jsonb_typeof(line) <> 'object' or (line - array['productId','quantity','comboConnector','offerId']) <> '{}'::jsonb
      or (line ? 'offerId' and (line ? 'comboConnector' or line->>'quantity' <> '1'
        or coalesce(line->>'offerId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))$a$);
  definition := pg_temp.patch_once(definition,
    $a$priced_lines:=public.resolve_commercial_lines(normalized->'items',coalesce(normalized->>'priceMode','contado')='contado','web');$a$,
    $a$priced_lines:=public.resolve_commercial_lines((select jsonb_agg(value-'offerId' order by ordinality) from jsonb_array_elements(normalized->'items') with ordinality),coalesce(normalized->>'priceMode','contado')='contado','web');
  priced_lines:=public.apply_checkout_combo_offers(p_buyer_id,order_id,normalized->'items',priced_lines,coalesce(normalized->>'priceMode','contado'));$a$);
  execute definition;
end;
$migration$;

revoke all on table public.checkout_order_shipments, public.checkout_combo_offers from public, anon, authenticated;
grant select, insert, update on table public.checkout_order_shipments, public.checkout_combo_offers to service_role;
revoke all on function public.record_checkout_shipment(uuid,uuid,text,text), public.ensure_checkout_combo_offer(uuid,uuid,uuid),
  public.apply_checkout_combo_offers(uuid,uuid,jsonb,jsonb,text) from public, anon, authenticated;
grant execute on function public.record_checkout_shipment(uuid,uuid,text,text), public.ensure_checkout_combo_offer(uuid,uuid,uuid),
  public.apply_checkout_combo_offers(uuid,uuid,jsonb,jsonb,text) to service_role;
commit;
