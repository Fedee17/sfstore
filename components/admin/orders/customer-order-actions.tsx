"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import {
  addCustomerOrderPaymentAction,
  deliverCustomerOrderAction,
  transitionCustomerOrderAction,
  type CustomerOrderActionState,
} from "@/app/admin/pedidos/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { dangerButton } from "@/components/admin/orders/list-parts";
import { PanelButton, SidePanel } from "@/components/admin/orders/side-panel";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { adminMoney } from "@/lib/admin/money";
import { moneyInputText, parseMoneyInputCents } from "@/lib/money-input";
import { CUSTOMER_ORDER_TRANSITIONS, type CustomerOrderStatus } from "@/lib/orders/workflow";

const initialState: CustomerOrderActionState = { status: "idle", message: "" };
const methods = [["cash", "Efectivo"], ["transfer", "Transferencia"], ["card", "Tarjeta"], ["other", "Otro"]] as const;
const nextStepLabels: Partial<Record<CustomerOrderStatus, string>> = { ordered: "Ya lo encargué", ready: "Ya está listo" };
const label = "grid gap-1.5 text-[.9375rem] font-semibold";

function Feedback({ state }: { state: CustomerOrderActionState }) {
  if (state.status === "idle") return null;
  return <p role={state.status === "error" ? "alert" : "status"} className={`font-semibold ${state.status === "error" ? "text-sf-danger" : "text-sf-success"}`}>{state.message}</p>;
}

/** The product of a line and what its stock will be after handing it over. `stock` is null when it could not be read. */
export type OrderDeliveryLine = { name: string; quantity: number; stock: number | null };

type Props = { orderId: string; status: CustomerOrderStatus; paymentStatus: string; total: number; totalPaid: number; remainingAmount: number; paymentSequence: number; lines: OrderDeliveryLine[] };

/** The next step of an open order, with its payment, delivery and cancellation panels. A saved change closes its panel. */
export function CustomerOrderActions({ orderId, status, paymentStatus, total, totalPaid, remainingAmount, paymentSequence, lines }: Props) {
  const [paymentState, paymentAction] = useActionState(addCustomerOrderPaymentAction, initialState);
  const [transitionState, transitionAction] = useActionState(transitionCustomerOrderAction, initialState);
  const [deliveryState, deliveryAction] = useActionState(deliverCustomerOrderAction, initialState);
  const [last, setLast] = useState<"payment" | "transition" | "delivery" | null>(null);
  const state = last === "payment" ? paymentState : last === "transition" ? transitionState : last === "delivery" ? deliveryState : initialState;
  const run = (kind: NonNullable<typeof last>, action: (form: FormData) => void) => (form: FormData) => { setLast(kind); action(form); };
  const version = `${status}-${paymentSequence}`;
  const next = CUSTOMER_ORDER_TRANSITIONS[status].find(step => step !== "delivered" && step !== "cancelled");
  const canCancel = CUSTOMER_ORDER_TRANSITIONS[status].includes("cancelled");
  const owes = remainingAmount > 0;
  const missing = lines.filter(line => line.stock !== null && line.stock < line.quantity);
  const unknownStock = lines.some(line => line.stock === null);
  return <div className="mt-5 grid gap-4">
    {status === "ready" && missing.length ? <div className={adminUi.note}>{missing.map(line => <p key={line.name}>{line.name}: hay {line.stock} y van {line.quantity}.</p>)}<Link href="/admin/compras/nueva" className={adminUi.link}>Cargar la compra</Link></div> : null}
    <div className="flex flex-wrap gap-2.5">
      {next ? <form action={run("transition", transitionAction)}><input type="hidden" name="orderId" value={orderId} /><PendingSubmitButton name="nextStatus" value={next} pendingLabel="Actualizando..." className={adminUi.primary}>{nextStepLabels[next]}</PendingSubmitButton></form> : null}
      {owes ? <PanelButton panel="registrar-pago" className={status === "ready" ? adminUi.primary : adminUi.secondary}>Registrar pago</PanelButton>
        : status === "ready" ? <PanelButton panel="entregar" className={adminUi.primary}>Entregar</PanelButton> : null}
    </div>
    {next === "ready" ? <p className="text-sf-muted">«Ya está listo» no toca el stock.</p> : status === "ready" && owes ? <p className="text-sf-muted">Para entregar, el pago debe estar completo.</p> : null}
    {state.status === "success" || last === "transition" ? <Feedback state={state} /> : null}

    {owes ? <SidePanel key={`pago-${version}`} id="registrar-pago" title="Registrar pago" subtitle={`Falta cobrar ${adminMoney(remainingAmount)}`}>
      <CustomerOrderPaymentForm orderId={orderId} remainingAmount={remainingAmount} paymentSequence={paymentSequence} action={run("payment", paymentAction)} state={last === "payment" ? paymentState : initialState} />
    </SidePanel> : null}

    {status === "ready" && !owes ? <SidePanel key={`entregar-${version}`} id="entregar" title="Entregar" subtitle="El stock se descuenta ahora">
      <form action={run("delivery", deliveryAction)} className="grid gap-5">
        <input type="hidden" name="orderId" value={orderId} />
        <ul className={adminUi.list}>{lines.map((line, index) => <li key={index} className="flex items-center justify-between gap-4 border-b border-sf-border px-4 py-3 last:border-b-0"><span className="min-w-0 wrap-anywhere">{line.quantity} × {line.name}</span><span className={"shrink-0 tabular-nums " + (line.stock !== null && line.stock < line.quantity ? "font-semibold text-sf-danger" : "text-sf-muted")}>{line.stock === null ? "Stock sin leer" : line.stock < line.quantity ? `hay ${line.stock}` : `${line.stock} a ${line.stock - line.quantity}`}</span></li>)}</ul>
        {missing.length ? <p className={adminUi.note}>No alcanza el stock para entregarlo.</p> : unknownStock ? <p className={adminUi.note}>No se pudo leer todo el stock. Si no alcanza, la entrega se rechaza sola.</p> : null}
        <p className="text-sf-muted">Después de entregar ya no se puede cambiar.</p>
        {last === "delivery" ? <Feedback state={deliveryState} /> : null}
        <PendingSubmitButton disabled={paymentStatus !== "paid" || missing.length > 0} pendingLabel="Entregando..." className={adminUi.primary}>Entregar y descontar stock</PendingSubmitButton>
      </form>
    </SidePanel> : null}

    {canCancel ? <SidePanel key={`cancelar-${version}`} id="cancelar-encargo" title="¿Cancelar este encargo?">
      <form action={run("transition", transitionAction)} className="grid gap-5">
        <input type="hidden" name="orderId" value={orderId} />
        <p>{totalPaid > 0 ? `Ya cobraste ${adminMoney(totalPaid)} de ${adminMoney(total)}: cancelar no devuelve esa plata, la devolvés vos.` : "No cobraste nada."} El stock no cambia. Después no se puede reabrir.</p>
        {last === "transition" ? <Feedback state={transitionState} /> : null}
        <PendingSubmitButton name="nextStatus" value="cancelled" pendingLabel="Cancelando..." className={dangerButton}>Cancelar encargo</PendingSubmitButton>
      </form>
    </SidePanel> : null}
  </div>;
}

