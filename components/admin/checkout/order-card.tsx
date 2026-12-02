import Link from "next/link";
import { ManualCheckoutPaymentForm, RejectCheckoutPaymentForm, CheckoutBuyerExceptionForm, CheckoutShipmentForm } from "@/components/admin/checkout-manual-forms";
import { checkoutDate, checkoutMoney, checkoutOrderState, checkoutRefundView } from "@/lib/admin/checkout-presentation";
import type { AdminCheckoutRow } from "@/services/checkout-manual-admin";
import styles from "./checkout-admin.module.css";

const paymentMethodLabels: Record<string, string> = { transfer: "Transferencia", cash: "Efectivo", mercadopago: "Mercado Pago" };

function shipmentLabel(order: AdminCheckoutRow) {
  const pickup = order.shipping_method === "pickup";
  if (order.shipment?.delivered_at) return `${pickup ? "retirado" : "entregado"} el ${checkoutDate(order.shipment.delivered_at)}`;
  if (order.shipment?.dispatched_at) return `${pickup ? "listo para retirar" : "despachado"} el ${checkoutDate(order.shipment.dispatched_at)}`;
  return pickup ? "preparar para retiro" : `preparar y despachar${order.shipping_carrier ? ` por ${order.shipping_carrier}` : ""}`;
}

export function CheckoutOrderCard({ order }: { order: AdminCheckoutRow }) {
  const state = checkoutOrderState(order);
  const refund = checkoutRefundView(order);
  const method = paymentMethodLabels[order.result.paymentMethod ?? ""] ?? "Medio no registrado";
  return <article className={styles.card}>
    <div className={styles.cardHead}>
      <div className={styles.identity}>{refund ? <div className={styles.badges}>{refund.badges.map(badge => <span key={badge.label} className={styles.badge} data-tone={badge.tone}>{badge.label}</span>)}</div> : <span className={styles.badge} data-tone={state.tone}>{state.label}</span>}<h2>{order.result.orderNumber}</h2></div>
      <div className={styles.amount}><span>Total del pedido</span><strong>{checkoutMoney(order.result.total)}</strong>{order.refund?.full_refund ? <span>Reintegrado el {checkoutDate(order.refund.detected_at)}</span> : null}</div>
    </div>
    <dl className={styles.facts}>
      <div><dt>Comprador</dt><dd>{order.customer?.name || "Nombre no registrado"}{order.customer?.phone ? <span className="block mt-1 font-normal">{order.customer.phone}</span> : null}</dd></div>
      <div><dt>Medio de pago</dt><dd>{method}</dd></div>
      {refund && order.refund ? <div><dt>Reembolso</dt><dd>{refund.fact}<span className="block mt-1 font-normal">Pago {order.refund.provider_payment_id}</span></dd></div> : <div><dt>{order.report?.status === "pending" ? "Pago informado" : "Reserva hasta"}</dt><dd>{checkoutDate(order.report?.status === "pending" ? order.report.reported_at : order.expires_at)}</dd></div>}
    </dl>
    {order.items?.length ? <ul className={styles.products}>{order.items.map((item, index) => <li key={index}>{item.quantity} × {item.product_name}</li>)}</ul> : <p className={styles.muted}>No se recuperó el detalle de productos.</p>}
    {refund ? <>
      <p className={styles.notice} data-tone={refund.tone}><strong className="block">{refund.title}</strong>{refund.body}</p>
      {refund.whatsappUrl ? <div className={styles.actions}><Link href={refund.whatsappUrl} prefetch={false} target="_blank" rel="noopener noreferrer" className={styles.button}>Avisar al cliente por WhatsApp</Link><span className={styles.muted}>Mercado Pago también le avisa desde su cuenta.</span></div> : refund.phoneIssue ? <p className={styles.muted}>{refund.phoneIssue}</p> : null}
    </> : null}
    {order.report?.overdue && state.canCredit ? <p className={styles.notice} data-tone="warning">Este aviso superó el plazo de revisión. La reserva sigue protegida hasta que tomes una decisión.</p> : null}
    {state.canCredit ? <div className={styles.notice}>{order.report?.status === "pending" ? "Revisá el comprobante y verificá el ingreso en tu banco antes de acreditar." : "Todavía no hay un aviso de pago en revisión. Podés acreditar si verificaste el ingreso completo en el banco."}</div> : null}
    <div className={styles.actions}>
      {order.report?.status && order.report.status !== "uploading" ? <Link href={`/api/checkout/payment-proof/${order.order_id}`} prefetch={false} download className={styles.secondary}>Descargar comprobante</Link> : null}
    </div>
    {state.canCredit ? <details className={styles.disclosure}><summary>Revisar y acreditar pago</summary><ManualCheckoutPaymentForm order={order}/></details> : null}
    {state.canReject ? <details className={styles.disclosure}><summary>El pago no se acreditó: rechazar aviso</summary><RejectCheckoutPaymentForm orderId={order.order_id}/></details> : null}
    {order.payment_status === "paid" && order.state === "confirmed" ? <details className={styles.disclosure} open={!order.shipment?.delivered_at}><summary>Envío: {shipmentLabel(order)}</summary>
      {order.shipment?.tracking_code ? <p className={styles.muted}>Código de seguimiento: <strong>{order.shipment.tracking_code}</strong></p> : null}
      {order.shipment?.delivered_at ? null : <CheckoutShipmentForm order={order}/>}
    </details> : null}
    {order.report?.rejection_reason ? <p className={styles.notice}>Motivo del rechazo: {order.report.rejection_reason}</p> : null}
    <details className={styles.disclosure}><summary>Historial y herramientas</summary>
      <p className={styles.muted}>Reserva: {checkoutDate(order.expires_at)} · Fechas en horario argentino.</p>
      {order.history.length ? <ol className={styles.history}>{order.history.map((entry,index)=><li key={index}><strong>{checkoutDate(entry.created_at)}</strong> · {entry.event}<details><summary>Detalle técnico</summary><code>{JSON.stringify(entry.details,null,2)}</code></details></li>)}</ol> : <p className={styles.muted}>No hay acciones en el historial consultado.</p>}
      <CheckoutBuyerExceptionForm buyerId={order.buyer_id}/>
    </details>
  </article>;
}
