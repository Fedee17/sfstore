import Link from "next/link";
import { requireAdminSession } from "@/lib/admin-session";
import { listManualCheckoutOrders, listCheckoutOrdersToDeliver, getCheckoutOrder, countCheckoutInboxes, listShippingQuotationRequests, getCheckoutExpirationHealth, listMercadoPagoReviews, countOpenMercadoPagoReviews, type AdminCheckoutRow, type MercadoPagoReview } from "@/services/checkout-manual-admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { CheckoutOrderCard } from "@/components/admin/checkout/order-card";
import { CheckoutQuotationCard } from "@/components/admin/checkout/quotation-card";
import { MercadoPagoReviewCard } from "@/components/admin/checkout/mercadopago-review-card";
import { MercadoPagoRecheckForm } from "@/components/admin/checkout-manual-forms";
import { ReservationMonitor } from "@/components/admin/checkout/reservation-monitor";
import { CheckoutRefreshButton } from "@/components/admin/checkout/refresh-button";
import { LinkPending } from "@/components/admin/link-pending";
import { ShippingRatesEditor } from "@/components/admin/checkout/shipping-rates-editor";
import { getCheckoutShippingRatesAdmin, ShippingRatesError, type CheckoutShippingRatesAdmin } from "@/services/checkout-shipping-rates-admin";
import styles from "@/components/admin/checkout/checkout-admin.module.css";

