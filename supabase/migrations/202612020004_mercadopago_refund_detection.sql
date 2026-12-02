-- Refund detection for paid Mercado Pago web orders (owner request 02/12/2026, approved mockup):
-- the store reads the payment back from Mercado Pago (webhook or the admin «Consultar pago») and, when it reports a
-- refund of the charge that paid the order, registers it here. SFSTORE never refunds money by itself.
-- * Full refund, order not dispatched: payment refunded, order cancelled, stock returned once ('return' movement).
-- * Full refund, order already dispatched: payment refunded; order and stock untouched (the product is with the buyer).
-- * Partial refund: only recorded (amount refunded so far) for the administrator; the order stays as it is.
-- Charges in the review tray (duplicates, late payments) keep their own refund path (resolve_checkout_mercadopago_refund).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create table public.checkout_mercadopago_refunds (
  provider_payment_id text primary key references public.checkout_mercadopago_payments(provider_payment_id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  refunded_amount numeric(12,2) not null check (refunded_amount > 0),
  full_refund boolean not null,
  stock_returned boolean not null default false,
  detected_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check (full_refund or not stock_returned)
);
create index checkout_mercadopago_refunds_order on public.checkout_mercadopago_refunds(order_id);
alter table public.checkout_mercadopago_refunds enable row level security;
comment on table public.checkout_mercadopago_refunds is
  'Refunds read from Mercado Pago for the approved charge of a web order. Written only by register_checkout_mercadopago_refund.';

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'MERCADOPAGO_REFUND_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

-- The two ledger guards keep everything else immutable; they only admit the verified full refund.
do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.guard_checkout_payment_entry()'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$if tg_op in ('UPDATE','DELETE') and exists(select 1 from public.checkout_operations where order_id=old.order_id) then raise exception 'CHECKOUT_MANUAL_PAYMENT_IMMUTABLE'; end if;$a$,
    $a$if tg_op='UPDATE' and old.status='approved' and new.status='refunded' and old.method='mercadopago'
    and (to_jsonb(new) - array['status','updated_at']) = (to_jsonb(old) - array['status','updated_at'])
    and exists(select 1 from public.checkout_mercadopago_refunds r
      where r.order_id=old.order_id and r.full_refund and old.reference='mercadopago:' || r.provider_payment_id)
  then return new; end if;
  if tg_op in ('UPDATE','DELETE') and exists(select 1 from public.checkout_operations where order_id=old.order_id) then raise exception 'CHECKOUT_MANUAL_PAYMENT_IMMUTABLE'; end if;$a$);
  execute definition;

  definition := pg_get_functiondef('public.guard_checkout_order()'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$if new.payment_status is distinct from old.payment_status and not ($a$,
    $a$if new.payment_status is distinct from old.payment_status
    and not (old.payment_status='paid' and new.payment_status='refunded'
      and exists(select 1 from public.checkout_mercadopago_refunds r where r.order_id=old.id and r.full_refund))
    and not ($a$);
  execute definition;
end;
$migration$;

-- Only the server calls this, after reading the payment from Mercado Pago. p_refunded_amount: total refunded so far.
create function public.register_checkout_mercadopago_refund(p_provider_payment_id text, p_reference text, p_refunded_amount numeric)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  charge public.checkout_mercadopago_payments%rowtype;
  ord public.orders%rowtype;
  op public.checkout_operations%rowtype;
  previous public.checkout_mercadopago_refunds%rowtype;
  full_refund boolean;
  dispatched boolean;
  returned boolean := false;
  movement record;
  current_stock integer;
begin
  if coalesce(p_provider_payment_id,'') !~ '^([0-9]{1,20}|ORD[A-Z0-9]{8,60})$' then raise exception 'MERCADOPAGO_PAYMENT_INVALID'; end if;
  -- Same lock order as payment confirmation: payment id, order, checkout operation, products.
  perform pg_advisory_xact_lock(hashtextextended('mercadopago-payment:' || p_provider_payment_id, 0));
  select * into charge from public.checkout_mercadopago_payments where provider_payment_id = p_provider_payment_id;
  if not found or charge.status <> 'approved' then return jsonb_build_object('status', 'ignored'); end if;
  select * into strict ord from public.orders where id = charge.order_id for update;
  select * into strict op from public.checkout_operations where order_id = ord.id for update;
  if p_reference is distinct from ord.order_number then raise exception 'MERCADOPAGO_REFUND_REFERENCE_MISMATCH'; end if;
  if p_refunded_amount is null or p_refunded_amount <= 0 or p_refunded_amount > charge.amount
    or p_refunded_amount <> round(p_refunded_amount, 2) then raise exception 'MERCADOPAGO_REFUND_AMOUNT_INVALID'; end if;
  full_refund := p_refunded_amount = charge.amount;

  select * into previous from public.checkout_mercadopago_refunds where provider_payment_id = p_provider_payment_id for update;
  if found and (previous.full_refund or p_refunded_amount <= previous.refunded_amount) then
    return jsonb_build_object('status', 'replayed', 'orderId', ord.id, 'stockReturned', previous.stock_returned);
  end if;
  insert into public.checkout_mercadopago_refunds(provider_payment_id, order_id, refunded_amount, full_refund)
    values (p_provider_payment_id, ord.id, p_refunded_amount, full_refund)
    on conflict (provider_payment_id) do update set refunded_amount = excluded.refunded_amount,
      full_refund = excluded.full_refund, updated_at = clock_timestamp();

  if full_refund then
    update public.order_payments set status = 'refunded'
      where order_id = ord.id and status = 'approved' and reference = 'mercadopago:' || p_provider_payment_id;
    dispatched := exists(select 1 from public.checkout_order_shipments where order_id = ord.id and dispatched_at is not null);
    if op.state = 'confirmed' and not dispatched then
      update public.checkout_operations set state = 'cancelled', updated_at = clock_timestamp() where order_id = ord.id;
      perform 1 from public.products where id in (select product_id from public.inventory_movements where order_id = ord.id and movement_type = 'sale')
        order by id for update;
      for movement in select * from public.inventory_movements where order_id = ord.id and movement_type = 'sale' order by product_id, id loop
        select p.stock into current_stock from public.products p where p.id = movement.product_id;
        update public.products set stock = stock + movement.quantity where id = movement.product_id;
        insert into public.inventory_movements(product_id, order_id, order_item_id, movement_type, quantity, previous_stock, new_stock, reason)
          values (movement.product_id, ord.id, movement.order_item_id, 'return', movement.quantity, current_stock, current_stock + movement.quantity,
            'Mercado Pago refund ' || p_provider_payment_id);
      end loop;
      returned := true;
      update public.checkout_mercadopago_refunds set stock_returned = true where provider_payment_id = p_provider_payment_id;
      update public.orders set status = 'cancelled', payment_status = 'refunded' where id = ord.id;
    else
      update public.orders set payment_status = 'refunded' where id = ord.id;
    end if;
  end if;

  insert into public.checkout_audit(order_id, event, details)
    values (ord.id, 'mercadopago_refund_detected', jsonb_build_object('paymentId', p_provider_payment_id, 'refundedAmount', p_refunded_amount,
      'full', full_refund, 'stockReturned', returned));
  return jsonb_build_object('status', case when full_refund then 'refunded' else 'partial' end, 'orderId', ord.id, 'stockReturned', returned);
end $$;

-- Explicit grants (lesson of 202611260002): service role only.
revoke all on table public.checkout_mercadopago_refunds from public, anon, authenticated;
grant select, insert, update on table public.checkout_mercadopago_refunds to service_role;
revoke all on function public.register_checkout_mercadopago_refund(text, text, numeric) from public, anon, authenticated;
grant execute on function public.register_checkout_mercadopago_refund(text, text, numeric) to service_role;

commit;
