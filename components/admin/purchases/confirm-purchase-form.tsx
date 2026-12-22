"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { adminUi } from "@/components/admin/admin-ui";
import { Facts, dangerButton } from "@/components/admin/orders/list-parts";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { cancelPurchaseDraftAction, confirmPurchaseAction, type ConfirmPurchaseActionState } from "@/app/admin/compras/actions";

const idle: ConfirmPurchaseActionState = { status: "idle", message: "" };
const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

export type ConfirmSummary = {
  total: string; units: number; changedCosts: number; blocks: string[];
  up: string[]; down: string[]; first: string[]; same: string[]; pieces: boolean;
  prices: string[]; // Products whose cash and list prices move with the new cost.
};

function Submit({ children, pending: pendingText, className }: { children: string; pending: string; className: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className={className}>{pending ? pendingText : children}</button>;
}

/**
 * The bottom of a draft: what enters, the one olive button, and a panel that says what changes before confirming.
 * What the database would refuse is said here first, so the owner never confirms blind.
 */
export function ConfirmPurchaseBar({ purchaseId, summary }: { purchaseId: string; summary: ConfirmSummary }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(confirmPurchaseAction, idle);
  useEffect(() => {
    if (state.status === "success") router.replace(`/admin/compras/${purchaseId}?aviso=${state.already ? "ya-estaba" : "confirmada"}`, { scroll: false });
  }, [router, purchaseId, state]);
  const blocked = summary.blocks.length > 0;
  const errors = blocked ? summary.blocks : state.status === "error" ? [state.message] : [];
  const names = (list: string[]) => list.join(", ");

  return <>
    <div className="sticky bottom-0 z-10 -mx-4 mt-8 border-t border-sf-border bg-sf-canvas/95 px-4 py-3.5 backdrop-blur sm:mx-0 sm:px-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0"><span className="block font-semibold">Entran {count(summary.units, "unidad", "unidades")}</span>
          <span className="block text-[.9375rem] text-sf-muted">{summary.pieces ? "Los cargadores entran separados en cabezal y cable" : summary.changedCosts ? `Cambia el costo de ${count(summary.changedCosts, "producto", "productos")}${summary.prices.length ? ` y el precio de ${summary.prices.length}` : ""}` : summary.prices.length ? `Cambia el precio de ${count(summary.prices.length, "producto", "productos")}` : "No cambia ningún costo"}</span></p>
        <button type="button" disabled={blocked} onClick={() => setOpen(true)} className={adminUi.primary}>Confirmar compra</button>
      </div>
      {errors.map(text => <p key={text} role="alert" className="mt-2 font-semibold text-sf-danger">{text}</p>)}
    </div>
    <SidePanel id="confirmar-compra" title="¿Confirmar la compra?" open={open} onClose={() => setOpen(false)} footer={<>
      <button type="button" onClick={() => setOpen(false)} className={adminUi.secondary}>Volver</button>
      <form action={action}><input type="hidden" name="purchaseId" value={purchaseId} /><Submit pending="Confirmando…" className={adminUi.primary}>Confirmar y sumar stock</Submit></form>
    </>}>
      <Facts rows={[
        ["Total", summary.total],
        ["Entran al stock", count(summary.units, "unidad", "unidades")],
        summary.pieces ? ["Costos", "Se reparten entre cabezal y cable"] : null,
        summary.up.length ? ["Sube el costo", names(summary.up)] : null,
        summary.down.length ? ["Baja el costo", names(summary.down)] : null,
        summary.first.length ? ["Primer costo", names(summary.first)] : null,
        summary.same.length ? ["Mismo costo", names(summary.same)] : null,
        summary.pieces ? ["Precios de venta", "Los de cabezal y cable siguen su costo nuevo"]
          : summary.prices.length ? ["Cambia el precio", names(summary.prices)] : ["Precios de venta", "No cambian"],
      ]} />
      <p className="mt-4 text-sf-muted">Una vez confirmada no se puede editar.</p>
      {state.status === "error" ? <p role="alert" className="mt-3 font-semibold text-sf-danger">{state.message}</p> : null}
    </SidePanel>
  </>;
}

/** «Más» → «Cancelar borrador»: a panel that says what is cancelled; nothing in stock or costs moves. */
export function CancelPurchaseDraft({ purchaseId, supplier, total, units }: { purchaseId: string; supplier: string; total: string; units: number }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(cancelPurchaseDraftAction, idle);
  return <>
    <details className="relative">
      <summary className={adminUi.secondary + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>Más</summary>
      <div className={adminUi.list + " absolute right-0 z-10 mt-2 w-60 p-1.5"}>
        <button type="button" onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open"); setOpen(true); }} className="flex min-h-12 w-full items-center rounded-xl px-3.5 text-left font-semibold text-sf-danger hover:bg-sf-danger-soft/60 focus-visible:outline-2 focus-visible:outline-sf-olive">Cancelar borrador</button>
      </div>
    </details>
    <SidePanel id="cancelar-compra" title="¿Cancelar el borrador?" open={open} onClose={() => setOpen(false)} footer={<>
      <button type="button" onClick={() => setOpen(false)} className={adminUi.secondary}>Volver</button>
      <form action={action}><input type="hidden" name="purchaseId" value={purchaseId} /><Submit pending="Cancelando…" className={dangerButton}>Cancelar borrador</Submit></form>
    </>}>
      <Facts rows={[["Proveedor", supplier], ["Total", total], ["Unidades", String(units)]]} />
      <p className="mt-4 text-sf-muted">No entra nada al stock ni cambia ningún costo. La compra queda como cancelada.</p>
      {state.status === "error" ? <p role="alert" className="mt-3 font-semibold text-sf-danger">{state.message}</p> : null}
    </SidePanel>
  </>;
}
