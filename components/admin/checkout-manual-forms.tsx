"use client";

import { useActionState, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { confirmPayment, releaseExpired, rejectPayment, setBuyerException, approveShipping, resolveMercadoPagoCharge, recheckMercadoPagoPaymentAction, recordShipment, type CheckoutAdminActionState } from "@/app/admin/checkout/actions";
import type { AdminCheckoutRow } from "@/services/checkout-manual-admin";
import { checkoutMoney } from "@/lib/admin/checkout-presentation";
import styles from "./checkout/checkout-admin.module.css";

const initial = { message: "", ok: false };
export function ActionStatus({ state }: { state: CheckoutAdminActionState }) {
  return state.message ? <p className={styles.status} role={state.ok ? "status" : "alert"}>{state.message}</p> : null;
}

export function ActionField({ label, defaultValue, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { label: string }) {
  const [value, setValue] = useState(String(defaultValue ?? ""));
  return <label>{label}<input {...props} value={value} onChange={event => setValue(event.target.value)} /></label>;
}

function ConsentField({ name, disabled, children }: { name?: string; disabled: boolean; children: ReactNode }) {
  return <label className={styles.check}><input type="checkbox" name={name} required disabled={disabled} /><span>{children}</span></label>;
}

export function ManualCheckoutPaymentForm({ order }: { order: AdminCheckoutRow }) {
  const [state, action, pending] = useActionState(confirmPayment, initial);
  const [operationKey] = useState(order.operation_key);
  return <form action={action} className={styles.form}>
    <input type="hidden" name="orderId" value={order.order_id} />
    <input type="hidden" name="operationKey" value={operationKey} />
    <p className={styles.muted}>Total del pedido: <strong>{checkoutMoney(order.result.total)}</strong>. Contrastalo con el ingreso en tu banco.</p>
    <div className={styles.fields}>
      <ActionField label="Importe recibido completo" name="amount" inputMode="decimal" placeholder="Ingresá el importe acreditado" required disabled={pending || state.ok} />
      <ActionField label="Referencia del cobro" name="reference" maxLength={200} placeholder="Referencia de la transferencia" required disabled={pending || state.ok} />
    </div>
    <ConsentField name="received" disabled={pending || state.ok}>Verifiqué la acreditación bancaria del 100% del total. El comprobante por sí solo no acredita el pago.</ConsentField>
    <button disabled={pending || state.ok} className={styles.button}>{pending ? "Registrando..." : state.ok ? "Pago registrado" : "Acreditar pago manual"}</button>
    <ActionStatus state={state} />
  </form>;
}

export function ReleaseCheckoutReservationsForm() {
  const [state, action, pending] = useActionState(releaseExpired, initial);
  return <form action={action} className={styles.form}>
    <p className={styles.muted}>Sólo libera reservas vencidas sin pago informado. Los avisos de pago en revisión permanecen protegidos.</p>
    <button disabled={pending} className={styles.secondary}>{pending ? "Liberando..." : "Liberar reservas vencidas (hasta 100)"}</button>
    <ActionStatus state={state} />
  </form>;
}

export function RejectCheckoutPaymentForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(rejectPayment, initial);
  return <form action={action} className={styles.form}>
    <input type="hidden" name="orderId" value={orderId} />
    <ActionField label="Motivo del rechazo" name="reason" required minLength={5} maxLength={500} placeholder="Explicá qué verificaste" disabled={pending || state.ok} />
    <ConsentField disabled={pending || state.ok}>Verifiqué que no existe una acreditación real. Entiendo que rechazar cancela el pedido y libera su stock.</ConsentField>
    <button className={styles.danger} disabled={pending || state.ok}>{pending ? "Rechazando..." : "Rechazar aviso y liberar reserva"}</button>
    <ActionStatus state={state} />
  </form>;
}

const exceptionFields = [
  { name: "hours", label: "Duración en horas", max: 24, value: 2 },
  { name: "pending", label: "Pedidos pendientes permitidos", max: 20, value: 3 },
  { name: "units", label: "Unidades totales reservadas", max: 100, value: 8 },
  { name: "productUnits", label: "Unidades por producto", max: 100, value: 4 },
  { name: "reports", label: "Pagos informados simultáneos", max: 20, value: 2 },
];

export function CheckoutBuyerExceptionForm({ buyerId }: { buyerId: string }) {
  const [state, action, pending] = useActionState(setBuyerException, initial);
  return <details className={styles.disclosure}><summary>Excepción temporal del comprador</summary>
    <form action={action} className={styles.form}>
      <input type="hidden" name="buyerId" value={buyerId} />
      <p className={styles.muted}>Usá esta herramienta sólo para resolver un bloqueo revisado. No reemplaza la verificación de stock ni los límites de frecuencia.</p>
      <div className={styles.fields}>{exceptionFields.map(field => <ActionField key={field.name} label={field.label} name={field.name} type="number" min={1} max={field.max} defaultValue={field.value} required disabled={pending || state.ok} />)}</div>
      <ActionField label="Motivo de la excepción" name="reason" minLength={5} maxLength={500} required disabled={pending || state.ok} />
      <button className={styles.secondary} disabled={pending || state.ok}>{pending ? "Registrando..." : "Autorizar excepción"}</button>
      <ActionStatus state={state} />
    </form>
  </details>;
}

export function ShippingQuotationForm({ quoteId }: { quoteId: string }) {
  const [state, action, pending] = useActionState(approveShipping, initial);
  return <form action={action} className={styles.form}>
    <input type="hidden" name="quoteId" value={quoteId} />
    <ActionField label="Costo de envío aprobado" name="shippingFee" inputMode="decimal" placeholder="Importe verificado con el transporte" required disabled={pending || state.ok} />
    <p className={styles.muted}>El comprador deberá consultar y aceptar el total en su checkout. Guardar la cotización no crea un pedido ni reserva stock, y no envía un mensaje.</p>
    <button className={styles.button} disabled={pending || state.ok}>{pending ? "Guardando..." : state.ok ? "Cotización guardada" : "Guardar cotización"}</button>
    <ActionStatus state={state} />
  </form>;
}

// Records what the administrator did in Mercado Pago with a reviewed charge (refund or other decision). It never refunds.
export function MercadoPagoReviewResolutionForm({ paymentId, refund }: { paymentId: string; refund: boolean }) {
  const [state, action, pending] = useActionState(resolveMercadoPagoCharge, initial);
  return <form action={action} className={styles.form}>
    <input type="hidden" name="paymentId" value={paymentId} />
    <ActionField label={refund ? "Detalle de la devolución hecha en Mercado Pago" : "Decisión tomada"} name="resolution" minLength={3} maxLength={300} required disabled={pending || state.ok}
      placeholder={refund ? "Ej.: devuelto completo desde Mercado Pago el 26/11" : "Ej.: devuelto y se pidió un nuevo pedido"} />
    <ConsentField disabled={pending || state.ok}>{refund ? "Confirmo que hice el reembolso total en Mercado Pago." : "Confirmo que revisé este pago en Mercado Pago."}</ConsentField>
    <button className={styles.button} disabled={pending || state.ok}>{pending ? "Procesando..." : state.ok ? "Resolución registrada" : refund ? "Verificar reembolso" : "Marcar como resuelto"}</button>
    <ActionStatus state={state} />
  </form>;
}

// A Mercado Pago payment whose notification never reached the store: the administrator types its ID and the store
// reads it from Mercado Pago and settles it exactly like the webhook. It never charges or refunds.
export function MercadoPagoRecheckForm() {
  const [state, action, pending] = useActionState(recheckMercadoPagoPaymentAction, initial);
  return <section className={styles.card} aria-labelledby="mp-recheck-title">
    <h3 id="mp-recheck-title">Consultar pago en Mercado Pago</h3>
    <p className={styles.muted}>Si un comprador pagó y su pedido sigue sin confirmar, ingresá el número de operación que figura en Mercado Pago. La tienda lo consulta y confirma el pedido sólo si el pago está aprobado y coincide.</p>
    <form action={action} className={styles.form}>
      <ActionField label="Número de operación" name="paymentId" inputMode="numeric" autoComplete="off" maxLength={64} required disabled={pending} placeholder="Ej.: 191822898557" />
      <button className={styles.button} disabled={pending}>{pending ? "Consultando..." : "Consultar pago"}</button>
      <ActionStatus state={state} />
    </form>
  </section>;
}

// Owner request 02/12/2026: the buyer's «Seguí tu envío» reads these two steps.
// Once dispatched only a button remains, so the form becomes a plain row that can lead with the WhatsApp link.
export function CheckoutShipmentForm({ order, lead }: { order: AdminCheckoutRow; lead?: ReactNode }) {
  const [state, action, pending] = useActionState(recordShipment, initial);
  const pickup = order.shipping_method === "pickup";
  const dispatched = Boolean(order.shipment?.dispatched_at);
  const done = pending || state.ok;
  return <form action={action} className={dispatched ? styles.actions : styles.form}>
    <input type="hidden" name="orderId" value={order.order_id} />
    <input type="hidden" name="event" value={dispatched ? "delivered" : "dispatched"} />
    {!dispatched && !pickup ? <ActionField label={`Código de seguimiento${order.shipping_carrier ? ` de ${order.shipping_carrier}` : ""}`} name="trackingCode" required minLength={4} maxLength={40} pattern="[A-Za-z0-9-]{4,40}" autoComplete="off" disabled={done} /> : null}
    {dispatched ? lead : null}
    <button disabled={done} className={dispatched && lead ? styles.secondary : styles.button}>{pending ? "Registrando..." : dispatched ? (pickup ? "Marcar retirado" : "Marcar entregado") : (pickup ? "Marcar listo para retirar" : "Marcar despachado")}</button>
    <ActionStatus state={state} />
  </form>;
}

/** Copies the carrier label data; if the browser blocks the clipboard, the text is shown to copy by hand. */
export function CopyLabelButton({ text }: { text: string }) {
  const [status, setStatus] = useState<"" | "ok" | "error">("");
  return <div className={styles.copyLabel}>
    <div className={styles.actions}>
      <button type="button" className={styles.secondary} onClick={() => navigator.clipboard.writeText(text).then(() => setStatus("ok"), () => setStatus("error"))}>Copiar datos para la etiqueta</button>
      {status === "ok" ? <span role="status" className={styles.muted}>Copiado.</span> : null}
    </div>
    {status === "error" ? <label className={styles.muted}>No se pudo copiar. Copialo de acá:<textarea readOnly rows={4} value={text} onFocus={event => event.currentTarget.select()} /></label> : null}
  </div>;
}
