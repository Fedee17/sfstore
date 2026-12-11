/**
 * Anonymous store signals for Analítica (owner requests 11/12/2026): where visits come from and which campaign,
 * out-of-stock inquiries, cart additions per product and the orders per source. The browser sends each signal at most
 * once per tab; the server adds the device type (phone or computer, never the user agent) and the database keeps only a
 * total per day, kind and key (202612110004 and 202612110005). No visitor, address or referring URL is stored.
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
export const CAMPAIGN_MAX_LENGTH = 32;

const KINDS = {
  consulta: "inquiry", origen: "source", pedido: "source_order", campana: "campaign", campedido: "campaign_order", carrito: "cart_add",
} as const;
export const DEVICE_STEPS = ["visita", "product", "cart", "checkout", "pedido"] as const;
export type DeviceStep = (typeof DEVICE_STEPS)[number];
export type StoreSignal = { kind: (typeof KINDS)[keyof typeof KINDS] | "device_step"; key: string };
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

/** The `utm_campaign` tag as a short slug (`Historia 9PM` → `historia-9pm`); null without a usable tag. */
export function campaignTag(search: string): string | null {
  const raw = new URLSearchParams(search).get("utm_campaign") ?? "";
  const slug = raw.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "").slice(0, CAMPAIGN_MAX_LENGTH).replace(/-+$/, "");
  return slug || null;
}

const isSource = (value: string): value is StoreSource => (STORE_SOURCES as readonly string[]).includes(value);
const isCampaign = (value: string) => value.length <= CAMPAIGN_MAX_LENGTH && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);

/**
 * Beacon body `consulta:<id>`, `carrito:<id>`, `origen:<source>`, `pedido:<source>`, `campana:<slug>` or
 * `campedido:<slug>`; anything else is null. Device counts are never accepted from the browser.
 */
export function parseStoreSignal(raw: unknown): StoreSignal | null {
  if (typeof raw !== "string" || raw.length > STORE_SIGNAL_MAX_BYTES) return null;
  const [prefix, key = "", ...rest] = raw.split(":");
  const kind = Object.hasOwn(KINDS, prefix) ? KINDS[prefix as keyof typeof KINDS] : null;
  if (!kind || rest.length) return null;
  if (kind === "inquiry" || kind === "cart_add") return parseViewedProductId(key) === key ? { kind, key } : null;
  if (kind === "campaign" || kind === "campaign_order") return isCampaign(key) ? { kind, key } : null;
  return isSource(key) ? { kind, key } : null;
}

/** Phone or computer, read on the server from the request header; only this word is kept. */
export const deviceOf = (userAgent: string | null) => /Mobi|Android|iPhone|iPad|iPod/i.test(userAgent ?? "") ? "movil" : "compu";

/** The device count that goes with a store step: a visit, a funnel step or an order. */
export const deviceSignal = (userAgent: string | null, step: DeviceStep): StoreSignal => ({ kind: "device_step", key: `${deviceOf(userAgent)}:${step}` });

export const addHits = (totals: Map<string, number>, key: string, hits: number) => {
  if (Number.isSafeInteger(hits) && hits > 0) totals.set(key, (totals.get(key) ?? 0) + hits);
};

/** Visits and orders per source over the window, most visits first; sources without visits or orders are left out. */
export function summarizeSources(rows: StoreSignalRow[]) {
  const visits = new Map<string, number>(), orders = new Map<string, number>();
  for (const row of rows) {
    if (!isSource(row.key)) continue;
    if (row.kind === "source") addHits(visits, row.key, row.hits);
    else if (row.kind === "source_order") addHits(orders, row.key, row.hits);
  }
  return STORE_SOURCES.map(source => ({ source, label: SOURCE_LABELS[source], visits: visits.get(source) ?? 0, orders: orders.get(source) ?? 0 }))
    .filter(row => row.visits > 0 || row.orders > 0)
    .sort((a, b) => b.visits - a.visits || b.orders - a.orders);
}

/** Visits and orders per campaign tag, most visits first (top entries only). */
export function summarizeCampaigns(rows: StoreSignalRow[]) {
  const visits = new Map<string, number>(), orders = new Map<string, number>();
  for (const row of rows) {
    if (!isCampaign(row.key)) continue;
    if (row.kind === "campaign") addHits(visits, row.key, row.hits);
    else if (row.kind === "campaign_order") addHits(orders, row.key, row.hits);
  }
  return [...new Set([...visits.keys(), ...orders.keys()])]
    .map(campaign => ({ campaign, visits: visits.get(campaign) ?? 0, orders: orders.get(campaign) ?? 0 }))
    .sort((a, b) => b.visits - a.visits || b.orders - a.orders || a.campaign.localeCompare(b.campaign))
    .slice(0, STORE_SIGNALS_TOP);
}

/** Out-of-stock inquiries per product with its current stock; unknown and test products are left out. */
export function summarizeInquiries(rows: StoreSignalRow[], products: Map<string, ProductInfo>) {
  const totals = new Map<string, number>();
  for (const row of rows) if (row.kind === "inquiry") addHits(totals, row.key, row.hits);
  const items = [...totals].flatMap(([id, inquiries]) => {
    const product = products.get(id);
    return product && !isKnownFixture("product", id) ? [{ id, name: product.name, inquiries, stock: product.stock }] : [];
  });
  return items.sort((a, b) => b.inquiries - a.inquiries || a.name.localeCompare(b.name, "es-AR")).slice(0, STORE_SIGNALS_TOP);
}
