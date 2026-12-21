// Manual order of the home featured products (owner decision 28/11/2026). Pure helpers shared by the admin and the store.
import { isUuid } from "../checkout/contract.ts";

export const FEATURED_ORDER_CACHE_TAG = "home-featured-order";
export const MAX_FEATURED_ORDER = 200;

/** A list of unique product ids, or null when anything in it is not one. */
export function parseFeaturedOrder(values: readonly unknown[]): string[] | null {
  if (values.length > MAX_FEATURED_ORDER || !values.every(isUuid)) return null;
  return new Set(values).size === values.length ? [...values] : null;
}
