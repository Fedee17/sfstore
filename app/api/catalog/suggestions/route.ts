import { unstable_cache } from "next/cache";
import { publicCatalogCacheOptions } from "@/lib/catalog/public-catalog-revalidation";
import { searchProductsWithRecovery, normalizeSearch } from "@/lib/catalog/search";
import { publicationAvailable } from "@/lib/products/public-families";
import { getCatalogPublications } from "@/services/products";

const readSuggestionCatalog = unstable_cache(async () => {
  const products = await getCatalogPublications();
  if (!products.length) throw new Error("Catálogo de sugerencias no disponible");
  return products.map((product) => ({
    slug: product.slug, name: product.name, shortDescription: product.shortDescription,
    categoryName: product.categoryName, categorySlug: product.categorySlug, soldOut: !publicationAvailable(product),
    image: product.primaryImageUrl?.trim() || null,
    variants: product.variants?.map(({ name, variantLabel }) => ({ name, variantLabel })),
    attributes: product.attributes?.map(({ name, value }) => ({ name, value })),
  }));
}, ["public-catalog-suggestions-v4"], publicCatalogCacheOptions);

export async function GET(request: Request) {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (query.length < 2 || query.length > 80) return Response.json([]);

  try {
    const { products } = searchProductsWithRecovery(await readSuggestionCatalog(), query);
    const term = normalizeSearch(query);
    const soldOutLast = (list: typeof products) => [...list].sort((a, b) => Number(a.soldOut) - Number(b.soldOut));
    const direct = products.filter((product) => normalizeSearch(product.name).includes(term));
    const related = products.filter((product) => !normalizeSearch(product.name).includes(term));
    // A sold-out product named in the search keeps its place among the six; it is just shown after the available ones.
    const shown = soldOutLast([...soldOutLast(direct), ...soldOutLast(related)].slice(0, 6));
    return Response.json(shown.map(({ slug, name, soldOut, image }) => ({ slug, name, soldOut, image })));
  } catch {
    return Response.json([], { status: 503 });
  }
}
