import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { MobileCatalogFilters } from "@/components/catalog/mobile-catalog-filters";
import { CatalogSidebar } from "@/components/catalog/catalog-sidebar";
import { ProductGrid } from "@/components/product-grid";
import { CatalogBackLink, CatalogEmptyState, CatalogFilterChips, CatalogFrame, catalogStyles } from "@/components/catalog/catalog-frame";
import {
  MATE_CATALOG_CATEGORIES,
  MATE_FILTER_KEYS,
  mateCategoriesWithProducts,
  mateFiltersByCategory,
  normalizeMateCategory,
} from "@/lib/catalog/mate-filters";
import {
  CATALOG_ATTRIBUTE_KEYS,
  type CatalogAttributeKey,
} from "@/lib/catalog/attribute-config";
import { mobileFilterHref } from "@/lib/catalog/mobile-filter-state";
import { publicationHasCatalogAttribute } from "@/lib/catalog/perfume-filters";
import { MATERO_ACCESSORIES_CATEGORY } from "@/lib/catalog/matero-taxonomy";
import { publicCategoryLabels } from "@/lib/catalog/public-product-visibility";
import { getPublicProductsByCategory } from "@/services/cached-public-catalog";
import { getCatalogPopularity } from "@/services/product-popularity";
import { orderCatalog, parseCatalogOrder } from "@/lib/catalog/availability-order";
import { CatalogSortControl } from "@/components/catalog/catalog-sort-control";

// The canonical drops filter and order parameters: every combination is the same catalog.
export const metadata: Metadata = pageMetadata({
  path: "/mates",
  title: publicCategoryLabels.mates,
  description: "Mates, termos, yerbas, bombillas y accesorios para armar tu ritual o resolver un regalo con identidad argentina.",
});

type MatesSearchParams = {
  categoria?: string;
  tipo?: string;
  color?: string;
  material?: string;
  uso?: string;
  capacidad?: string;
  trabajo?: string;
  incluye?: string;
  ocasion?: string;
  nivel?: string;
  estilo?: string;
  peso?: string;
  tamano?: string;
  personalizacion?: string;
  subcategoria?: string;
  orden?: string;
  [key: string]: string | undefined;
};

type MatesPageProps = {
  searchParams?: Promise<MatesSearchParams>;
};

