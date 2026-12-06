"use client";

import { useActionState } from "react";

import {
  addCustomerOrderPaymentAction,
  deliverCustomerOrderAction,
  transitionCustomerOrderAction,
  type CustomerOrderActionState,
} from "@/app/admin/pedidos/actions";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { moneyInputText } from "@/lib/money-input";
import {
  CUSTOMER_ORDER_STATUS_LABELS,
  CUSTOMER_ORDER_TRANSITIONS,
  type CustomerOrderStatus,
} from "@/lib/orders/workflow";

const initialState: CustomerOrderActionState = { status: "idle", message: "" };

function Feedback({ state }: { state: CustomerOrderActionState }) {
  if (state.status === "idle") return null;
  return <p role={state.status === "error" ? "alert" : "status"} className={`text-sm font-semibold ${state.status === "error" ? "text-sf-brown" : "text-sf-olive"}`}>{state.message}</p>;
}

export function CustomerOrderPaymentForm({ orderId, remainingAmount, paymentSequence }: { orderId: string; remainingAmount: number; paymentSequence: number }) {
  const [state, action] = useActionState(addCustomerOrderPaymentAction, initialState);
  return (
    <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="paymentKey" value={String(paymentSequence)} />
      <label className="grid gap-2 text-sm font-semibold">Medio<select name="paymentMethod" className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-surface px-4"><option value="cash">Efectivo</option><option value="transfer">Transferencia</option><option value="card">Tarjeta</option><option value="other">Otro</option></select></label>
      <label className="grid gap-2 text-sm font-semibold">Importe<input name="paymentAmount" inputMode="decimal" required defaultValue={moneyInputText(remainingAmount)} className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-surface px-4" /></label>
      <label className="grid gap-2 text-sm font-semibold sm:col-span-2">Nota opcional<input name="paymentNotes" className="h-12 rounded-2xl border border-sf-brown/20 bg-sf-surface px-4" /></label>
      <div className="flex items-center justify-between gap-3 sm:col-span-2"><Feedback state={state} /><PendingSubmitButton pendingLabel="Registrando..." className="rounded-full bg-sf-olive px-6 py-3 text-sm font-semibold text-sf-on-deep">Registrar pago</PendingSubmitButton></div>
    </form>
  );
}

export function CustomerOrderStatusActions({ orderId, status, paymentStatus }: { orderId: string; status: CustomerOrderStatus; paymentStatus: string }) {
  const [transitionState, transitionAction] = useActionState(transitionCustomerOrderAction, initialState);
  const [deliveryState, deliveryAction] = useActionState(deliverCustomerOrderAction, initialState);
  const transitions = CUSTOMER_ORDER_TRANSITIONS[status].filter((next) => next !== "delivered");
  const canDeliver = status === "ready";

  return (
    <div className="grid gap-4">
      {transitions.length ? <form action={transitionAction} className="flex flex-wrap gap-3"><input type="hidden" name="orderId" value={orderId} />{transitions.map((next) => <PendingSubmitButton key={next} name="nextStatus" value={next} pendingLabel="Actualizando..." confirmMessage={next === "cancelled" ? "¿Cancelar este encargo?" : undefined} className={`rounded-full px-5 py-3 text-sm font-semibold ${next === "cancelled" ? "border border-sf-brown/30 text-sf-brown" : "bg-sf-olive text-sf-on-deep"}`}>{next === "cancelled" ? "Cancelar pedido" : `Pasar a ${CUSTOMER_ORDER_STATUS_LABELS[next]}`}</PendingSubmitButton>)}</form> : null}
      {status === "ready" ? <p className="text-sm text-sf-brown">Cancelar un pedido listo no revierte pagos automáticamente.</p> : null}
      <Feedback state={transitionState} />
      {canDeliver ? <form action={deliveryAction} className="grid gap-2"><input type="hidden" name="orderId" value={orderId} /><PendingSubmitButton disabled={paymentStatus !== "paid"} pendingLabel="Entregando..." className="w-fit rounded-full bg-sf-olive px-6 py-3 text-sm font-semibold text-sf-on-deep disabled:cursor-not-allowed disabled:opacity-45">Entregar pedido</PendingSubmitButton>{paymentStatus !== "paid" ? <p className="text-sm text-sf-brown">Para entregar, el pago debe estar completo.</p> : null}<Feedback state={deliveryState} /></form> : null}
    </div>
  );
}
