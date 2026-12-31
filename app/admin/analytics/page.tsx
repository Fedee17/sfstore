import Link from "next/link";
import type { ReactNode } from "react";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { MonthSummary } from "@/components/admin/analytics/month-summary";
import { SalesBreakdownChart, type BreakdownView } from "@/components/admin/analytics/sales-breakdown-chart";
import { TrendChart } from "@/components/admin/analytics/trend-chart";
import { Facts } from "@/components/admin/orders/list-parts";
import { requireAdminSession } from "@/lib/admin-session";
import { adminWholeMoneyFromCents as money } from "@/lib/admin/money";
import { methodLabels } from "@/lib/admin/payment-methods";
import { bestMonthTitle, marginShare, monthLabel, topSellerTitle, wholePercent } from "@/lib/admin/report-view";
import { shiftCommercialMonth, type CommercialAnalytics } from "@/lib/commercial-reporting/analytics";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { getCommercialAnalytics } from "@/services/commercial-history";

// One vocabulary on the whole screen. Owner decision 27/11/2026: a sale is a sale only once it is paid; an unpaid
// order is a «pedido sin pagar», never a sale. Owner request 22/12/2026: «¿cómo me fue?» first, then the rest from
// most to least useful; «ganancia» is the gross margin (sold merchandise minus its cost), in whole pesos.
const channelNames: Record<string, string> = { physical: "Local", online: "Web", other: "Otros canales" };
const panel = "min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5";
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const validMonth = (month: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month >= "1900-01";
const step = adminUi.secondary + " w-11 shrink-0 px-0";

type Search = Promise<{ month?: string | string[] }>;
export default async function AdminAnalyticsPage({ searchParams }: { searchParams: Search }) {
  await requireAdminSession();
  const query = await searchParams;
  const requested = query.month;
  const today = commercialDate(new Date().toISOString());
  const month = requested === undefined ? today.slice(0, 7) : typeof requested === "string" ? requested : "";
  let analytics: CommercialAnalytics | null = null;
  let error: string | null = null;
  try { analytics = await getCommercialAnalytics(month); }
  catch (cause) {
    error = cause instanceof Error && cause.message === "COMMERCIAL_INVALID_MONTH"
      ? "Elegí un mes válido a partir de enero de 1900."
      : "No se pudo completar la lectura comercial. No se muestran totales parciales. Reintentá la consulta.";
  }
  const valid = validMonth(month);
  const previous = valid && month > "1900-01" ? shiftCommercialMonth(month, -1) : null;
  const next = valid && month < today.slice(0, 7) ? shiftCommercialMonth(month, 1) : null;
  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={adminUi.title}>Resumen del mes</h1>
        <form action="/admin/analytics" method="get" className="flex items-center gap-2">
          {previous ? <Link href={`?month=${previous}`} aria-label="Mes anterior" className={step}><AdminIcon name="chevron" className="size-4 rotate-90" /></Link> : null}
          <label htmlFor="commercial-month" className="sr-only">Mes</label>
          <input id="commercial-month" name="month" type="month" min="1900-01" required defaultValue={valid ? month : ""} className={adminUi.field + " w-40"} />
          <button type="submit" className={adminUi.secondary}>Ver</button>
          {next ? <Link href={`?month=${next}`} aria-label="Mes siguiente" className={step}><AdminIcon name="chevron" className="size-4 -rotate-90" /></Link> : null}
        </form>
      </header>
      {error && <div role="alert" className="mt-8 rounded-2xl border border-sf-danger/30 bg-sf-danger-soft p-5 text-sf-danger">{error}</div>}
      {analytics && <Dashboard data={analytics} today={today} />}
    </section>
  </main>;
}

function Dashboard({ data: a, today }: { data: CommercialAnalytics; today: string }) {
  const { report: r, counts, margin } = a;
  const t = r.totals;
  const name = monthLabel(r.month, "name");
  const families = a.families.filter(row => row.key.startsWith("family:"));
  const paidByMethod = a.paymentMethods.reduce((n, row) => n + row.amountCents, 0);
  const notes = [
    margin.unreconciledSales ? `${plural(margin.unreconciledSales, "venta tiene", "ventas tienen")} productos que no coinciden con el total cobrado; sus unidades cuentan, pero no su importe por producto.` : null,
    counts.refunded ? `${plural(counts.refunded, "venta devuelta no se cuenta", "ventas devueltas no se cuentan")}.` : null,
    counts.paymentMismatch ? `${plural(counts.paymentMismatch, "venta figura pagada, pero su cobro no coincide con el total: no se cuenta", "ventas figuran pagadas, pero su cobro no coincide con el total: no se cuentan")}.` : null,
    counts.unverifiedDates ? `${plural(counts.unverifiedDates, "operación no tiene", "operaciones no tienen")} una fecha comprobada.` : null,
    counts.imputedPurchases ? `${plural(counts.imputedPurchases, "compra importada tiene", "compras importadas tienen")} una fecha estimada (${money(t.imputedPurchasesCents)}).` : null,
    t.unknownDatePurchasesCents ? `Compras sin fecha comprobada: ${money(t.unknownDatePurchasesCents)}.` : null,
    r.exclusions.sales || r.exclusions.purchases ? `Se excluyeron ${plural(r.exclusions.sales, "venta", "ventas")} y ${plural(r.exclusions.purchases, "compra", "compras")} de prueba.` : null,
  ].filter((note): note is string => note !== null);
  const productRow = (row: CommercialAnalytics["products"][number]) => ({ key: row.key, name: row.name, count: row.quantity, revenueCents: row.revenueCents, unpricedCount: row.unpricedQuantity });
  const views: BreakdownView[] = [
    { id: "products", label: "Productos", countName: ["unidad", "unidades"], note: "Sin envío.", rows: a.products.map(productRow) },
    { id: "categories", label: "Categorías", countName: ["unidad", "unidades"], note: "Sin envío.", rows: a.categories.map(productRow) },
    ...(families.length ? [{ id: "families", label: "Familias", countName: ["unidad", "unidades"] as [string, string], note: "Sin envío. Solo productos con variantes.", rows: families.map(productRow) }] : []),
    { id: "channels", label: "Canales", countName: ["venta", "ventas"], note: `Con el envío cobrado.${counts.historical ? ` Incluye ${plural(counts.historical, "venta histórica importada", "ventas históricas importadas")} en el local.` : ""}`,
      rows: a.channels.filter(row => row.orders > 0).map(row => ({ key: row.channel, name: channelNames[row.channel] ?? row.channel, count: row.orders, revenueCents: row.amountCents, unpricedCount: 0 })) },
  ];
  const share = marginShare(margin);

  return <div data-testid="commercial-analytics">
    <MonthSummary data={a} today={today} />

    <Panel title={bestMonthTitle(a.trend, today.slice(0, 7)) ?? "Ventas de los últimos seis meses"}>
      <TrendChart selected={r.month} points={a.trend.map(row => ({ month: row.month, label: monthLabel(row.month, "short"), salesCents: row.confirmedSalesCents }))} />
      <details className="mt-3"><summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-sf-olive">Ver como tabla, con compras y ganancia</summary>
        <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><caption className="sr-only">Ventas, compras y ganancia de los últimos seis meses</caption>
          <thead><tr>{["Mes", "Ventas", "Compras", "Ganancia"].map((h, i) => <th key={h} scope="col" className={`border-b border-sf-border p-2.5 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>{a.trend.map(row => <tr key={row.month} className={row.month === r.month ? "bg-sf-canvas font-semibold" : "border-b border-sf-border/60"}>
            <th scope="row" className="p-2.5">{row.month === r.month ? monthLabel(row.month, "title") : <Link className="font-semibold text-sf-olive underline-offset-4 hover:underline" href={`?month=${row.month}`}>{monthLabel(row.month, "title")}</Link>}</th>
            <td className="p-2.5 text-right tabular-nums">{money(row.confirmedSalesCents)}</td><td className="p-2.5 text-right tabular-nums">{money(row.purchasesCents)}</td><td className="p-2.5 text-right tabular-nums">{row.grossMarginCents === null ? "Sin datos" : money(row.grossMarginCents)}</td>
          </tr>)}</tbody></table></div></details>
    </Panel>

    <Panel title={topSellerTitle(a.products, counts.confirmed) ?? `Qué se vendió en ${name}`}><SalesBreakdownChart views={views} /></Panel>

    <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
      <Panel title="Cómo te pagaron" flush>
        {a.paymentMethods.length ? <ul className="grid gap-3">{a.paymentMethods.map(row => <li key={row.method} className="grid gap-1.5">
          <span className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0">{methodLabels[row.method] ?? row.method}</span>
            <span className="shrink-0 tabular-nums"><b className="font-semibold">{money(row.amountCents)}</b><span className="ml-2 text-sf-muted">{wholePercent(row.amountCents, paidByMethod) ?? "—"}</span></span></span>
          <span aria-hidden="true" className="h-2 rounded-full bg-sf-canvas"><span className="block h-2 rounded-full bg-sf-olive" style={{ width: `${paidByMethod ? row.amountCents / paidByMethod * 100 : 0}%` }} /></span>
        </li>)}</ul> : <p className="text-sm text-sf-muted">No hay ventas pagadas en este mes.</p>}
        <p className="mt-4 text-xs text-sf-muted">Una venta pagada con dos medios aparece en los dos.</p>
      </Panel>
      <Panel title="De dónde sale la ganancia" flush>
        <Facts rows={[
          ["Vendido con costo cargado", money(margin.coveredRevenueCents), "Sin envío"],
          ["Lo que costó esa mercadería", money(margin.verifiedCostCents)],
          ["Ganancia", margin.grossMarginCents === null ? "Sin datos" : money(margin.grossMarginCents), share ? `${share} de lo vendido` : undefined],
          margin.unknownRevenueCents ? ["Vendido sin costo cargado", money(margin.unknownRevenueCents), "Queda fuera de la ganancia"] : null,
        ]} />
        <p className="mt-4 text-xs text-sf-muted">Usa el costo guardado al vender. No descuenta comisiones de cobro ni gastos.{margin.unknownCostLines ? ` ${plural(margin.unknownCostLines, "producto vendido no tiene", "productos vendidos no tienen")} costo cargado.` : ""}</p>
      </Panel>
    </div>

    <details className={`${panel} mt-6`}>
      <summary className="cursor-pointer font-semibold">{notes.length ? `Notas sobre los datos (${notes.length})` : "Notas sobre los datos"}</summary>
      <ul className="mt-3 grid list-disc gap-2 pl-5 text-sm text-sf-muted">
        {notes.map(note => <li key={note}>{note}</li>)}
        <li>Una venta cuenta cuando está pagada, con el envío cobrado.</li>
        <li>Las ventas de prueba conocidas no se cuentan.</li>
        <li>Si una lectura falla, no se muestran totales parciales.</li>
      </ul>
    </details>
  </div>;
}

function Panel({ title, flush, children }: { title: string; flush?: boolean; children: ReactNode }) {
  return <section className={`${panel} ${flush ? "" : "mt-6"}`}><h2 className="text-xl font-semibold tracking-tight text-balance">{title}</h2><div className="mt-4">{children}</div></section>;
}