function CustomerOrderPaymentForm({ orderId, remainingAmount, paymentSequence, action, state }: { orderId: string; remainingAmount: number; paymentSequence: number; action: (form: FormData) => void; state: CustomerOrderActionState }) {
  const [amount, setAmount] = useState(() => moneyInputText(remainingAmount));
  const [method, setMethod] = useState<string>("cash");
  const [notes, setNotes] = useState("");
  const cents = parseMoneyInputCents(amount);
  const left = cents === null ? null : remainingAmount - Number(cents) / 100;
  const problem = !amount.trim() ? "Escribí el importe." : cents === null ? "Escribilo como 15000 o 15.000,50." : cents <= 0 ? "El importe debe ser mayor que cero." : left! < -0.004 ? `Es más de lo que falta: ${adminMoney(remainingAmount)}.` : null;
  return <form action={action} className="grid gap-5">
    <input type="hidden" name="orderId" value={orderId} />
    <input type="hidden" name="paymentKey" value={String(paymentSequence)} />
    <input type="hidden" name="paymentMethod" value={method} />
    <fieldset><legend className="mb-1.5 text-[.9375rem] font-semibold">Medio</legend><div className="grid grid-cols-2 gap-2">{methods.map(([value, text]) => <button key={value} type="button" aria-pressed={method === value} onClick={() => setMethod(value)} className={adminUi.choice}>{text}</button>)}</div></fieldset>
    <div>
      <label className={label}>Importe<input name="paymentAmount" inputMode="decimal" required value={amount} onChange={event => setAmount(event.target.value)} aria-invalid={Boolean(problem)} aria-describedby="pago-resultado" className={adminUi.field} /></label>
      <p id="pago-resultado" aria-live="polite" className={"mt-1.5 text-[.9375rem] " + (problem ? "font-semibold text-sf-danger" : "text-sf-muted")}>{problem ?? (left! > 0.004 ? `Queda debiendo ${adminMoney(left!)}.` : "Queda pagado. El stock sale al entregar.")}</p>
    </div>
    <label className={label}>Nota (opcional)<input name="paymentNotes" value={notes} onChange={event => setNotes(event.target.value)} className={adminUi.field} /></label>
    <Feedback state={state} />
    <PendingSubmitButton disabled={Boolean(problem)} pendingLabel="Registrando..." className={adminUi.primary}>Registrar pago</PendingSubmitButton>
  </form>;
}
