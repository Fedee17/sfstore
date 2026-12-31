import "server-only";

import { cache } from "react";

import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { isTestOrder, type FunnelOrder } from "@/lib/catalog/purchase-funnel";
import { withoutReviewTraffic } from "@/lib/catalog/review-traffic";
import { summarizeCampaigns, summarizeInquiries, summarizeSources, type StoreSignalRow } from "@/lib/catalog/store-signals";
import {
  BEHAVIOR_MIN_DAYS, BEHAVIOR_WINDOW_DAYS, campaignHighlights, deviceGap, suggestActions, summarizeDevices, summarizeProducts, summarizeVisitHours, summarizeWeek,
  type CatalogItem, type ProductMeta, type SoldLine, type ViewRow,
} from "@/lib/catalog/customer-behavior";

const PAGE = 1000;
const MAX_ROWS = 50_000;
const ID_CHUNK = 200;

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

const chunks = (ids: string[]) => Array.from({ length: Math.ceil(ids.length / ID_CHUNK) }, (_, i) => ids.slice(i * ID_CHUNK, (i + 1) * ID_CHUNK));

/** Name, current stock and category of products and family publications (a family adds the stock of its variants). */
async function readProducts(ids: string[]) {
  const client = getSupabaseAdminClient();
  const raw = new Map<string, { name: string; stock: number; categoryId: string | null; family?: true }>();
  for (const chunk of chunks(ids)) {
    const [products, families, variants] = await Promise.all([
      client.from("products").select("id,name,stock,category_id").in("id", chunk),
      client.from("product_families").select("id,name,category_id").in("id", chunk),
      client.from("products").select("family_id,stock").in("family_id", chunk),
    ]);
    if (products.error || families.error || variants.error) throw new Error("BEHAVIOR_PRODUCTS_READ_FAILED");
    for (const row of products.data ?? []) raw.set(row.id, { name: row.name, stock: Number(row.stock) || 0, categoryId: row.category_id });
    for (const row of families.data ?? []) {
      const stock = (variants.data ?? []).filter(variant => variant.family_id === row.id).reduce((sum, variant) => sum + (Number(variant.stock) || 0), 0);
      raw.set(row.id, { name: row.name, stock, categoryId: row.category_id, family: true });
    }
  }
  const categoryIds = [...new Set([...raw.values()].flatMap(row => row.categoryId ? [row.categoryId] : []))];
  const names = new Map<string, string>();
  for (const chunk of chunks(categoryIds)) {
    const { data, error } = await client.from("categories").select("id,name").in("id", chunk);
    if (error) throw new Error("BEHAVIOR_CATEGORIES_READ_FAILED");
    for (const row of data ?? []) names.set(row.id, row.name);
  }
  return new Map<string, ProductMeta>([...raw].map(([id, row]) => [id, { name: row.name, stock: row.stock, category: row.categoryId ? names.get(row.categoryId) ?? null : null, ...(row.family ? { family: true as const } : {}) }]));
}

/** What the store shows today with stock: single products and family publications (variants added up). */
async function readCatalog(): Promise<CatalogItem[]> {
  const client = getSupabaseAdminClient();
  type Row = { id: string; name: string; stock: number | null; family_id: string | null };
  const rows = await readAll<Row>((from, to) => client.from("products").select("id,name,stock,family_id").eq("status", "active")
    .eq("web_visible", true).eq("historical_identity", false).eq("commercial_blocked", false).order("id").range(from, to), "BEHAVIOR_CATALOG_READ_FAILED");
  const families = new Map<string, number>();
  const items: CatalogItem[] = [];
  for (const row of rows) {
    if (row.family_id) families.set(row.family_id, (families.get(row.family_id) ?? 0) + (Number(row.stock) || 0));
    else items.push({ id: row.id, name: row.name, stock: Number(row.stock) || 0 });
  }
  for (const chunk of chunks([...families.keys()])) {
    const { data, error } = await client.from("product_families").select("id,name").in("id", chunk);
    if (error) throw new Error("BEHAVIOR_FAMILIES_READ_FAILED");
    for (const row of data ?? []) items.push({ id: row.id, name: row.name, stock: families.get(row.id) ?? 0 });
  }
  return items;
}

type SoldOrder = FunnelOrder & { created_at: string; order_items?: (SoldLine & { products: { category_id: string | null } | null })[] | null };

/** Informes › Comportamiento: anonymous store totals and paid web orders of the last days. Throws on any read error. */
export const getCustomerBehavior = cache(async () => {
  await requireAdminSession();
  const client = getSupabaseAdminClient();
  const today = commercialDate(new Date().toISOString());
  const since = new Date(Date.parse(`${today}T12:00:00Z`) - (BEHAVIOR_WINDOW_DAYS - 1) * 86_400_000).toISOString().slice(0, 10);
  const [allSignals, allViews, orders, catalog] = await Promise.all([
    readAll<StoreSignalRow>((from, to) => client.from("store_signals_daily").select("day,kind,key,hits").gte("day", since)
      .order("day").order("kind").order("key").range(from, to), "STORE_SIGNALS_READ_FAILED"),
    readAll<ViewRow>((from, to) => client.from("product_views_daily").select("day,product_id,views").gte("day", since)
      .order("day").order("product_id").range(from, to), "PRODUCT_VIEWS_READ_FAILED"),
    readAll<SoldOrder>((from, to) => client.from("orders")
      .select("id,payment_status,created_at,order_items(product_id,family_id_snapshot,quantity,products(category_id))").eq("channel", "web").eq("payment_status", "paid")
      .gte("created_at", `${since}T00:00:00-03:00`).order("created_at").order("id").range(from, to) as unknown as PromiseLike<{ data: SoldOrder[] | null; error: unknown }>,
    "BEHAVIOR_ORDERS_READ_FAILED"),
    readCatalog(),
  ]);
  const signals = withoutReviewTraffic(allSignals), views = withoutReviewTraffic(allViews);
  const real = orders.filter(order => !isTestOrder(order));
  const sales = real.flatMap(order => order.order_items ?? []);
  const week = summarizeWeek(signals, real.map(order => commercialDate(order.created_at)), today);
  // Best hour and its Instagram tip only once every weekday was measured twice.
  const enough = week.measuredDays >= BEHAVIOR_MIN_DAYS;
  const ids = [...new Set([
    ...signals.filter(row => row.kind === "inquiry" || row.kind === "cart_add").map(row => row.key),
    ...views.map(row => row.product_id),
    ...sales.flatMap(line => [line.product_id, line.family_id_snapshot].filter((id): id is string => !!id)),
  ])];
  const products = await readProducts(ids);
  const campaigns = summarizeCampaigns(signals), highlights = campaignHighlights(campaigns);
  const items = summarizeProducts(views, signals, sales, products, catalog);
  const visitHours = summarizeVisitHours(signals);
  const hours = enough ? visitHours : { ...visitHours, peak: null };
  const devices = summarizeDevices(signals), inquiries = summarizeInquiries(signals, products);
  const actions = suggestActions({ inquiries, items: items.items, peak: hours.peak, best: campaigns.find(row => row.campaign === highlights.best) ?? null })
    .map(action => action.kind === "review"
      ? { ...action, href: products.get(action.id)?.family ? `/admin/productos/familias/${action.id}` : `/admin/productos/${action.id}/editar` }
      : action);
  return {
    since, today,
    week,
    sources: summarizeSources(signals),
    campaigns, highlights,
    products: items,
    hours, devices, gap: deviceGap(devices),
    inquiries, actions,
  };
});
