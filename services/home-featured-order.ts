import "server-only";

import { unstable_cache } from "next/cache";
import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { FEATURED_ORDER_CACHE_TAG, parseFeaturedOrder } from "@/lib/catalog/home-featured-order";

async function readOrder(): Promise<string[]> {
  const { data, error } = await getSupabaseAdminClient().from("home_featured_order").select("product_ids").eq("singleton", true).maybeSingle();
  if (error) throw new Error("HOME_FEATURED_ORDER_READ_FAILED");
  const ids = parseFeaturedOrder((data?.product_ids ?? []) as unknown[]);
  if (!ids) throw new Error("HOME_FEATURED_ORDER_INVALID");
  return ids;
}

const readCachedOrder = unstable_cache(readOrder, ["home-featured-order-v1"], { tags: [FEATURED_ORDER_CACHE_TAG], revalidate: 300 });

/** Store side: the saved order. If it cannot be read, the home keeps its previous rule (most expensive first). */
export async function getHomeFeaturedOrder(): Promise<string[]> {
  try {
    return await readCachedOrder();
  } catch {
    console.warn("HOME_FEATURED_ORDER_READ_FAILED");
    return [];
  }
}

/** Admin: the saved order, uncached. Throws on a read error (including the migration pending). */
export async function readHomeFeaturedOrder(): Promise<string[]> {
  await requireAdminSession();
  return readOrder();
}
