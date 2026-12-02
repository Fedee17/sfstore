"use server";
import { revalidatePath } from "next/cache";
import { confirmManualCheckoutPayment, releaseExpiredCheckoutReservations, rejectReportedCheckoutPayment, authorizeBuyerException, approveShippingQuotation, recordCheckoutShipment } from "@/services/checkout-manual-admin";
import { saveCheckoutShippingRateChange, ShippingRatesError } from "@/services/checkout-shipping-rates-admin";
import { recheckMercadoPagoPayment, resolveMercadoPagoReview } from "@/services/mercadopago-server";
import { isShippingCarrier, parseShippingRateInput, type ShippingRateChange } from "@/lib/checkout/shipping-rates-admin";
import { parseMoneyInputCents } from "@/lib/money-input";
import { revalidateAfterWrite } from "@/lib/catalog/public-catalog-revalidation";
export type CheckoutAdminActionState = { message: string; ok: boolean };
// Admin amounts use the shared Argentine reading (15.000 / 15.000,50) of lib/money-input.
function formAmount(form: FormData, key: string) {
  const cents = parseMoneyInputCents(String(form.get(key) ?? ""));
  if (cents === null) throw new Error("Importe inválido.");
  return Number(cents) / 100;
}
export async function confirmPayment(_previous: CheckoutAdminActionState, form: FormData): Promise<CheckoutAdminActionState> {
  try {
    await confirmManualCheckoutPayment({ orderId: String(form.get("orderId") ?? ""), operationKey: String(form.get("operationKey") ?? ""),
      amount: formAmount(form, "amount"), reference: String(form.get("reference") ?? ""), received: form.get("received") === "on" });
    revalidatePath("/admin/checkout");
    return { ok: true, message: "Pago acreditado manualmente y reserva confirmada." };
  } catch { return { ok: false, message: "No se acreditó el pago. Revisá autorización, importe, referencia y estado antes de reintentar." }; }
}
export async function releaseExpired(): Promise<CheckoutAdminActionState> {
  try {
    const result = await releaseExpiredCheckoutReservations(); revalidatePath("/admin/checkout");
    return { ok: result.failures.length === 0, message: `Reservas liberadas: ${result.released}. Fallos pendientes: ${result.failures.length}.` };
  } catch { return { ok: false, message: "No se pudieron liberar reservas. Revisá autorización y disponibilidad antes de reintentar." }; }
}

export async function rejectPayment(_previous:CheckoutAdminActionState,form:FormData):Promise<CheckoutAdminActionState> {
 try {await rejectReportedCheckoutPayment(String(form.get("orderId")??""),String(form.get("reason")??""));revalidatePath("/admin/checkout");return{ok:true,message:"Aviso rechazado y reserva liberada."};}
 catch{return{ok:false,message:"No se rechazó el aviso. Revisá autorización, motivo y estado."};}
}
export async function setBuyerException(_previous:CheckoutAdminActionState,form:FormData):Promise<CheckoutAdminActionState> {
 try{await authorizeBuyerException(form);revalidatePath("/admin/checkout");return{ok:true,message:"Excepción temporal registrada con auditoría."};}
 catch{return{ok:false,message:"No se autorizó la excepción. Revisá límites, duración y motivo."};}
}

export async function approveShipping(_previous:CheckoutAdminActionState,form:FormData):Promise<CheckoutAdminActionState> {
 try {
  const result=await approveShippingQuotation(String(form.get("quoteId")??""),formAmount(form,"shippingFee"));revalidatePath("/admin/checkout");
  return{ok:true,message:"Cotización registrada. Envío: $"+result.shippingFee.toFixed(2)+". Total con descuento: $"+result.total.toFixed(2)+". El comprador debe consultar y aceptar el total; todavía no hay pedido ni reserva."};
 }catch{return{ok:false,message:"No se registró la cotización. Revisá autorización, importe y solicitud."};}
}

export async function resolveMercadoPagoCharge(_previous:CheckoutAdminActionState,form:FormData):Promise<CheckoutAdminActionState> {
  try {
    const result = await resolveMercadoPagoReview(String(form.get("paymentId") ?? ""), String(form.get("resolution") ?? ""));
    if (result.status === "unverified") {
      return { ok: false, message: "No se pudo verificar el reembolso total. Revisá su estado en Mercado Pago y volvé a intentar." };
    }
    const released = result.status === "refunded" && result.reservationReleased;
    revalidateAfterWrite("resolveMercadoPagoCharge", released ? ["/admin/checkout", "/admin/productos"] : ["/admin/checkout"], { publicCatalog: released });
    if (result.status === "refunded") {
      return { ok: true, message: result.reservationReleased ? "Reembolso verificado y reserva liberada." : "Reembolso verificado y registrado." };
    }
    return { ok: true, message: "Resolución registrada." };
  } catch {
    return { ok: false, message: "No se registró la resolución. Revisá el detalle y el estado del pedido antes de reintentar." };
  }
}


