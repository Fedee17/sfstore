import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";

import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { requireAdminSession } from "@/lib/admin-session";
import { CUSTOMER_ORDER_STATUSES, CUSTOMER_ORDER_STATUS_LABELS } from "@/lib/orders/workflow";
import { listCustomerOrders } from "@/services/customer-orders";

const shortDate = new Intl.DateTimeFormat("es-AR", { dateStyle: "short" });
const paymentLabels: Record<string, string> = { pending: "Pendiente", partial: "Parcial", paid: "Pagado", refunded: "Reintegrado" };
const field = "grid gap-2 text-sm font-semibold", input = "h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal";

type OrdersPageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };
function scalar(value: string | string[] | undefined) { return typeof value === "string" ? value : ""; }

export default async function AdminOrdersPage({ searchParams }: OrdersPageProps) {
  await requireAdminSession();
  const params = searchParams ? await searchParams : {};
  const filters = { status: scalar(params.status), paymentStatus: scalar(params.paymentStatus), search: scalar(params.search), date: scalar(params.date) };
  const orders = await listCustomerOrders(filters);

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-semibold tracking-tight">Pedidos</h1><p className="mt-1 text-sm text-sf-muted">Encargos de clientes. No reservan stock: se descuenta al entregar.</p></div>
        <Link href="/admin/pedidos/nuevo" className="inline-flex h-11 items-center rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong">Nuevo pedido</Link>
      </div>
      <form className="mt-6 grid gap-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:grid-cols-2 sm:items-end lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
        <label className={field + " sm:col-span-2 lg:col-span-1"}>Cliente, teléfono o producto<input name="search" defaultValue={filters.search} className={input} placeholder="Escribí para buscar" /></label>
        <label className={field}>Estado<select name="status" defaultValue={filters.status} className={input}><option value="">Todos</option>{CUSTOMER_ORDER_STATUSES.map((status) => <option key={status} value={status}>{CUSTOMER_ORDER_STATUS_LABELS[status]}</option>)}</select></label>
        <label className={field}>Pago<select name="paymentStatus" defaultValue={filters.paymentStatus} className={input}><option value="">Todos</option><option value="pending">Pendiente</option><option value="partial">Parcial</option><option value="paid">Pagado</option><option value="refunded">Reintegrado</option></select></label>
        <label className={field}>Fecha<input type="date" name="date" defaultValue={filters.date} className={input} /></label>
        <button className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong">Filtrar</button>
      </form>
      {orders.length === 0 ? <p className="mt-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center text-sm text-sf-muted">No hay pedidos para este filtro.</p> : <ul className="mt-3 overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface">{orders.map((order) => <li key={order.id} className="border-t border-sf-border/70 first:border-t-0"><Link href={`/admin/pedidos/${order.id}`} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive">
        <span className="min-w-0 flex-1">
          <span className="block break-words font-semibold">{order.customer_name} · {order.displayName}</span>
          <span className="mt-0.5 block break-words text-sm text-sf-muted">Pedido {order.order_number} · {shortDate.format(new Date(order.created_at))}{order.estimated_date ? ` · Estimado ${shortDate.format(new Date(`${order.estimated_date}T12:00:00`))}` : ""}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs"><span className="rounded-full bg-sf-olive-soft px-2.5 py-0.5 font-semibold text-sf-deep">{CUSTOMER_ORDER_STATUS_LABELS[order.status]}</span><span className="font-semibold text-sf-muted">Pago {paymentLabels[order.payment_status] ?? order.payment_status}</span></span>
        </span>
        <span className="shrink-0 text-right"><span className="block font-semibold">{adminMoney(Number(order.total))}</span><span className={"block text-xs " + (order.remainingAmount > 0 ? "font-semibold text-sf-warning" : "text-sf-muted")}>{order.remainingAmount > 0 ? "Saldo " + adminMoney(order.remainingAmount) : "Pagado " + adminMoney(order.totalPaid)}</span></span>
        <AdminIcon name="chevron" className="size-4 shrink-0 -rotate-90 text-sf-muted transition-transform group-hover:translate-x-0.5" />
      </Link></li>)}</ul>}
    </section>
  </main>;
}
