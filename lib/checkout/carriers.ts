// Carriers offered for national shipping. Plain data with no React import, so server code (admin shipping costs) and
// the client checkout steps share one list. The database checks the same three names.
export const SHIPPING_CARRIERS = ["Correo Argentino", "Andreani", "Via Cargo"] as const;
export type ShippingCarrier = (typeof SHIPPING_CARRIERS)[number];
