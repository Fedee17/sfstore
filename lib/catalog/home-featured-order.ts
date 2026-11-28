// Manual order of the home featured products (owner decision 28/11/2026). Pure helpers shared by the admin and the store.
import { isUuid } from "../checkout/contract.ts";

export const FEATURED_ORDER_CACHE_TAG = "home-featured-order";
export const MAX_FEATURED_ORDER = 200;

/** A list of unique product ids, or null when anything in it is not one. */
export function parseFeaturedOrder(values: readonly unknown[]): string[] | null {
  if (values.length > MAX_FEATURED_ORDER || !values.every(isUuid)) return null;
  return new Set(values).size === values.length ? [...values] : null;
}

/** Swaps the product with its neighbour; the ends stay put. Null when the product is not in the list. */
export function moveInOrder(ids: readonly string[], id: string, direction: "up" | "down"): string[] | null {
  const from = ids.indexOf(id);
  if (from < 0) return null;
  const to = from + (direction === "up" ? -1 : 1), next = [...ids];
  if (to >= 0 && to < next.length) [next[from], next[to]] = [next[to], next[from]];
  return next;
}
