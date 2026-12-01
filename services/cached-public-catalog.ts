import { cache } from "react";
import { unstable_cache } from "next/cache";
import { publicCatalogCacheOptions } from "@/lib/catalog/public-catalog-revalidation";
import { MATE_CATALOG_CATEGORIES, mateCategoriesWithProducts } from "@/lib/catalog/mate-filters";
import { selectRelatedProducts } from "@/lib/catalog/related-products";
import { getCatalogPublicationsOrThrow, getProductBySlug, type PublicProduct } from "@/services/products";

// Product page reads (TTFB 01/12). Same tag and fallback as the cart/suggestion routes: admin product, price, stock,
// purchase, order and sale writes expire the tag at once (revalidateProducts / revalidateAfterWrite); other changes
// (e.g. stock taken by a checkout) show within 60 s, and checkout keeps validating price and stock on the server.
// A failed read throws, so it is never cached.
const readCachedCatalog = unstable_cache(getCatalogPublicationsOrThrow, ["public-catalog-publications-v1"], publicCatalogCacheOptions);

/** One read per request (generateMetadata and the page share it). Null means not found; a database error throws. */
export const getPublicProductBySlug = cache(unstable_cache(getProductBySlug, ["public-product-by-slug-v1"], publicCatalogCacheOptions));

/** Related products from the cached catalog. Without a catalog the section is simply not shown. */
export const getRelatedProducts = cache(async (product: PublicProduct): Promise<PublicProduct[]> => {
  try {
    return selectRelatedProducts(product, await readCachedCatalog());
  } catch {
    return [];
  }
});

/** Mates menu entries that have products (owner decision 01/12). If the catalog cannot be read, the full menu. */
export const getMateMenuCategories = cache(async () => {
  try {
    return mateCategoriesWithProducts((await readCachedCatalog()).filter((product) => product.category === "mates"));
  } catch {
    return MATE_CATALOG_CATEGORIES;
  }
});
