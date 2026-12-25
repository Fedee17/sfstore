import type { PublicProduct } from "../../services/products";
import { getAllHomeFeaturedProducts, getHomeEligibleProducts, homeFeaturedRanking, HOME_FEATURED_LIMIT, sortFeaturedForDisplay, type HomeFeaturedProduct } from "../catalog/home-selection";
import { isDecantProduct } from "../catalog/perfume-recommendation";
import { publicationAvailable } from "../products/public-families";
import { cardCashPrice, hasValidWebPrice } from "../web-transfer-pricing";

/** «Destacados» in the admin (owner approval 21/12/2026): the row exactly as the home builds it, read-only rules. */
export type FeaturedReason = "Sin stock" | "Falta foto" | "Falta precio" | "No es perfume";
export type FeaturedItem = {
  id: string;
  name: string;
  image: string | null;
  /** Cash price the home card shows; null when the product has none. */
  price: number | null;
  priceFrom: boolean;
  stock: number;
  featured: boolean;
  /** Leads the row on its own: most visited in the last days. Never moved by hand. */
  viewed: boolean;
  href: string;
  reason?: FeaturedReason;
};
export type FeaturedPlan = {
  /** Every perfume the row can show, in order; the first HOME_FEATURED_LIMIT are on the home. */
  shown: FeaturedItem[];
  /** Featured products the home cannot show now, each with its reason. */
  blocked: FeaturedItem[];
  /** Perfumes that are not featured yet, to add one. */
  candidates: FeaturedItem[];
  manual: boolean;
  /** Names on the home if the manual order were forgotten. */
  automatic: string[];
};

type Special = (product: HomeFeaturedProduct) => number;

/** The same steps as the home (app/page.tsx): the shown cards in display order, then the ones that do not fit. */
export function homeFeaturedSequence(catalog: PublicProduct[], order: readonly string[], viewed: readonly string[], special: Special): HomeFeaturedProduct[] {
  const all = getAllHomeFeaturedProducts(catalog, order, viewed);
  return [...sortFeaturedForDisplay(all.slice(0, HOME_FEATURED_LIMIT), homeFeaturedRanking(viewed, order), special), ...all.slice(HOME_FEATURED_LIMIT)];
}

const productHref = (product: PublicProduct) => product.kind === "family" ? `/admin/productos/familias/${product.id}` : `/admin/productos/${product.id}/editar`;
const stockOf = (product: PublicProduct) => product.kind === "family" ? (product.variants ?? []).reduce((sum, variant) => sum + Math.max(0, variant.stock), 0) : product.stock;
const imageOf = (product: PublicProduct) => product.primaryImageUrl?.trim() || (product.variants ?? []).map(variant => variant.primaryImageUrl?.trim()).find(Boolean) || null;
const isDecant = (product: PublicProduct) => isDecantProduct({ id: product.id, name: product.name, slug: product.slug, attributes: product.attributes });
const priced = (product: { price: number; transferPrice?: number | null }) => hasValidWebPrice(product.price) && hasValidWebPrice(product.transferPrice);

/** Why the home leaves out a featured product. Only asked for products getHomeEligibleProducts dropped. */
export function featuredReason(product: PublicProduct): FeaturedReason {
  if (product.category !== "perfumes") return "No es perfume";
  if (!publicationAvailable(product)) return "Sin stock";
  const inStock = product.kind === "family" ? (product.variants ?? []).filter(variant => variant.stock > 0) : [product];
  return inStock.some(priced) ? "Falta foto" : "Falta precio";
}

/** A home card (with `special`) shows the price of its card; any other product, its cash price. */
function item(product: PublicProduct, viewed: ReadonlySet<string>, special?: Special): FeaturedItem {
  const card = product as HomeFeaturedProduct;
  return {
    id: product.id, name: product.name, image: imageOf(product), stock: stockOf(product), featured: product.featured, viewed: viewed.has(product.id), href: productHref(product),
    price: special ? special(card) || null : cardCashPrice(product), priceFrom: Boolean(special && card.homePriceFrom),
  };
}

export function planHomeFeatured(catalog: PublicProduct[], order: readonly string[], viewed: readonly string[], special: Special): FeaturedPlan {
  const visited = new Set(viewed);
  const shown = homeFeaturedSequence(catalog, order, viewed, special).map(product => item(product, visited, special));
  const eligible = new Set(getHomeEligibleProducts(catalog).map(product => product.id));
  const blocked = catalog.filter(product => product.featured && product.kind !== "combo" && !isDecant(product) && !(product.category === "perfumes" && eligible.has(product.id)))
    .map(product => ({ ...item(product, visited), reason: featuredReason(product) }))
    .sort((a, b) => Number(a.reason === "No es perfume") - Number(b.reason === "No es perfume") || a.name.localeCompare(b.name, "es"));
  const listed = new Set(shown.map(row => row.id));
  const candidates = catalog.filter(product => product.category === "perfumes" && !product.featured && !listed.has(product.id) && !isDecant(product))
    .map(product => ({ ...item(product, visited), ...(eligible.has(product.id) ? {} : { reason: featuredReason(product) }) }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const automatic = homeFeaturedSequence(catalog, [], viewed, special).slice(0, HOME_FEATURED_LIMIT).map(product => product.name);
  return { shown, blocked, candidates, manual: order.length > 0, automatic };
}

/** Every publication as a list row, by name (combos aside), for the screens that pick products. */
export function catalogItems(catalog: PublicProduct[]): FeaturedItem[] {
  return catalog.filter(product => product.kind !== "combo").map(product => item(product, new Set())).sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** The ids the owner can move: everything shown except the most visited, which lead on their own. */
export const movableIds = (plan: Pick<FeaturedPlan, "shown">) => plan.shown.filter(row => !row.viewed).map(row => row.id);

/** Moves one id to a place of the list (clamped to its ends). Null when the id is not in it. */
export function moveTo(ids: readonly string[], id: string, to: number): string[] | null {
  const from = ids.indexOf(id);
  if (from < 0 || !Number.isInteger(to)) return null;
  const next = ids.filter(other => other !== id);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, id);
  return next;
}

/**
 * The order to save after a move: the new list, plus the products of the previous order that are still featured but
 * not listed now (no stock, photo or price, or leading by visits) right after the product they followed, so they get
 * their place back when they return. Ids that are no longer kept are forgotten.
 */
export function keepPlaces(previous: readonly string[], next: readonly string[], keep: ReadonlySet<string>): string[] {
  const listed = new Set(next), after = new Map<string | null, string[]>();
  let anchor: string | null = null;
  for (const id of previous) {
    if (listed.has(id)) anchor = id;
    else if (keep.has(id)) after.set(anchor, [...after.get(anchor) ?? [], id]);
  }
  return [...after.get(null) ?? [], ...next.flatMap(id => [id, ...after.get(id) ?? []])];
}
