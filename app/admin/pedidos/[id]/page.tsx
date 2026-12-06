import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";
import { notFound } from "next/navigation";

import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { CustomerOrderPaymentForm, CustomerOrderStatusActions } from "@/components/admin/orders/customer-order-actions";
import { requireAdminSession } from "@/lib/admin-session";
import { CUSTOMER_ORDER_STATUS_LABELS, getWhatsAppUrl, isCustomerOrderEditable } from "@/lib/orders/workflow";
import { getCustomerOrderById } from "@/services/customer-orders";

const dateTime = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" });
const shortDate = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" });
const paymentLabels: Record<string, string> = { pending: "Pendiente", partial: "Parcial", paid: "Pagado", refunded: "Reintegrado" };
const methodLabels: Record<string, string> = { cash: "Efectivo", transfer: "Transferencia", card: "Tarjeta", mercadopago: "Mercado Pago", other: "Otro" };
const panel = "min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface";
const secondary = "inline-flex h-11 items-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive hover:border-sf-olive/40";

type OrderDetailPageProps = { params: Promise<{ id: string }> };

export default async function CustomerOrderDetailPage({ params }: OrderDetailPageProps) {
  await requireAdminSession();
  const { id } = await params;
  const order = await getCustomerOrderById(id);
  if (!order) notFound();
  const editable = isCustomerOrderEditable(order.status);
  const whatsappUrl = getWhatsAppUrl(order.customer_phone);

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <Link href="/admin/pedidos" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a pedidos</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-3xl font-semibold tracking-tight">{order.customer_name}</h1>
          <p className="mt-1 text-sm text-sf-muted">Pedido {order.order_number} · {dateTime.format(new Date(order.created_at))}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-xs"><span className="rounded-full bg-sf-olive-soft px-2.5 py-0.5 font-semibold text-sf-deep">{CUSTOMER_ORDER_STATUS_LABELS[order.status]}</span><span className="font-semibold text-sf-muted">Pago {paymentLabels[order.payment_status] ?? order.payment_status}</span></p>
        </div>
        <div className="flex flex-wrap gap-2">{whatsappUrl ? <Link href={whatsappUrl} target="_blank" rel="noreferrer" className={secondary}>Contactar</Link> : null}{editable ? <Link href={`/admin/pedidos/${order.id}/editar`} className={secondary}>Editar</Link> : null}</div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <section className={panel + " p-5"}><h2 className="text-sm text-sf-muted">Total</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{adminMoney(Number(order.total))}</p></section>
        <section className={panel + " p-5"}><h2 className="text-sm text-sf-muted">Pagado</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{adminMoney(order.totalPaid)}</p></section>
        <section className={"min-w-0 rounded-2xl p-5 " + (order.remainingAmount > 0 ? "bg-sf-deep text-sf-on-deep" : "border border-sf-border/80 bg-sf-surface")}><h2 className={"text-sm " + (order.remainingAmount > 0 ? "text-sf-on-deep-muted" : "text-sf-muted")}>Saldo</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{adminMoney(order.remainingAmount)}</p></section>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-sf-muted">Teléfono</dt><dd className="font-semibold">{order.customer_phone ?? "Sin teléfono"}</dd>
        <dt className="text-sf-muted">Fecha estimada</dt><dd className="font-semibold">{order.estimated_date ? shortDate.format(new Date(`${order.estimated_date}T12:00:00`)) : "Sin fecha"}</dd>
        {order.notes ? <><dt className="text-sf-muted">Notas</dt><dd className="whitespace-pre-wrap">{order.notes}</dd></> : null}
      </dl>

      <h2 className="mt-8 text-lg font-semibold">Productos</h2>
      <ul className={panel + " mt-3 overflow-hidden"}>{order.order_items.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-sf-border/70 px-4 py-3.5 text-sm first:border-t-0"><span className="min-w-0"><span className="block break-words font-semibold">{item.product_name}</span><span className="text-sf-muted">{item.quantity} × {adminMoney(Number(item.unit_price))}</span></span><strong>{adminMoney(Number(item.subtotal))}</strong></li>)}</ul>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold">Pagos</h2>
          <div className={panel + " mt-3 p-4"}>
            {order.order_payments.length ? <ul>{order.order_payments.map((payment) => <li key={payment.id} className="flex flex-wrap justify-between gap-3 border-t border-sf-border/70 py-2.5 text-sm first:border-t-0 first:pt-0"><span><strong>{methodLabels[payment.method] ?? payment.method}</strong>{payment.notes ? <span className="text-sf-muted"> · {payment.notes}</span> : null}</span><strong>{adminMoney(Number(payment.amount))}</strong></li>)}</ul> : <p className="text-sm text-sf-muted">Todavía no hay pagos.</p>}
            {editable && order.remainingAmount > 0 ? <CustomerOrderPaymentForm orderId={order.id} remainingAmount={order.remainingAmount} paymentSequence={order.order_payments.length + 1} /> : null}
          </div>
        </section>
        <section>
          <h2 className="text-lg font-semibold">Estado</h2>
          <div className={panel + " mt-3 p-4"}>
            <p className="text-sm text-sf-muted">«Listo» no toca el stock. «Entregar» lo descuenta y pide el pago completo.</p>
            <div className="mt-4">{editable ? <CustomerOrderStatusActions orderId={order.id} status={order.status} paymentStatus={order.payment_status} /> : <p className="text-sm font-semibold text-sf-muted">Pedido de solo lectura.</p>}</div>
          </div>
        </section>
      </div>

      {order.status === "delivered" ? <section className="mt-8"><h2 className="text-lg font-semibold">Movimientos de inventario</h2><div className={panel + " mt-3 p-4"}><p className="text-sm text-sf-muted">Entregado {order.delivered_at ? dateTime.format(new Date(order.delivered_at)) : ""}</p><ul className="mt-2">{order.inventory_movements?.map((movement) => <li key={movement.id} className="flex flex-wrap justify-between gap-3 border-t border-sf-border/70 py-2.5 text-sm first:border-t-0">{movement.reason ?? "Entrega de pedido"}<span className="text-sf-muted">Stock {movement.previous_stock} → {movement.new_stock} ({movement.quantity})</span></li>)}</ul></div></section> : null}
    </section>
  </main>;
}
