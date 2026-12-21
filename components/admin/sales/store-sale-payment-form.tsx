"use client";

import { useActionState, useState } from "react";
import { addStoreSalePaymentAction, type StoreSaleActionState } from "@/app/admin/ventas/actions";
import { adminUi } from "@/components/admin/admin-ui";
import { methodLabels } from "@/lib/admin/payment-methods";
import { PendingSubmitButton } from "@/components/admin/pending-submit-button";
import { adminMoney } from "@/lib/admin/money";
import { moneyInputText, parseMoneyInputCents } from "@/lib/money-input";

const initialState: StoreSaleActionState = { status: "idle", message: "" };
const methods = ["cash", "transfer", "card", "other"] as const;

/** What is owed and how to collect it: the whole balance in cash unless something else is said. */
export function StoreSalePaymentForm({ orderId, total, remainingAmount, paymentSequence, items }: { orderId: string; total: number; remainingAmount: number; paymentSequence: number; items: string }) {
  const [state, action] = useActionState(addStoreSalePaymentAction, initialState);
  const [method, setMethod] = useState<string>("cash");
  const [amount, setAmount] = useState(moneyInputText(remainingAmount));
  // After a part payment the balance is another one: the amount offered follows it.
  const [offered, setOffered] = useState(remainingAmount);
  if (offered !== remainingAmount) { setOffered(remainingAmount); setAmount(moneyInputText(remainingAmount)); }
  const cents = parseMoneyInputCents(amount), value = cents === null ? null : Number(cents) / 100, paid = total - remainingAmount;
  const error = value === null || value <= 0 ? "Escribí un importe en pesos, mayor que cero." : value > remainingAmount ? `Es más de lo que falta. Lo máximo es ${adminMoney(remainingAmount)}.` : null;
  const result = error ?? (value === remainingAmount ? `Queda pagada y se descuenta del stock: ${items}.` : `Van a faltar ${adminMoney(Math.round((remainingAmount - value!) * 100) / 100)}. El stock no se descuenta hasta completar el pago.`);
  return <form action={action} className="mt-6">
    <input type="hidden" name="orderId" value={orderId} />
    <input type="hidden" name="paymentMethod" value={method} />
    <input type="hidden" name="paymentKey" value={String(paymentSequence)} />
    <p className="font-semibold text-sf-muted">Falta cobrar</p>
    <p className="mt-1 text-[2.5rem] leading-none font-bold tracking-[-.04em] text-sf-warning tabular-nums lg:text-5xl">{adminMoney(remainingAmount)}</p>
    <p className="mt-2.5 text-sf-muted">{paid > 0 ? `Ya pagó ${adminMoney(paid)} de ${adminMoney(total)}.` : `Todavía no pagó nada de ${adminMoney(total)}.`} La mercadería no está descontada ni reservada.</p>
    <fieldset className="mt-5"><legend className="mb-1.5 text-[.9375rem] font-semibold">Cómo paga</legend>
      <div className="flex flex-wrap gap-2">{methods.map(key => <button key={key} type="button" aria-pressed={method === key} onClick={() => setMethod(key)} className={adminUi.chip}>{methodLabels[key]}</button>)}</div>
    </fieldset>
    <div className="mt-4 flex flex-wrap items-end gap-3">
      <label className="grid w-full gap-1.5 text-[.9375rem] font-semibold sm:w-[190px]">Importe<input name="paymentAmount" inputMode="decimal" autoComplete="off" required value={amount} aria-invalid={Boolean(error)} aria-describedby="payment-result" onChange={event => setAmount(event.target.value)} className={adminUi.field + " tabular-nums"} /></label>
      <PendingSubmitButton disabled={Boolean(error)} pendingLabel="Registrando..." className={adminUi.primary + " w-full sm:w-auto"}>{error ? "Cobrar" : `Cobrar ${adminMoney(value!)}`}</PendingSubmitButton>
    </div>
    <p id="payment-result" aria-live="polite" className={"mt-3 text-[.9375rem] " + (error ? "font-semibold text-sf-danger" : "text-sf-muted")}>{result}</p>
    {state.status !== "idle" ? <p role={state.status === "error" ? "alert" : "status"} className={"mt-2 font-semibold " + (state.status === "error" ? "text-sf-danger" : "text-sf-success")}>{state.message}</p> : null}
  </form>;
}
