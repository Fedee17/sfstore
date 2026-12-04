// Carriers offered for national shipping. Plain data with no React import, so server code (admin shipping costs) and
// the client checkout steps share one list. Owner decision 04/12/2026: only Andreani; the database checks the same name.
export const SHIPPING_CARRIERS = ["Andreani"] as const;
export type ShippingCarrier = (typeof SHIPPING_CARRIERS)[number];
export const SHIPPING_CARRIER: ShippingCarrier = SHIPPING_CARRIERS[0];
