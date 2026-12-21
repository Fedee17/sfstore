import Link from "next/link";
import { adminUi } from "@/components/admin/admin-ui";
import { ManualCheckoutPaymentForm, RejectCheckoutPaymentForm, CheckoutBuyerExceptionForm, CheckoutShipmentForm, CopyLabelButton, MercadoPagoRecheckForm } from "@/components/admin/checkout-manual-forms";
import { More } from "@/components/admin/consulta/reply-parts";
import { dangerNote, Facts } from "@/components/admin/orders/list-parts";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { checkoutBuyerName, checkoutNextStep, checkoutSituation, orderPanelId } from "@/lib/admin/checkout-inbox";
import { checkoutDate, checkoutDeliveryNotice, checkoutLabelText, checkoutMoney, checkoutOrderState, checkoutPaymentMode, checkoutRefundView, shortOrderNumber } from "@/lib/admin/checkout-presentation";
import type { AdminCheckoutRow } from "@/services/checkout-manual-admin";

const paymentMethodLabels: Record<string, string> = { transfer: "Transferencia", cash: "Efectivo", mercadopago: "Mercado Pago" };

/** The whole order beside the list. Its title is what has to be done with it. */
export function CheckoutOrderPanel({ order, now }: { order: AdminCheckoutRow; now: string }) {
  const step = checkoutNextStep(order, now);
  const name = checkoutBuyerName(order);
  return <SidePanel id={orderPanelId(order.order_id)} title={step ? `${step.verb}: ${name}` : name} subtitle={checkoutOrderSubtitle(order)}><CheckoutOrderCard order={order} /></SidePanel>;
}

export function checkoutOrderSubtitle(order: AdminCheckoutRow) {
  return [shortOrderNumber(order), order.created_at ? checkoutDate(order.created_at) : null, checkoutSituation(order)].filter(Boolean).join(", ");
}

function WhatsAppLink({ url, message, label, primary = false }: { url: string; message: string; label: string; primary?: boolean }) {
  return <div>
    <Link href={url} prefetch={false} target="_blank" rel="noopener noreferrer" className={(primary ? adminUi.primary : adminUi.secondary) + " w-full"}>{label}</Link>
    <More title="Mensaje" hint="ya escrito" className="mt-2 border-t-0"><p className="rounded-2xl rounded-tl-[4px] bg-sf-olive-soft px-4 py-3 wrap-anywhere text-sf-deep">{message}</p></More>
  </div>;
}

