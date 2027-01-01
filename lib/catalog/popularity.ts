/**
 * «Recomendados» (owner decision 31/12/2026): what sells most first, then what is visited most. Sales are those of the
 * store and the web in the last year, counted once per purchase, so one large order does not lead the catalog.
 */
import type { Product } from "../../types/product.ts";
import { PRODUCT_VIEWS_MIN } from "./product-views.ts";
import { isTestOrder, type FunnelOrder } from "./purchase-funnel.ts";
import { withoutReviewTraffic } from "./review-traffic.ts";

export const POPULARITY_SALES_DAYS = 365;

/** Totals by product, family or combo presentation id. */
export type Popularity = { sold: Record<string, number>; views: Record<string, number> };
export const NO_POPULARITY: Popularity = { sold: {}, views: {} };

export type PopularityOrder = Omit<FunnelOrder, "order_items"> & {
  status: string | null;
  historical_occurred_on: string | null;
  order_items: (NonNullable<FunnelOrder["order_items"]>[number] & { presentation: string | null })[] | null;
};
export type PopularityView = { day: string; product_id: string; views: number };

const isPaid = (order: PopularityOrder) => order.status !== "cancelled" && order.payment_status !== "refunded" &&
  (["paid", "approved"].includes(order.payment_status ?? "") || ["paid", "completed"].includes(order.status ?? ""));

export function summarizePopularity(orders: readonly PopularityOrder[], views: readonly PopularityView[], since: string): Popularity {
  const sold: Record<string, number> = {}, visits: Record<string, number> = {};
  for (const order of orders) {
    // An imported sale was saved later than it happened.
    if (!isPaid(order) || isTestOrder(order) || (order.historical_occurred_on ?? since) < since) continue;
    // The two pieces of a charger sold as a combo count for the combo, not for the loose pieces.
    for (const id of new Set((order.order_items ?? []).map(line => line.presentation ?? line.product_id))) {
      if (id) sold[id] = (sold[id] ?? 0) + 1;
    }
  }
  for (const row of withoutReviewTraffic([...views])) visits[row.product_id] = (visits[row.product_id] ?? 0) + row.views;
  return { sold, views: visits };
}

/** A family adds up its own id and its variants. Too few visits say nothing yet. */
export function publicationPopularity(product: Product, { sold, views }: Popularity) {
  const ids = new Set(product.combo ? [product.combo.presentationId] : [product.id, ...(product.variants ?? []).map(variant => variant.id)]);
  const add = (totals: Record<string, number>) => [...ids].reduce((sum, id) => sum + (totals[id] ?? 0), 0);
  const visits = add(views);
  return { sold: add(sold), views: visits >= PRODUCT_VIEWS_MIN ? visits : 0 };
}
