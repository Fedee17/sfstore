import type { PublicProduct } from "../../services/products";
import { publicationAvailable } from "../products/public-families";
import { hasValidWebPrice } from "../web-transfer-pricing";
import { isDecantProduct } from "./perfume-recommendation";

/** `homeNotes`: perfume note chips for the «Los más elegidos» card, computed on the server (owner decision 01/12). */
export type HomeFeaturedProduct = PublicProduct & { homePriceFrom?: boolean; homeNotes?: readonly { label: string; asset: string }[] };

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
