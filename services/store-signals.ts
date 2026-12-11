import "server-only";

import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { FUNNEL_WINDOW_DAYS, isTestOrder, type FunnelOrder } from "@/lib/catalog/purchase-funnel";
import {
  summarizeInquiries, summarizeSources, summarizeViews,
  type ProductInfo, type SoldLine, type StoreSignal, type StoreSignalRow, type ViewRow,
} from "@/lib/catalog/store-signals";

const PAGE = 1000;
const MAX_ROWS = 50_000;
const ID_CHUNK = 200;

/** Store side, after the response: a failure is logged by code only and never reaches the shopper. */
export async function recordStoreSignal(signal: StoreSignal) {
  try {
    const { error } = await getSupabaseAdminClient().rpc("record_store_signal", { p_kind: signal.kind, p_key: signal.key });
    if (error) console.warn("STORE_SIGNAL_WRITE_FAILED", error.code);
  } catch {
    console.warn("STORE_SIGNAL_WRITE_FAILED");
  }
}

type Page<T> = (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>;

/** Every row of a paged read; any error or an unexpected size throws, so nothing is cut silently. */
async function readAll<T>(page: Page<T>, code: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(code);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
    if (rows.length > MAX_ROWS) throw new Error(`${code}_TOO_MANY_ROWS`);
  }
}

type SoldOrder = FunnelOrder & { order_items?: (SoldLine & { products: { category_id: string | null } | null })[] | null };

/** Names and current stock of products and family publications (a family adds the stock of its variants). */
async function readProducts(ids: string[]) {
  const client = getSupabaseAdminClient();
  const info = new Map<string, ProductInfo>();
  for (let index = 0; index < ids.length; index += ID_CHUNK) {
    const chunk = ids.slice(index, index + ID_CHUNK);
    const [products, families, variants] = await Promise.all([
      client.from("products").select("id,name,stock").in("id", chunk),
      client.from("product_families").select("id,name").in("id", chunk),
      client.from("products").select("family_id,stock").in("family_id", chunk),
    ]);
    if (products.error || families.error || variants.error) throw new Error("STORE_SIGNALS_PRODUCTS_READ_FAILED");
    for (const row of products.data ?? []) info.set(row.id, { name: row.name, stock: Number(row.stock) || 0 });
    for (const row of families.data ?? []) {
      const stock = (variants.data ?? []).filter(variant => variant.family_id === row.id).reduce((sum, variant) => sum + (Number(variant.stock) || 0), 0);
      info.set(row.id, { name: row.name, stock });
    }
  }
  return info;
}

/** Analítica: arrival sources, out-of-stock inquiries and most viewed products of the last days. Throws on any read error. */
export async function getStoreSignals() {
  await requireAdminSession();
  const client = getSupabaseAdminClient();
  const today = commercialDate(new Date().toISOString());
  const since = new Date(Date.parse(`${today}T12:00:00Z`) - (FUNNEL_WINDOW_DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
  const [signals, views, orders] = await Promise.all([
    readAll<StoreSignalRow>((from, to) => client.from("store_signals_daily").select("day,kind,key,hits").gte("day", since)
      .order("day").order("kind").order("key").range(from, to), "STORE_SIGNALS_READ_FAILED"),
    readAll<ViewRow>((from, to) => client.from("product_views_daily").select("day,product_id,views").gte("day", since)
      .order("day").order("product_id").range(from, to), "PRODUCT_VIEWS_READ_FAILED"),
    readAll<SoldOrder>((from, to) => client.from("orders")
      .select("id,payment_status,order_items(product_id,family_id_snapshot,quantity,products(category_id))").eq("payment_status", "paid")
      .gte("created_at", `${since}T00:00:00-03:00`).order("created_at").order("id").range(from, to) as unknown as PromiseLike<{ data: SoldOrder[] | null; error: unknown }>,
    "STORE_SIGNALS_ORDERS_READ_FAILED"),
  ]);
  const ids = [...new Set([...signals.filter(row => row.kind === "inquiry").map(row => row.key), ...views.map(row => row.product_id)])];
  const products = await readProducts(ids);
  const sales = orders.filter(order => !isTestOrder(order)).flatMap(order => order.order_items ?? []);
  return {
    since,
    sources: summarizeSources(signals),
    inquiries: summarizeInquiries(signals, products),
    views: summarizeViews(views, sales, products),
  };
}
