import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { redirect } from "next/navigation";
import { MobileCatalogFilters } from "@/components/catalog/mobile-catalog-filters";
import { CatalogSidebar } from "@/components/catalog/catalog-sidebar";
import { ProductGrid } from "@/components/product-grid";
import { withPerfumeCardNotes } from "@/lib/catalog/perfume-card-notes";
import { CatalogActiveFilters, CatalogBackLink, CatalogEmptyState, CatalogFrame, CatalogStockControl, catalogStyles } from "@/components/catalog/catalog-frame";
import {
  PERFUME_CATALOG_CATEGORIES,
  isRetiredPerfumeCategory,
  normalizePerfumeCategory,
  publicationHasCatalogAttribute,
} from "@/lib/catalog/perfume-filters";
import { ALL_PERFUMES, matchesPerfumeFilters, perfumeFilterValues, perfumeFiltersByCategory } from "@/lib/catalog/perfume-catalog-filters";
import { CATALOG_ATTRIBUTE_KEYS } from "@/lib/catalog/attribute-config";
import { getPublicProductsByCategory } from "@/services/cached-public-catalog";
import { getCatalogPopularity } from "@/services/product-popularity";
import { CATALOG_STOCK_OPTIONS, CATALOG_STOCK_PARAM, matchesCatalogStock, orderCatalog, parseCatalogOrder, parseCatalogStock } from "@/lib/catalog/availability-order";
import { CatalogSortControl } from "@/components/catalog/catalog-sort-control";

// The canonical drops filter and order parameters: every combination is the same catalog.
export const metadata: Metadata = pageMetadata({
  path: "/perfumes",
  title: "Perfumes importados y árabes",
  description: "Perfumes dulces, frescos, intensos y elegantes. Te ayudamos a elegir el aroma ideal para vos o para regalar.",
});

type PerfumesSearchParams = Record<string, string | undefined>;

type PerfumesPageProps = {
  searchParams?: Promise<PerfumesSearchParams>;
};

