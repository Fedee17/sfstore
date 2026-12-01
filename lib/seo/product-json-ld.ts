import type { Product } from "@/types/product";
import { getPublishedPaymentPrices } from "@/lib/products/payment-prices";
import { publicationAvailable } from "@/lib/products/public-families";
import { displayedWebPrice } from "@/lib/web-transfer-pricing";

type JsonLdProduct = Product & { primaryImageUrl?: string | null };

const availability = (product: Product) => `https://schema.org/${publicationAvailable(product) ? "InStock" : "OutOfStock"}`;

// The amount the page advertises and checkout charges: the cash price, rounded up to whole pesos as it is shown.
const advertisedPrice = (product: Product) => {
  const prices = getPublishedPaymentPrices(product);
  return prices ? displayedWebPrice(prices.cash) : null;
};

function offers(product: Product, url: string) {
  if (product.kind === "family") {
    const amounts = (product.variants ?? []).map(advertisedPrice).filter((amount): amount is number => amount !== null);
    if (!amounts.length) return null;
    return { "@type": "AggregateOffer", url, priceCurrency: "ARS", lowPrice: Math.min(...amounts), highPrice: Math.max(...amounts), offerCount: amounts.length, availability: availability(product) };
  }
  const price = advertisedPrice(product);
  return price === null ? null : { "@type": "Offer", url, priceCurrency: "ARS", price, availability: availability(product) };
}

/**
 * schema.org Product + Offer of a public product page. Without a valid published price there is no offer to state, so
 * nothing is published (fail closed). Serialize it with serializeJsonLd.
 */
export function buildProductJsonLd(product: JsonLdProduct, { siteUrl, description }: { siteUrl: string; description: string }) {
  const url = new URL(`/producto/${product.slug}`, siteUrl).href;
  const offer = offers(product, url);
  if (!offer) return null;
  const images = product.images?.length ? product.images.map((image) => image.url).filter(Boolean) : product.primaryImageUrl ? [product.primaryImageUrl] : [];
  const brand = product.attributes?.find(({ name }) => name === "Marca")?.value.trim();
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description,
    url,
    ...(images.length ? { image: images } : {}),
    ...(brand ? { brand: { "@type": "Brand", name: brand } } : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    offers: offer,
  };
}
