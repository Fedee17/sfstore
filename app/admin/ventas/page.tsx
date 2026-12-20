import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { displayCents, listOptions, type HistoryParams } from "@/components/admin/commercial-history-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { LinkPending } from "@/components/admin/link-pending";
import { RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { SalesDashboard } from "@/components/admin/sales/sales-dashboard";
import { SalesFinder, SalesMonth } from "@/components/admin/sales/sales-finder";
import { requireAdminSession } from "@/lib/admin-session";
import { historyDetailHref, historyListHref, historyReadError, saleDetailPath } from "@/lib/admin/history-navigation";
import { owedCents } from "@/lib/admin/sales-workspace";
import { methodLabels } from "@/lib/admin/payment-methods";
import type { SaleFact } from "@/lib/commercial-reporting/contracts";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { getStoreSaleDisplayName } from "@/lib/store-sales";
import { getSalesWorkspace } from "@/services/commercial-history";

const DEBTS_SHOWN = 4;
const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;
const asDate = (day: string) => new Date(day + "T12:00:00Z");
const monthName = (month: string, currentYear: string) => new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "long" }).format(asDate(month + "-01")) + (month.startsWith(currentYear) ? "" : " " + month.slice(0, 4));
const saleName = (sale: SaleFact) => getStoreSaleDisplayName(sale.original.order_number ?? sale.id, sale.lines);

function dayTitle(day: string, today: string) {
  const text = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) }).format(asDate(day));
  return day === today ? "Hoy, " + text : text[0].toUpperCase() + text.slice(1);
}

/** Who and how, in the order it is asked: client, where it was sold if not over the counter, how it was paid, and a date in doubt. */
function saleContext(sale: SaleFact, customer: string | undefined) {
  const methods = [...new Set(sale.payments.filter(payment => payment.status === "approved").map(payment => methodLabels[payment.store_payment_method ?? payment.method] ?? payment.method))];
  return [
    customer ?? "Sin cliente",
    sale.original.historical_import ? "Excel" : sale.original.channel === "web" ? "Web" : sale.original.channel === "order" ? "Encargo" : null,
    methods.join(" y ") || null,
    sale.dateQuality === "imputed" ? "fecha estimada" : sale.dateQuality === "unknown" ? "fecha sin confirmar" : null,
  ].filter(Boolean).join(", ");
}

function SaleRow({ sale, customer, href }: { sale: SaleFact; customer: string | undefined; href: string }) {
  const owed = owedCents(sale);
  return <li data-record-id={sale.id} className={rowItem}><Link href={href} className={rowClass}>
    <span className="min-w-0 flex-1">
      <span className="block font-semibold wrap-anywhere">{saleName(sale)}</span>
      <span className="block text-[.9375rem] wrap-anywhere text-sf-muted">{saleContext(sale, customer)}</span>
    </span>
    <LinkPending />
    <RowFigure amount={displayCents(sale.totalCents)} tone={owed ? "warning" : undefined}
      detail={sale.original.status === "cancelled" ? "Cancelada" : sale.original.payment_status === "refunded" ? "Reintegrada" : owed ? owed < sale.totalCents ? "Falta " + displayCents(owed) : "Falta cobrar" : undefined} />
  </Link></li>;
}

