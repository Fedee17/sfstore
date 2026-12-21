"use client";

import Link from "next/link";
import { useState } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { Facts, rowClass, rowItem, RowFigure } from "@/components/admin/orders/list-parts";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { count, dayText, SupplierTag } from "@/components/admin/suppliers/supplier-parts";
import { adminMoney } from "@/lib/admin/money";
import { normalizeSupplierName } from "@/lib/purchases/supplier";
import type { LastPricePaid, SupplierPurchaseSummary } from "@/lib/suppliers/summary";
import type { SupplierPurchaseWithLines } from "@/services/suppliers";

const STATUS = { draft: ["Borrador", "warning"], cancelled: ["Cancelada", "off"] } as const;
const sectionHead = "mt-9 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1";
const line = "flex items-baseline justify-between gap-4 border-b border-sf-border/70 py-2.5";

function StatusTag({ status }: { status: SupplierPurchaseWithLines["status"] }) {
  if (status === "confirmed") return null;
  const [text, tone] = STATUS[status];
  return <SupplierTag tone={tone}>{text}</SupplierTag>;
}

/** «Qué le compré» and «Último precio que le pagué»: every purchase, one per row, and what each product cost the last time. */
export function SupplierPurchases({ supplierName, purchases, summary, lastPrices }: { supplierName: string; purchases: SupplierPurchaseWithLines[]; summary: SupplierPurchaseSummary; lastPrices: LastPricePaid[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const current = purchases.find(purchase => purchase.id === open) ?? null;
  const wanted = normalizeSupplierName(search);
  const prices = lastPrices.filter(row => normalizeSupplierName(row.name).includes(wanted));

  return <>
    <section aria-labelledby="proveedor-compras">
      <div className={sectionHead}>
        <h2 id="proveedor-compras" className={adminUi.subtitle}>Qué le compré</h2>
        {purchases.length ? <p className="text-sf-muted tabular-nums">{adminMoney(summary.totalPurchased)} en {count(summary.confirmedPurchaseCount, "compra confirmada", "compras confirmadas")}, {count(summary.totalUnits, "unidad", "unidades")}</p> : null}
      </div>
      {purchases.length ? <ul className={adminUi.list + " mt-3"}>{purchases.map(purchase => {
        const names = purchase.purchase_items.map(item => item.product_name_snapshot);
        const products = names.slice(0, 2).join(", ") + (names.length > 2 ? ` y ${names.length - 2} más` : "");
        const renamed = purchase.supplier_name_snapshot !== supplierName ? `registrada como ${purchase.supplier_name_snapshot}` : "";
        return <li key={purchase.id} className={rowItem}><button type="button" aria-haspopup="dialog" onClick={() => setOpen(purchase.id)} className={rowClass}>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{dayText(purchase.purchase_date)}<StatusTag status={purchase.status} /></span>
            <span className="block text-sm text-sf-muted wrap-anywhere">{[products, renamed].filter(Boolean).join(" · ")}</span>
          </span>
          <RowFigure amount={adminMoney(purchase.total_cost)} detail={count(purchase.total_units, "unidad", "unidades")} />
        </button></li>;
      })}</ul> : <p className={adminUi.empty + " mt-4"}>Este proveedor todavía no tiene compras.</p>}
    </section>

    {lastPrices.length ? <section aria-labelledby="proveedor-precios">
      <div className={sectionHead}>
        <h2 id="proveedor-precios" className={adminUi.subtitle}>Último precio que le pagué</h2>
        <p className="text-sm text-sf-muted">por unidad, sin envío</p>
      </div>
      {lastPrices.length > 5 ? <input type="search" value={search} maxLength={100} aria-label="Buscar un producto que le compré" placeholder="Buscar producto" onChange={event => setSearch(event.target.value)} className={adminUi.field + " mt-3"} /> : null}
      {prices.length ? <ul className={adminUi.list + " mt-3"}>{prices.map(row => <li key={row.productId} className={rowItem + " " + rowClass}>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold wrap-anywhere">{row.name}</span>
          <span className="block text-sm text-sf-muted">{dayText(row.date)} · {count(row.units, "unidad", "unidades")} en total{row.previousCost === null ? "" : ` · antes ${adminMoney(row.previousCost)}`}</span>
        </span>
        <RowFigure amount={adminMoney(row.unitCost)} />
      </li>)}</ul> : <p className="py-4 text-sf-muted">No le compraste ese producto.</p>}
    </section> : null}

    <SidePanel id="proveedor-compra" open={Boolean(current)} onClose={() => setOpen(null)} title={current ? `Compra del ${dayText(current.purchase_date)}` : "Compra"}
      subtitle={current ? [current.status === "confirmed" ? "" : STATUS[current.status][0], supplierName, current.supplier_name_snapshot !== supplierName ? `registrada como ${current.supplier_name_snapshot}` : ""].filter(Boolean).join(" · ") : undefined}>
      {current ? <>
        <h3 className="font-semibold">Productos</h3>
        <ul>{current.purchase_items.map(item => <li key={item.id} className={line}><span className="min-w-0 wrap-anywhere">{item.quantity} × {item.product_name_snapshot}</span><span className="shrink-0 tabular-nums">{adminMoney(item.supplier_line_total)}</span></li>)}</ul>
        <div className="mt-4"><Facts rows={[
          ["Subtotal", adminMoney(current.supplier_subtotal)],
          ["Envío", adminMoney(current.shipping_cost)],
          ["Total", <strong key="total">{adminMoney(current.total_cost)}</strong>],
          ["Unidades", current.total_units],
        ]} /></div>
        <Link href={`/admin/compras/${current.id}`} className={adminUi.secondary + " mt-6"}>Abrir la compra</Link>
      </> : null}
    </SidePanel>
  </>;
}
