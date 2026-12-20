"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { confirmPayment, releaseExpired, rejectPayment, setBuyerException, approveShipping, resolveMercadoPagoCharge, recheckMercadoPagoPaymentAction, recordShipment, type CheckoutAdminActionState } from "@/app/admin/checkout/actions";
import type { AdminCheckoutRow } from "@/services/checkout-manual-admin";
import { checkoutMoney } from "@/lib/admin/checkout-presentation";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { useCheckoutAction } from "@/components/admin/checkout/announcements";
import { dangerButton, dangerNote } from "@/components/admin/orders/list-parts";

const formClass = "grid gap-4";
const labelClass = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";
const hint = "text-[.9375rem] text-sf-muted";
export function ActionStatus({ state }: { state: CheckoutAdminActionState }) {
  return state.message ? <p className={state.ok ? "rounded-2xl bg-sf-success-soft px-4 py-3 font-medium text-sf-success" : dangerNote} role={state.ok ? "status" : "alert"}>{state.message}</p> : null;
}

export function ActionField({ label, defaultValue, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { label: string }) {
  const [value, setValue] = useState(String(defaultValue ?? ""));
  return <label className={labelClass}>{label}<input {...props} className={adminUi.field} value={value} onChange={event => setValue(event.target.value)} /></label>;
}

function ConsentField({ name, disabled, children }: { name?: string; disabled: boolean; children: ReactNode }) {
  return <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-sf-olive" name={name} required disabled={disabled} /><span>{children}</span></label>;
}

export function ManualCheckoutPaymentForm({ order }: { order: AdminCheckoutRow }) {
  const [state, action, pending] = useCheckoutAction(confirmPayment);
  const [operationKey] = useState(order.operation_key);
  return <form action={action} className={formClass}>
    <input type="hidden" name="orderId" value={order.order_id} />
    <input type="hidden" name="operationKey" value={operationKey} />
    <div className="grid gap-4">
      <ActionField label="Importe recibido completo" name="amount" inputMode="decimal" placeholder={`El total: ${checkoutMoney(order.result.total)}`} required disabled={pending || state.ok} />
      <ActionField label="Referencia del cobro" name="reference" maxLength={200} placeholder="Referencia de la transferencia" required disabled={pending || state.ok} />
    </div>
    <ConsentField name="received" disabled={pending || state.ok}>Verifiqué la acreditación bancaria del 100% del total. El comprobante por sí solo no acredita el pago.</ConsentField>
    <button disabled={pending || state.ok} className={adminUi.primary}>{pending ? "Registrando..." : state.ok ? "Pago registrado" : "Acreditar pago manual"}</button>
    <ActionStatus state={state} />
  </form>;
}

export function ReleaseCheckoutReservationsForm({ primary = false }: { primary?: boolean }) {
  const [state, action, pending] = useCheckoutAction(releaseExpired);
  return <form action={action} className={formClass}>
    <button disabled={pending} className={primary ? adminUi.primary : adminUi.secondary}>{pending ? "Liberando..." : "Liberar reservas vencidas"}</button>
    <p className={hint}>Hasta 100 por vez. Su stock vuelve a la venta; las que tienen un pago informado no se tocan.</p>
    <ActionStatus state={state} />
  </form>;
}

export function RejectCheckoutPaymentForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useCheckoutAction(rejectPayment);
  return <form action={action} className={formClass}>
    <input type="hidden" name="orderId" value={orderId} />
    <ActionField label="Motivo del rechazo" name="reason" required minLength={5} maxLength={500} placeholder="Explicá qué verificaste" disabled={pending || state.ok} />
    <ConsentField disabled={pending || state.ok}>Verifiqué que no existe una acreditación real. Entiendo que rechazar cancela el pedido y libera su stock.</ConsentField>
    <button className={dangerButton} disabled={pending || state.ok}>{pending ? "Rechazando..." : "Rechazar aviso y liberar reserva"}</button>
    <ActionStatus state={state} />
  </form>;
}

const exceptionFields = [
  { name: "hours", label: "Durante (horas)", max: 24, value: 2 },
  { name: "pending", label: "Pedidos sin pagar", max: 20, value: 3 },
  { name: "units", label: "Unidades en total", max: 100, value: 8 },
  { name: "productUnits", label: "Unidades por producto", max: 100, value: 4 },
  { name: "reports", label: "Pagos informados", max: 20, value: 2 },
];

export function CheckoutBuyerExceptionForm({ buyerId }: { buyerId: string }) {
  const [state, action, pending] = useCheckoutAction(setBuyerException);
  return <More title="Ampliar el límite de compra" hint="si quedó bloqueado">
    <form action={action} className={formClass}>
      <input type="hidden" name="buyerId" value={buyerId} />
      <div className="grid grid-cols-2 items-end gap-3.5">{exceptionFields.map(field => <ActionField key={field.name} label={field.label} name={field.name} type="number" min={1} max={field.max} defaultValue={field.value} required disabled={pending || state.ok} />)}</div>
      <ActionField label="Motivo de la excepción" name="reason" minLength={5} maxLength={500} required disabled={pending || state.ok} />
      <p className={hint}>No cambia el control de stock ni el de frecuencia.</p>
      <button className={adminUi.secondary} disabled={pending || state.ok}>{pending ? "Registrando..." : "Autorizar excepción"}</button>
      <ActionStatus state={state} />
    </form>
  </More>;
}

