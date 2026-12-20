import Link from "next/link";
import type { ReactNode } from "react";
import { requireAdminSession } from "@/lib/admin-session";
import { listManualCheckoutOrders, listCheckoutOrdersToDeliver, getCheckoutOrder, countCheckoutInboxes, listShippingQuotationRequests, getCheckoutExpirationHealth, listMercadoPagoReviews, listRecentCheckoutRefunds, listUnpaidCheckoutOrders } from "@/services/checkout-manual-admin";
import { adminUi } from "@/components/admin/admin-ui";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { AllOrders } from "@/components/admin/checkout/all-orders";
import { CheckoutAnnouncements } from "@/components/admin/checkout/announcements";
import { CheckoutElsewhere, CheckoutInbox, MercadoPagoRecheckPanel, ReadFailure } from "@/components/admin/checkout/inbox";
import { CheckoutOrderCard, CheckoutOrderPanel, checkoutOrderSubtitle } from "@/components/admin/checkout/order-card";
import { CheckoutQuotationPanel } from "@/components/admin/checkout/quotation-card";
import { MercadoPagoReviewPanel } from "@/components/admin/checkout/mercadopago-review-card";
import { ReservationMonitor } from "@/components/admin/checkout/reservation-monitor";
import { CheckoutRefreshButton } from "@/components/admin/checkout/refresh-button";
import { ShippingRatesEditor } from "@/components/admin/checkout/shipping-rates-editor";
import { buildCheckoutInbox, checkoutBuyerName, mercadoPagoReviewOpen, REFUND_NOTICE_DAYS } from "@/lib/admin/checkout-inbox";
import { getCheckoutShippingRatesAdmin, ShippingRatesError } from "@/services/checkout-shipping-rates-admin";

// Owner approval 19/12/2026: one inbox that says what each order needs. The other views keep their address because
// Inicio, the admin search and the sales history link to them.
const views = {
  entregas: { label: "Pedidos" },
  orders: { label: "Todos los pedidos" },
  payments: { label: "Todos los pedidos" },
  quotes: { label: "Todos los pedidos" },
  mercadopago: { label: "Todos los pedidos" },
  monitor: { label: "Reservas sin pagar" },
  envios: { label: "Costos de envío" },
};
type View = keyof typeof views;
const noPartial = "No pudimos cargar esta bandeja. No se muestran resultados parciales.";

