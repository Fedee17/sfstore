/**
 * «Comportamiento» (owner request 11/12/2026): how shoppers use the store, from the anonymous daily totals only.
 * Pure summaries; services/customer-behavior.ts reads the rows and the catalog names.
 */
import { isKnownFixture } from "../commercial-reporting/evidence.ts";
import { DEVICE_STEPS, STORE_SIGNALS_TOP, addHits, type DeviceStep, type StoreSignalRow } from "./store-signals.ts";

export const BEHAVIOR_WINDOW_DAYS = 30;
export type ProductMeta = { name: string; stock: number; category: string | null };
export type ViewRow = { day: string; product_id: string; views: number };
export type SoldLine = { product_id: string | null; family_id_snapshot: string | null; quantity: number };
export type CatalogItem = { id: string; name: string; stock: number };

const shiftDay = (day: string, days: number) => new Date(Date.parse(`${day}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const rate = (orders: number, visits: number) => visits > 0 ? orders / visits * 100 : null;

/** Visits and orders per day of the window (oldest first) and the last 7 days against the 7 before. */
export function summarizeWeek(rows: StoreSignalRow[], today: string, windowDays = BEHAVIOR_WINDOW_DAYS) {
  const visits = new Map<string, number>(), orders = new Map<string, number>();
  for (const row of rows) {
    if (row.kind === "source") addHits(visits, row.day, row.hits);
    else if (row.kind === "source_order") addHits(orders, row.day, row.hits);
  }
  const days = Array.from({ length: windowDays }, (_, index) => {
    const day = shiftDay(today, index + 1 - windowDays);
    return { day, visits: visits.get(day) ?? 0, orders: orders.get(day) ?? 0 };
  });
  const total = (from: number, to: number) => {
    const slice = days.slice(Math.max(0, days.length - to), days.length - from);
    const sum = { visits: slice.reduce((n, d) => n + d.visits, 0), orders: slice.reduce((n, d) => n + d.orders, 0) };
    return { ...sum, conversion: rate(sum.orders, sum.visits) };
  };
  return { days, current: total(0, 7), previous: total(7, 14), measuredDays: days.filter(d => d.visits > 0).length };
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
  return {
    items: items.slice(0, STORE_SIGNALS_TOP),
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

/** Each funnel step split by phone and computer, with the share of visits that ended in an order. */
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
