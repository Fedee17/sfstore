import { brand } from "../brand.ts";
import { carrierTrackingPage } from "../checkout/shipment.ts";
import { getWhatsAppUrl } from "../orders/workflow.ts";
import type { AdminCheckoutRow } from "../../services/checkout-manual-admin.ts";
import { adminMoney } from "./money.ts";

const dateTime = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
const argentineDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
export function checkoutMoney(value: number | null | undefined) {
  return value != null && Number.isFinite(value) ? adminMoney(value) : "Importe no disponible";
}
export function checkoutDate(value: string | null | undefined) {
  return value && Number.isFinite(Date.parse(value)) ? dateTime.format(new Date(value)) : "Sin fecha registrada";
}
export function checkoutOrderState(order: AdminCheckoutRow) {
  const terminal = ["cancelled", "expired"].includes(order.state);
  const paid = order.payment_status === "paid";
  const canCredit = !paid && order.payment_status !== "refunded" && order.state === "pending" && order.result.paymentMethod === "transfer";
  const reviewing = order.report?.status === "pending";
  const label = paid ? "Pago acreditado" : order.payment_status === "refunded" ? "Pago reintegrado" : order.state === "cancelled" ? "Cancelado" : order.state === "expired" ? "Vencido" : reviewing ? "Pago para revisar" : order.state === "pending" ? "Esperando pago" : "Revisar estado";
  return { label, canCredit, canReject: canCredit && reviewing, tone: paid ? "success" : terminal ? "neutral" : "warning" };
}

/** Order number as the buyer reads it: the long web id is cut to SF-xxxxxxxx. */
export function shortOrderNumber(order: AdminCheckoutRow) {
  return order.result.orderNumber.replace(/^(SF-[0-9a-f]{8})-[0-9a-f-]+$/i, "$1");
}

/** WhatsApp link to the buyer with the message already written, greeting by first name. */
export function buyerWhatsApp(customer: { name?: string | null; phone?: string | null } | null | undefined, body: string) {
  const firstName = customer?.name?.trim().split(/\s+/)[0];
  const message = `Hola${firstName ? ` ${firstName}` : ""}, te escribimos de SFSTORE. ${body}`;
  const phoneUrl = getWhatsAppUrl(customer?.phone);
  const phone = customer?.phone?.trim();
  return { message, whatsappUrl: phoneUrl ? `${phoneUrl}?text=${encodeURIComponent(message)}` : null,
    phoneIssue: phone && !phoneUrl ? `Teléfono incompleto: ${phone}. No se puede avisar por WhatsApp.` : null };
}

/** Refund Mercado Pago reported (owner request 02/12/2026): notice and the prefilled WhatsApp message for the buyer. */
export function checkoutRefundView(order: AdminCheckoutRow) {
  const refund = order.refund;
  if (!refund) return null;
  const amount = checkoutMoney(refund.refunded_amount);
  const { message, whatsappUrl, phoneIssue } = buyerWhatsApp(order.customer, `Te devolvimos ${amount} del pedido ${shortOrderNumber(order)} a tu medio de pago de Mercado Pago. Según tu banco, puede tardar unos días hábiles en verse. Cualquier consulta, escribinos por acá.`);
  if (!refund.full_refund) {
    return { tone: "warning",
      title: `Mercado Pago devolvió ${amount} de ${checkoutMoney(order.result.total)}.`, body: "El pedido sigue activo; no se cambia nada solo.",
      fact: `Parcial · ${amount}`, message, whatsappUrl, phoneIssue };
  }
  return { tone: "refund",
    title: refund.stock_returned ? "Mercado Pago informó el reembolso total." : "Reembolso total de un pedido ya despachado.",
    body: refund.stock_returned ? "El pedido se canceló y el producto volvió al stock." : "El stock no se toca: el producto está con el cliente.",
    fact: `Total · ${amount}`, message, whatsappUrl, phoneIssue };
}

/** Owner request 04/12/2026: once a paid order is dispatched or ready to pick up, the buyer gets a prefilled WhatsApp. */
export function checkoutDeliveryNotice(order: AdminCheckoutRow) {
  if (order.payment_status !== "paid" || order.state !== "confirmed" || !order.shipment?.dispatched_at || order.shipment.delivered_at) return null;
  const number = shortOrderNumber(order);
  if (order.shipping_method === "pickup") {
    const hours = brand.hours.charAt(0).toLowerCase() + brand.hours.slice(1);
    return buyerWhatsApp(order.customer, `Tu pedido ${number} ya está listo para retirar en ${brand.location.streetAddress}, ${brand.location.addressLocality}. Horario: ${hours}.`);
  }
  const code = order.shipment.tracking_code;
  const page = carrierTrackingPage(order.shipping_carrier, code);
  return buyerWhatsApp(order.customer, `Despachamos tu pedido ${number}${order.shipping_carrier ? ` por ${order.shipping_carrier}` : ""}.${code ? ` Código de seguimiento: ${code}.` : ""}${page ? ` Podés seguirlo en ${page}` : ""}`);
}

/** The priced shipping, ready to send: the store does not tell the buyer by itself. Null once it was accepted or expired. */
export function checkoutQuoteNotice(quote: { status: string; accepted_order_id: string | null; shipping_fee: number | null; quoted_total: number | null; valid_until: string | null; request: { customer: { fullName: string; phone: string }; shipping: { city: string } } }, now: string) {
  if (quote.status === "requested" || quote.accepted_order_id || quote.quoted_total == null || !quote.valid_until || Date.parse(quote.valid_until) <= Date.parse(now)) return null;
  return buyerWhatsApp({ name: quote.request.customer.fullName, phone: quote.request.customer.phone }, `El envío de tu compra a ${quote.request.shipping.city} cuesta ${checkoutMoney(quote.shipping_fee)}. Total: ${checkoutMoney(quote.quoted_total)}. Para confirmarla, volvé a tu compra en la web y aceptá el total antes del ${checkoutDate(quote.valid_until)}.`);
}

/** Text to paste on the carrier label: recipient, phone and full address. Null for pickup or without an address. */
export function checkoutLabelText(order: AdminCheckoutRow) {
  const d = order.delivery;
  if (order.shipping_method === "pickup" || !d?.address) return null;
  const place = [d.city, d.province].filter(Boolean).join(", ") + (d.postal_code ? ` · CP ${d.postal_code}` : "");
  return [order.customer?.name, order.customer?.phone ? `Tel. ${order.customer.phone}` : null, d.address, place || null].filter(Boolean).join("\n");
}

/** How Mercado Pago charged the order: cash price in one payment, or the number of instalments. */
export function checkoutPaymentMode(order: AdminCheckoutRow) {
  const mp = order.mercadopago;
  if (!mp) return null;
  return mp.price_mode === "contado" ? "Contado · 1 pago" : `${mp.installments} ${mp.installments === 1 ? "cuota" : "cuotas"}`;
}

/** Calendar days (Argentina) since the order was placed. */
export function checkoutAge(createdAt: string | null | undefined, now: string) {
  if (!createdAt || !Number.isFinite(Date.parse(createdAt))) return null;
  const day = (value: string) => Date.parse(argentineDay.format(new Date(value)));
  const days = Math.max(0, Math.round((day(now) - day(createdAt)) / 86400000));
  return { days, label: days === 0 ? "Hoy" : days === 1 ? "Ayer" : `Hace ${days} días` };
}
