"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveCompletedSale, saveInternalInventory } from "./actions";

const inputStyle = "h-11 w-full min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal";

export function InternalInventoryForm({ slug, request, href }: { slug: string; request?: string; href: string }) {
  const [quantity, setQuantity] = useState("1");
  const [date, setDate] = useState("");
  const [total, setTotal] = useState("");
  const [stock, setStock] = useState("");
  const action = request ? saveCompletedSale : saveInternalInventory;
  const [result, submit, pending] = useActionState(action.bind(null, slug), {});

  if (result.orderId) {
    return <div className="grid gap-3">
      <p role="status" className="rounded-xl bg-sf-success-soft px-3 py-2 text-sm font-semibold text-sf-success">Venta registrada. El stock conserva su saldo.</p>
      <Link href={`/admin/ventas/${result.orderId}`} className="font-semibold text-sf-olive underline">Ver venta registrada</Link>
      <button type="button" onClick={() => window.location.assign(href)} className="text-left font-semibold text-sf-olive underline">Registrar otra venta realizada</button>
    </div>;
  }

  return <form action={submit} className="grid gap-3">
    {request ? <>
      <input type="hidden" name="request" value={request} />
      <label className="grid gap-2 text-sm font-semibold">Fecha de la venta<input className={inputStyle} name="date" type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
      <label className="grid gap-2 text-sm font-semibold">Cantidad<input className={inputStyle} name="quantity" type="number" min="1" step="1" required value={quantity} onChange={event => setQuantity(event.target.value)} /></label>
      <label className="grid gap-2 text-sm font-semibold">Importe total en pesos<input className={inputStyle} name="total" inputMode="decimal" required value={total} onChange={event => setTotal(event.target.value)} /></label>
    </> : <label className="grid gap-2 text-sm font-semibold">Unidades contadas<input className={inputStyle} name="stock" type="number" min="0" step="1" required value={stock} onChange={event => setStock(event.target.value)} /></label>}
    {result.error ? <p role="alert" className="rounded-xl bg-sf-danger-soft px-3 py-2 text-sm font-semibold text-sf-danger">{result.error}</p> : null}
    <button type="submit" disabled={pending} className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong disabled:opacity-60">
      {pending ? "Guardando…" : request ? "Guardar venta realizada" : "Guardar stock inicial"}
    </button>
  </form>;
}
