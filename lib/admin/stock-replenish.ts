import { LOW_STOCK_LIMIT } from "./catalog-review.ts";
import { internalInventoryHref } from "./internal-inventory.ts";
import { adminMoneyFromCents } from "./money.ts";
import { coverageDaysLabel, STOCK_RISK_DAYS, type StockHealth } from "./stock-health.ts";
import { productStatusLabel } from "../products/product-availability.ts";

/** Why a product is on the Stock window. «plano» is the single list shown when sales could not be read. */
export type StockGroup = "comprar" | "quieto" | "alcanza" | "agotado" | "combo" | "interno" | "plano";
export type StockFilter = "" | "risk" | "out" | "low";

export type StockItem = {
  id: string; name: string; slug: string; sku: string | null; status: string; stock: number;
  group: StockGroup; combo: boolean; internalHref: string | null;
  /** Sales figures exist only when the product was in the sales reading. */
  measured: boolean; reserved: number | null; soldUnits: number | null; coverageDays: number | null;
  retainedCents: number | null; recent: boolean; idleRank: number;
};

type ProductInput = {
  id: string; name: string; slug: string; sku?: string | null; status: string; stock: number; component_offer?: boolean;
  historical_identity?: boolean | null; web_visible?: boolean; commercial_blocked?: boolean;
};

export const STOCK_FILTERS: Record<Exclude<StockFilter, "">, string> = {
  risk: `Alcanza menos de ${STOCK_RISK_DAYS} días`,
  out: "Sin stock",
  low: `Quedan 1 a ${LOW_STOCK_LIMIT}`,
};
export const STOCK_GROUP_PREVIEW = 10;

const byStock = (a: StockItem, b: StockItem) => a.stock - b.stock || a.name.localeCompare(b.name, "es-AR");
const byDays = (a: StockItem, b: StockItem) => a.coverageDays! - b.coverageDays! || b.soldUnits! - a.soldUnits! || byStock(a, b);
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** One row per publication. Archived ones stay out unless their stock sits idle, as in the sales reading. */
export function stockItems(products: readonly ProductInput[], health: StockHealth | null): StockItem[] {
  const rows = new Map(health?.rows.map(row => [row.id, row]));
  const risk = new Set(health?.risk.map(row => row.id)), idle = new Map(health?.idle.map((row, index) => [row.id, index]));
  return products.flatMap(product => {
    const internalHref = internalInventoryHref(product), combo = Boolean(product.component_offer), row = rows.get(product.id);
    const group: StockGroup = internalHref ? "interno" : combo ? "combo" : !health ? "plano"
      : risk.has(product.id) ? "comprar" : idle.has(product.id) ? "quieto" : product.stock <= 0 ? "agotado" : "alcanza";
    if (product.status === "archived" && group !== "quieto") return [];
    // A family SKU says which one it is, as in the sales reading.
    const variant = row?.variant_label?.trim();
    return [{
      id: product.id, name: variant && !product.name.includes(variant) ? `${product.name} · ${variant}` : product.name, slug: product.slug, sku: product.sku ?? null, status: product.status, stock: product.stock,
      group, combo, internalHref, measured: Boolean(row && !combo && !internalHref),
      reserved: row?.reserved ?? null, soldUnits: row?.soldUnits ?? null, coverageDays: row?.coverageDays ?? null,
      retainedCents: row?.retainedCents ?? null, recent: row?.recent ?? false, idleRank: idle.get(product.id) ?? 0,
    }];
  }).sort(byStock);
}

export function groupStock(items: readonly StockItem[]): Record<StockGroup, StockItem[]> {
  const groups: Record<StockGroup, StockItem[]> = { comprar: [], quieto: [], alcanza: [], agotado: [], combo: [], interno: [], plano: [] };
  for (const item of items) groups[item.group].push(item);
  groups.comprar.sort(byDays);
  groups.quieto.sort((a, b) => a.idleRank - b.idleRank);
  return groups;
}

/** The search and the filters give one list, from lowest to highest stock; «Alcanza menos de 10 días», by days. */
export function findStock(items: readonly StockItem[], search: string, filter: StockFilter) {
  const words = plain(search.trim());
  const found = items.filter(item => (!words || plain(`${item.name} ${item.sku ?? ""} ${item.slug}`).includes(words))
    && (filter === "risk" ? item.group === "comprar" : filter === "out" ? item.stock <= 0 : filter === "low" ? item.stock > 0 && item.stock <= LOW_STOCK_LIMIT : true));
  return filter === "risk" ? found.sort(byDays) : found;
}

