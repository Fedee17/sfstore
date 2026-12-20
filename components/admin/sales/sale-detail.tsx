import Link from "next/link";
import type { ReactNode } from "react";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { displayCents, displayMoney, paymentLabels } from "@/components/admin/commercial-history-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { Facts, RowFigure, rowItem, type Fact } from "@/components/admin/orders/list-parts";
import { safeHistoryReturnPath } from "@/lib/admin/history-navigation";
import { adminMoney } from "@/lib/admin/money";
import { owedCents } from "@/lib/admin/sales-workspace";
import { methodLabels } from "@/lib/admin/payment-methods";
import type { SaleFact } from "@/lib/commercial-reporting/contracts";
import { getStoreSaleDisplayName } from "@/lib/store-sales";

type Line = { id: string; name: string; quantity: number; unitPrice: number; subtotal: number };
type Payment = { id: string; method: string; status: string; amount: number; detail?: string | null };
const plainRow = "flex min-w-0 items-center gap-4 px-3.5 py-3 sm:px-4";
const longDate = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", dateStyle: "long" });
const moment = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
export const saleDay = (day: string) => longDate.format(new Date(day + "T12:00:00Z"));
export const saleMoment = (value: string) => moment.format(new Date(value));
export const costHint = (costs: readonly (number | null)[], quantities: readonly number[]) => {
  const missing = costs.filter(cost => cost === null).length;
  return missing ? `falta en ${missing === 1 ? "1 producto" : missing + " productos"}` : adminMoney(costs.reduce<number>((sum, cost, index) => sum + cost! * quantities[index], 0));
};

/** One sale, in the order it is asked: what, who and when, the money, the products and the payments. The rest stays folded in `children`. */
export function SaleScreen({ returnTo, title, tag, meta, note, money, alert, lines, linesNote, total, payments, noPayments, children }: {
  returnTo: string; title: string; tag?: string | null; meta: ReactNode; note?: string | null; money: ReactNode; alert?: ReactNode;
  lines: readonly Line[]; linesNote?: string | null; total: number; payments: readonly Payment[]; noPayments: string; children: ReactNode;
}) {
  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen + " max-w-[760px]"}>
    <Link href={returnTo} className="-ml-1 inline-flex min-h-11 items-center gap-1 font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90" />Volver a ventas</Link>
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1"><h1 className={adminUi.title + " min-w-0 wrap-anywhere"}>{title}</h1>{tag ? <span className={adminUi.tag + " bg-sf-warning-soft text-sf-warning"}>{tag}</span> : null}</div>
    <p className="mt-1 text-sf-muted">{meta}</p>
    {note ? <p className="mt-2 wrap-anywhere whitespace-pre-line">{note}</p> : null}
    {money}
    {alert}
    <h2 className={adminUi.subtitle + " mt-9"}>Productos</h2>
    <ul className={adminUi.list + " mt-2.5"}>
      {lines.map(line => <li key={line.id} className={rowItem + " " + plainRow}><span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{line.name}</span><span className="block text-[.9375rem] text-sf-muted tabular-nums">{line.quantity} × {adminMoney(line.unitPrice)}</span></span><RowFigure amount={adminMoney(line.subtotal)} /></li>)}
      {lines.length > 1 ? <li className={plainRow + " font-bold"}><span className="flex-1">Total</span><span className="tabular-nums">{adminMoney(total)}</span></li> : null}
    </ul>
    {linesNote ? <p className="mt-2 text-[.9375rem] text-sf-muted">{linesNote}</p> : null}
    <h2 className={adminUi.subtitle + " mt-8"}>Pagos</h2>
    {payments.length ? <ul className={adminUi.list + " mt-2.5"}>{payments.map(payment => {
      const detail = [payment.status === "approved" ? null : paymentLabels[payment.status] ?? payment.status, payment.detail].filter(Boolean).join(", ");
      return <li key={payment.id} className={rowItem + " " + plainRow}><span className="min-w-0 flex-1"><span className="block font-semibold">{methodLabels[payment.method] ?? payment.method}</span>{detail ? <span className="block text-[.9375rem] text-sf-muted">{detail}</span> : null}</span><RowFigure amount={adminMoney(payment.amount)} /></li>;
    })}</ul> : <p className="mt-1.5 text-sf-muted">{noPayments}</p>}
    <div className="mt-9">{children}</div>
  </section></main>;
}

