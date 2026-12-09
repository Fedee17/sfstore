import type { Product } from "../../types/product.ts";
import { componentPublicationSlug, type CableConnector } from "./component-combos.ts";
import { displayedWebPrice, getWebTransferPrice } from "../web-transfer-pricing.ts";

export type PublicComponentOfferRow = {
  id: string; name: string; connector: string; head_slug: string; cable_slug: string;
  presentation_product: string; combo_list_price: number | string; combo_transfer_price: number | string; price_version: string;
  image_id?: string | null; image_url?: string | null; image_alt?: string | null;
  image_gallery?: {id:string;url:string;alt:string|null;sort_order:number;is_primary:boolean}[];
};
/** Availability is a projection of physical stock; this creates no inventory identity. */
export function projectComponentPublications(physical: Product[], offers: PublicComponentOfferRow[]): Product[] {
  const bySlug = new Map(physical.map(p => [p.slug, p])), seen = new Set<string>();
  return offers.flatMap(row => {
    if (row.connector !== "cc" && row.connector !== "lightning") return [];
    const connector: CableConnector = row.connector, head = bySlug.get(row.head_slug), cable = bySlug.get(row.cable_slug);
    const price = Number(row.combo_list_price), target = Number(row.combo_transfer_price);
    const slug = componentPublicationSlug(row.presentation_product, connector);
    if (seen.has(slug)) throw new Error("DUPLICATE_COMPONENT_PUBLICATION");
    seen.add(slug);
    if (!head || !cable || head.id === cable.id || !row.price_version || !Number.isFinite(price) || price <= 0 || !Number.isInteger(price) || target !== displayedWebPrice(getWebTransferPrice(price))) return [];
    if (![head.stock, cable.stock].every(n => Number.isSafeInteger(n) && n >= 0)) return [];
    // No stock of its own: when either piece runs out the combo leaves the store instead of showing «sin stock».
    if (Math.min(head.stock, cable.stock) < 1) return [];
    const name = row.name.trim();
    if (!name) return [];
    // Never borrow a component/other connector photo. Ambiguous metadata fails closed.
    const candidate = row.image_id && row.image_url?.trim();
    const reused = candidate && offers.some(other => other !== row && other.presentation_product === row.presentation_product &&
      other.connector !== connector && (other.image_id === row.image_id || other.image_url?.trim() === candidate || other.image_gallery?.some(i => i.id === row.image_id || i.url === candidate)));
    const imageUrl = candidate && !reused && /^https:\/\//i.test(candidate) ? candidate : null;
    const imageAlt = imageUrl ? `${name}${row.image_alt?.trim() ? ` — ${row.image_alt.trim()}` : ""}` : null;
    const gallery = (Array.isArray(row.image_gallery) ? row.image_gallery : []).filter(image =>
      /^https:\/\//i.test(image.url) && !offers.some(other => other !== row && other.presentation_product === row.presentation_product && other.connector !== connector &&
        (other.image_url === image.url || other.image_gallery?.some(i => i.id === image.id || i.url === image.url))));
    return [{
      id: `combo:${row.presentation_product}:${connector}`, kind: "combo", slug, name,
      category: head.category, categoryId: head.categoryId, categoryName: head.categoryName,
      featured: false, stock: Math.min(head.stock, cable.stock), price, transferPrice: target,
      shortDescription: `Cabezal y cable ${connector === "cc" ? "USB-C a USB-C" : "USB-C a Lightning"}. Más barato que comprarlos por separado.`,
      description: "Incluye el cabezal y el cable indicados, los mismos que se venden sueltos.",
      imagePlaceholder: connector === "cc" ? "C/C" : "C/L", primaryImageUrl: imageUrl, primaryImageAlt: imageAlt,
      images: gallery.length ? gallery : imageUrl ? [{url:imageUrl,alt:imageAlt,sort_order:0,is_primary:true}] : [],
      combo: { presentationId: row.presentation_product, connector, priceVersion: row.price_version, recipeName: row.name, head, cable },
    }];
  });
}
