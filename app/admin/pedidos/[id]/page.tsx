import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";
import { notFound } from "next/navigation";

import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { methodLabels } from "@/lib/admin/payment-methods";
import { More } from "@/components/admin/consulta/reply-parts";
import { CustomerOrderActions } from "@/components/admin/orders/customer-order-actions";
import { dangerButton, Facts } from "@/components/admin/orders/list-parts";
import { PanelButton } from "@/components/admin/orders/side-panel";
import { daysUntil, ENCARGO_STATUS_LABELS, promisedText } from "@/lib/admin/customer-order-agenda";
import { requireAdminSession } from "@/lib/admin-session";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { CUSTOMER_ORDER_STATUSES, getWhatsAppUrl, isCustomerOrderEditable } from "@/lib/orders/workflow";
import { getCustomerOrderById, getCustomerOrderStock } from "@/services/customer-orders";

const dateTime = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });
const paymentLabels: Record<string, string> = { pending: "Pendiente", partial: "Parcial", paid: "Pagado", refunded: "Reintegrado" };
const steps = CUSTOMER_ORDER_STATUSES.filter(status => status !== "cancelled");
const lineClass = "flex items-center justify-between gap-4 border-b border-sf-border px-4 py-3 last:border-b-0";

type OrderDetailPageProps = { params: Promise<{ id: string }> };

export default async function CustomerOrderDetailPage({ params }: OrderDetailPageProps) {
  await requireAdminSession();
  const { id } = await params;
  const order = await getCustomerOrderById(id);
  if (!order) notFound();
  const editable = isCustomerOrderEditable(order.status);
  const stock = order.status === "ready" ? await getCustomerOrderStock(order.order_items.map(item => item.product_id)).catch(() => null) : null;
  const whatsappUrl = getWhatsAppUrl(order.customer_phone);
  const today = commercialDate(new Date().toISOString());
  const late = editable && order.estimated_date !== null && daysUntil(order.estimated_date, today) < 0;
  const owes = order.remainingAmount > 0 && order.status !== "cancelled";
  const current = steps.findIndex(step => step === order.status);

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen}>
      <Link href="/admin/pedidos" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a encargos</Link>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={adminUi.title + " min-w-0 wrap-anywhere"}>{order.customer_name}</h1>
        {whatsappUrl ? <Link href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={adminUi.secondary}>WhatsApp</Link> : null}
      </header>

      <dl className="mt-5 grid gap-x-10 gap-y-4 sm:grid-cols-2">
        <div><dt className="text-sf-muted">Prometido para</dt><dd className={"mt-0.5 text-xl font-semibold " + (late ? "text-sf-danger" : "")}>{promisedText(order.estimated_date, today, editable)}</dd></div>
        <div><dt className="text-sf-muted">{order.status === "cancelled" ? "Cobrado" : owes ? "Falta cobrar" : paymentLabels[order.payment_status] ?? order.payment_status}</dt><dd className="mt-0.5 text-xl font-semibold tabular-nums">{adminMoney(order.status === "cancelled" ? order.totalPaid : owes ? order.remainingAmount : Number(order.total))}{owes && order.totalPaid > 0 ? <span className="block text-[.9375rem] font-normal text-sf-muted">Pagó {adminMoney(order.totalPaid)} de {adminMoney(Number(order.total))}</span> : null}</dd></div>
      </dl>

      {order.status === "cancelled" ? <p className={adminUi.note + " mt-5"}>Encargo cancelado. {order.totalPaid > 0 && order.payment_status !== "refunded" ? `Cobraste ${adminMoney(order.totalPaid)} y cancelar no lo devuelve.` : "No quedó plata cobrada."}</p>
        : <ol aria-label="Recorrido del encargo" className="mt-6 grid grid-cols-4 gap-1.5">{steps.map((step, index) => <li key={step} aria-current={index === current ? "step" : undefined} className={"border-t-[3px] pt-2 text-sm leading-snug " + (index <= current ? "border-sf-olive" : "border-sf-border") + (index === current ? " font-semibold" : " text-sf-muted")}>{ENCARGO_STATUS_LABELS[step]}</li>)}</ol>}

      {editable ? <CustomerOrderActions orderId={order.id} status={order.status} paymentStatus={order.payment_status} total={Number(order.total)} totalPaid={order.totalPaid} remainingAmount={order.remainingAmount} paymentSequence={order.order_payments.length + 1}
        lines={order.order_items.map(item => ({ name: item.product_name, quantity: item.quantity, stock: item.product_id ? stock?.[item.product_id] ?? null : null }))} /> : null}

      {order.notes ? <><h2 className={adminUi.subtitle + " mt-8"}>Notas</h2><p className="mt-2 whitespace-pre-wrap wrap-anywhere">{order.notes}</p></> : null}

      <h2 className={adminUi.subtitle + " mt-8"}>Productos</h2>
      <ul className={adminUi.list + " mt-2.5"}>{order.order_items.map(item => <li key={item.id} className={lineClass}><span className="min-w-0"><span className="block font-semibold wrap-anywhere">{item.product_name}</span><span className="text-[.9375rem] text-sf-muted">{item.quantity} × {adminMoney(Number(item.unit_price))}</span></span><strong className="shrink-0 tabular-nums">{adminMoney(Number(item.subtotal))}</strong></li>)}</ul>

      <h2 className={adminUi.subtitle + " mt-8"}>Pagos</h2>
      {order.order_payments.length ? <ul className={adminUi.list + " mt-2.5"}>{order.order_payments.map(payment => <li key={payment.id} className={lineClass}><span className="min-w-0 wrap-anywhere"><strong>{methodLabels[payment.method] ?? payment.method}</strong>{payment.notes ? <span className="text-sf-muted">, {payment.notes}</span> : null}</span><strong className="shrink-0 tabular-nums">{adminMoney(Number(payment.amount))}</strong></li>)}</ul> : <p className="mt-2 text-sf-muted">Todavía no hay pagos.</p>}

      <div className="mt-8">
        {order.status === "delivered" ? <More title="Qué salió del stock" hint={order.delivered_at ? `el ${dateTime.format(new Date(order.delivered_at))}` : undefined}>
          {order.inventory_movements?.length ? <ul>{order.inventory_movements.map(movement => <li key={movement.id} className="flex flex-wrap justify-between gap-3 border-b border-sf-border/70 py-2.5"><span>{movement.reason ?? "Entrega de pedido"}</span><span className="text-sf-muted tabular-nums">Stock {movement.previous_stock} a {movement.new_stock} ({movement.quantity})</span></li>)}</ul> : <p className="text-sf-muted">Sin movimientos registrados.</p>}
        </More> : null}
        <More title="Datos del encargo" hint={order.customer_phone ?? "Sin teléfono"}>
          <Facts rows={[["Teléfono", order.customer_phone ?? "Sin teléfono"], ["Número", order.order_number], ["Cargado", dateTime.format(new Date(order.created_at))], ["Total", adminMoney(Number(order.total))], ["Pagado", adminMoney(order.totalPaid)], ["Estado del pago", paymentLabels[order.payment_status] ?? order.payment_status]]} />
        </More>
        {editable ? <More title="Más" hint="editar o cancelar"><div className="flex flex-wrap gap-2.5"><Link href={`/admin/pedidos/${order.id}/editar`} className={adminUi.secondary}>Editar</Link><PanelButton panel="cancelar-encargo" className={dangerButton}>Cancelar encargo</PanelButton></div></More> : null}
      </div>
    </section>
  </main>;
}
