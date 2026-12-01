import { MercadoPagoReviewResolutionForm } from "@/components/admin/checkout-manual-forms";
import { checkoutDate, checkoutMoney } from "@/lib/admin/checkout-presentation";
import type { MercadoPagoReview } from "@/services/checkout-manual-admin";
import styles from "./checkout-admin.module.css";

const methods: Record<string, string> = { account_money: "Dinero en cuenta", debit_card: "Débito", credit_card: "Crédito" };

// A Mercado Pago charge that did not confirm its order. The store never refunds by itself: the administrator refunds
// (or decides) in Mercado Pago and records it here.
export function MercadoPagoReviewCard({ review }: { review: MercadoPagoReview }) {
  const refund = review.review_kind === "refund";
  const resolved = refund ? Boolean(review.refund_verified_at) : Boolean(review.resolved_at);
  const label = resolved ? "Resuelto" : refund
    ? (review.resolved_at ? "Reembolso sin verificar" : "Requiere devolución")
    : "Requiere revisión";
  const order = review.orders;
  return <article className={styles.card}>
    <div className={styles.cardHead}><div className={styles.identity}>
      <span className={styles.badge} data-tone={resolved ? "success" : "warning"}>{label}</span>
      <h2>{order ? `Pedido ${order.order_number}` : "Pago sin pedido asociado"}</h2>
      <p className={styles.muted}>{order?.customers ? `${order.customers.full_name} · ${order.customers.phone}` : "Sin datos del comprador"}</p>
    </div><p className={styles.muted}>{checkoutDate(review.created_at)}</p></div>
    <p className={styles.notice} data-tone={resolved ? undefined : "warning"}>{review.reason ?? "Pago no coincidente."}{order ? ` Estado del pedido: ${order.payment_status === "paid" ? "pagado con otro pago" : "sin pago confirmado"}.` : ""}</p>
    <dl className={styles.facts}>
      <div><dt>Importe cobrado por Mercado Pago</dt><dd>{review.amount ? checkoutMoney(review.amount) : "No informado"}{order ? ` (pedido: ${checkoutMoney(order.total)})` : ""}</dd></div>
      <div><dt>Medio</dt><dd>{review.method ? methods[review.method] ?? review.method : "No informado"}{review.installments ? ` · ${review.installments} ${review.installments === 1 ? "cuota" : "cuotas"}` : ""}</dd></div>
      <div><dt>Identificador en Mercado Pago</dt><dd>{review.provider_payment_id}</dd></div>
    </dl>
    {review.resolved_at && <p className={styles.muted}>Registrado el {checkoutDate(review.resolved_at)}: {review.resolution}</p>}
    {!resolved && <details className={styles.disclosure}><summary>{refund ? "Verificar el reembolso" : "Registrar la decisión"}</summary>
          <p className={styles.muted}>{refund ? "Hacé el reembolso total desde Mercado Pago. Al registrarlo acá, SFSTORE verifica el reembolso y libera la reserva si corresponde." : "Revisá el pago en Mercado Pago y decidí con el comprador. La tienda no confirma pedidos ni devuelve dinero automáticamente."}</p>
          <MercadoPagoReviewResolutionForm paymentId={review.provider_payment_id} refund={refund} /></details>}
  </article>;
}
