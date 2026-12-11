import "server-only";

import { unstable_cache } from "next/cache";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { PRODUCT_VIEWS_MIN, PRODUCT_VIEWS_WINDOW_DAYS, parseViewedProductId } from "@/lib/catalog/product-views";

/** Store side, after the response: a failure is logged by code only and never reaches the shopper. */
export async function recordProductView(productId: string) {
  try {
    const { error } = await getSupabaseAdminClient().rpc("record_product_view", { p_product_id: productId });
    if (error) console.warn("PRODUCT_VIEW_WRITE_FAILED", error.code);
  } catch {
    console.warn("PRODUCT_VIEW_WRITE_FAILED");
  }
}

async function readMostViewed(): Promise<string[]> {
  const { data, error } = await getSupabaseAdminClient().rpc("most_viewed_products", {
    p_days: PRODUCT_VIEWS_WINDOW_DAYS, p_min: PRODUCT_VIEWS_MIN, p_limit: 24,
  });
  if (error) throw new Error("PRODUCT_VIEWS_READ_FAILED");
  return ((data ?? []) as { product_id: unknown }[]).flatMap(row => parseViewedProductId(row.product_id) ?? []);
}

const readCachedMostViewed = unstable_cache(readMostViewed, ["home-most-viewed-v1"], { revalidate: 3600 });

/** Home: product ids, most visited first. If they cannot be read (or the migration is pending), the saved order rules. */
export async function getMostViewedProductIds(): Promise<string[]> {
  try {
    return await readCachedMostViewed();
  } catch {
    console.warn("PRODUCT_VIEWS_READ_FAILED");
    return [];
  }
}
