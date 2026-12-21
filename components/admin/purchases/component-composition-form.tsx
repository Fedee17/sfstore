"use client";
import { useActionState, useEffect, useRef, useState, startTransition } from "react";
import { saveComponentComposition } from "@/app/admin/compras/component-actions";
import { adminUi } from "@/components/admin/admin-ui";

const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";

/**
 * Which cables came with the complete chargers. One field fills the other (they always add up to the chargers),
 * and it saves itself a moment after typing: there is no button to forget.
 */
export function ComponentCompositionForm({ purchaseId, recipeId, quantity, cc, lightning }: { purchaseId: string; recipeId: string; quantity: number; cc?: number; lightning?: number }) {
  const [state, action, pending] = useActionState(saveComponentComposition, { message: "", success: false });
  const [values, setValues] = useState({ cc: cc ?? null, lightning: lightning ?? null } as { cc: number | null; lightning: number | null });
  const [touched, setTouched] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function write(field: "cc" | "lightning", raw: string) {
    const value = raw === "" ? null : Math.trunc(Number(raw));
    const other = value === null || !Number.isFinite(value) || value < 0 || value > quantity ? null : quantity - value;
    const next = field === "cc" ? { cc: value, lightning: other } : { cc: other, lightning: value };
    setValues(next);
    setTouched(true);
    clearTimeout(timer.current);
    if (next.cc === null || next.lightning === null) return;
    timer.current = setTimeout(() => {
      const form = new FormData();
      form.set("purchaseId", purchaseId); form.set("recipeId", recipeId);
      form.set("cc", String(next.cc)); form.set("lightning", String(next.lightning));
      startTransition(() => action(form));
    }, 600);
  }
  const invalid = touched && (values.cc === null || values.lightning === null);
  const status = pending ? "Guardando…" : invalid ? `Tienen que sumar ${quantity}, entre 0 y ${quantity} cada uno.` : state.message ? (state.success ? `Guardado. Suman ${quantity}.` : state.message) : null;

  return <section aria-labelledby="cables" className="mt-8">
    <h2 id="cables" className={adminUi.subtitle}>¿Qué cables vinieron con los {quantity} cargadores?</h2>
    <div className="mt-3 grid max-w-md grid-cols-2 items-end gap-3">
      <label className={label}>USB-C a USB-C<input type="number" inputMode="numeric" min={0} max={quantity} step={1} value={values.cc ?? ""} aria-invalid={invalid} onChange={event => write("cc", event.target.value)} className={adminUi.field} /></label>
      <label className={label}>USB-C a Lightning<input type="number" inputMode="numeric" min={0} max={quantity} step={1} value={values.lightning ?? ""} aria-invalid={invalid} onChange={event => write("lightning", event.target.value)} className={adminUi.field} /></label>
    </div>
    <p aria-live="polite" className={"mt-2 min-h-6 text-[.9375rem] " + (invalid || (state.message && !state.success && !pending) ? "font-semibold text-sf-danger" : "text-sf-muted")}>{status}</p>
  </section>;
}
