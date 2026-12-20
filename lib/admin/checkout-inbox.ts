import type { AdminCheckoutRow, CheckoutExpirationHealth, listShippingQuotationRequests, MercadoPagoReview } from "../../services/checkout-manual-admin.ts";
import { checkoutAge, checkoutDate, checkoutDeliveryNotice, checkoutMoney, checkoutOrderState } from "./checkout-presentation.ts";
import { matchesOrderSearch } from "./order-search.ts";

// What each web order, charge or quotation needs next (owner approval 19/12/2026). The inbox, the list and the panel
// read the same rules, so they can never disagree.
export type CheckoutQuotation = Awaited<ReturnType<typeof listShippingQuotationRequests>>[number];
export type CheckoutStep = { group: "resolve" | "prepare" | "way"; verb: string; context: string; urgent?: boolean };
export type CheckoutInboxRow = { key: string; panel?: string; href?: string; verb: string; name: string; context: string; amount: string; detail: string; tag?: boolean; urgent?: boolean };
export type CheckoutInboxGroup = { key: CheckoutStep["group"]; title: string; rows: CheckoutInboxRow[] };

/** A full refund stays in the inbox this long: the store does not record whether the buyer was told. */
export const REFUND_NOTICE_DAYS = 7;

export const orderPanelId = (id: string) => `pedido-${id}`;
export const reviewPanelId = (id: string) => `pago-${id}`;
export const quotePanelId = (id: string) => `cotizacion-${id}`;

export const checkoutBuyerName = (order: AdminCheckoutRow) => order.customer?.name?.trim() || "Nombre no registrado";

export function checkoutItemsText(items: readonly { quantity: number; product_name?: string; name?: string }[] | undefined) {
  if (!items?.length) return "Sin detalle de productos";
  const [first, ...rest] = items;
  const text = `${first.quantity} × ${first.product_name ?? first.name}`;
  return rest.length ? `${text} y ${rest.length} más` : text;
}

/** The next thing to do with an order, or null when there is nothing left to do. */
export function checkoutNextStep(order: AdminCheckoutRow, now: string): CheckoutStep | null {
  const pickup = order.shipping_method === "pickup";
  const items = checkoutItemsText(order.items);
  if (order.payment_status === "paid" && order.state === "confirmed") {
    if (order.shipment?.delivered_at) return null;
    if (order.shipment?.dispatched_at) return { group: "way", verb: pickup ? "Confirmar retiro" : "Confirmar entrega", context: `${pickup ? "Listo desde el" : "Despachado el"} ${checkoutDate(order.shipment.dispatched_at)}` };
    if (pickup) return { group: "prepare", verb: "Preparar retiro", context: `${items}, retira en el local` };
    const place = [order.delivery?.city, order.delivery?.province].filter(Boolean).join(", ");
    return { group: "prepare", verb: "Despachar", context: place ? `${items}, a ${place}` : items };
  }
  if (order.refund?.full_refund) {
    const age = checkoutAge(order.refund.detected_at, now);
    if (!age || age.days > REFUND_NOTICE_DAYS) return null;
    return { group: "resolve", verb: "Avisar reembolso", context: order.refund.stock_returned ? "Se canceló y volvió al stock" : "Ya estaba despachado: lo tiene el cliente" };
  }
  if (order.report?.status === "pending" && order.state === "pending") return { group: "resolve", verb: "Verificar transferencia", context: `${items}, avisó el ${checkoutDate(order.report.reported_at)}`, urgent: true };
  if (order.payment_status === "refunded" || (order.report?.status !== "pending" && order.payment_status !== "paid" && ["pending", "cancelled", "expired"].includes(order.state))) return null;
  return { group: "resolve", verb: "Revisar estado", context: "El estado y el pago del pedido no coinciden", urgent: true };
}

export const CHECKOUT_SITUATIONS = ["Por entregar", "En camino", "Listo para retirar", "Entregado", "Retirado", "Esperando pago", "Pago para revisar", "Revisar estado", "Vencido", "Cancelado", "Reembolsado"] as const;
export type CheckoutSituation = (typeof CHECKOUT_SITUATIONS)[number];

/** Where the order is, in one word. The payment rules stay in `checkoutOrderState`. */
export function checkoutSituation(order: AdminCheckoutRow): CheckoutSituation {
  const pickup = order.shipping_method === "pickup";
  if (order.refund?.full_refund || order.payment_status === "refunded") return "Reembolsado";
  if (order.payment_status === "paid") {
    if (order.state !== "confirmed") return "Revisar estado";
    if (order.shipment?.delivered_at) return pickup ? "Retirado" : "Entregado";
    if (order.shipment?.dispatched_at) return pickup ? "Listo para retirar" : "En camino";
    return "Por entregar";
  }
  const { label } = checkoutOrderState(order);
  return (CHECKOUT_SITUATIONS as readonly string[]).includes(label) ? label as CheckoutSituation : "Revisar estado";
}

