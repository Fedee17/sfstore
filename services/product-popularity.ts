import "server-only";

import { unstable_cache } from "next/cache";
import { NO_POPULARITY, POPULARITY_SALES_DAYS, summarizePopularity, type Popularity, type PopularityOrder, type PopularityView } from "@/lib/catalog/popularity";
import { PRODUCT_VIEWS_WINDOW_DAYS } from "@/lib/catalog/product-views";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { readAll } from "@/lib/supabase/read-all";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

const daysAgo = (days: number) => commercialDate(new Date(Date.now() - days * 86_400_000).toISOString());

/** Totals only: no customer, amount or order leaves this read. */
async function readPopularity(): Promise<Popularity> {
  const client = getSupabaseAdminClient();
  const since = daysAgo(POPULARITY_SALES_DAYS);
  const [orders, views] = await Promise.all([
    readAll<PopularityOrder>((from, to) => client.from("orders")
      .select("id,status,payment_status,historical_occurred_on,order_items(product_id,presentation:combo_price_snapshot->>presentationId,products(category_id))")
      .gte("created_at", `${since}T00:00:00-03:00`).order("created_at").order("id").range(from, to) as unknown as PromiseLike<{ data: PopularityOrder[] | null; error: unknown }>,
    "POPULARITY_ORDERS_READ_FAILED"),
    readAll<PopularityView>((from, to) => client.from("product_views_daily").select("day,product_id,views").gte("day", daysAgo(PRODUCT_VIEWS_WINDOW_DAYS - 1))
      .order("day").order("product_id").range(from, to), "POPULARITY_VIEWS_READ_FAILED"),
  ]);
  return summarizePopularity(orders, views, since);
}

const readCachedPopularity = unstable_cache(readPopularity, ["catalog-popularity-v1"], { revalidate: 3600 });

/** Catalog pages: if it cannot be read, featured products lead as before. */
export async function getCatalogPopularity(): Promise<Popularity> {
  try {
    return await readCachedPopularity();
  } catch {
    console.warn("CATALOG_POPULARITY_READ_FAILED");
    return NO_POPULARITY;
  }
}