export default async function MatesPage({ searchParams }: MatesPageProps) {
  const params = (await searchParams) ?? {};
  const selectedCategory = normalizeMateCategory(params.categoria ?? "");
  const selectedCategoryItem = MATE_CATALOG_CATEGORIES.find(
    (category) => category.matchValue === selectedCategory,
  );
  const [products, popularity] = await Promise.all([getPublicProductsByCategory("mates"), getCatalogPopularity()]);
  const categories = mateCategoriesWithProducts(products);
  const filtersByCategory = mateFiltersByCategory(products);
  // Owner decision 01/12: Accesorios materos shows its subcategories as chips instead of the sidebar/mobile sheet.
  const subcategoryGroup = selectedCategory === MATERO_ACCESSORIES_CATEGORY ? filtersByCategory[MATERO_ACCESSORIES_CATEGORY]?.[0] : undefined;
  const showSidebar = !subcategoryGroup && (!selectedCategoryItem || Boolean(filtersByCategory[selectedCategoryItem.matchValue]?.length));
  const subcategoryHref = (value: string) => {
    const query = new URLSearchParams({ categoria: selectedCategoryItem?.hrefValue ?? MATERO_ACCESSORIES_CATEGORY });
    if (value) query.set("subcategoria", value);
    if (params.orden) query.set("orden", params.orden);
    return `/mates?${query}`;
  };
  const order = parseCatalogOrder(params.orden);
  const candidateAttributeFilters: [CatalogAttributeKey, string | undefined][] =
    selectedCategory === "mates"
      ? [
          [CATALOG_ATTRIBUTE_KEYS.mateType, params.tipo],
          [CATALOG_ATTRIBUTE_KEYS.material, params.material],
          [CATALOG_ATTRIBUTE_KEYS.color, params.color],
          [CATALOG_ATTRIBUTE_KEYS.useCase, params.uso],
        ]
      : selectedCategory === MATERO_ACCESSORIES_CATEGORY
        ? [[CATALOG_ATTRIBUTE_KEYS.materoAccessoryType, params.subcategoria]]
        : [];
  const activeAttributeFilters = candidateAttributeFilters.filter(
    (entry): entry is [CatalogAttributeKey, string] => Boolean(entry[1]),
  );
  const filteredProducts = products.filter((product) => {
    const matchesCategory = selectedCategory
      ? (product.categorySlug ?? product.category) === selectedCategory
      : true;

    // A family matches when any of its variants does.
    return matchesCategory && activeAttributeFilters.every(([key, value]) =>
      publicationHasCatalogAttribute(product, key, value),
    );
  });

  const keptOrder = new URLSearchParams(params.orden ? { orden: params.orden } : {});
  const categoryChips = subcategoryGroup ? null : <CatalogFilterChips label="Categorías" items={[
    { label: "Todos", href: mobileFilterHref("/mates", undefined, [], {}, keptOrder), active: !selectedCategoryItem },
    ...categories.map((category) => ({
      label: category.label,
      href: mobileFilterHref("/mates", category, [], {}, keptOrder),
      active: category.matchValue === selectedCategory,
    })),
  ]} />;
  // Filter values of each product, so the phone sheet says how many a combination gives before applying it.
  const productValues = products.filter((product) => (product.categorySlug ?? product.category) === selectedCategory).map((product) =>
    Object.fromEntries((filtersByCategory[selectedCategory] ?? []).map((group) => [group.param, group.options
      .filter((option) => MATE_FILTER_KEYS[group.param] && publicationHasCatalogAttribute(product, MATE_FILTER_KEYS[group.param], option.value)).map((option) => option.value)])));
  const sortControl = filteredProducts.length > 1 ? <CatalogSortControl basePath="/mates" params={params} order={order} /> : null;

  return (
    <CatalogFrame>
      <section className="storefront-catalog mx-auto max-w-6xl px-5 py-6 sm:px-8 lg:py-8">
        <header className={`${catalogStyles.divider} min-w-0 pb-4 lg:pb-5`}>
          <h1 className={`${catalogStyles.title} catalog-title break-words`}>{selectedCategoryItem?.label ?? publicCategoryLabels.mates}</h1>
          {!selectedCategoryItem || selectedCategory === MATERO_ACCESSORIES_CATEGORY ? <p className={`${catalogStyles.lead} mt-2 max-w-xl text-sm leading-6 sm:text-base`}>
            {selectedCategory === MATERO_ACCESSORIES_CATEGORY
              ? "Bombillones, latas, porta mates y todo lo que acompaña tu mate, para usar o para regalar."
              : "Mates, termos, bombillas, yerbas y accesorios para todos los días o para regalar."}
          </p> : null}
        </header>

        {/* Phones show every category in one row, the chosen one marked (mobile review 31/12); the back link stays for
            Accesorios materos, whose row holds its subcategories, and for desktop pages without the sidebar. */}
        {categoryChips ? <div className="lg:hidden">{categoryChips}</div> : null}
        {selectedCategoryItem && !showSidebar ? (
          <div className={subcategoryGroup ? "" : "hidden lg:block"}><CatalogBackLink href="/mates" label="Todo matero" /></div>
        ) : null}

        {subcategoryGroup ? <CatalogFilterChips label="Subcategorías" items={[
          { label: "Todos", href: subcategoryHref(""), active: !params.subcategoria },
          ...subcategoryGroup.options.map((option) => ({ label: option.label, href: subcategoryHref(option.value), active: params.subcategoria === option.value })),
        ]} /> : <MobileCatalogFilters basePath="/mates" categories={categories} filtersByCategory={filtersByCategory} selectedCategory={selectedCategory} categoryChips productValues={productValues}>{sortControl}</MobileCatalogFilters>}

        <div className={`mt-4 grid min-w-0 gap-5 lg:mt-5 lg:items-start ${showSidebar ? "lg:grid-cols-[210px_minmax(0,1fr)]" : ""}`}>
          {showSidebar ? <aside className={`${catalogStyles.panel} hidden min-w-0 rounded-2xl p-3 lg:block`}>
            <CatalogSidebar
              ariaLabel="Categorías de mates"
              basePath="/mates"
              categories={categories}
              filtersByCategory={filtersByCategory}
              selectedCategory={selectedCategory}
              compactFilters
            />
          </aside> : null}

          <div className="min-w-0">
            {sortControl ? <div className={subcategoryGroup ? "mb-3" : "mb-3 hidden lg:block"}>{sortControl}</div> : null}

            {filteredProducts.length > 0 ? (
              <ProductGrid products={orderCatalog(filteredProducts, order, popularity)} label="Mate" priceMode="compact" presentation="catalog" />
            ) : (
              <CatalogEmptyState title="No encontramos productos con esa combinación." text="Probá sacando algún filtro o volvé a ver toda la categoría." href="/mates" action="Limpiar filtros" />
            )}
          </div>
        </div>
      </section>
    </CatalogFrame>
  );
}
