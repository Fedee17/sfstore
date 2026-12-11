/**
 * Anonymous store signals for Analítica (owner request 11/12/2026): where visits come from, out-of-stock inquiries
 * and the orders per source. The browser sends each signal at most once per tab; the database keeps only a total per
 * day, kind and key (202612110004_store_signals.sql). No visitor, address, device or referring URL is stored.
 */
import { isKnownFixture } from "../commercial-reporting/evidence.ts";
import { parseViewedProductId } from "./product-views.ts";

export const STORE_SOURCES = ["instagram", "facebook", "google", "whatsapp", "tiktok", "otros", "directo"] as const;
export type StoreSource = (typeof STORE_SOURCES)[number];
export const SOURCE_LABELS: Record<StoreSource, string> = {
  instagram: "Instagram", facebook: "Facebook", google: "Google", whatsapp: "WhatsApp", tiktok: "TikTok",
  otros: "Otros sitios", directo: "Directo o sin dato",
};
export const STORE_SIGNAL_MAX_BYTES = 48;
export const STORE_SIGNALS_TOP = 15;

const KINDS = { consulta: "inquiry", origen: "source", pedido: "source_order" } as const;
export type StoreSignal = { kind: (typeof KINDS)[keyof typeof KINDS]; key: string };
export type StoreSignalRow = { day: string; kind: string; key: string; hits: number };
export type ProductInfo = { name: string; stock: number };

const NAMED: [RegExp, StoreSource][] = [
  [/instagram|^ig$/, "instagram"], [/facebook|^fb$|(^|\.)fb\.com$/, "facebook"], [/google/, "google"],
  [/whatsapp|(^|\.)wa\.me$|^wa$/, "whatsapp"], [/tiktok/, "tiktok"],
];
const named = (value: string): StoreSource => NAMED.find(([pattern]) => pattern.test(value))?.[1] ?? "otros";

/** Source of the first page of a tab: the `utm_source` tag first, then the referring site; null inside the store. */
export function classifySource(referrer: string, search: string, ownHost: string): StoreSource | null {
  const tag = new URLSearchParams(search).get("utm_source")?.trim().toLowerCase();
  if (tag) return named(tag);
  if (!referrer) return "directo";
  let host: string;
  try { host = new URL(referrer).hostname.toLowerCase(); } catch { return "directo"; }
  if (!host) return "directo";
  return host === ownHost.toLowerCase() ? null : named(host);
}

const isSource = (value: string): value is StoreSource => (STORE_SOURCES as readonly string[]).includes(value);

/** Beacon body `consulta:<product id>`, `origen:<source>` or `pedido:<source>`; anything else is null. */
export function parseStoreSignal(raw: unknown): StoreSignal | null {
  if (typeof raw !== "string" || raw.length > STORE_SIGNAL_MAX_BYTES) return null;
  const [prefix, key = "", ...rest] = raw.split(":");
  const kind = Object.hasOwn(KINDS, prefix) ? KINDS[prefix as keyof typeof KINDS] : null;
  if (!kind || rest.length) return null;
  if (kind === "inquiry") return parseViewedProductId(key) === key ? { kind, key } : null;
  return isSource(key) ? { kind, key } : null;
}

const add = (totals: Map<string, number>, key: string, hits: number) => {
  if (Number.isSafeInteger(hits) && hits > 0) totals.set(key, (totals.get(key) ?? 0) + hits);
};

/** Visits and orders per source over the window, most visits first; sources without visits or orders are left out. */
export function summarizeSources(rows: StoreSignalRow[]) {
  const visits = new Map<string, number>(), orders = new Map<string, number>();
  for (const row of rows) {
    if (!isSource(row.key)) continue;
    if (row.kind === "source") add(visits, row.key, row.hits);
    else if (row.kind === "source_order") add(orders, row.key, row.hits);
  }
  return STORE_SOURCES.map(source => ({ source, label: SOURCE_LABELS[source], visits: visits.get(source) ?? 0, orders: orders.get(source) ?? 0 }))
    .filter(row => row.visits > 0 || row.orders > 0)
    .sort((a, b) => b.visits - a.visits || b.orders - a.orders);
}

const top = <T extends { name: string }>(items: T[], count: (item: T) => number) =>
  items.sort((a, b) => count(b) - count(a) || a.name.localeCompare(b.name, "es-AR")).slice(0, STORE_SIGNALS_TOP);

/** Out-of-stock inquiries per product with its current stock; unknown and test products are left out. */
export function summarizeInquiries(rows: StoreSignalRow[], products: Map<string, ProductInfo>) {
  const totals = new Map<string, number>();
  for (const row of rows) if (row.kind === "inquiry") add(totals, row.key, row.hits);
  const items = [...totals].flatMap(([id, inquiries]) => {
    const product = products.get(id);
    return product && !isKnownFixture("product", id) ? [{ id, name: product.name, inquiries, stock: product.stock }] : [];
  });
  return top(items, item => item.inquiries);
}

export type ViewRow = { day: string; product_id: string; views: number };
export type SoldLine = { product_id: string | null; family_id_snapshot: string | null; quantity: number };

/** Most viewed products or families with the units sold in the same window (a family adds its variants). */
export function summarizeViews(rows: ViewRow[], sales: SoldLine[], products: Map<string, ProductInfo>) {
  const views = new Map<string, number>(), sold = new Map<string, number>();
  for (const row of rows) add(views, row.product_id, row.views);
  for (const line of sales) {
    if (line.product_id) add(sold, line.product_id, line.quantity);
    if (line.family_id_snapshot) add(sold, line.family_id_snapshot, line.quantity);
  }
  const items = [...views].flatMap(([id, count]) => {
    const product = products.get(id);
    return product && !isKnownFixture("product", id) ? [{ id, name: product.name, views: count, sold: sold.get(id) ?? 0 }] : [];
  });
  return top(items, item => item.views);
}
