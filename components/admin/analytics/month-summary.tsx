import type { ReactNode } from "react";
import { AdminIcon } from "@/components/admin/admin-icons";
import { adminWholeMoneyFromCents as money } from "@/lib/admin/money";
import { changeText, marginShare, monthLabel, sameDaysText } from "@/lib/admin/report-view";
import type { CommercialAnalytics } from "@/lib/commercial-reporting/analytics";

const count = (n: number, one: string, many: string) => `${n.toLocaleString("es-AR")} ${n === 1 ? one : many}`;

/** «¿Cómo me fue?» first (owner request 22/12/2026): sales, profit and the previous month in one deep card, like the
 * week card of Comportamiento. Profit = sold merchandise minus its cost at sale; no fees or expenses. */
export function MonthSummary({ data, today }: { data: CommercialAnalytics; today: string }) {
  const { report: r, counts, margin, comparison: c, unpaidOrders } = data;
  const name = monthLabel(r.month, "name");
  const open = c.throughDay !== null, future = r.month > today.slice(0, 7);
  const status = open ? `Mes en curso · hasta el ${today.slice(8, 10)}/${today.slice(5, 7)}` : future ? "Mes futuro" : "Mes cerrado";
  const previous = c.previousMonth ? monthLabel(c.previousMonth, "name") : null;
  const sameDays = sameDaysText(c.throughDay, c.previousMonth);
  const salesChange = previous ? changeText(c.sales, previous) : null;
  const purchasesChange = previous ? changeText(c.purchases, previous) : null;
  const share = marginShare(margin);
  const highlight = (text: string) => <b className="font-semibold text-sf-highlight tabular-nums">{text}</b>;
  const rows: [string, ReactNode, string?][] = [
    ...(previous && c.sales.previousCents !== null ? [[`Ventas de ${previous}${sameDays}`, money(c.sales.previousCents)] as [string, ReactNode]] : []),
    ["Compras del mes", money(r.totals.purchasesCents), purchasesChange ? `${purchasesChange.text}${sameDays}` : undefined],
    ...(share ? [["Ganancia sobre lo vendido", share] as [string, ReactNode]] : []),
    ...(unpaidOrders.count ? [["Pedidos sin pagar", `${count(unpaidOrders.count, "pedido", "pedidos")} · ${money(unpaidOrders.amountCents)}`, "No cuentan como venta hasta que se paguen."] as [string, ReactNode, string]] : []),
  ];
  return <section className="mt-6 grid gap-8 rounded-2xl bg-sf-deep p-6 text-sf-on-deep sm:p-8 lg:grid-cols-[1.5fr_1fr] lg:items-end" aria-label="Cómo te fue">
    <div className="min-w-0">
      <p className="text-sm font-semibold text-sf-on-deep-muted">{status}</p>
      <p className="mt-3 max-w-[24ch] text-2xl leading-snug font-medium tracking-tight text-pretty sm:text-3xl">
        {counts.confirmed
          ? <>Vendiste {highlight(money(r.totals.confirmedSalesCents))} en {count(counts.confirmed, "venta", "ventas")}{margin.grossMarginCents === null ? "" : <> y ganaste {highlight(money(margin.grossMarginCents))}</>}.</>
          : future || open ? `Todavía no hay ventas pagadas en ${name}.` : `No hubo ventas pagadas en ${name}.`}
      </p>
      {salesChange ? <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-sf-on-deep/10 px-3 py-1.5 text-sm font-semibold">
        {salesChange.tone === "same" ? null : <AdminIcon name="chevron" className={`size-4 ${salesChange.tone === "up" ? "rotate-180 text-sf-highlight" : "text-sf-on-deep-muted"}`} />}
        {salesChange.text}{sameDays}</p> : null}
      {margin.coveragePercent !== null && margin.coveragePercent < 99.95 ? <p className="mt-3 text-sm text-sf-on-deep-muted">{`La ganancia cuenta sólo lo vendido con costo cargado (${Math.floor(margin.coveragePercent)} %).`}</p> : null}
    </div>
    <dl className="grid gap-3 text-sm">{rows.map(([label, value, detail]) => <div key={label} className="flex items-baseline justify-between gap-3 border-b border-sf-on-deep/15 pb-2">
      <dt className="min-w-0 text-sf-on-deep-muted">{label}{detail ? <span className="block text-xs">{detail}</span> : null}</dt>
      <dd className="shrink-0 text-right text-lg font-semibold tabular-nums">{value}</dd>
    </div>)}</dl>
  </section>;
}
