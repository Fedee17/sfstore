"use client";
import { useActionState } from "react";
import { registerComponentRecipe } from "@/app/admin/productos/componentes/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";

type Product = { id: string; name: string; sku: string | null; stock: number };
const SUCCESS = "Composición registrada";
const field = "grid min-w-0 gap-1.5 text-sm font-semibold";

/** «Sumar otro cabezal»: the pieces in the order the owner thinks of them; the cables start on the ones in use today. */
export function ComponentRecipeForm({ products, defaults }: { products: Product[]; defaults: { cc?: string; lightning?: string } }) {
  const [state, action] = useActionState(registerComponentRecipe, { message: "" });
  const select = (key: string, label: string, defaultValue = "") => <label className={field} key={key}>{label}
    <select className={adminUi.field} required name={key} defaultValue={defaultValue}><option value="" disabled>Elegí un producto</option>
      {products.map(p => <option key={p.id} value={p.id}>{p.name} · {p.sku ?? "sin código"} · hay {p.stock}</option>)}</select></label>;
  const ok = state.message.startsWith(SUCCESS);
  return <form action={action} className="grid gap-4">
    {select("head", "Cabezal")}
    {select("cc", "Cable USB-C a USB-C", defaults.cc)}
    {select("lightning", "Cable USB-C a Lightning", defaults.lightning)}
    <label className={field}>Nombre<input name="name" maxLength={160} required placeholder="Cargador Apple 20W" className={adminUi.field}/></label>
    <fieldset className="grid gap-4 border-t border-sf-border pt-4">
      <legend className="pb-1 font-semibold">Dejan de venderse sueltos</legend>
      {select("source", "Cargador completo del proveedor")}
      {select("presentation", "Ficha del combo, sin stock")}
      {select("legacy", "Cable viejo sin tipo, sin stock")}
    </fieldset>
    <p className="text-sm text-sf-muted">Después no se pueden cambiar las piezas. No convierte compras ni stock.</p>
    <PendingSubmitButton pendingLabel="Creando…" className={adminUi.primary + " justify-self-start"}>Crear los 2 combos</PendingSubmitButton>
    <p role="status" aria-live="polite" className={state.message ? (ok ? "rounded-2xl bg-sf-success-soft px-4 py-3 font-medium text-sf-success" : "rounded-2xl bg-sf-danger-soft px-4 py-3 font-medium text-sf-danger") : "sr-only"}>{state.message}</p>
  </form>;
}