export function ShippingQuotationForm({ quoteId }: { quoteId: string }) {
  const [state, action, pending] = useCheckoutAction(approveShipping);
  return <form action={action} className={formClass}>
    <input type="hidden" name="quoteId" value={quoteId} />
    <ActionField label="Costo de envío aprobado" name="shippingFee" inputMode="decimal" placeholder="Importe verificado con el transporte" required disabled={pending || state.ok} />
    <p className={hint}>No se le avisa solo. Tiene que volver a su compra y aceptar el total; todavía no hay pedido ni reserva.</p>
    <button className={adminUi.primary} disabled={pending || state.ok}>{pending ? "Guardando..." : state.ok ? "Cotización guardada" : "Guardar cotización"}</button>
    <ActionStatus state={state} />
  </form>;
}

// Records what the administrator did in Mercado Pago with a reviewed charge (refund or other decision). It never refunds.
export function MercadoPagoReviewResolutionForm({ paymentId, refund }: { paymentId: string; refund: boolean }) {
  const [state, action, pending] = useCheckoutAction(resolveMercadoPagoCharge);
  return <form action={action} className={formClass}>
    <input type="hidden" name="paymentId" value={paymentId} />
    <ActionField label={refund ? "Detalle de la devolución hecha en Mercado Pago" : "Decisión tomada"} name="resolution" minLength={3} maxLength={300} required disabled={pending || state.ok}
      placeholder={refund ? "Ej.: devuelto completo desde Mercado Pago el 26/11" : "Ej.: devuelto y se pidió un nuevo pedido"} />
    <p className={hint}>{refund ? "Primero hacé el reembolso total en Mercado Pago: la tienda no devuelve dinero sola." : "Miralo en Mercado Pago y hablalo con el comprador: la tienda no confirma ni devuelve sola."}</p>
    <ConsentField disabled={pending || state.ok}>{refund ? "Confirmo que hice el reembolso total en Mercado Pago." : "Confirmo que revisé este pago en Mercado Pago."}</ConsentField>
    <button className={adminUi.primary} disabled={pending || state.ok}>{pending ? "Procesando..." : state.ok ? "Resolución registrada" : refund ? "Verificar reembolso" : "Marcar como resuelto"}</button>
    <ActionStatus state={state} />
  </form>;
}

// A Mercado Pago payment whose notification never reached the store: the administrator types its ID and the store
// reads it from Mercado Pago and settles it exactly like the webhook. It never charges or refunds.
export function MercadoPagoRecheckForm({ primary = false }: { primary?: boolean }) {
  const [state, action, pending] = useCheckoutAction(recheckMercadoPagoPaymentAction);
  return <form action={action} className={formClass}>
    <ActionField label="Número de operación" name="paymentId" inputMode="numeric" autoComplete="off" maxLength={64} required disabled={pending} placeholder="Ej.: 191822898557" />
    <p className={hint}>Está en el comprobante de Mercado Pago. El pedido se confirma sólo si el pago está aprobado y coincide.</p>
    <button className={primary ? adminUi.primary : adminUi.secondary} disabled={pending}>{pending ? "Consultando..." : "Consultar pago"}</button>
    <ActionStatus state={state} />
  </form>;
}

// Owner request 02/12/2026: the buyer's «Seguí tu envío» reads these two steps.
export function CheckoutShipmentForm({ order, secondary = false }: { order: AdminCheckoutRow; secondary?: boolean }) {
  const [state, action, pending] = useCheckoutAction(recordShipment);
  const pickup = order.shipping_method === "pickup";
  const dispatched = Boolean(order.shipment?.dispatched_at);
  const done = pending || state.ok;
  return <form action={action} className={formClass}>
    <input type="hidden" name="orderId" value={order.order_id} />
    <input type="hidden" name="event" value={dispatched ? "delivered" : "dispatched"} />
    {!dispatched && !pickup ? <ActionField label={`Código de seguimiento${order.shipping_carrier ? ` de ${order.shipping_carrier}` : ""}`} name="trackingCode" required minLength={4} maxLength={40} pattern="[A-Za-z0-9-]{4,40}" autoComplete="off" disabled={done} /> : null}
    <button disabled={done} className={secondary ? adminUi.secondary : adminUi.primary}>{pending ? "Registrando..." : dispatched ? (pickup ? "Marcar retirado" : "Marcar entregado") : (pickup ? "Marcar listo para retirar" : "Marcar despachado")}</button>
    <ActionStatus state={state} />
  </form>;
}

/** Copies the carrier label data; if the browser blocks the clipboard, the text is shown to copy by hand. */
export function CopyLabelButton({ text }: { text: string }) {
  const [status, setStatus] = useState<"" | "ok" | "error">("");
  return <div>
    <button type="button" className={adminUi.link} onClick={() => navigator.clipboard.writeText(text).then(() => setStatus("ok"), () => setStatus("error"))}>Copiar datos para la etiqueta</button>
    {status === "ok" ? <span role="status" className="ml-3 text-sf-muted">Copiado.</span> : null}
    {status === "error" ? <label className={labelClass}>No se pudo copiar. Copialo de acá:<textarea readOnly rows={4} value={text} onFocus={event => event.currentTarget.select()} className={adminUi.field + " py-2"} /></label> : null}
  </div>;
}
