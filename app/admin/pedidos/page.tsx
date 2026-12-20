import Link from "next/link";

import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { CustomerOrderList } from "@/components/admin/orders/customer-order-list";
import { ENCARGO_PAYMENT_LABELS } from "@/lib/admin/customer-order-agenda";
import { requireAdminSession } from "@/lib/admin-session";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { CUSTOMER_ORDER_STATUSES } from "@/lib/orders/workflow";
import { getCustomerOrderStock, listCustomerOrders } from "@/services/customer-orders";

const READ_LIMIT = 200;
type OrdersPageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };
function scalar(value: string | string[] | undefined) { return typeof value === "string" ? value : ""; }

export default async function AdminOrdersPage({ searchParams }: OrdersPageProps) {
  await requireAdminSession();
  const params = searchParams ? await searchParams : {};
  const status = scalar(params.status), paymentStatus = scalar(params.paymentStatus), date = scalar(params.date);
  const initial = {
    search: scalar(params.search),
    status: (CUSTOMER_ORDER_STATUSES as readonly string[]).includes(status) ? status : "",
    paymentStatus: Object.hasOwn(ENCARGO_PAYMENT_LABELS, paymentStatus) ? paymentStatus : "",
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
  };
  // One reading per state: a long history of delivered orders never pushes an open one out of the limit.
  const reads = await Promise.all(CUSTOMER_ORDER_STATUSES.map(state => listCustomerOrders({ status: state })));
  const orders = reads.flat();
  const stock = await getCustomerOrderStock(orders.filter(order => order.status === "ready").flatMap(order => order.order_items.map(item => item.product_id))).catch(() => null);

  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={adminUi.title}>Pedidos</h1>
        <Link href="/admin/pedidos/nuevo" className={adminUi.primary}>Nuevo encargo</Link>
      </header>
      {stock ? null : <p role="alert" className={adminUi.note + " mt-5"}>No se pudo leer el stock: no sabemos si alcanza para los encargos listos.</p>}
      {reads.some(read => read.length === READ_LIMIT) ? <p className={adminUi.note + " mt-5"}>De cada estado se muestran los {READ_LIMIT} cargados más recientes.</p> : null}
      <CustomerOrderList key={JSON.stringify(initial)} orders={orders} stock={stock} today={commercialDate(new Date().toISOString())} initial={initial} />
    </section>
  </main>;
}