/** The money of a sale with nothing left to do: the amount and how it ended. */
export function SaleAmount({ amount, children }: { amount: string; children: ReactNode }) {
  return <div className="mt-6"><p className="text-[2.5rem] leading-none font-bold tracking-[-.04em] tabular-nums lg:text-5xl">{amount}</p><p className="mt-2.5 text-sf-muted">{children}</p></div>;
}

/** A sale brought from the Excel. Read only: it never offers to collect, and the amounts are the original ones. */
export function HistoricalSale({ sale, customer, returnTo }: { sale: SaleFact; customer?: string | null; returnTo?: string }) {
  const { provenance } = sale, owed = owedCents(sale);
  const costs = sale.lines.map(line => line.unit_cost_snapshot === null ? null : Number(line.unit_cost_snapshot));
  const rows: Fact[] = [
    ["Número", sale.original.order_number ?? "Sin número"], ["Fecha de la venta", saleDay(sale.occurredOn)],
    provenance ? ["Origen", `Excel, hoja ${provenance.source_sheet}, fila ${provenance.source_row}`] : null,
  ];
  return <SaleScreen returnTo={returnTo ? safeHistoryReturnPath(returnTo, "sales") : "/admin/ventas?origin=historical&period=all"}
    title={getStoreSaleDisplayName(sale.original.order_number ?? "Venta del Excel", sale.lines)} tag={sale.excluded ? "Prueba, no suma" : null}
    meta={<>{customer ? customer + ", " : ""}{saleDay(sale.occurredOn)}, traída del Excel{sale.dateQuality === "imputed" ? <strong className="font-semibold text-sf-warning">, fecha estimada</strong> : sale.dateQuality === "unknown" ? ", fecha sin confirmar" : ""}</>}
    money={<SaleAmount amount={displayCents(sale.totalCents)}>{sale.original.payment_status === "refunded" ? "Reintegrada al cliente" : !owed ? "Cobrada" : sale.approvedCents ? `${displayCents(sale.approvedCents)} cobrados y ${displayCents(owed)} sin cobrar, según el Excel` : "Sin cobro anotado"}. Sólo para consultar: no cambia pagos ni stock.</SaleAmount>}
    lines={sale.lines.map(line => ({ id: line.id, name: line.product_name, quantity: line.quantity, unitPrice: Number(line.unit_price), subtotal: Number(line.subtotal) }))}
    total={sale.totalCents / 100}
    payments={sale.payments.map(payment => ({ id: payment.id, method: payment.store_payment_method ?? payment.method, status: payment.status, amount: Number(payment.amount), detail: payment.paid_at ? "Acreditado el " + saleMoment(payment.paid_at) : "Sin fecha de acreditación" }))}
    noPayments="Sin pagos anotados: no se cuenta como cobrada.">
    <More title="Precio de lista y descuento" hint="sin datos"><p className="text-sf-muted">El Excel no trae el precio de lista ni el descuento.</p></More>
    <More title="Costo al vender" hint={costHint(costs, sale.lines.map(line => line.quantity))}><Facts rows={sale.lines.map((line, index) => [line.product_name, costs[index] === null ? "Sin costo registrado" : displayMoney(line.unit_cost_snapshot) + " c/u", line.category_name ?? "Categoría no registrada"])} /></More>
    <More title="Número y fecha" hint={sale.original.order_number ?? ""} className="border-b"><Facts rows={rows} /></More>
  </SaleScreen>;
}
