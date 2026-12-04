-- «Combinalo con» with two products (owner decision 03/12/2026). The paid receipt offers up to two different
-- products, each with its own 5% OFF for 1 unit: same buyer, same paid order and same 24 h deadline. Each offer is
-- used on its own; both can be used in one order. Orders that already have one offer keep it as it is.
-- ensure_checkout_combo_offers replaces ensure_checkout_combo_offer: until the new code is deployed the old
-- receipt code gets an error and hides the section (it already treats any error that way).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- One row per offered product, at most two per paid order (offer_rank 1 or 2). Both may end in the same order.
alter table public.checkout_combo_offers add column offer_rank smallint not null default 1 check (offer_rank in (1, 2));
alter table public.checkout_combo_offers drop constraint checkout_combo_offers_source_order_id_key;
alter table public.checkout_combo_offers add constraint checkout_combo_offers_source_rank unique (source_order_id, offer_rank);
alter table public.checkout_combo_offers add constraint checkout_combo_offers_source_product unique (source_order_id, product_id);
alter table public.checkout_combo_offers drop constraint checkout_combo_offers_used_order_id_key;
create index checkout_combo_offers_used_order on public.checkout_combo_offers(used_order_id) where used_order_id is not null;

drop function public.ensure_checkout_combo_offer(uuid, uuid, uuid);

-- Idempotent: returns the order's offers in rank order, creating them the first time. Products that are inactive,
-- out of stock or already in the order are skipped; at least one must remain. Returns [] once the 24 h from the
-- payment are over and no offer exists.
create function public.ensure_checkout_combo_offers(p_order_id uuid, p_buyer_id uuid, p_product_ids uuid[])
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  paid_moment timestamptz;
  candidate uuid;
  next_rank smallint := 1;
begin
  if p_order_id is null or p_buyer_id is null or p_product_ids is null
    or cardinality(p_product_ids) not between 1 and 2 or array_position(p_product_ids, null) is not null
    or (select count(distinct id) from unnest(p_product_ids) id) <> cardinality(p_product_ids)
  then raise exception 'CHECKOUT_OFFER_INVALID'; end if;
  perform 1 from public.checkout_operations op join public.orders o on o.id = op.order_id
    where op.order_id = p_order_id and op.buyer_id = p_buyer_id and op.state = 'confirmed' and o.payment_status = 'paid';
  if not found then raise exception 'CHECKOUT_OFFER_INVALID'; end if;
  perform pg_advisory_xact_lock(hashtextextended('checkout-offer:' || p_order_id::text, 0));
  if not exists (select 1 from public.checkout_combo_offers where source_order_id = p_order_id) then
    select min(coalesce(p.paid_at, p.created_at)) into paid_moment from public.order_payments p where p.order_id = p_order_id and p.status = 'approved';
    if paid_moment is null or paid_moment + interval '24 hours' <= clock_timestamp() then return '[]'::jsonb; end if;
    foreach candidate in array p_product_ids loop
      perform 1 from public.products where id = candidate and status = 'active' and stock > 0
        and not exists (select 1 from public.order_items where order_id = p_order_id and product_id = candidate);
      if found then
        insert into public.checkout_combo_offers(source_order_id, buyer_id, product_id, offer_rank, expires_at)
          values (p_order_id, p_buyer_id, candidate, next_rank, paid_moment + interval '24 hours');
        next_rank := next_rank + 1;
      end if;
    end loop;
    if next_rank = 1 then raise exception 'CHECKOUT_OFFER_PRODUCT_INVALID'; end if;
  end if;
  return (select jsonb_agg(jsonb_build_object('id', offer.id, 'productId', offer.product_id, 'discountPercent', offer.discount_percent,
      'expiresAt', offer.expires_at, 'used', offer.used_order_id is not null and exists (
        select 1 from public.checkout_operations where order_id = offer.used_order_id and state not in ('expired', 'cancelled')))
      order by offer.offer_rank)
    from public.checkout_combo_offers offer where offer.source_order_id = p_order_id);
end $$;

-- Pricing and use are unchanged (202612020005/0006): each offer is checked and consumed on its own line, and
-- checkout already refuses the same product twice in one order, so one offer never discounts two lines.

revoke all on function public.ensure_checkout_combo_offers(uuid,uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.ensure_checkout_combo_offers(uuid,uuid,uuid[]) to service_role;
commit;
