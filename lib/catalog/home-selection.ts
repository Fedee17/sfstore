import type { PublicProduct } from "../../services/products";
import { publicationAvailable } from "../products/public-families";
import { cardCashPrice, hasValidWebPrice } from "../web-transfer-pricing";
import { isDecantProduct } from "./perfume-recommendation";
import { CATALOG_ATTRIBUTE_KEYS, getCatalogAttributeValues, type CatalogAttributeKey } from "./attribute-config";
import type { CardProduct } from "./perfume-card-notes";

/** `cardNotes` (perfume note chips) come from withPerfumeCardNotes, computed on the server. */
export type HomeFeaturedProduct = CardProduct & { homePriceFrom?: boolean };

function isDecant(product: PublicProduct) {
  return isDecantProduct({ id: product.id, name: product.name, slug: product.slug, attributes: product.attributes });
}

function hasPhoto(product: PublicProduct) {
  return Boolean(product.primaryImageUrl?.trim());
}

/** Home-only projection: never mutate a publication, its SKU, price or catalog order. */
export function getHomeEligibleProducts(products: PublicProduct[]): HomeFeaturedProduct[] {
  const eligible: HomeFeaturedProduct[] = [];
  for (const product of products) {
    if (isDecant(product)) continue;
    if (product.kind === "family") {
      const variants = (product.variants ?? []).filter(variant =>
        publicationAvailable(variant) && hasValidWebPrice(variant.price) && hasValidWebPrice(variant.transferPrice) && !isDecant(variant)
      );
      if (!variants.length) continue;
      const priceSource = variants.reduce((a, b) => a.price <= b.price ? a : b);
      const photoSource = hasPhoto(priceSource) ? priceSource : hasPhoto(product) ? product : variants.find(hasPhoto);
      if (!photoSource) continue;
      eligible.push({ ...product, price: priceSource.price, transferPrice: Math.min(...variants.map(variant => variant.transferPrice as number)),
        primaryImageUrl: photoSource.primaryImageUrl, primaryImageAlt: photoSource.primaryImageAlt,
        homePriceFrom: variants.some(variant => variant.price !== priceSource.price) });
    } else if (publicationAvailable(product) && hasValidWebPrice(product.price) && hasValidWebPrice(product.transferPrice) && hasPhoto(product)) {
      eligible.push(product);
    }
  }
  return eligible;
}

export const HOME_FEATURED_LIMIT = 6;

// Position in the order saved from the admin; products without one go after, in a stable order.
function rankIn(order: readonly string[]) {
  const rank = new Map(order.map((id, index) => [id, index]));
  return (product: { id: string }) => rank.get(product.id) ?? order.length;
}

/** Every featured product that can be shown, in the saved order and then alphabetically.
 *  Owner rule (01/12): «Los más elegidos» shows perfumes only; featured mates and termos lead Ritual Matero instead. */
export function getAllHomeFeaturedProducts(products: PublicProduct[], order: readonly string[] = []): HomeFeaturedProduct[] {
  const rank = rankIn(order);
  return getHomeEligibleProducts(products.filter(product=>product.featured && product.category === "perfumes"))
    .sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name,"es")||a.id.localeCompare(b.id));
}

export function getHomeFeaturedProducts(products: PublicProduct[], order: readonly string[] = []): HomeFeaturedProduct[] {
  return getAllHomeFeaturedProducts(products, order).slice(0, HOME_FEATURED_LIMIT);
}

/** Card order in the carousel: the saved order first; the rest, most expensive first (the rule before the manual order). */
export function sortFeaturedForDisplay<T extends { id: string }>(products: T[], order: readonly string[], special: (product: T) => number): T[] {
  const rank = rankIn(order);
  return [...products].sort((a, b) => rank(a) - rank(b) || special(b) - special(a));
}

/** The whole list as the admin sees it: the cards on the home in their display order, then the ones that do not fit. */
export function getHomeFeaturedSequence(products: PublicProduct[], order: readonly string[], special: (product: HomeFeaturedProduct) => number): HomeFeaturedProduct[] {
  const all = getAllHomeFeaturedProducts(products, order);
  return [...sortFeaturedForDisplay(all.slice(0, HOME_FEATURED_LIMIT), order, special), ...all.slice(HOME_FEATURED_LIMIT)];
}

export const HOME_COLLECTION_LIMIT = 8;
const SUMMER_FAMILIES = ["fresco", "citrico", "acuatico"];

