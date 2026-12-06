"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";

import {
  updateProductStock,
  type InventoryAdjustmentActionState,
} from "@/app/admin/productos/actions";

const INITIAL_STATE: InventoryAdjustmentActionState = {
  status: "idle",
  message: "",
};

const REASON_SUGGESTIONS = [
  "Conteo físico",
  "Producto dañado",
  "Error de carga",
  "Diferencia de inventario",
  "Otro",
];

function AdjustStockButton({ pending }: { pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className="h-11 w-full rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "Ajustando..." : "Guardar ajuste"}
    </button>
  );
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

  useEffect(() => {
    if (state.status === "success" || state.status === "no_change") {
      formRef.current?.reset();
    }
  }, [state.movementId, state.newStock, state.status]);

  return (
    <div className="grid min-w-0 gap-3">
      <form ref={formRef} action={formAction} className="grid min-w-0 gap-3">
        <input type="hidden" name="productId" value={productId} />
        <input type="hidden" name="slug" value={productSlug} />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2 text-sm font-semibold">
            Stock actual
            <p className="flex h-11 items-center rounded-xl border border-sf-border/80 bg-sf-olive-soft/30 px-3 text-base">{displayedStock}</p>
          </div>
          <label className="grid gap-2 text-sm font-semibold">
            Nuevo stock
            <input
              key={displayedStock}
              name="newStock"
              type="number"
              min="0"
              step="1"
              required
              defaultValue={displayedStock}
              aria-label={`Nuevo stock de ${productName}`}
              className="h-11 w-full min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-semibold outline-none transition focus:border-sf-olive"
            />
          </label>
        </div>

        <label className="grid gap-2 text-sm font-semibold">
          Motivo del ajuste
          <input
            name="reason"
            list={`inventory-reasons-${productId}`}
            required
            minLength={2}
            placeholder="Ej: Conteo físico"
            className="h-11 w-full min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal outline-none transition focus:border-sf-olive"
          />
          <datalist id={`inventory-reasons-${productId}`}>
            {REASON_SUGGESTIONS.map((reason) => (
              <option key={reason} value={reason} />
            ))}
          </datalist>
        </label>

        <AdjustStockButton pending={isPending} />
      </form>

      {state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-xl px-3 py-2 text-sm font-semibold ${
            state.status === "error" ? "bg-sf-danger-soft text-sf-danger" : "bg-sf-success-soft text-sf-success"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      <Link
        href={`/admin/inventario?product=${productId}`}
        className="text-center text-sm font-semibold text-sf-olive underline-offset-4 hover:underline"
      >
        Ver movimientos
      </Link>
    </div>
  );
}
