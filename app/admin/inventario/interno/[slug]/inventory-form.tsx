"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { saveCompletedSale, saveInternalInventory } from "./actions";

const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";

export function InternalInventoryForm({ slug, request, href }: { slug: string; request?: string; href: string }) {
  const [quantity, setQuantity] = useState("1");
  const [date, setDate] = useState("");
  const [total, setTotal] = useState("");
  const [stock, setStock] = useState("");
  const action = request ? saveCompletedSale : saveInternalInventory;
  const [result, submit, pending] = useActionState(action.bind(null, slug), {});

  if (result.orderId) {
    return <div className="grid gap-3">
      <p role="status" className="rounded-2xl bg-sf-success-soft px-4 py-3 font-medium text-sf-success">Venta registrada. El stock conserva su saldo.</p>
      <Link href={`/admin/ventas/${result.orderId}`} className={adminUi.link}>Ver venta registrada</Link>
      <button type="button" onClick={() => window.location.assign(href)} className={adminUi.link + " justify-self-start"}>Registrar otra venta realizada</button>
    </div>;
  }

  return <form action={submit} className="grid gap-3.5">
    {request ? <>
      <input type="hidden" name="request" value={request} />
      <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_6rem_minmax(0,1fr)]">
        <label className={label}>Fecha de la venta<input className={adminUi.field} name="date" type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
        <label className={label}>Cantidad<input className={adminUi.field + " tabular-nums"} name="quantity" type="number" min="1" step="1" required value={quantity} onChange={event => setQuantity(event.target.value)} /></label>
        <label className={label}>Importe total en pesos<input className={adminUi.field + " tabular-nums"} name="total" inputMode="decimal" required value={total} onChange={event => setTotal(event.target.value)} /></label>
      </div>
    </> : <label className={label + " max-w-48"}>Unidades contadas<input className={adminUi.field + " tabular-nums"} name="stock" type="number" min="0" step="1" required value={stock} onChange={event => setStock(event.target.value)} /></label>}
    {result.error ? <p role="alert" className="rounded-2xl bg-sf-danger-soft px-4 py-3 font-medium text-sf-danger">{result.error}</p> : null}
    <button type="submit" disabled={pending} aria-disabled={pending} className={adminUi.primary + " w-full sm:w-auto sm:justify-self-start"}>
      {pending ? "Guardando…" : request ? "Guardar venta realizada" : "Guardar stock inicial"}
    </button>
  </form>;
}
