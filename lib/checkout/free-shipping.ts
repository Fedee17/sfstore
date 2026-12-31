import { brand } from "@/lib/brand";
import { formatWebPrice } from "@/lib/web-transfer-pricing";

/** Owner decision 10/12/2026: Andreani shipping is free when the products reach this total at the cash price. */
export const FREE_SHIPPING_FROM = brand.delivery.freeShippingFrom;
/** Rate key the checkout sends for a free shipping; the database accepts it only for an eligible cart. */
export const FREE_SHIPPING_QUOTE_KEY = "0".repeat(64);
export const freeShippingText = `Envío gratis con Andreani en compras desde ${formatWebPrice(FREE_SHIPPING_FROM)} a precio de contado.`;

/** Pesos the cart still needs, at the cash price, for a free shipping (0 = it already has it). */
export function freeShippingMissing(cashSubtotal: number): number {
  return Math.max(0, FREE_SHIPPING_FROM - cashSubtotal);
}