export default async function AdminSalesPage({ searchParams }: HistoryParams) {
  await requireAdminSession();
  const options = listOptions("sales", searchParams ? await searchParams : {});
  const today = commercialDate(new Date().toISOString()), year = today.slice(0, 4);
  const month = options.month || today.slice(0, 7);
  let result;
  try { result = await getSalesWorkspace({ ...options, month }, month); }
  catch (error) {
    return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
      <h1 className={adminUi.title}>Ventas</h1>
      <p role="alert" className={adminUi.note + " mt-5"}>{historyReadError(error)}</p>
      <Link href="/admin/ventas" className={adminUi.secondary + " mt-4"}>Ver las ventas de este mes</Link>
    </section></main>;
  }
  const { analytics, customers, debts, sales } = result;
  const days = [...new Set(sales.map(sale => sale.occurredOn))];
  const href = (sale: SaleFact) => historyDetailHref(saleDetailPath(sale), result.options);
  const narrowed = Boolean(result.options.search || result.options.pending || result.options.channel !== "all" || result.options.origin !== "all" || result.options.date || result.options.from || result.options.to || result.options.allDates);
  const dated = Boolean(result.options.date || result.options.from || result.options.to);
  const pendingHref = (patch: object) => historyListHref({ kind: "sales", month, pending: true, ...patch }, 1);
  const confirmed = analytics.counts.confirmed;

  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h1 className={adminUi.title + " mr-auto"}>Ventas</h1>
      <SalesMonth key={month} options={result.options} month={month} />
      <details className="relative">
        <summary className={adminUi.secondary + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>Más</summary>
        <ul className={adminUi.list + " absolute right-0 z-10 mt-2 w-72"}>
          {[["/admin/analytics?month=" + month, "Informe del mes"], ["/admin/inventario?view=health#stock-risk-title", "Qué hay que reponer"], ["/admin/inventario?view=health#stock-idle-title", "Productos sin venderse hace 60 días"]].map(([to, text]) => <li key={to} className={rowItem}><Link href={to} className={rowClass + " min-h-12 text-[.9375rem] font-semibold"}>{text}</Link></li>)}
        </ul>
      </details>
    </header>

    <div className="mt-7 grid grid-cols-1 gap-x-12 gap-y-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section aria-labelledby="sold-title">
        <h2 id="sold-title" className="font-semibold text-sf-muted">Vendido en {monthName(month, year)}{month === today.slice(0, 7) ? ", hasta hoy" : ""}</h2>
        <p className="mt-1 text-[2.5rem] leading-none font-bold tracking-[-.04em] tabular-nums lg:text-5xl">{displayCents(analytics.report.totals.confirmedSalesCents)}</p>
        <p className="mt-2.5 text-sf-muted">{confirmed ? count(confirmed, "venta cobrada", "ventas cobradas") + ", sin sumar las que faltan cobrar" : "Todavía no hay ventas cobradas en este mes"}</p>
      </section>
      <section aria-labelledby="owed-title">
        <h2 id="owed-title" className="font-semibold text-sf-muted">Te deben</h2>
        <p className={"mt-1 text-[2.5rem] leading-none font-bold tracking-[-.04em] tabular-nums lg:text-5xl " + (debts.totalCents ? "text-sf-warning" : "")}>{debts.totalCents ? displayCents(debts.totalCents) : "Nada"}</p>
        {debts.sales.length ? <ul className="mt-3">{debts.sales.slice(0, DEBTS_SHOWN).map(sale => <li key={sale.id} className={rowItem}><Link href={href(sale)} className={rowClass + " min-h-12 rounded-lg px-1!"}>
          <span className="min-w-0 flex-1 truncate">{customers.get(sale.id) ? <><span className="font-semibold">{customers.get(sale.id)}</span><span className="text-sf-muted">, {saleName(sale)}</span></> : <span className="font-semibold">{saleName(sale)}</span>}</span>
          <LinkPending />
          <span className="shrink-0 text-sm text-sf-muted tabular-nums">{sale.occurredOn.slice(8, 10)}/{sale.occurredOn.slice(5, 7)}</span>
          <span className="shrink-0 font-semibold tabular-nums">{displayCents(owedCents(sale))}</span>
        </Link></li>)}</ul> : null}
        {debts.sales.length > DEBTS_SHOWN ? <Link href={pendingHref({ origin: "current" })} scroll={false} className={adminUi.link}>Ver los {debts.sales.length}</Link> : null}
        {debts.web || debts.excel ? <p className="mt-2 text-[.9375rem] text-sf-muted">Además, {debts.web ? <Link href={pendingHref({ channel: "web" })} scroll={false} className="underline underline-offset-4">{count(debts.web, "pedido web sin pagar", "pedidos web sin pagar")}</Link> : null}{debts.web && debts.excel ? " y " : ""}{debts.excel ? <Link href={pendingHref({ origin: "historical" })} scroll={false} className="underline underline-offset-4">{count(debts.excel, "venta del Excel sin cobro anotado", "ventas del Excel sin cobro anotado")}</Link> : null}.</p> : null}
      </section>
    </div>

    <SalesFinder options={result.options} month={month} everyDate={result.everyDate}>
      {result.customersRead ? null : <p role="alert" className={adminUi.note + " mt-4"}>No se pudieron leer los nombres de los clientes. El resto de la lista está completo.</p>}
      {narrowed && result.total ? <p aria-live="polite" className="mt-4 text-sf-muted">{count(result.total, "venta", "ventas")} por {displayCents(result.filteredCents)}{result.filteredPendingCents ? `, faltan cobrar ${displayCents(result.filteredPendingCents)}` : ""}{result.everyDate ? ", en todas las fechas" : dated ? "" : `, en ${monthName(month, year)}`}</p> : null}
      {days.map(day => <section key={day} aria-labelledby={"dia-" + day} className="mt-6">
        <div className="flex items-baseline justify-between gap-3 px-1"><h2 id={"dia-" + day} className="font-semibold">{dayTitle(day, today)}</h2>{result.dayCents.get(day) ? <span className="shrink-0 text-[.9375rem] text-sf-muted tabular-nums">{displayCents(result.dayCents.get(day)!)} cobrados</span> : null}</div>
        <ul className={adminUi.list + " mt-2"}>{sales.filter(sale => sale.occurredOn === day).map(sale => <SaleRow key={sale.id} sale={sale} customer={customers.get(sale.id)} href={href(sale)} />)}</ul>
      </section>)}
      {result.total ? null : <div className={adminUi.empty + " mt-6"}><p className="font-semibold text-sf-heading">{narrowed ? "No hay ventas con esta búsqueda" : `No hay ventas en ${monthName(month, year)}`}</p></div>}
      {sales.length < result.total ? <div className="mt-5 flex flex-wrap items-center justify-center gap-4"><span className="text-sf-muted tabular-nums">{sales.length} de {result.total} ventas</span><Link href={historyListHref(result.options, result.page + 1)} replace scroll={false} className={adminUi.secondary}>Ver más<LinkPending /></Link></div> : null}
    </SalesFinder>

    <More title="Cómo vienen las ventas" hint="seis meses y lo más vendido" className="mt-10"><SalesDashboard analytics={analytics} /></More>
  </section></main>;
}
