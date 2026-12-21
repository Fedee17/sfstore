"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import { adminUi } from "@/components/admin/admin-ui";
import {
  updateProductStock,
  type InventoryAdjustmentActionState,
} from "@/app/admin/productos/actions";
import { STOCK_REASON_SUGGESTIONS as REASON_SUGGESTIONS } from "@/lib/admin/stock-reasons";

const INITIAL_STATE: InventoryAdjustmentActionState = {
  status: "idle",
  message: "",
};

function AdjustStockButton({ pending }: { pending: boolean }) {
  return (
    <button type="submit" disabled={pending} aria-disabled={pending} className={adminUi.primary + " w-full sm:w-auto sm:justify-self-start"}>
      {pending ? "Ajustando..." : "Guardar ajuste"}
    </button>
  );
}

/** «Pasa de 4 a 6: suma 2», before saving, so a wrong digit is seen in time. */
function changePreview(current: number, typed: string) {
  if (!/^\d+$/.test(typed.trim())) return "";
  const next = Number(typed), delta = next - current;
  return delta ? `Pasa de ${current} a ${next}: ${delta > 0 ? "suma" : "resta"} ${Math.abs(delta)}` : "";
}

export function InventoryAdjustmentForm({
  productId,
  productName,
  productSlug,
  currentStock,
}: {
  productId: string;
  productName: string;
  productSlug: string;
  currentStock: number;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState(
    updateProductStock,
    INITIAL_STATE,
  );
  const displayedStock = state.newStock ?? currentStock;
  const [typed, setTyped] = useState<{ base: number; value: string } | null>(null);
  const preview = typed && typed.base === displayedStock ? changePreview(displayedStock, typed.value) : "";

  useEffect(() => {
    if (state.status === "success" || state.status === "no_change") {
      formRef.current?.reset();
    }
  }, [state.movementId, state.newStock, state.status]);

  return (
    <form ref={formRef} action={formAction} className="grid min-w-0 gap-3.5">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="slug" value={productSlug} />

      <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-end gap-3">
        <label className="grid min-w-0 gap-1.5 text-[.9375rem] font-semibold">
          Nuevo stock
          <input
            key={displayedStock}
            name="newStock"
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            required
            defaultValue={displayedStock}
            onChange={(event) => setTyped({ base: displayedStock, value: event.target.value })}
            aria-label={`Nuevo stock de ${productName}`}
            className={adminUi.field + " tabular-nums"}
          />
        </label>
        <label className="grid min-w-0 gap-1.5 text-[.9375rem] font-semibold">
          Motivo
          <input
            name="reason"
            list={`inventory-reasons-${productId}`}
            required
            minLength={2}
            autoComplete="off"
            placeholder="Ej.: Conteo físico"
            className={adminUi.field}
          />
        </label>
        <datalist id={`inventory-reasons-${productId}`}>
          {REASON_SUGGESTIONS.map((reason) => (
            <option key={reason} value={reason} />
          ))}
        </datalist>
      </div>

      <p role="status" className="text-[.9375rem] text-sf-muted empty:hidden">{preview}</p>

      {state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-2xl px-4 py-3 font-medium ${
            state.status === "error" ? "bg-sf-danger-soft text-sf-danger" : "bg-sf-success-soft text-sf-success"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      <AdjustStockButton pending={isPending} />
    </form>
  );
}