export function CheckoutOrderCard({ order }: { order: AdminCheckoutRow }) {
  const state = checkoutOrderState(order);
  const refund = checkoutRefundView(order);
  const method = paymentMethodLabels[order.result.paymentMethod ?? ""] ?? "Medio no registrado";
  const paid = order.payment_status === "paid" && order.state === "confirmed";
  const pickup = order.shipping_method === "pickup";
  const reported = order.report?.status === "pending";
  const shipment = order.shipment;
  const preparing = paid && !shipment?.dispatched_at;
  const label = checkoutLabelText(order);
  const notice = checkoutDeliveryNotice(order);
  const place = order.delivery ? [[order.delivery.city, order.delivery.province].filter(Boolean).join(", "), order.delivery.postal_code ? `CP ${order.delivery.postal_code}` : ""].filter(Boolean).join(", ") : "";
  return <article aria-label={order.result.orderNumber} className="grid gap-5">
    {refund ? <p className={order.refund?.full_refund ? dangerNote : adminUi.note}>{refund.title} {refund.body}</p> : null}
    {order.items?.length ? <ul className="grid gap-1 text-lg font-semibold">{order.items.map((item, index) => <li key={index}>{item.quantity} × {item.product_name}</li>)}</ul> : <p className={adminUi.note}>No se recuperó el detalle de productos.</p>}
    {preparing && label ? <div><p className="whitespace-pre-line wrap-anywhere">{label}</p><CopyLabelButton text={label} /></div> : null}
    {notice?.whatsappUrl ? <WhatsAppLink url={notice.whatsappUrl} message={notice.message} label="Avisar por WhatsApp" primary /> : notice?.phoneIssue ? <p className={adminUi.note}>{notice.phoneIssue}</p> : null}
    {paid && !shipment?.delivered_at ? <CheckoutShipmentForm key={shipment?.dispatched_at ? "delivered" : "dispatched"} order={order} secondary={Boolean(notice?.whatsappUrl)} /> : null}
    {refund?.whatsappUrl ? <div><WhatsAppLink url={refund.whatsappUrl} message={refund.message} label="Avisar al cliente por WhatsApp" primary={Boolean(order.refund?.full_refund)} /><p className="text-sf-muted">Mercado Pago también le avisa desde su cuenta.</p></div> : refund?.phoneIssue ? <p className={adminUi.note}>{refund.phoneIssue}</p> : null}
    {order.report?.overdue && state.canCredit ? <p className={adminUi.note}>Este aviso superó el plazo de revisión. La reserva sigue protegida hasta que decidas.</p> : null}
    {order.report?.rejection_reason ? <p className={adminUi.note}>Motivo del rechazo: {order.report.rejection_reason}</p> : null}
    {state.canCredit && !reported ? <p className={adminUi.note}>Todavía no avisó que pagó.</p> : null}
    {order.report?.status && order.report.status !== "uploading" ? <p><Link href={`/api/checkout/payment-proof/${order.order_id}`} prefetch={false} download className={adminUi.link}>Descargar comprobante</Link></p> : null}
    {state.canCredit ? <ManualCheckoutPaymentForm order={order} /> : null}
    {state.canReject ? <More title="El dinero no entró"><RejectCheckoutPaymentForm orderId={order.order_id} /></More> : null}
    {!state.canCredit && order.state !== "cancelled" && order.payment_status === "pending" ? <More title="Dice que ya pagó"><MercadoPagoRecheckForm /></More> : null}
    <Facts rows={[
      !(preparing && label) && ["Teléfono", order.customer?.phone || "No registrado"],
      pickup ? ["Entrega", "Retiro en el local"] : !(preparing && label) && order.delivery?.address ? ["Envío a", order.delivery.address, place] : null,
      !pickup && (order.shipping_carrier || order.delivery?.cost != null) ? ["Transporte", order.shipping_carrier ?? "Sin transporte registrado", order.delivery?.cost != null ? `Envío ${checkoutMoney(order.delivery.cost)}` : null] : null,
      shipment?.dispatched_at ? [pickup ? "Listo para retirar" : "Despachado", checkoutDate(shipment.dispatched_at), shipment.tracking_code] : null,
      shipment?.delivered_at ? [pickup ? "Retirado" : "Entregado", checkoutDate(shipment.delivered_at)] : null,
      ["Pago", method, checkoutPaymentMode(order)],
      refund && order.refund ? ["Reembolso", refund.fact, `${checkoutDate(order.refund.detected_at)}, pago ${order.refund.provider_payment_id}`] : null,
      reported ? ["Pago informado", checkoutDate(order.report?.reported_at)] : null,
      ["Reserva hasta", checkoutDate(order.expires_at)],
      [paid ? "Total cobrado" : "Total del pedido", checkoutMoney(order.result.total)],
      ["Número", order.result.orderNumber],
    ]} />
    <div>
      <More title="Historial" hint={order.history.length ? `${order.history.length} ${order.history.length === 1 ? "movimiento" : "movimientos"}` : "sin movimientos"}>
        {order.history.length ? <ol className="grid gap-2">{order.history.map((entry, index) => <li key={index}><strong>{checkoutDate(entry.created_at)}</strong> {entry.event}<details><summary className="min-h-11 cursor-pointer py-2.5 text-sm text-sf-muted focus-visible:outline-2 focus-visible:outline-sf-olive">Detalle técnico</summary><code className="block text-xs whitespace-pre-wrap wrap-anywhere text-sf-muted">{JSON.stringify(entry.details, null, 2)}</code></details></li>)}</ol> : <p className="text-sf-muted">No hay acciones en el historial consultado.</p>}
      </More>
      <CheckoutBuyerExceptionForm buyerId={order.buyer_id} />
    </div>
  </article>;
}
