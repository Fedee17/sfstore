import { adminUi } from "@/components/admin/admin-ui";
import { MercadoPagoReviewResolutionForm } from "@/components/admin/checkout-manual-forms";
import { dangerNote, Facts } from "@/components/admin/orders/list-parts";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { mercadoPagoReviewName, mercadoPagoReviewOpen, mercadoPagoReviewVerb, reviewPanelId } from "@/lib/admin/checkout-inbox";
import { checkoutDate, checkoutMoney } from "@/lib/admin/checkout-presentation";
import type { MercadoPagoReview } from "@/services/checkout-manual-admin";

const methods: Record<string, string> = { account_money: "Dinero en cuenta", debit_card: "Débito", credit_card: "Crédito" };

// A Mercado Pago charge that did not confirm its order. The store never refunds by itself: the administrator refunds
// (or decides) in Mercado Pago and records it here.
export function MercadoPagoReviewPanel({ review }: { review: MercadoPagoReview }) {
  const open = mercadoPagoReviewOpen(review);
  const order = review.orders;
  return <SidePanel id={reviewPanelId(review.provider_payment_id)} title={`${open ? mercadoPagoReviewVerb(review) : "Pago resuelto"}: ${mercadoPagoReviewName(review)}`} subtitle={`${checkoutDate(review.created_at)}, Mercado Pago`}>
    <article className="grid gap-5">
      <p className={open ? dangerNote : adminUi.note}>{review.reason ?? "Pago no coincidente."}{order ? ` El pedido está ${order.payment_status === "paid" ? "pagado con otro pago" : "sin pago confirmado"}.` : ""}</p>
      {review.resolved_at ? <p className="text-sf-muted">Anotado el {checkoutDate(review.resolved_at)}: {review.resolution}</p> : null}
      {open ? <MercadoPagoReviewResolutionForm paymentId={review.provider_payment_id} refund={review.review_kind === "refund"} /> : null}
      <Facts rows={[
        ["Cobrado", review.amount ? checkoutMoney(review.amount) : "No informado"],
        order && ["Total del pedido", checkoutMoney(order.total)],
        ["Medio", review.method ? methods[review.method] ?? review.method : "No informado", review.installments ? `${review.installments} ${review.installments === 1 ? "cuota" : "cuotas"}` : null],
        ["Operación", review.provider_payment_id],
        order && ["Pedido", order.order_number],
        ["Comprador", order?.customers?.full_name ?? "Sin datos", order?.customers?.phone],
      ]} />
    </article>
  </SidePanel>;
}
