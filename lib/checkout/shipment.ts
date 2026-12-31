import { SHIPPING_CARRIER } from "./carriers.ts";

/** Andreani opens a shipment by URL (route /envio/[trackingNumber], checked 02/12/2026), so the code is already loaded.
 *  Orders sent before 04/12/2026 with another carrier get no link. */
export function carrierTrackingPage(carrier: string | null | undefined, code?: string | null) {
  if (carrier !== SHIPPING_CARRIER) return null;
  return code ? `https://www.andreani.com/envio/${encodeURIComponent(code)}` : "https://www.andreani.com/";
}

/** Same rule as record_checkout_shipment: 4-40 letters, digits or dashes, stored in upper case. */
export function normalizeTrackingCode(value: string) {
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9-]{4,40}$/.test(code) ? code : null;
}

export type CheckoutShipment = { tracking_code: string | null; dispatched_at: string | null; delivered_at: string | null };
export type FollowUpStep = { label: string; done: boolean; date: string | null };

/** Real order milestones only: paid, preparing, dispatched and delivered. A paid pickup order can be collected right away
 *  (brand.delivery.pickup), so it goes from paid to ready to picked up, with no «preparing» wait. */
export function followUpSteps(paidAt: string | null, pickup: boolean, shipment: CheckoutShipment | null): FollowUpStep[] {
  const dispatched = Boolean(shipment?.dispatched_at), delivered = Boolean(shipment?.delivered_at);
  const paid = { label: "Pago confirmado", done: true, date: paidAt };
  const received = { label: pickup ? "Retirado" : "Entregado", done: delivered, date: shipment?.delivered_at ?? null };
  if (pickup) return [paid, { label: "Listo para retirar", done: true, date: null }, received];
  return [
    paid,
    { label: "Preparando tu pedido", done: true, date: null },
    { label: "Despachado", done: dispatched, date: shipment?.dispatched_at ?? null },
    received,
  ];
}