export default async function PerfumesPage({ searchParams }: PerfumesPageProps) {
  const params = (await searchParams) ?? {};
  const query = new URLSearchParams();
  let removedRetiredCategory = false;
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if ((key === "categoria" || key === "estilo") && isRetiredPerfumeCategory(value)) {
      removedRetiredCategory = true;
      continue;
    }
    query.set(key, value);
  }
  if (removedRetiredCategory) {
    const search = query.toString();
    redirect(search ? `/perfumes?${search}` : "/perfumes");
  }

  const selectedCategory = normalizePerfumeCategory(
    params.categoria ?? params.estilo ?? "",
  );
  const selectedCategoryItem = PERFUME_CATALOG_CATEGORIES.find(
    (category) => category.matchValue === selectedCategory,
  );
  const isArabicCatalog = selectedCategoryItem?.hrefValue === "arabe";
  const [products, popularity] = await Promise.all([getPublicProductsByCategory("perfumes"), getCatalogPopularity()]);
  const filtersByCategory = perfumeFiltersByCategory(products);
  const order = parseCatalogOrder(params.orden);
  const stock = parseCatalogStock(params[CATALOG_STOCK_PARAM]);
  const filteredProducts = products.filter((product) =>
    (!selectedCategory || publicationHasCatalogAttribute(product, CATALOG_ATTRIBUTE_KEYS.commercialCategory, selectedCategory)) &&
    matchesCatalogStock(product, stock) &&
    matchesPerfumeFilters(product, query));

  function hrefWith(param: string, value: string | null) {
    const next = new URLSearchParams(query);
    if (value) next.set(param, value);
    else next.delete(param);
    return next.size ? `/perfumes?${next}` : "/perfumes";
  }
  const stockItems = [
    { label: "Todos", href: hrefWith(CATALOG_STOCK_PARAM, null), active: !stock },
    ...CATALOG_STOCK_OPTIONS.map(({ label, value }) => ({ label, href: hrefWith(CATALOG_STOCK_PARAM, value), active: stock === value })),
  ];
  const activeFilters = (filtersByCategory[selectedCategoryItem?.matchValue ?? ALL_PERFUMES] ?? []).flatMap(({ param, options }) => {
    const chosen = options.find(({ value }) => value === query.get(param));
    return chosen ? [{ label: chosen.label, href: hrefWith(param, null) }] : [];
  });

  // Next to the filters button on phones, next to the stock switch on desktop.
  const sortControl = filteredProducts.length > 1 ? <CatalogSortControl basePath="/perfumes" params={params} order={order} /> : null;
  // Clearing takes off filters and stock; category and order stay.
  const cleared = new URLSearchParams([...query].filter(([key]) => key === "categoria" || key === "estilo" || key === "orden"));

  // Owner decision 01/12: without a category the page title is enough; no «Todos los perfumes» subtitle.
  const showSubtitle = !isArabicCatalog && Boolean(selectedCategoryItem);

  return (
    <CatalogFrame>
      <section className="storefront-catalog mx-auto max-w-6xl px-5 py-6 sm:px-8 lg:py-8">
        <header className={`${catalogStyles.divider} min-w-0 pb-4 lg:pb-5`}>
          <h1 className={`${catalogStyles.title} catalog-title break-words`}>{isArabicCatalog ? "Perfumes Árabes" : "Perfumes importados"}</h1>
          <p className={`${catalogStyles.lead} mt-2 max-w-xl text-sm leading-6 sm:text-base`}>
            Encontrá tu próxima fragancia por estilo, intensidad u ocasión.
          </p>
        </header>

        {selectedCategoryItem ? (
          <CatalogBackLink href="/perfumes" label="Todos los perfumes" mobileOnly />
        ) : null}

        <MobileCatalogFilters basePath="/perfumes" categories={PERFUME_CATALOG_CATEGORIES} filtersByCategory={filtersByCategory} selectedCategory={selectedCategory}
          productValues={products.filter((product) => matchesCatalogStock(product, stock)).map(perfumeFilterValues)}>{sortControl}</MobileCatalogFilters>

        <div className="mt-4 grid min-w-0 gap-5 lg:mt-5 lg:grid-cols-[210px_minmax(0,1fr)] lg:items-start">
          <aside className={`${catalogStyles.panel} hidden min-w-0 rounded-2xl p-3 lg:block`}>
            <CatalogSidebar
              ariaLabel="Categorías comerciales de perfumes"
              basePath="/perfumes"
              categories={PERFUME_CATALOG_CATEGORIES}
              filtersByCategory={filtersByCategory}
              selectedCategory={selectedCategory}
              compactFilters
            />
          </aside>

          <div className="min-w-0">
            {showSubtitle && selectedCategoryItem ? <div className={`${catalogStyles.divider} min-w-0 pb-2`}>
              <h2 className={`${catalogStyles.subtitle} break-words text-2xl leading-tight lg:text-[1.75rem]`}>
                {selectedCategoryItem.label}
              </h2>
            </div> : null}

            <div className={`flex min-w-0 flex-wrap items-center gap-2${showSubtitle ? " mt-3" : ""}`}>
              <CatalogStockControl items={stockItems} />
              {sortControl ? <div className="ms-auto hidden lg:block">{sortControl}</div> : null}
            </div>
            <CatalogActiveFilters items={activeFilters} />

            {filteredProducts.length > 0 ? (
              <ProductGrid products={withPerfumeCardNotes(orderCatalog(filteredProducts, order, popularity))} label="Perfume" presentation="catalog" />
            ) : (
              <CatalogEmptyState title="No encontramos productos con esa combinación." text="Probá sacando algún filtro o volvé a ver toda la categoría." href={cleared.size ? `/perfumes?${cleared}` : "/perfumes"} action="Limpiar filtros" titleAs={showSubtitle ? "h3" : "h2"} />
            )}
          </div>
        </div>
      </section>
    </CatalogFrame>
  );
}
