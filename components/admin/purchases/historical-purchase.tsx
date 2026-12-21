import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { adminUi } from "@/components/admin/admin-ui";
import { displayCents, displayDate, displayMoney } from "@/components/admin/commercial-history-ui";
import { RowFigure, rowItem } from "@/components/admin/orders/list-parts";
import { PurchaseTags } from "@/components/admin/purchases/purchase-parts";
import type { PurchaseFact } from "@/lib/commercial-reporting/contracts";

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

/** A purchase brought from the Excel: what it says, where it came from, and nothing to change. */
export function HistoricalPurchase({ purchase, returnTo }: { purchase: PurchaseFact; returnTo: string }) {
  const units = purchase.original.total_units ?? purchase.lines.reduce((sum, line) => sum + line.quantity, 0);
  const source = purchase.provenance ? ` · Excel: ${purchase.provenance.source_sheet}, fila ${purchase.provenance.source_row}` : " · Traída del Excel";
  const shipping = Number(purchase.original.shipping_cost);
  return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav /><section className={adminUi.screen}>
    <Link href={returnTo} className="-ml-1 inline-flex min-h-11 items-center gap-1 font-semibold text-sf-muted hover:text-sf-heading"><AdminIcon name="chevron" className="size-4 rotate-90" />Volver a compras</Link>
    <h1 className={adminUi.title + " mt-2 wrap-anywhere"}>{purchase.original.supplier_name_snapshot?.trim() || "Proveedor sin nombre"}</h1>
    <PurchaseTags purchase={purchase} />
    <p className="mt-1.5 text-sf-muted">{displayDate(purchase.occurredOn)} · {count(units, "unidad", "unidades")}{source}</p>
    <p className="mt-6 text-[2.5rem] leading-none font-bold tracking-[-.04em] tabular-nums">{displayCents(purchase.totalCents)}</p>
    <p className="mt-1.5 text-sf-muted">Proveedor {displayMoney(purchase.original.supplier_subtotal)}{Number.isFinite(shipping) && shipping > 0 ? ` + envío ${displayMoney(purchase.original.shipping_cost)}` : ""}</p>
    <p className="mt-3 text-[.9375rem] text-sf-muted">Sólo lectura: no cambia el stock ni los costos.</p>
    <section aria-labelledby="productos" className="mt-8">
      <h2 id="productos" className={adminUi.subtitle}>Productos</h2>
      <ul className={adminUi.list + " mt-3"}>{purchase.lines.map(line => <li key={line.id} className={rowItem + " flex min-h-14 items-center gap-3 px-3.5 py-3 sm:gap-4 sm:px-4"}>
        <span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{line.product_name_snapshot}</span><span className="block text-[.9375rem] text-sf-muted">{count(line.quantity, "unidad", "unidades")} a {displayMoney(line.unit_purchase_cost)}</span></span>
        <RowFigure amount={displayMoney(line.effective_unit_cost)} detail="cada uno, con envío" />
      </li>)}</ul>
    </section>
  </section></main>;
}
