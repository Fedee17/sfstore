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

/** Owner decision 10/12: the most visited products (services/product-views.ts) lead, then the order saved from the admin. */
export function homeFeaturedRanking(viewed: readonly string[], order: readonly string[]): string[] {
  return [...new Set([...viewed, ...order])];
}

/** Every featured product that can be shown: the most visited perfumes (featured or not), then the saved order, then
 *  alphabetically. Owner rule (01/12): «Los más elegidos» shows perfumes only; mates and termos lead Ritual Matero. */
export function getAllHomeFeaturedProducts(products: PublicProduct[], order: readonly string[] = [], viewed: readonly string[] = []): HomeFeaturedProduct[] {
  const rank = rankIn(homeFeaturedRanking(viewed, order));
  const visited = new Set(viewed);
  return getHomeEligibleProducts(products.filter(product=>(product.featured || visited.has(product.id)) && product.category === "perfumes"))
    .sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name,"es")||a.id.localeCompare(b.id));
}

export function getHomeFeaturedProducts(products: PublicProduct[], order: readonly string[] = [], viewed: readonly string[] = []): HomeFeaturedProduct[] {
  return getAllHomeFeaturedProducts(products, order, viewed).slice(0, HOME_FEATURED_LIMIT);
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

/** A product line (owner request 10/12: «Yara», «Yara Tous» and «Yara Candy» are one line): the brand («Marca») and
 *  the first word of the name after it. Without a brand the first two words of the name stand in for it. */
function perfumeLine(product: HomeFeaturedProduct) {
  const words = product.name.toLocaleLowerCase("es-AR").replace(/^perfume\s+/, "").split(/\s+/).filter(Boolean);
  const brand = product.attributes?.find(({ name }) => name === "Marca")?.value.trim().toLocaleLowerCase("es-AR");
  if (!brand) return words.slice(0, 2).join(" ");
  const own = brand.split(/\s+/);
  const rest = own.every((word, index) => words[index] === word) ? words.slice(own.length) : words;
  return brand + ":" + (rest[0] ?? "");
}

const SCENT_GROUPS = [
  { label: "Frescos & Cítricos", families: ["fresco", "citrico", "acuatico", "aromatico"] },
  { label: "Dulces & Nocturnos", families: ["gourmand", "ambarado", "frutal", "especiado"] },
  { label: "Amaderados", families: ["amaderado", "cuero"] },
] as const;

/** Every automatic perfume row of the home: «Perfumes para el verano» (fresh, citrus or aquatic family) and «Perfumes
 *  para mujer» (gender Femenino), owner decision 10/12, and the «¿Cómo querés oler?» tabs (owner request 10/12: perfumes
 *  by olfactory family, floral ones only under «Todos»).
 *  Owner request 10/12: a perfume is shown once on the home, a row holds one perfume per product line, and lines the
 *  home already shows go after the new ones. Featured first, then alphabetically. */
function planHomePerfumeRows(products: PublicProduct[], order: readonly string[], viewed: readonly string[]) {
  const perfumes = getHomeEligibleProducts(products.filter(product => product.category === "perfumes"))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id));
  const featured = getHomeFeaturedProducts(products, order, viewed);
  const shown = new Set(featured.map(product => product.id));
  const shownLines = new Set(featured.map(perfumeLine));
  const pick = (matches: (product: HomeFeaturedProduct) => boolean) => {
    const pool = perfumes.filter(product => !shown.has(product.id) && matches(product));
    const rowLines = new Set<string>();
    const chosen = new Set<HomeFeaturedProduct>();
    for (const newLine of [true, false]) {
      for (const product of pool) {
        const line = perfumeLine(product);
        if (chosen.size >= HOME_COLLECTION_LIMIT || rowLines.has(line) || shownLines.has(line) === newLine) continue;
        chosen.add(product);
        rowLines.add(line);
      }
    }
    const row = pool.filter(product => chosen.has(product));
    row.forEach(product => { shown.add(product.id); shownLines.add(perfumeLine(product)); });
    return row;
  };
  // The themed rows choose first so they stay full; the tabs show what they left.
  const collections = [
    { id: "verano", title: "PERFUMES PARA EL VERANO", products: pick(product => hasAttribute(product, CATALOG_ATTRIBUTE_KEYS.olfactoryFamily, SUMMER_FAMILIES)) },
    { id: "mujer", title: "PERFUMES PARA MUJER", products: pick(product => hasAttribute(product, CATALOG_ATTRIBUTE_KEYS.gender, ["femenino"])) },
  ].filter(collection => collection.products.length);
  const scentGroups = [
    { label: "Todos", products: pick(() => true) },
    // A tab with a single perfume reads as an empty shelf (mobile review 31/12).
    ...SCENT_GROUPS.map(({ label, families }) => ({ label, products: pick(product => hasAttribute(product, CATALOG_ATTRIBUTE_KEYS.olfactoryFamily, families)) })).filter(group => group.products.length > 1),
  ].filter(group => group.products.length);
  return { scentGroups, collections };
}

export function getHomeScentGroups(products: PublicProduct[], order: readonly string[] = [], viewed: readonly string[] = []) {
  return planHomePerfumeRows(products, order, viewed).scentGroups;
}

export function getHomeCollections(products: PublicProduct[], order: readonly string[] = [], viewed: readonly string[] = []) {
  return planHomePerfumeRows(products, order, viewed).collections;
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