export default async function CheckoutAdministrationPage({ searchParams }: { searchParams?: Promise<{ page?: string; view?: string; order?: string }> }) {
  await requireAdminSession();
  const params = searchParams ? await searchParams : {};
  const view: View = Object.hasOwn(views, params.view ?? "") ? params.view as View : "entregas";
  const rawPage = Number(params.page ?? 0);
  const page = Number.isSafeInteger(rawPage) && rawPage >= 0 && rawPage <= 10000 ? rawPage : 0;
  const single = view === "orders" && params.order ? params.order : null;
  const now = new Date().toISOString();
  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    {view === "entregas" ? null : <p className="-mt-2 mb-1"><Link href="/admin/checkout" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90" />Volver a pedidos</Link></p>}
    <header className="flex flex-wrap items-center justify-between gap-x-4"><h1 className={adminUi.title}>{single ? "Pedido buscado" : views[view].label}</h1><CheckoutRefreshButton /></header>
    <CheckoutAnnouncements>{single ? await singleOrder(single) : view === "entregas" ? await inbox(now) : view === "monitor" ? await reservations(now) : view === "envios" ? await shippingRates() : await allOrders(view, page, now)}</CheckoutAnnouncements>
  </section></main>;
}

/** Every reading is on its own: one that fails is named, and the rest of the work stays on screen. */
async function inbox(now: string): Promise<ReactNode> {
  const since = new Date(Date.parse(now) - REFUND_NOTICE_DAYS * 86_400_000).toISOString();
  const failures: string[] = [];
  const read = <T,>(reading: Promise<T>, what: string) => reading.catch((error: unknown) => {
    failures.push(error instanceof Error && error.message.startsWith("Hay más de") ? error.message : `No se pudieron leer ${what}. Puede faltar algo en esta lista.`);
    return null;
  });
  const [health, deliver, reports, quotes, reviews, refunds, counts] = await Promise.all([
    getCheckoutExpirationHealth().catch(() => null),
    read(listCheckoutOrdersToDeliver(), "los pedidos por entregar"),
    read(listManualCheckoutOrders(0, true), "los avisos de transferencia"),
    read(listShippingQuotationRequests(), "los pedidos de cotización"),
    read(listMercadoPagoReviews(), "los pagos de Mercado Pago a revisar"),
    read(listRecentCheckoutRefunds(since), "los reembolsos recientes"),
    read(countCheckoutInboxes(), "los totales de pedidos"),
  ]);
  if (!health) failures.unshift("No se pudo consultar el control de reservas.");
  const orders = [...new Map([...reports ?? [], ...refunds ?? [], ...deliver ?? []].map(order => [order.order_id, order])).values()];
  const requested = (quotes ?? []).filter(quote => quote.status === "requested"), open = (reviews ?? []).filter(mercadoPagoReviewOpen);
  if (quotes && counts && counts.quotes > requested.length) failures.push(`Hay ${counts.quotes} envíos por cotizar y sólo se muestran ${requested.length}. Respondé estos y actualizá.`);
  const groups = buildCheckoutInbox({ orders, quotes: requested, reviews: open, health, now });
  return <>
    {failures.map(message => <ReadFailure key={message} message={message} />)}
    <CheckoutInbox groups={groups} complete={!failures.length} />
    {reports?.length === 100 ? <p className="mt-3"><Link href="/admin/checkout?view=payments" className={adminUi.link}>Hay más transferencias para verificar</Link></p> : null}
    <CheckoutElsewhere due={health?.due ?? 0} healthKnown={Boolean(health)} />
    <MercadoPagoRecheckPanel />
    {orders.map(order => <CheckoutOrderPanel key={order.order_id} order={order} now={now} />)}
    {requested.map(quote => <CheckoutQuotationPanel key={quote.id} quote={quote} now={now} />)}
    {open.map(review => <MercadoPagoReviewPanel key={review.provider_payment_id} review={review} />)}
  </>;
}

async function singleOrder(id: string): Promise<ReactNode> {
  const order = await getCheckoutOrder(id).catch(() => undefined);
  if (order === undefined) return <ReadFailure message={noPartial} />;
  if (!order) return <div className={adminUi.empty + " mt-6"}><p className="font-semibold text-sf-heading">No encontramos ese pedido web</p><Link href="/admin/checkout?view=orders" className={adminUi.link}>Ver todos los pedidos</Link></div>;
  return <div className="mt-5 max-w-[560px]"><h2 className="text-2xl font-semibold tracking-tight wrap-anywhere">{checkoutBuyerName(order)}</h2><p className="mt-1 mb-5 text-sf-muted">{checkoutOrderSubtitle(order)}</p><CheckoutOrderCard order={order} /></div>;
}

async function allOrders(view: "orders" | "payments" | "quotes" | "mercadopago", page: number, now: string): Promise<ReactNode> {
  const read = await Promise.all([
    view === "orders" || view === "payments" ? listManualCheckoutOrders(page, view === "payments") : [],
    view === "quotes" ? listShippingQuotationRequests() : [],
    view === "mercadopago" ? listMercadoPagoReviews() : [],
  ]).catch(() => null);
  if (!read) return <ReadFailure message={noPartial} />;
  const [orders, quotes, reviews] = read;
  return <AllOrders key={`${view}-${page}`} view={view} orders={orders} quotes={quotes} reviews={reviews} page={page} now={now} />;
}

async function reservations(now: string): Promise<ReactNode> {
  const [health, orders] = await Promise.all([getCheckoutExpirationHealth().catch(() => null), listUnpaidCheckoutOrders().catch(() => null)]);
  return <ReservationMonitor health={health} orders={orders} now={now} />;
}

async function shippingRates(): Promise<ReactNode> {
  const rates = await getCheckoutShippingRatesAdmin().catch((error: unknown) => error instanceof ShippingRatesError ? error.message : noPartial);
  return typeof rates === "string" ? <ReadFailure message={rates} /> : <ShippingRatesEditor {...rates} />;
}
