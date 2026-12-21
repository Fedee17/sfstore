"use client";

import Link from "next/link";
import { useState } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { Facts, RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { SidePanel } from "@/components/admin/orders/side-panel";

export type MovementRow = {
  id: string; day: string; time: string; when: string; type: string; product: string; reference: string; reason: string;
  delta: string; balance: string; quantity: number; supplier: string | null; order: string | null;
  purchaseHref: string | null; saleHref: string | null; stockHref: string | null;
};
const PANEL = "movimiento";

/** Movements by day: what moved, how much, and the balance it left. The detail opens beside the list. */
export function MovementList({ days }: { days: { title: string; rows: MovementRow[] }[] }) {
  const [selected, setSelected] = useState<MovementRow | null>(null);
  const open = (row: MovementRow) => { setSelected(row); (document.getElementById(PANEL) as HTMLDialogElement | null)?.showModal(); };
  return <>
    {days.map(day => <section key={day.title} aria-label={day.title} className="mt-6 first:mt-2">
      <h2 className="mb-2 text-[.9375rem] font-semibold text-sf-muted">{day.title}</h2>
      <ul className={adminUi.list}>{day.rows.map(row => <li key={row.id} className={rowItem}>
        <button type="button" aria-haspopup="dialog" onClick={() => open(row)} className={rowClass}>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold wrap-anywhere">{row.product}</span>
            <span className="block text-[.9375rem] wrap-anywhere text-sf-muted">{row.time} · {row.type} · {row.reference}</span>
          </span>
          <RowFigure amount={row.delta} detail={row.balance} />
        </button>
      </li>)}</ul>
    </section>)}
    <SidePanel id={PANEL} title={selected?.product ?? "Movimiento"} subtitle={selected?.when}>
      {selected ? <>
        <Facts rows={[
          ["Tipo", selected.type],
          ["Cantidad", selected.delta],
          ["Saldo", selected.balance],
          ["Motivo", selected.reason],
          selected.supplier ? ["Proveedor", selected.supplier] : null,
          selected.order ? ["Pedido", selected.order] : null,
        ]} />
        <p className="mt-5 flex flex-wrap gap-x-6">
          {selected.purchaseHref ? <Link href={selected.purchaseHref} className={adminUi.link}>Ver la compra</Link> : null}
          {selected.saleHref ? <Link href={selected.saleHref} className={adminUi.link}>Ver la venta</Link> : null}
          {selected.stockHref ? <Link href={selected.stockHref} className={adminUi.link}>Ver stock del producto</Link> : null}
        </p>
      </> : null}
    </SidePanel>
  </>;
}
