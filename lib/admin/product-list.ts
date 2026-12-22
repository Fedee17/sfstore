import type { AdminProduct, AdminProductFilters } from "../../services/admin.ts";
import { catalogIssues, listingQuality, LOW_STOCK_LIMIT } from "./catalog-review.ts";
import { internalInventoryHref } from "./internal-inventory.ts";
import { adminProductAvailability } from "../products/product-availability.ts";
import { getEffectiveCashPrice } from "../web-transfer-pricing.ts";

/** The products list (owner approval 19/12/2026): one list, search and filters in the address, a side panel per product. */
export const PRODUCT_STATUSES = ["draft", "active", "archived"] as const;
export const STATUS_FILTERS = [["", "Activos y borradores"], ["all", "Todos, también archivados"], ["active", "Activos"], ["draft", "Borradores"], ["archived", "Archivados"]] as const;
// "historical" reads the read-only historical identities; the others filter the operational catalog in memory.
export const AVAILABILITY_FILTERS = [
  ["sellable", "Se pueden vender"],
  ["unavailable", "No se pueden vender"],
  ["hidden", "No se ven en la web"],
  ["historical", "Registros viejos, sólo consulta"],
] as const;
export const PAGE_SIZE = 40;

type Availability = (typeof AVAILABILITY_FILTERS)[number][0];
export type ProductListOptions = {
  search: string;
  category: string;
  status: string;
  availability: Availability | "";
  stock: "" | "low" | "out";
  featured: boolean;
  review: boolean;
  quality: boolean;
};
export type ProductListParams = Record<string, string | string[] | undefined>;

const one = (params: ProductListParams, key: string) => {
  const value = params[key];
  return (Array.isArray(value) ? value[0] ?? "" : value ?? "").trim();
};

export function parseProductListOptions(params: ProductListParams): ProductListOptions {
  const status = one(params, "status"), stock = one(params, "stock");
  return {
    search: one(params, "search").slice(0, 100),
    category: one(params, "category"),
    status: STATUS_FILTERS.some(([value]) => value === status) ? status : "",
    availability: AVAILABILITY_FILTERS.find(([value]) => value === one(params, "availability"))?.[0] ?? "",
    stock: stock === "low" || stock === "out" ? stock : "",
    featured: one(params, "featured") === "true",
    review: one(params, "review") === "incomplete",
    quality: one(params, "quality") === "low",
  };
}

/** What the database reads. Stock is filtered here, in memory, so its buttons can count the whole result. */
export function productReadFilters(options: ProductListOptions): AdminProductFilters {
  return {
    requireComplete: true,
    search: options.search || undefined,
    category: options.category || undefined,
    status: (PRODUCT_STATUSES as readonly string[]).includes(options.status) ? options.status : undefined,
    featured: options.featured || undefined,
    historical: options.availability === "historical" || undefined,
    // Owner review 27/11: archived products are hidden by default ("Todos" shows them again).
    excludeArchived: options.status === "" || undefined,
  };
}

export function productsHref(options: ProductListOptions, extra: Record<string, string> = {}) {
  const query = new URLSearchParams();
  if (options.search) query.set("search", options.search);
  if (options.category) query.set("category", options.category);
  if (options.status) query.set("status", options.status);
  if (options.availability) query.set("availability", options.availability);
  if (options.stock) query.set("stock", options.stock);
  if (options.featured) query.set("featured", "true");
  if (options.review) query.set("review", "incomplete");
  if (options.quality) query.set("quality", "low");
  for (const [key, value] of Object.entries(extra)) if (value) query.set(key, value);
  const text = query.toString();
  return `/admin/productos${text ? `?${text}` : ""}`;
}

export const isOut = (product: Pick<AdminProduct, "stock">) => product.stock <= 0;
export const isLow = (product: Pick<AdminProduct, "stock">) => product.stock > 0 && product.stock <= LOW_STOCK_LIMIT;

function matchesAvailability(product: AdminProduct, filter: Availability | "") {
  if (!filter || filter === "historical") return true;
  // Component combos follow their components' rules, not a single product row.
  if (product.component_offer) return false;
  const availability = adminProductAvailability(product);
  if (filter === "sellable") return availability.newSale.allowed;
  if (filter === "unavailable") return !availability.newSale.allowed;
  return !availability.web.visible;
}