// Owner request 02/12/2026: confirms a Mercado Pago payment whose notification never arrived, by its ID.
const recheckText = {
  approved: "Pago aprobado y verificado: el pedido quedó confirmado (o ya lo estaba).",
  review: "El pago no coincide con un pedido que pueda confirmarse. Quedó en la bandeja Mercado Pago para devolución o revisión.",
  pending: "Mercado Pago todavía no aprobó este pago. Volvé a consultar más tarde.",
  rejected: "Mercado Pago informa este pago como rechazado, cancelado o devuelto. No se confirmó nada.",
  refunded: "Mercado Pago informa un reembolso de este pago: quedó registrado en el pedido.",
};
export async function recheckMercadoPagoPaymentAction(_previous: CheckoutAdminActionState, form: FormData): Promise<CheckoutAdminActionState> {
  try {
    const outcome = await recheckMercadoPagoPayment(String(form.get("paymentId") ?? ""));
    if (outcome === "refunded") {
      // A full refund before dispatch returns the stock.
      revalidateAfterWrite("recheckMercadoPagoPayment", ["/admin/checkout", "/admin/productos"], { publicCatalog: true });
    } else if (outcome === "approved" || outcome === "review") {
      revalidatePath("/admin/checkout");
    }
    return { ok: outcome === "approved", message: recheckText[outcome] };
  } catch {
    return { ok: false, message: "No se pudo consultar el pago. Revisá el número (el ID de la operación en Mercado Pago) y volvé a intentar." };
  }
}

export type ShippingRatesActionState = CheckoutAdminActionState & { carrier?: string };
// One owner action on the shipping costs (carrier on/off, rate added or edited, rate on/off), saved over the version shown.
export async function updateShippingRates(_previous: ShippingRatesActionState, form: FormData): Promise<ShippingRatesActionState> {
  const carrier = String(form.get("carrier") ?? "");
  try {
    if (!isShippingCarrier(carrier)) throw new ShippingRatesError("Elegí un transporte de la lista.");
    const kind = String(form.get("kind") ?? ""), rawIndex = String(form.get("index") ?? "");
    const index = /^\d{1,4}$/.test(rawIndex) ? Number(rawIndex) : null;
    if (rawIndex !== "" && index === null) throw new ShippingRatesError("Esa tarifa ya no existe. Recargá la página.");
    let change: ShippingRateChange;
    if (kind === "carrier") change = { kind, carrier, enabled: form.get("enabled") === "true" };
    else if (kind === "rateEnabled" && index !== null) change = { kind, carrier, index, enabled: form.get("enabled") === "true" };
    else if (kind === "rate") {
      const parsed = parseShippingRateInput({ province: String(form.get("province") ?? ""), city: String(form.get("city") ?? ""), postalCode: String(form.get("postalCode") ?? ""),
        fee: String(form.get("fee") ?? ""), enabled: form.get("enabled") === "on", validUntil: String(form.get("validUntil") ?? "") });
      if ("error" in parsed) throw new ShippingRatesError(`${parsed.error} No se guardó nada.`);
      change = { kind, carrier, index, rate: parsed.rate };
    } else throw new ShippingRatesError("No reconocimos el cambio. Recargá la página.");
    await saveCheckoutShippingRateChange(String(form.get("version") ?? ""), change);
    revalidatePath("/admin/checkout");
    return { ok: true, carrier, message: "Listo, guardado. Los compradores ya ven los costos nuevos; quien había calculado el envío antes va a tener que volver a calcularlo." };
  } catch (error) {
    return { ok: false, carrier, message: error instanceof ShippingRatesError ? error.message : "No se guardó nada. Revisá la sesión y reintentá." };
  }
}

const shipmentErrors: Record<string, string> = {
  CHECKOUT_SHIPMENT_TRACKING_REQUIRED: "Cargá el código de seguimiento del transporte (4 a 40 letras, números o guiones).",
  CHECKOUT_SHIPMENT_NOT_PAID: "El pedido todavía no tiene el pago acreditado.",
  CHECKOUT_SHIPMENT_NOT_DISPATCHED: "Primero marcá el pedido como despachado o listo para retirar.",
  CHECKOUT_SHIPMENT_ALREADY_DELIVERED: "El pedido ya figura como entregado.",
};
export async function recordShipment(_previous: CheckoutAdminActionState, form: FormData): Promise<CheckoutAdminActionState> {
  const event = String(form.get("event") ?? "");
  try {
    await recordCheckoutShipment(String(form.get("orderId") ?? ""), event, String(form.get("trackingCode") ?? ""));
    revalidatePath("/admin/checkout");
    return { ok: true, message: event === "delivered" ? "Entrega registrada." : "Despacho registrado. El comprador ya lo ve en su pedido." };
  } catch (error) {
    const code = Object.keys(shipmentErrors).find(key => error instanceof Error && error.message.includes(key));
    return { ok: false, message: code ? shipmentErrors[code] : "No se registró el envío. Revisá el código y el estado del pedido." };
  }
}
