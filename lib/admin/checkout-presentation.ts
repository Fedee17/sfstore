import { getWhatsAppUrl } from "../orders/workflow.ts";
import type { AdminCheckoutRow } from "../../services/checkout-manual-admin.ts";

const currency = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
export function checkoutMoney(value: number | null | undefined) {
  return value != null && Number.isFinite(value) ? currency.format(value) : "Importe no disponible";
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

/** Refund Mercado Pago reported (owner request 02/12/2026): badges, notice and the prefilled WhatsApp message for the buyer. */
export function checkoutRefundView(order: AdminCheckoutRow) {
  const refund = order.refund;
  if (!refund) return null;
  const amount = checkoutMoney(refund.refunded_amount);
  const firstName = order.customer?.name?.trim().split(/\s+/)[0];
  const orderNumber = order.result.orderNumber.replace(/^(SF-[0-9a-f]{8})-[0-9a-f-]+$/i, "$1");
  const message = `Hola${firstName ? ` ${firstName}` : ""}, te escribimos de SFSTORE. Te devolvimos ${amount} del pedido ${orderNumber} a tu medio de pago de Mercado Pago. Según tu banco, puede tardar unos días hábiles en verse. Cualquier consulta, escribinos por acá.`;
  const phoneUrl = getWhatsAppUrl(order.customer?.phone);
  const whatsappUrl = phoneUrl ? `${phoneUrl}?text=${encodeURIComponent(message)}` : null;
  const phone = order.customer?.phone?.trim();
  const phoneIssue = phone && !phoneUrl ? `Teléfono incompleto: ${phone}. No se puede avisar por WhatsApp.` : null;
  if (!refund.full_refund) {
    return { badges: [{ label: "Reintegro parcial", tone: "warning" }, { label: "Pago acreditado", tone: "success" }], tone: "warning",
      title: `Mercado Pago devolvió ${amount} de ${checkoutMoney(order.result.total)}.`, body: "El pedido sigue activo; no se cambia nada solo.",
      fact: `Parcial · ${amount}`, whatsappUrl, phoneIssue };
  }
  const shipped = order.shipment?.delivered_at ? "Entregado" : order.shipment?.dispatched_at ? "Despachado" : null;
  return { badges: [{ label: "Pago reintegrado", tone: "refund" }, { label: refund.stock_returned || !shipped ? "Cancelado" : shipped, tone: "neutral" }], tone: "refund",
    title: refund.stock_returned ? "Mercado Pago informó el reembolso total." : "Reembolso total de un pedido ya despachado.",
    body: refund.stock_returned ? "El pedido se canceló y el producto volvió al stock." : "El stock no se toca: el producto está con el cliente.",
    fact: `Total · ${amount}`, whatsappUrl, phoneIssue };
}