/** Applies the in-memory filters and counts what each quick button would show, without its own filter. */
export function filterProducts(products: AdminProduct[], options: ProductListOptions) {
  const base = products.filter(product => matchesAvailability(product, options.availability) && (!options.quality || (listingQuality(product)?.score ?? 100) < 100));
  const withStock = base.filter(product => !options.stock || (options.stock === "out" ? isOut(product) : isLow(product)));
  const withReview = base.filter(product => !options.review || catalogIssues(product).length > 0);
  const rows = withStock.filter(product => withReview.includes(product));
  // Listing review: weakest listings first so the owner completes the worst ones before the rest.
  const sorted = options.quality ? [...rows].sort((a, b) => (listingQuality(a)?.score ?? 100) - (listingQuality(b)?.score ?? 100)) : rows;
  return {
    products: sorted,
    counts: { out: withReview.filter(isOut).length, low: withReview.filter(isLow).length, review: withStock.filter(product => catalogIssues(product).length > 0).length },
  };
}

export type ProductRow = {
  id: string;
  name: string;
  code: string | null;
  category: string | null;
  combo: boolean;
  familyId: string | null;
  imageUrl: string | null;
  imageAlt: string;
  status: string;
  webVisible: boolean;
  featured: boolean;
  price: number;
  cash: number | null;
  cost: number | null;
  /** Profit over the cost: with a cost, the database derives contado and lista. */
  markup: number | null;
  stock: number;
  updatedAt: string;
  usd: boolean;
  editable: boolean;
  readOnly: boolean;
  internalHref: string | null;
  issues: string[];
  quality: { score: number; missing: string[] } | null;
  notSold: string[] | null;
  notOnWeb: string[] | null;
};

function primaryImage(product: AdminProduct) {
  return [...(product.product_images ?? [])].filter(image => image.url?.trim())
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)[0] ?? null;
}

/** Everything the list and its panel show, already decided on the server. */
export function productRow(product: AdminProduct): ProductRow {
  const availability = product.component_offer ? null : adminProductAvailability(product);
  const readOnly = availability?.historical === true;
  const internalHref = internalInventoryHref(product);
  const image = primaryImage(product);
  return {
    id: product.id,
    name: product.name,
    code: product.sku || null,
    category: product.categories?.name ?? null,
    combo: Boolean(product.component_offer),
    familyId: product.family_id ?? null,
    imageUrl: image?.url ?? null,
    imageAlt: image?.alt || product.name,
    status: product.status,
    webVisible: product.web_visible !== false,
    featured: product.featured,
    price: product.price,
    cash: product.price > 0 ? getEffectiveCashPrice({ price: product.price, transfer_price: product.transfer_price ?? null, cash_price_approved_at: product.cash_price_approved_at }) : null,
    cost: product.cost ?? null,
    markup: product.markup_percent == null ? null : Number(product.markup_percent),
    stock: product.stock,
    updatedAt: product.updated_at ?? "",
    usd: product.cost_usd !== null && product.cost_usd !== undefined,
    editable: !product.component_offer && !readOnly && !internalHref && Boolean(product.updated_at),
    readOnly,
    internalHref,
    issues: catalogIssues(product),
    quality: listingQuality(product),
    notSold: availability && !availability.newSale.allowed ? availability.newSale.reasons : null,
    notOnWeb: availability && !availability.web.visible ? availability.web.reasons : null,
  };
}

/** The row's second line: its category and only what is out of the ordinary. */
export function rowContext(row: ProductRow, withQuality: boolean) {
  const parts = [row.category ?? "Sin categoría"];
  if (row.combo) parts.push("combo");
  if (row.readOnly) parts.push("sólo consulta");
  else if (row.internalHref) parts.push("inventario interno");
  else if (row.status === "draft") parts.push("borrador");
  else if (row.status === "archived") parts.push("archivado");
  else if (row.notOnWeb) parts.push("no se ve en la web");
  const warnings = row.issues.map(issue => issue.replace(" válido", "").toLowerCase());
  if (withQuality && row.quality && row.quality.score < 100) warnings.push(`ficha ${row.quality.score} %`);
  return { text: parts.join(", "), warnings };
}

/** The figure's second line: how many are left, red when none. */
export function stockText(row: Pick<ProductRow, "stock" | "combo">) {
  if (row.stock <= 0) return { text: "Sin stock", danger: true };
  if (row.combo) return { text: `${row.stock} ${row.stock === 1 ? "disponible" : "disponibles"}`, danger: false };
  if (row.stock <= LOW_STOCK_LIMIT) return { text: row.stock === 1 ? "Queda 1" : `Quedan ${row.stock}`, danger: false };
  return { text: `${row.stock} en stock`, danger: false };
}
