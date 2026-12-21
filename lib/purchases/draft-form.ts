// Rules of the «Nueva compra / Editar borrador» window that do not depend on React: product search, what a line is
// missing, the proposed cost and the supplier preselected from the address. Totals stay in calculation.ts.
import { normalizeQuickCatalogText } from "../admin/quick-catalog.ts";
import { moneyInputText, parseMoneyInputCents } from "../money-input.ts";
import { MAX_PURCHASE_QUANTITY } from "./calculation.ts";

export const PRODUCT_RESULTS = 8;

type SearchableProduct = { name: string; sku: string | null };

/** Products whose name or code hold every typed word, in any order and without accents; `exact` when the typed text already names one. */
export function searchDraftProducts<T extends SearchableProduct>(products: T[], query: string, limit = PRODUCT_RESULTS) {
  const text = normalizeQuickCatalogText(query);
  if (!text) return { matches: [] as T[], exact: false };
  const words = text.split(" ");
  return {
    matches: products.filter((product) => {
      const searchable = normalizeQuickCatalogText(`${product.name} ${product.sku ?? ""}`);
      return words.every((word) => searchable.includes(word));
    }).slice(0, limit),
    exact: products.some((product) => normalizeQuickCatalogText(product.name) === text || normalizeQuickCatalogText(product.sku) === text),
  };
}

export function validDraftQuantity(text: string) {
  const quantity = Number(text.trim());
  return /^\d+$/.test(text.trim()) && quantity > 0 && quantity <= MAX_PURCHASE_QUANTITY;
}

/** What a loaded line is missing, in the owner's words; empty when the line can be calculated. */
export function draftLineProblem(line: { productId: string; quantity: string; cost: string }) {
  if (!line.productId) return "Falta elegir el producto";
  if (!validDraftQuantity(line.quantity)) return "La cantidad no es válida";
  if (parseMoneyInputCents(line.cost) === null) return "Falta el costo o está mal escrito";
  return "";
}

/** The cost proposed when a product is chosen: its current cost as typed text, nothing when it has none. */
export function draftCostText(cost: number | string | null | undefined) {
  return cost === null || cost === undefined ? "" : moneyInputText(Number(cost));
}

/** `?proveedor=<id>` preselects only an active supplier of the list (the page checks it is a uuid first). */
export function preselectedSupplierId(value: unknown, suppliers: { id: string; is_active: boolean }[]) {
  return typeof value === "string" && suppliers.some((supplier) => supplier.id === value && supplier.is_active) ? value : "";
}

export function draftDateHint(date: string, today: string) {
  if (!date) return "falta la fecha";
  return date === today ? "hoy" : date.split("-").reverse().join("/");
}

export const SUPPLIER_SUGGESTIONS = 8;

/**
 * Category proposed for a product created inside a purchase: the most common one among products whose name starts with
 * the same word (same brand), else the one of the last product loaded, else the only active one. Never an inactive one.
 */
export function guessDraftCategory(name: string, products: { name: string; category_id?: string | null }[], lastCategoryId: string, activeIds: string[]) {
  const active = new Set(activeIds);
  const first = normalizeQuickCatalogText(name).split(" ")[0];
  if (first) {
    const counts = new Map<string, number>();
    for (const product of products) {
      if (!product.category_id || !active.has(product.category_id) || normalizeQuickCatalogText(product.name).split(" ")[0] !== first) continue;
      counts.set(product.category_id, (counts.get(product.category_id) ?? 0) + 1);
    }
    const best = [...counts].sort((one, other) => other[1] - one[1])[0];
    if (best) return best[0];
  }
  if (active.has(lastCategoryId)) return lastCategoryId;
  return activeIds.length === 1 ? activeIds[0] : "";
}

/** Products bought before to the chosen supplier (newest first), skipping those already in the purchase. */
export function supplierSuggestions<T extends { id: string }>(products: T[], boughtIds: string[] | undefined, loadedIds: string[], limit = SUPPLIER_SUGGESTIONS) {
  const byId = new Map(products.map((product) => [product.id, product]));
  const loaded = new Set(loadedIds);
  return (boughtIds ?? []).filter((id) => !loaded.has(id)).map((id) => byId.get(id)).filter((product): product is T => Boolean(product)).slice(0, limit);
}

/** What is being loaded, kept in this browser so a reload, a new version of the site or an expired session lose nothing. */
export type DraftSnapshot = {
  savedAt: number;
  /** updated_at of the draft being edited («» for a new purchase): a snapshot of an older version is not restored. */
  base: string;
  supplierId: string;
  purchaseDate: string;
  notes: string;
  shipping: string;
  lines: { key: string; productId: string; query: string; quantity: string; cost: string }[];
  entry: { productId: string; query: string; quantity: string; cost: string };
  /** The products of the lines, so one created a moment ago comes back even if the catalog list does not bring it. */
  products: { id: string; name: string; slug: string; sku: string | null; cost: number | string | null; status: string; category_id?: string | null }[];
};

export const DRAFT_SNAPSHOT_DAYS = 7;

export function draftSnapshotKey(purchaseId?: string) {
  return `sfstore:compra:${purchaseId ?? "nueva"}`;
}

/** A stored snapshot worth restoring: well formed, of the same draft version, recent, and with something loaded. */
export function readDraftSnapshot(text: string | null, base: string, now: number): DraftSnapshot | null {
  if (!text) return null;
  let value: DraftSnapshot;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const strings = (object: unknown, keys: string[]) => typeof object === "object" && object !== null && keys.every((key) => typeof (object as Record<string, unknown>)[key] === "string");
  if (!value || typeof value.savedAt !== "number" || value.base !== base || now - value.savedAt > DRAFT_SNAPSHOT_DAYS * 86_400_000) return null;
  if (!strings(value, ["supplierId", "purchaseDate", "notes", "shipping"]) || !strings(value.entry, ["productId", "query", "quantity", "cost"])) return null;
  if (!Array.isArray(value.lines) || !value.lines.every((line) => strings(line, ["key", "productId", "query", "quantity", "cost"]))) return null;
  if (!Array.isArray(value.products) || !value.products.every((product) => strings(product, ["id", "name"]))) return null;
  return value.lines.length || value.entry.query.trim() ? value : null;
}