/** A family publication matches when any of its SKUs does, as in the catalog filters. */
function hasAttribute(product: HomeFeaturedProduct, key: CatalogAttributeKey, values: readonly string[]) {
  return [product, ...(product.variants ?? [])].some(sku => getCatalogAttributeValues(sku.attributes, key).some(value => values.includes(value)));
}

/** Owner decision 10/12: two automatic perfume rows under «Los más elegidos», summer first, filled from the attributes
 *  (summer = fresh, citrus or aquatic family; women = gender Femenino). A perfume is shown once on the home: the rows
 *  skip what an earlier one already holds. Featured first, then alphabetically. */
export function getHomeCollections(products: PublicProduct[], order: readonly string[] = []) {
  const perfumes = getHomeEligibleProducts(products.filter(product => product.category === "perfumes"))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id));
  const shown = new Set(getHomeFeaturedProducts(products, order).map(product => product.id));
  const pick = (matches: (product: HomeFeaturedProduct) => boolean) => {
    const row = perfumes.filter(product => !shown.has(product.id) && matches(product)).slice(0, HOME_COLLECTION_LIMIT);
    row.forEach(product => shown.add(product.id));
    return row;
  };
  return [
    { id: "verano", title: "PERFUMES PARA EL VERANO", products: pick(product => hasAttribute(product, CATALOG_ATTRIBUTE_KEYS.olfactoryFamily, SUMMER_FAMILIES)) },
    { id: "mujer", title: "PERFUMES PARA MUJER", products: pick(product => hasAttribute(product, CATALOG_ATTRIBUTE_KEYS.gender, ["femenino"])) },
  ].filter(collection => collection.products.length);
}

/** «¿Cómo querés oler?» under «Los más elegidos» (owner request 10/12): every available perfume, filtered by olfactory
 *  family. Floral perfumes only show under «Todos». Featured first, then alphabetically, as in the rows above. */
const SCENT_GROUPS = [
  { label: "Frescos & Cítricos", families: ["fresco", "citrico", "acuatico", "aromatico"] },
  { label: "Dulces & Nocturnos", families: ["gourmand", "ambarado", "frutal", "especiado"] },
  { label: "Amaderados", families: ["amaderado", "cuero"] },
] as const;

export function getHomeScentGroups(products: PublicProduct[]) {
  const perfumes = getHomeEligibleProducts(products.filter(product => product.category === "perfumes"))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id));
  return [
    { label: "Todos", products: perfumes.slice(0, HOME_COLLECTION_LIMIT) },
    ...SCENT_GROUPS.map(({ label, families }) => ({
      label,
      products: perfumes.filter(product => hasAttribute(product, CATALOG_ATTRIBUTE_KEYS.olfactoryFamily, families)).slice(0, HOME_COLLECTION_LIMIT),
    })),
  ].filter(group => group.products.length);
}

/** «Armá tu set» under Ritual Matero (owner request 10/12): mates and bombillas that go straight to the cart
 *  (single publications in stock, with price and photo), available first as in the Ritual Matero tabs. */
export function getHomeSetOptions(products: PublicProduct[]) {
  const direct = getHomeEligibleProducts(products.filter(product => product.category === "mates" && product.kind !== "family"));
  const of = (slugs: readonly string[], limit: number) => direct.filter(product => slugs.includes(product.categorySlug ?? "")).slice(0, limit);
  // Owner report 10/12: a short choice, three rows per column counting «Sin bombilla» / «Sin termo».
  return { mates: of(["mates"], 3), bombillas: of(["bombillas", "bombillones"], 2), termos: of(["termos"], 2) };
}

/** «Elegí un regalo a tu manera» (owner decision 10/12): lowest cash price of what each gift card leads to, among the
 *  products the Home can show; null when there is none. */
export function getHomeGiftFromPrices(products: PublicProduct[]) {
  const eligible = getHomeEligibleProducts(products);
  const lowest = (match: (product: HomeFeaturedProduct) => boolean) => {
    const prices = eligible.filter(match).map(cardCashPrice).filter((price): price is number => price !== null);
    return prices.length ? Math.min(...prices) : null;
  };
  const inMates = (slugs: readonly string[]) => (product: HomeFeaturedProduct) => product.category === "mates" && slugs.includes(product.categorySlug ?? "");
  return {
    perfumes: lowest(product => product.category === "perfumes"),
    mates: lowest(inMates(["mates"])),
    detalles: lowest(inMates(["bombillas", "bombillones", "accesorios-materos"])),
  };
}
