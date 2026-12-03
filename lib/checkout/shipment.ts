import type { ShippingCarrier } from "./carriers.ts";

// Tracking pages checked on 02/12/2026. Andreani opens a shipment by URL (route /envio/[trackingNumber]); Correo
// Argentino and Via Cargo do not, so there the receipt shows the code and links to the page where it is pasted.
export const CARRIER_TRACKING_PAGES: Record<ShippingCarrier, string> = {
  "Andreani": "https://www.andreani.com/",
  "Correo Argentino": "https://www.correoargentino.com.ar/seguimiento-de-envios",
  "Via Cargo": "https://viacargo.com.ar/seguimiento-de-envio/",
};

const CARRIER_CODE_PAGES: Partial<Record<ShippingCarrier, (code: string) => string>> = {
  "Andreani": code => `https://www.andreani.com/envio/${encodeURIComponent(code)}`,
};

/** Page to follow the shipment: with the code already loaded where the carrier allows it. */
export function carrierTrackingPage(carrier: string | null | undefined, code?: string | null) {
  if (!carrier || !Object.hasOwn(CARRIER_TRACKING_PAGES, carrier)) return null;
  const withCode = code ? CARRIER_CODE_PAGES[carrier as ShippingCarrier] : undefined;
  return withCode && code ? withCode(code) : CARRIER_TRACKING_PAGES[carrier as ShippingCarrier];
}

/** True when the carrier page opens with the code loaded, so the buyer does not need to paste it. */
export function carrierLoadsCode(carrier: string | null | undefined) {
  return Boolean(carrier && Object.hasOwn(CARRIER_CODE_PAGES, carrier));
}

/** Same rule as record_checkout_shipment: 4-40 letters, digits or dashes, stored in upper case. */
export function normalizeTrackingCode(value: string) {
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9-]{4,40}$/.test(code) ? code : null;
}

export type CheckoutShipment = { tracking_code: string | null; dispatched_at: string | null; delivered_at: string | null };
export type FollowUpStep = { label: string; done: boolean; date: string | null };

/** Real order milestones only: paid, preparing, dispatched (or ready to pick up), delivered (or picked up). */
export function followUpSteps(paidAt: string | null, pickup: boolean, shipment: CheckoutShipment | null): FollowUpStep[] {
  const dispatched = Boolean(shipment?.dispatched_at), delivered = Boolean(shipment?.delivered_at);
  return [
    { label: "Pago confirmado", done: true, date: paidAt },
    { label: "Preparando tu pedido", done: true, date: null },
    { label: pickup ? "Listo para retirar" : "Despachado", done: dispatched, date: shipment?.dispatched_at ?? null },
    { label: pickup ? "Retirado" : "Entregado", done: delivered, date: shipment?.delivered_at ?? null },
  ];
}