/** A refund stays open until Mercado Pago verified it, even after the owner recorded it. */
export function mercadoPagoReviewOpen(review: MercadoPagoReview) {
  return review.review_kind === "refund" ? !review.refund_verified_at : !review.resolved_at;
}
export function mercadoPagoReviewVerb(review: MercadoPagoReview) {
  if (!mercadoPagoReviewOpen(review)) return "Resuelto";
  if (review.review_kind !== "refund") return "Decidir qué hacer";
  return review.resolved_at ? "Verificar reembolso" : "Devolver el pago";
}
export const mercadoPagoReviewName = (review: MercadoPagoReview) => review.orders ? review.orders.customers?.full_name ?? `Pedido ${review.orders.order_number}` : "Pago sin pedido";

export function reservationsNeedAttention(health: CheckoutExpirationHealth) {
  return health.heartbeatOverdue || health.backlogOverdue || ["partial", "failed"].includes(health.lastRunStatus ?? "");
}

export const matchesCheckoutOrder = (order: AdminCheckoutRow, query: string) => matchesOrderSearch(query, [order.customer?.name, order.customer?.phone, order.result.orderNumber, ...(order.items ?? []).map(item => item.product_name)]);
export const matchesCheckoutQuotation = (quote: CheckoutQuotation, query: string) => matchesOrderSearch(query, [quote.request.customer.fullName, quote.request.customer.phone, quote.request.shipping.city, quote.request.shipping.province, ...quote.items.map(item => item.name)]);
export const matchesMercadoPagoReview = (review: MercadoPagoReview, query: string) => matchesOrderSearch(query, [review.orders?.customers?.full_name, review.orders?.customers?.phone, review.orders?.order_number, review.provider_payment_id]);

type InboxReads = {
  orders: readonly AdminCheckoutRow[];
  reviews: readonly MercadoPagoReview[];
  quotes: readonly CheckoutQuotation[];
  health: CheckoutExpirationHealth | null;
  now: string;
};

/** Everything that waits for the owner, in the order it should be done. Urgent things first, then the oldest. */
export function buildCheckoutInbox({ orders, reviews, quotes, health, now }: InboxReads): CheckoutInboxGroup[] {
  const groups: CheckoutInboxGroup[] = [{ key: "resolve", title: "Resolver primero", rows: [] }, { key: "prepare", title: "Preparar y despachar", rows: [] }, { key: "way", title: "En camino o por retirar", rows: [] }];
  const add = (group: CheckoutStep["group"], row: CheckoutInboxRow) => groups.find(item => item.key === group)!.rows.push(row);
  if (health && reservationsNeedAttention(health)) {
    add("resolve", { key: "reservas", href: "/admin/checkout?view=monitor", verb: health.due ? "Liberar reservas" : "Revisar reservas",
      name: health.due ? `${health.due} ${health.due === 1 ? "reserva vencida" : "reservas vencidas"}` : "Control de reservas", context: "El control automático tiene atrasos o errores", amount: "", detail: "", urgent: true });
  }
  for (const review of reviews.filter(mercadoPagoReviewOpen)) {
    add("resolve", { key: review.provider_payment_id, panel: reviewPanelId(review.provider_payment_id), verb: mercadoPagoReviewVerb(review), name: mercadoPagoReviewName(review),
      context: review.reason ?? "Pago no coincidente.", amount: review.amount ? checkoutMoney(review.amount) : "Sin importe", detail: checkoutDate(review.created_at), urgent: true });
  }
  const steps = [...new Map(orders.map(order => [order.order_id, order])).values()].flatMap(order => { const step = checkoutNextStep(order, now); return step ? [{ order, step }] : []; });
  for (const { order, step } of steps.sort((a, b) => Number(Boolean(b.step.urgent)) - Number(Boolean(a.step.urgent)))) {
    const age = checkoutAge(order.created_at, now);
    const tag = order.refund && !order.refund.full_refund ? "Reembolso parcial"
      : step.verb === "Verificar transferencia" && order.report?.overdue ? "Fuera de plazo"
      : step.group === "prepare" && age && age.days >= 2 ? age.label
      : step.group === "way" && checkoutDeliveryNotice(order)?.phoneIssue ? "Teléfono incompleto" : null;
    const refunded = order.refund?.full_refund ? order.refund : null;
    add(step.group, { key: order.order_id, panel: orderPanelId(order.order_id), verb: step.verb, name: checkoutBuyerName(order), context: step.context, urgent: step.urgent,
      amount: checkoutMoney(refunded ? refunded.refunded_amount : order.result.total), detail: tag ?? (refunded ? checkoutDate(refunded.detected_at) : age?.label ?? ""), tag: Boolean(tag) });
  }
  for (const quote of quotes.filter(item => item.status === "requested")) {
    const { city, province } = quote.request.shipping;
    add("resolve", { key: quote.id, panel: quotePanelId(quote.id), verb: "Poner precio al envío", name: quote.request.customer.fullName, context: `${checkoutItemsText(quote.items)}, a ${[city, province].filter(Boolean).join(", ")}`,
      amount: "", detail: checkoutAge(quote.created_at, now)?.label ?? checkoutDate(quote.created_at) });
  }
  return groups.filter(group => group.rows.length);
}