const left = (stock: number) => stock === 1 ? "Queda 1" : `Quedan ${stock}`;
const money = (item: StockItem) => item.retainedCents === null ? "Costo sin cargar" : `${adminMoneyFromCents(item.retainedCents)} en mercadería`;

/** The line under the name: why the product is there. In a search the group title is missing, so the reason is said. */
export function stockContext(item: StockItem, search: boolean): string[] {
  const parts: string[] = [];
  const days = item.coverageDays === null ? "" : coverageDaysLabel(item.coverageDays);
  if (item.group === "comprar") {
    if (item.stock <= 0) parts.push("Sin stock", `vendiste ${item.soldUnits} en 30 días`);
    else parts.push(...(search ? [] : [left(item.stock)]), `${search ? "Alcanza" : "alcanza"} para ${days}`);
  } else if (item.group === "quieto") parts.push(...(search ? ["60 días sin vender"] : []), money(item));
  else if (item.group === "alcanza") {
    if (item.measured) parts.push(item.soldUnits ? `Alcanza para ${days}` : item.recent ? "Nuevo, todavía sin ventas" : "Sin ventas en 30 días");
  } else if (item.group === "agotado") {
    if (search) parts.push("Sin stock", ...(item.measured ? ["sin ventas en 30 días"] : []));
  } else if (item.group === "combo") parts.push(...(item.stock <= 0 ? ["Sin stock"] : []), ...(search ? ["Combo"] : []));
  else if (item.group === "interno") parts.push(...(search ? ["Ficha interna"] : []));
  else if (item.stock <= 0) parts.push("Sin stock");
  if (item.status !== "active" && !item.internalHref) parts.push(productStatusLabel(item.status));
  return parts;
}

/** Summary of «60 días sin vender»: money at current cost, and how many have no cost to add. */
export function idleSummary(items: readonly StockItem[]) {
  if (!items.length) return "";
  const unknown = items.filter(item => item.retainedCents === null).length;
  if (unknown === items.length) return "sin costos confirmados";
  const total = items.reduce((sum, item) => sum + (item.retainedCents ?? 0), 0);
  return adminMoneyFromCents(total) + (unknown ? ` y ${unknown} sin costo` : "");
}

/* Movimientos */

const asDate = (day: string) => new Date(day + "T12:00:00Z");
const previousDay = (day: string) => { const date = asDate(day); date.setUTCDate(date.getUTCDate() - 1); return date.toISOString().slice(0, 10); };

export function movementDayTitle(day: string, today: string) {
  if (day === today) return "Hoy";
  if (day === previousDay(today)) return "Ayer";
  const text = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) }).format(asDate(day)).replace(",", "");
  return text[0].toUpperCase() + text.slice(1);
}

/** The quantity is stored as a magnitude; the direction comes from the balance. */
export function movementDelta(movement: { previous_stock: number; new_stock: number; quantity: number }) {
  const delta = movement.new_stock - movement.previous_stock;
  return delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : String(movement.quantity);
}

// Web checkout writes technical reasons; they are read here in plain words, never rewritten in the database.
const WEB_REASONS: Record<string, string> = {
  "PAY-01 pending reservation": "Reservado por un pedido web",
  "PAY-01 confirmed reservation": "Pedido web pagado",
  "PAY-01 expired": "Venció la reserva web",
  "PAY-01 cancelled": "Se canceló el pedido web",
};
export function movementReason(reason: string | null) {
  const text = reason?.trim();
  return text ? WEB_REASONS[text] ?? text : "Sin motivo";
}

export type MovementOptions = { search?: string; type?: string; from?: string; to?: string; product?: string };
export function movementsHref(options: MovementOptions, page: number) {
  const params = new URLSearchParams({ view: "movements" });
  for (const key of ["search", "type", "from", "to", "product"] as const) if (options[key]) params.set(key, options[key]!);
  if (page > 1) params.set("page", String(page));
  return `/admin/inventario?${params}`;
}
