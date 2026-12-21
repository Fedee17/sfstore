import "server-only";

import { bannerDestinations, type PublishedProduct } from "@/lib/admin/home-banner-view";
import { PERFUME_CATALOG_CATEGORIES } from "@/lib/catalog/perfume-filters";
import { getMateMenuCategories, getPublicCatalog } from "@/services/cached-public-catalog";

/**
 * Where a banner button can lead: the store menu (Mates only with the categories that have products, like the header)
 * and the published products. An empty product list means the catalog could not be read, not that nothing is published.
 */
export async function bannerLinkOptions() {
  const [mateCategories, catalog] = await Promise.all([getMateMenuCategories(), getPublicCatalog()]);
  const products: PublishedProduct[] = catalog.map(product => ({ name: product.name, slug: product.slug }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  return { destinations: bannerDestinations({ perfumeCategories: PERFUME_CATALOG_CATEGORIES, mateCategories }), products };
}
