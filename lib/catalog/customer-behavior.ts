/**
 * «Comportamiento» (owner request 11/12/2026): how shoppers use the store, from the anonymous daily totals only.
 * Pure summaries; services/customer-behavior.ts reads the rows and the catalog names.
 */
import { isKnownFixture } from "../commercial-reporting/evidence.ts";
import { DEVICE_STEPS, STORE_SIGNALS_TOP, addHits, type DeviceStep, type StoreSignalRow } from "./store-signals.ts";

export const BEHAVIOR_WINDOW_DAYS = 30;
export type ProductMeta = { name: string; stock: number; category: string | null; family?: true };
export type ViewRow = { day: string; product_id: string; views: number };
export type SoldLine = { product_id: string | null; family_id_snapshot: string | null; quantity: number };
export type CatalogItem = { id: string; name: string; stock: number };
/** A paid, non-test sale of the window: its Buenos Aires day and whether it came in through the web checkout. */
export type SaleDay = { day: string; web: boolean };

/**
 * Days of measured visits needed before the page draws conclusions from them (best day, best hour, weekends):
 * two full weeks, so every weekday was seen at least twice (owner request 17/12/2026).
 */
export const BEHAVIOR_MIN_DAYS = 14;

const shiftDay = (day: string, days: number) => new Date(Date.parse(`${day}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const rate = (orders: number, visits: number) => visits > 0 ? orders / visits * 100 : null;

/** First day with measured visits: before it the store did not count them, so those days are not «zero visits». */
export function measurementStart(rows: StoreSignalRow[]) {
  return rows.reduce<string | null>((first, row) => row.kind === "source" && row.hits > 0 && (!first || row.day < first) ? row.day : first, null);
}

/**
 * Visits and real sales per measured day of the window (oldest first), the last 7 days and, only when they were fully
 * measured, the 7 before. Sales are the paid orders of every channel; `web` counts those of the web checkout.
 */
export function summarizeWeek(rows: StoreSignalRow[], sales: SaleDay[], today: string, windowDays = BEHAVIOR_WINDOW_DAYS) {
  const visits = new Map<string, number>(), sold = new Map<string, number>(), web = new Map<string, number>();
  for (const row of rows) if (row.kind === "source") addHits(visits, row.day, row.hits);
  for (const sale of sales) { addHits(sold, sale.day, 1); if (sale.web) addHits(web, sale.day, 1); }
  const windowStart = shiftDay(today, 1 - windowDays);
  const measured = measurementStart(rows);
  const start = measured && measured > windowStart ? measured : windowStart;
  const days = Array.from({ length: windowDays }, (_, index) => shiftDay(windowStart, index)).filter(day => day >= start)
    .map(day => ({ day, visits: visits.get(day) ?? 0, sales: sold.get(day) ?? 0, web: web.get(day) ?? 0 }));
  const total = (from: string, to: string) => {
    const slice = days.filter(d => d.day >= from && d.day <= to);
    return { visits: slice.reduce((n, d) => n + d.visits, 0), sales: slice.reduce((n, d) => n + d.sales, 0), web: slice.reduce((n, d) => n + d.web, 0) };
  };
  const weekStart = shiftDay(today, -6), previousStart = shiftDay(today, -13);
  const fullWeek = !!measured && measured <= weekStart;
  const best = fullWeek ? days.filter(d => d.day >= weekStart).reduce<(typeof days)[number] | null>((top, d) => d.visits > 0 && (!top || d.visits > top.visits) ? d : top, null) : null;
  return {
    days, start: measured ? start : null,
    current: total(weekStart, today),
    previous: measured && measured <= previousStart ? total(previousStart, shiftDay(today, -7)) : null,
    measuredDays: measured ? days.length : 0,
    bestDay: best ? { day: best.day, weekday: (new Date(`${best.day}T12:00:00Z`).getUTCDay() + 6) % 7, visits: best.visits } : null,
  };
}

/** A product needs at least this many page visits before the map places it (owner request 17/12/2026). */
export const MAP_MIN_VIEWS = 10;

/**
 * Where a product sits on the «Qué miran y qué compran» map, only once it has MAP_MIN_VIEWS visits: visits above or
 * below the median of those products, and units sold per visit above or below their overall ratio. star = many visits
 * and sells; stuck = many visits, sells little; quiet = fewer visits but sells; low = fewer visits, sells little;
 * few = not enough visits yet to say.
 */
export type ProductZone = "star" | "stuck" | "quiet" | "low" | "few";
function withZones<T extends { views: number; sold: number }>(items: T[]): { items: (T & { zone: ProductZone })[]; split: { views: number; rate: number } } {
  const placed = items.filter(item => item.views >= MAP_MIN_VIEWS);
  const seen = placed.map(item => item.views).sort((a, b) => a - b);
  const middle = Math.floor(seen.length / 2);
  const median = seen.length ? (seen.length % 2 ? seen[middle] : (seen[middle - 1] + seen[middle]) / 2) : 0;
  const views = placed.reduce((n, item) => n + item.views, 0);
  const overall = views ? placed.reduce((n, item) => n + item.sold, 0) / views : 0;
  return { split: { views: median, rate: overall }, items: items.map(item => {
    if (item.views < MAP_MIN_VIEWS) return { ...item, zone: "few" as ProductZone };
    const sells = item.sold > 0 && item.sold / item.views >= overall;
    return { ...item, zone: (item.views >= median ? (sells ? "star" : "stuck") : (sells ? "quiet" : "low")) as ProductZone };
  }) };
}

/**
 * Per product (or family publication): page visits, tabs that added it to the cart and units sold, most viewed first;
 * the same totals per category; and the products with stock that nobody opened in the window.
 */
export function summarizeProducts(views: ViewRow[], signals: StoreSignalRow[], sales: SoldLine[], products: Map<string, ProductMeta>, catalog: CatalogItem[]) {
  const viewed = new Map<string, number>(), carts = new Map<string, number>(), sold = new Map<string, number>();
  for (const row of views) addHits(viewed, row.product_id, row.views);
  for (const row of signals) if (row.kind === "cart_add") addHits(carts, row.key, row.hits);
  const categories = new Map<string, { views: number; carts: number; sold: number }>();
  const category = (id: string) => {
    const name = products.get(id)?.category;
    if (!name || isKnownFixture("product", id)) return null;
    if (!categories.has(name)) categories.set(name, { views: 0, carts: 0, sold: 0 });
    return categories.get(name)!;
  };
  for (const line of sales) {
    if (line.product_id) addHits(sold, line.product_id, line.quantity);
    if (line.family_id_snapshot) addHits(sold, line.family_id_snapshot, line.quantity);
    const totals = category(line.family_id_snapshot ?? line.product_id ?? "");
    if (totals && Number.isSafeInteger(line.quantity) && line.quantity > 0) totals.sold += line.quantity;
  }
  for (const [id, count] of viewed) { const totals = category(id); if (totals) totals.views += count; }
  for (const [id, count] of carts) { const totals = category(id); if (totals) totals.carts += count; }
  const items = [...new Set([...viewed.keys(), ...carts.keys()])].flatMap(id => {
    const product = products.get(id);
    return product && !isKnownFixture("product", id)
      ? [{ id, name: product.name, views: viewed.get(id) ?? 0, carts: carts.get(id) ?? 0, sold: sold.get(id) ?? 0, stock: product.stock }] : [];
  }).sort((a, b) => b.views - a.views || b.carts - a.carts || a.name.localeCompare(b.name, "es-AR"));
  const unseen = catalog.filter(item => item.stock > 0 && !viewed.has(item.id) && !isKnownFixture("product", item.id))
    .sort((a, b) => b.stock - a.stock || a.name.localeCompare(b.name, "es-AR"));
  const zoned = withZones(items.slice(0, STORE_SIGNALS_TOP));
  return {
    items: zoned.items, split: zoned.split,
    categories: [...categories].map(([name, totals]) => ({ name, ...totals }))
      .filter(row => row.views || row.carts || row.sold).sort((a, b) => b.views - a.views || b.sold - a.sold || a.name.localeCompare(b.name, "es-AR")),
    unseen: { count: unseen.length, items: unseen.slice(0, STORE_SIGNALS_TOP) },
  };
}

/** Store visits by Argentine weekday (Monday first) and hour; the database writes the key as `<weekday 0-6>-<hour>`. */
export function summarizeVisitHours(rows: StoreSignalRow[]) {
  const cells = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const row of rows) {
    const match = row.kind === "visit_hour" ? /^([0-6])-(\d{1,2})$/.exec(row.key) : null;
    const hour = match ? Number(match[2]) : -1;
    if (!match || hour > 23 || !Number.isSafeInteger(row.hits) || row.hits <= 0) continue;
    cells[Number(match[1])][hour] += row.hits;
  }
  let peak: { weekday: number; hour: number; visits: number } | null = null;
  cells.forEach((row, weekday) => row.forEach((visits, hour) => { if (visits && (!peak || visits > peak.visits)) peak = { weekday, hour, visits }; }));
  return { cells, total: cells.flat().reduce((n, v) => n + v, 0), peak: peak as { weekday: number; hour: number; visits: number } | null };
}

const DEVICE_LABELS = { movil: "Celular", compu: "Computadora" } as const;

/** Each funnel step split by phone and computer, with the share of visits that ordered or opened WhatsApp. */
export function summarizeDevices(rows: StoreSignalRow[]) {
  return (Object.keys(DEVICE_LABELS) as (keyof typeof DEVICE_LABELS)[]).map(device => {
    const steps = Object.fromEntries(DEVICE_STEPS.map(step => [step, 0])) as Record<DeviceStep, number>;
    for (const row of rows) {
      if (row.kind !== "device_step" || !Number.isSafeInteger(row.hits) || row.hits <= 0) continue;
      const [owner, step] = row.key.split(":");
      if (owner === device && (DEVICE_STEPS as readonly string[]).includes(step)) steps[step as DeviceStep] += row.hits;
    }
    return { device, label: DEVICE_LABELS[device], steps, conversion: rate(steps.pedido, steps.visita) };
  });
}

/** Campaigns need at least this many visits before their sales per visit count as «la que mejor convierte». */
export const CAMPAIGN_MIN_VISITS = 20;
type Campaign = { campaign: string; visits: number; orders: number };

/** The campaign that converts best (with enough visits and some order) and the one that brought most visits. */
export function campaignHighlights(rows: Campaign[]) {
  const best = rows.filter(row => row.visits >= CAMPAIGN_MIN_VISITS && row.orders > 0)
    .reduce<Campaign | null>((top, row) => !top || row.orders / row.visits > top.orders / top.visits ? row : top, null);
  const widest = rows.reduce<Campaign | null>((top, row) => !top || row.visits > top.visits ? row : top, null);
  return { best: best?.campaign ?? null, widest: widest?.campaign ?? null };
}

/** Each device needs at least this many tabs on a step before its next step is compared. */
export const DEVICE_MIN_TABS = 20;

/** The step where the phone keeps the fewest tabs against the computer (per 100 that reached the step before), if any. */
export function deviceGap(devices: ReturnType<typeof summarizeDevices>) {
  const phone = devices.find(d => d.device === "movil"), compu = devices.find(d => d.device === "compu");
  if (!phone || !compu) return null;
  let gap: { from: DeviceStep; to: DeviceStep; phone: number; compu: number } | null = null;
  DEVICE_STEPS.slice(1).forEach((to, index) => {
    const from = DEVICE_STEPS[index];
    if (phone.steps[from] < DEVICE_MIN_TABS || compu.steps[from] < DEVICE_MIN_TABS) return;
    const p = phone.steps[to] / phone.steps[from] * 100, c = compu.steps[to] / compu.steps[from] * 100;
    if (c > p && (!gap || c - p > gap.compu - gap.phone)) gap = { from, to, phone: p, compu: c };
  });
  return gap as { from: DeviceStep; to: DeviceStep; phone: number; compu: number } | null;
}

/** A product page needs at least this many visits without a sale before it is suggested for review. */
export const REVIEW_MIN_VIEWS = 20;
type Inquiry = { id: string; name: string; inquiries: number; stock: number };
type Item = { id: string; name: string; views: number; sold: number };
export type BehaviorAction =
  | { kind: "restock"; id: string; name: string; inquiries: number; views: number }
  | { kind: "post"; weekday: number; hour: number; campaign: Campaign | null }
  | { kind: "review"; id: string; name: string; views: number };

/**
 * «Qué hacer esta semana», by fixed rules: restock the most asked-for product without stock; post before the busiest
 * hour (naming the campaign that converts best); review the most visited page with no sale.
 */
export function suggestActions({ inquiries, items, peak, best }: { inquiries: Inquiry[]; items: Item[]; peak: { weekday: number; hour: number } | null; best: Campaign | null }) {
  const actions: BehaviorAction[] = [];
  const restock = inquiries.find(row => row.stock <= 0);
  if (restock) actions.push({ kind: "restock", id: restock.id, name: restock.name, inquiries: restock.inquiries, views: items.find(item => item.id === restock.id)?.views ?? 0 });
  if (peak) actions.push({ kind: "post", weekday: peak.weekday, hour: peak.hour, campaign: best });
  const review = items.filter(item => item.sold === 0 && item.views >= REVIEW_MIN_VIEWS).sort((a, b) => b.views - a.views)[0];
  if (review) actions.push({ kind: "review", id: review.id, name: review.name, views: review.views });
  return actions;
}
