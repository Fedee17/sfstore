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
      className="h-11 w-full rounded-2xl bg-sf-olive px-4 text-xs font-semibold text-white transition hover:bg-sf-olive-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive disabled:cursor-not-allowed disabled:bg-[#D7D8D2] disabled:text-sf-ink"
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
          <div className="rounded-2xl border border-sf-brown/15 bg-sf-surface/70 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-sf-brown">
              Stock actual
            </p>
            <p className="mt-1 text-lg font-semibold">{displayedStock}</p>
          </div>
          <label className="grid gap-1 text-xs font-semibold text-sf-heading/70">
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
              className="h-11 w-full min-w-0 rounded-2xl border border-sf-brown/20 bg-sf-surface/80 px-4 text-sm font-semibold outline-none transition focus:border-sf-olive"
            />
          </label>
        </div>

        <label className="grid gap-1 text-xs font-semibold text-sf-heading/70">
          Motivo del ajuste
          <input
            name="reason"
            list={`inventory-reasons-${productId}`}
            required
            minLength={2}
            placeholder="Ej: Conteo físico"
            className="h-11 w-full min-w-0 rounded-2xl border border-sf-brown/20 bg-sf-surface/80 px-4 text-sm font-medium outline-none transition focus:border-sf-olive"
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
          className={`text-xs font-semibold ${
            state.status === "error" ? "text-red-700" : "text-sf-olive"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      <Link
        href={`/admin/inventario?product=${productId}`}
        className="text-center text-xs font-semibold text-sf-brown underline-offset-4 hover:underline"
      >
        Ver movimientos
      </Link>
    </div>
  );
}
