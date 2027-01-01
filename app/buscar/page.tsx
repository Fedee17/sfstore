import Link from "next/link";
import { headers } from "next/headers";
import { after } from "next/server";
import { isAdminVisitor } from "@/lib/admin-session";
import { isLikelyBot, searchDemandOutcome, searchDemandTerm } from "@/lib/catalog/search-demand";
import { recordSearchDemand } from "@/services/search-demand";
import { ProductGrid } from "@/components/product-grid";
import { withPerfumeCardNotes } from "@/lib/catalog/perfume-card-notes";
import { CatalogFrame, catalogStyles } from "@/components/catalog/catalog-frame";
import { searchProductsWithRecovery } from "@/lib/catalog/search";
import { getPublicCatalog } from "@/services/cached-public-catalog";
import { getCatalogPopularity } from "@/services/product-popularity";
import { AnalyticsView } from "@/components/analytics-view";
import { CatalogSortControl } from "@/components/catalog/catalog-sort-control";
import { availableWithPhoto, orderCatalog, parseCatalogOrder } from "@/lib/catalog/availability-order";
import { pageMetadata } from "@/lib/seo/metadata";

// Result pages depend on the typed term: out of the index, links still followed.
export const metadata = pageMetadata({
  path: "/buscar",
  title: "Buscar productos",
  description: "Buscá perfumes, mates, termos y accesorios de SFSTORE Importados por nombre o marca.",
  indexable: false,
});

const alternativesLimit = 4;

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ buscar?: string | string[]; orden?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = (Array.isArray(params.buscar) ? params.buscar[0] : params.buscar ?? "").trim();
  const order = parseCatalogOrder(params.orden);
  const [catalog, popularity] = await Promise.all([getPublicCatalog(), getCatalogPopularity()]);
  const { products, recovered } = searchProductsWithRecovery(catalog, query);
  // CONV-02: a search with no results still offers a way on: available products with a photo, featured first.
  const alternatives = products.length ? [] : availableWithPhoto(catalog, alternativesLimit);
  // Every search (owner request 11/12/2026): normalized term only, recorded after the response; crawlers and router
  // prefetches are skipped.
  const demandTerm = query ? searchDemandTerm(query) : null;
  const outcome = searchDemandOutcome(products.length, recovered);
  if (demandTerm) {
    const request = await headers();
    const prefetch = request.get("next-router-prefetch") !== null || request.get("purpose") === "prefetch";
    if (!prefetch && !isLikelyBot(request.get("user-agent")) && !(await isAdminVisitor())) after(() => recordSearchDemand(demandTerm, outcome));
  }

  return (
    <CatalogFrame searchQuery={query}>
      <section className="storefront-catalog mx-auto max-w-6xl px-5 py-10 sm:px-8">
        {query ? <AnalyticsView event="catalog_search" identity="search-results" params={{ result_count: products.length }} /> : null}
        <h1 className={`${catalogStyles.title} catalog-title break-words`}>
          {query ? `Resultados para “${query}”` : "Todos los productos"}
        </h1>
        <div className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-2">
          <p className={`${catalogStyles.count} text-sm`}>{products.length} {products.length === 1 ? "producto encontrado" : "productos encontrados"}</p>
          {products.length > 1 ? <CatalogSortControl basePath="/buscar" params={{ buscar: query }} order={order} /> : null}
        </div>
        {recovered ? <p className={`${catalogStyles.emptyText} mt-2 text-sm`}>No hubo coincidencias exactas. Te mostramos los productos más parecidos a tu búsqueda.</p> : null}
        {products.length ? <ProductGrid products={withPerfumeCardNotes(orderCatalog(products, order, popularity))} label="Producto" presentation="catalog" /> : (
          <>
            <div className={`${catalogStyles.panel} mt-8 rounded-2xl p-6`}>
              <h2 className={`${catalogStyles.heading} catalog-subtitle`}>No encontramos productos con esa búsqueda.</h2>
              <p className={`${catalogStyles.emptyText} mt-3`}>Probá con el nombre, la marca o una palabra más corta.</p>
              <Link href="/buscar" className={`${catalogStyles.primary} mt-5 inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold`}>Ver todos los productos</Link>
            </div>
            {alternatives.length ? <section aria-labelledby="search-alternatives" className="mt-10">
              <h2 id="search-alternatives" className={`${catalogStyles.heading} catalog-subtitle`}>Te pueden interesar</h2>
              <ProductGrid products={withPerfumeCardNotes(alternatives)} label="Sugerido" presentation="catalog" />
            </section> : null}
          </>
        )}
      </section>
    </CatalogFrame>
  );
}
