"use client";

import { useActionState } from "react";

import {
  addStoreSalePaymentAction,
  type StoreSaleActionState,
} from "@/app/admin/ventas/actions";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { moneyInputText } from "@/lib/money-input";

const initialState: StoreSaleActionState = { status: "idle", message: "" };

export function StoreSalePaymentForm({
  orderId,
  remainingAmount,
  paymentSequence,
}: {
  orderId: string;
  remainingAmount: number;
  paymentSequence: number;
}) {
  const [state, action] = useActionState(addStoreSalePaymentAction, initialState);

  return (
    <form action={action} className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="paymentKey" value={String(paymentSequence)} />
      <label className="grid gap-2 text-sm font-semibold">
        Medio
        <select name="paymentMethod" className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-surface px-4 outline-none focus:border-sf-olive">
          <option value="cash">Efectivo</option>
          <option value="transfer">Transferencia</option>
          <option value="card">Tarjeta</option>
          <option value="other">Otro</option>
        </select>
      </label>
      <label className="grid gap-2 text-sm font-semibold">
        Importe
        <input name="paymentAmount" inputMode="decimal" required defaultValue={moneyInputText(remainingAmount)} className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-surface px-4 outline-none focus:border-sf-olive" />
      </label>
      <PendingSubmitButton pendingLabel="Registrando..." className="h-12 rounded-2xl bg-sf-olive px-5 text-sm font-semibold text-sf-on-deep transition hover:bg-sf-olive-strong disabled:cursor-not-allowed disabled:opacity-60">
        Agregar pago
      </PendingSubmitButton>
      {state.status !== "idle" ? (
        <p role={state.status === "error" ? "alert" : "status"} className={`text-sm font-semibold sm:col-span-3 ${state.status === "error" ? "text-sf-brown" : "text-sf-olive"}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