// Owner request 04/12/2026 (approved mockup): «Por entregar» opens by default; «Pagos para revisar» only while old
// transfer notices remain, since the web charges only with Mercado Pago.
const inboxes = {
  entregas: { label: "Por entregar", description: "Pagados y sin entregar, del más viejo al más nuevo.", empty: "No hay pedidos por entregar", help: "Cuando Mercado Pago confirma un pago, el pedido aparece acá para despacharlo o prepararlo para el retiro." },
  quotes: { label: "Cotizaciones de envío", description: "Cargá el costo verificado para que el comprador pueda aceptar el total.", empty: "No hay cotizaciones en la consulta actual", help: "Las solicitudes de envío aparecerán acá. Una cotización todavía no es un pedido ni reserva stock." },
  mercadopago: { label: "Mercado Pago", description: "Pagos cobrados que no confirmaron su pedido: duplicados, fuera de plazo o con datos distintos. La tienda no devuelve dinero automáticamente.", empty: "No hay pagos de Mercado Pago para revisar", help: "Si un comprador paga dos veces o paga un pedido vencido, el pago aparece acá con lo que requiere: devolución o revisión." },
  orders: { label: "Todos los pedidos", description: "Consultá productos, importes y estado de los pedidos de la tienda online.", empty: "No hay pedidos en esta página", help: "Los pedidos creados en el checkout aparecerán acá con su estado de pago y reserva." },
  payments: { label: "Pagos para revisar", description: "Verificá las transferencias informadas antes del cambio a Mercado Pago.", empty: "No hay avisos de pago en esta página", help: "Para acreditar un ingreso sin aviso, buscá el pedido en Todos los pedidos." },
  monitor: { label: "Reservas", description: "Revisá vencimientos y ejecuciones del control de reservas.", empty: "", help: "" },
  envios: { label: "Costos de envío", description: "Definí cuánto cuesta el envío con cada transporte según el destino. Cada cambio se guarda al tocar el botón.", empty: "", help: "" },
};
type Inbox = keyof typeof inboxes;
export default async function CheckoutAdministrationPage({ searchParams }: { searchParams?: Promise<{ page?: string; view?: string; order?: string }> }) {
  await requireAdminSession();
  const params = searchParams ? await searchParams : {};
  const view: Inbox = Object.hasOwn(inboxes, params.view ?? "") ? params.view as Inbox : "entregas";
  const rawPage = Number(params.page ?? 0);
  const page = Number.isSafeInteger(rawPage) && rawPage >= 0 && rawPage <= 10000 ? rawPage : 0;
  const single = view === "orders" && params.order ? params.order : null;
  let orders: AdminCheckoutRow[] = [];
  let quotations: Awaited<ReturnType<typeof listShippingQuotationRequests>> = [];
  let reviews: MercadoPagoReview[] = [];
  let shippingRates: CheckoutShippingRatesAdmin | null = null;
  let readError = false, readMessage = "Actualizá para reintentar. No se muestran resultados parciales.";
  const [health, openReviews, counts] = await Promise.all([getCheckoutExpirationHealth().catch(() => null), countOpenMercadoPagoReviews().catch(() => null), countCheckoutInboxes().catch(() => null)]);
  try {
    if (single) { const order = await getCheckoutOrder(single); orders = order ? [order] : []; }
    else if (view === "orders" || view === "payments") orders = await listManualCheckoutOrders(page, view === "payments");
    if (view === "entregas") orders = await listCheckoutOrdersToDeliver();
    if (view === "quotes") quotations = await listShippingQuotationRequests();
    if (view === "mercadopago") reviews = await listMercadoPagoReviews();
    if (view === "envios") shippingRates = await getCheckoutShippingRatesAdmin();
  } catch (error) { readError = true; if (error instanceof ShippingRatesError || (view === "entregas" && error instanceof Error && error.message.startsWith("Hay más de"))) readMessage = error.message; }
  const visibleOrders = view === "payments" ? orders.filter(order => order.report?.status === "pending") : orders;
  const count = view === "quotes" ? quotations.length : view === "mercadopago" ? reviews.length : visibleOrders.length;
  const attention = !health || health.heartbeatOverdue || health.backlogOverdue || ["partial", "failed"].includes(health.lastRunStatus ?? "");
  const tabCount: Partial<Record<Inbox, number>> = counts ? { entregas: counts.deliver, quotes: counts.quotes, payments: counts.reports } : {};
  // An unknown count keeps the transfer tab visible: nothing pending is hidden by a failed read.
  const tabs = (Object.entries(inboxes) as [Inbox, (typeof inboxes)[Inbox]][]).filter(([key]) => key !== "payments" || view === "payments" || counts?.reports !== 0);
  const inbox = inboxes[view];
  const now = new Date().toISOString();
  const emptyTitle = single ? "No encontramos ese pedido web" : inbox.empty;
  return <main className={styles.page}><AdminNav/><section className={styles.shell}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>Tienda online</p><h1 className={styles.title}>Pedidos web</h1><p className={styles.muted}>Entregá lo pagado, resolvé envíos y seguí cada pedido.</p></div><CheckoutRefreshButton/></header>
    <nav aria-label="Bandejas de pedidos web" className={styles.tabs}>{tabs.map(([key,value])=><Link key={key} href={`/admin/checkout?view=${key}`} aria-current={view===key?"page":undefined} className={styles.tab}>{value.label}<LinkPending/>{tabCount[key]?<span className={styles.count}>{tabCount[key]}</span>:null}</Link>)}</nav>
    {view!=="mercadopago"&&openReviews!==0?<p role="alert" className={styles.notice} data-tone="warning">{openReviews===null?"No se pudieron consultar los pagos de Mercado Pago a revisar.":`${openReviews} ${openReviews===1?"pago de Mercado Pago requiere":"pagos de Mercado Pago requieren"} devolución o revisión.`} <Link href="/admin/checkout?view=mercadopago" className="font-semibold underline">Revisar pagos</Link></p>:null}
    {view!=="monitor"&&attention?<p role="alert" className={styles.notice} data-tone="warning">{health?"El control de reservas requiere revisión.":"No se pudo consultar el control de reservas."} <Link href="/admin/checkout?view=monitor" className="font-semibold underline">Revisar reservas</Link></p>:null}
    <div className={styles.sectionHead}><div><h2>{single ? "Pedido buscado" : inbox.label}</h2><p className={styles.muted}>{single ? "Resultado del buscador del panel." : inbox.description}</p></div>{view!=="monitor"&&view!=="envios"&&!readError&&!single?<p className={styles.muted}>{count} en esta {view==="quotes"?"consulta":view==="entregas"?"bandeja":"página"}</p>:null}</div>
    {view==="mercadopago"&&!readError?<MercadoPagoRecheckForm/>:null}
    {view==="monitor"?<ReservationMonitor health={health}/>:readError?<div role="alert" className={styles.panel}><h2 className="text-xl font-semibold">No pudimos cargar esta bandeja</h2><p className={styles.muted}>{readMessage}</p></div>:view==="envios"&&shippingRates?<ShippingRatesEditor {...shippingRates}/>:count===0?<div className={styles.empty}><div className={styles.emptyMark} aria-hidden="true">✓</div><h2>{emptyTitle}</h2><p className={styles.muted}>{inbox.help}</p>{view!=="orders"||single?<Link href="/admin/checkout?view=orders" className={styles.secondary}>Ver todos los pedidos</Link>:<CheckoutRefreshButton/>}</div>:<div className={styles.list}>{view==="quotes"?quotations.map(quote=><CheckoutQuotationCard key={quote.id} quote={quote}/>):view==="mercadopago"?reviews.map(review=><MercadoPagoReviewCard key={review.provider_payment_id} review={review}/>):visibleOrders.map(order=><CheckoutOrderCard key={order.order_id} order={order} now={view==="entregas"?now:undefined}/>)}</div>}
    {(view==="orders"||view==="payments")&&!readError&&!single?<nav aria-label="Paginación de pedidos web" className={styles.pagination}><p className={styles.muted}>Página {page+1} · hasta 100 registros</p><div className={styles.actions}>{page>0?<Link className={styles.secondary} href={`/admin/checkout?view=${view}&page=${page-1}`} prefetch={false}>Anterior</Link>:null}{orders.length===100?<Link className={styles.secondary} href={`/admin/checkout?view=${view}&page=${page+1}`} prefetch={false}>Siguiente</Link>:null}</div></nav>:null}
  </section></main>;
}
