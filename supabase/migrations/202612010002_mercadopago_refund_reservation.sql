begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table public.checkout_mercadopago_payments
  add column refund_verified_at timestamptz,
  add constraint checkout_mp_verified_refund_requires_review check (
    refund_verified_at is null or (status = 'review' and review_kind is not distinct from 'refund' and resolved_at is not null)
  );

-- Keep the existing inventory transition and its other payment protections.
do $migration$
declare
  definition text := pg_get_functiondef('public.transition_checkout_atomic(uuid,text)'::regprocedure);
  original text := 'or exists(select 1 from public.checkout_mercadopago_payments where order_id=p_order_id)';
begin
  if (length(definition) - length(replace(definition, original, ''))) <> length(original) then
    raise exception 'MERCADOPAGO_REFUND_RESERVATION_GUARD_MISMATCH';
  end if;
  execute replace(definition, original,
    'or exists(select 1 from public.checkout_mercadopago_payments where order_id=p_order_id and refund_verified_at is null)');
end
$migration$;

-- Only the server calls this after reading a full refund from Mercado Pago.
create function public.resolve_checkout_mercadopago_refund(
  p_provider_payment_id text, p_admin_id uuid, p_resolution text, p_external_reference text
) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  charge public.checkout_mercadopago_payments%rowtype;
  ord public.orders%rowtype;
  op public.checkout_operations%rowtype;
  released boolean := false;
begin
  if p_admin_id is null or length(trim(coalesce(p_resolution,''))) not between 3 and 300 then
    raise exception 'MERCADOPAGO_REVIEW_INVALID';
  end if;
  select * into charge from public.checkout_mercadopago_payments where provider_payment_id=p_provider_payment_id;
  if not found or charge.status <> 'review' or charge.review_kind is distinct from 'refund' then
    raise exception 'MERCADOPAGO_REFUND_NOT_FOUND';
  end if;

  -- Same lock order as payment confirmation and expiration.
  if charge.order_id is not null then
    select * into strict ord from public.orders where id=charge.order_id for update;
    select * into op from public.checkout_operations where order_id=ord.id for update;
    if p_external_reference is distinct from ord.order_number then
      raise exception 'MERCADOPAGO_REFUND_REFERENCE_MISMATCH';
    end if;
  end if;
  select * into strict charge from public.checkout_mercadopago_payments where provider_payment_id=p_provider_payment_id for update;
  if charge.refund_verified_at is not null then
    return jsonb_build_object('reservationReleased', false);
  end if;

  if charge.resolved_at is null then
    perform public.resolve_checkout_mercadopago_review(p_provider_payment_id, p_admin_id, p_resolution);
  end if;
  update public.checkout_mercadopago_payments set refund_verified_at=clock_timestamp()
    where provider_payment_id=p_provider_payment_id;
  if ord.id is not null then
    insert into public.checkout_audit(order_id,event,details)
      values(ord.id,'mercadopago_refund_verified',jsonb_build_object('paymentId',p_provider_payment_id,'adminId',p_admin_id));
  end if;

  if ord.payment_method='mercadopago' and ord.payment_status='pending'
     and op.state='pending' and op.expires_at<=clock_timestamp()
     and not exists (select 1 from public.checkout_mercadopago_payments
       where order_id=ord.id and refund_verified_at is null) then
    perform public.transition_checkout_atomic(ord.id,'expired');
    released := true;
  end if;
  return jsonb_build_object('reservationReleased', released);
end
$$;

revoke all on function public.resolve_checkout_mercadopago_refund(text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.resolve_checkout_mercadopago_refund(text,uuid,text,text) to service_role;
commit;
