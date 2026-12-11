import type {
  CatalogCategoryOption,
  CatalogFilterGroup,
} from "@/components/catalog/catalog-sidebar";
import {
  CATALOG_ATTRIBUTE_KEYS,
  getCatalogAttributeField,
  getCatalogAttributeValues,
  MATE_COLOR_OPTIONS,
  MATE_MATERIAL_OPTIONS,
  MATE_TYPE_OPTIONS,
  MATE_USE_CASE_OPTIONS,
} from "@/lib/catalog/attribute-config";
import { normalizeTaxonomyValue } from "@/lib/product-taxonomy";
import { MATERO_ACCESSORIES_CATEGORY, MATERO_SUBCATEGORIES, materoMenuSlug } from "@/lib/catalog/matero-taxonomy";

// Menu entries come from the shared matero taxonomy, in its order.
export const MATE_CATALOG_CATEGORIES: CatalogCategoryOption[] = MATERO_SUBCATEGORIES.flatMap(({ slug, menu }) =>
  menu ? [{ label: menu.label, hrefValue: menu.hrefValue, matchValue: slug }] : []);

export const MATE_FILTERS_BY_CATEGORY: Record<string, CatalogFilterGroup[]> = {
  mates: [
    {
      label: "Tipo",
      param: "tipo",
      options: [...MATE_TYPE_OPTIONS],
    },
    {
      label: "Material",
      param: "material",
      options: [...MATE_MATERIAL_OPTIONS],
    },
    {
      label: "Color",
      param: "color",
      options: [...MATE_COLOR_OPTIONS],
    },
    {
      label: "Uso",
      param: "uso",
      options: [...MATE_USE_CASE_OPTIONS],
    },
  ],
};

type FilterablePublication = {
  category?: string | null;
  categorySlug?: string | null;
  attributes?: { name: string; value: string }[] | null;
  variants?: FilterablePublication[];
};

/**
 * Owner decision 01/12: Accesorios materos get a «Subcategoría» filter listing only the subcategories loaded among
 * its products (a family counts through any of its variants), in the approved order; none loaded, no filter.
 */
export function mateFiltersByCategory(products: readonly FilterablePublication[]): Record<string, CatalogFilterGroup[]> {
  const key = CATALOG_ATTRIBUTE_KEYS.materoAccessoryType;
  const loaded = new Set(products.filter((product) => (product.categorySlug ?? product.category) === MATERO_ACCESSORIES_CATEGORY)
    .flatMap((product) => [product, ...(product.variants ?? [])])
    .flatMap((sku) => getCatalogAttributeValues(sku.attributes, key)));
  const options = (getCatalogAttributeField(key)?.options ?? []).filter((option) => loaded.has(option.value));
  return options.length
    ? { ...MATE_FILTERS_BY_CATEGORY, [MATERO_ACCESSORIES_CATEGORY]: [{ label: "Subcategoría", param: "subcategoria", options: [...options] }] }
    : MATE_FILTERS_BY_CATEGORY;
}

type CategorizedPublication = { category?: string | null; categorySlug?: string | null };

/** /mates filter: a publication is listed under the menu entry of its subcategory; no category selected lists all. */
export function matchesMateCategory(product: CategorizedPublication, selectedCategory: string) {
  return !selectedCategory || materoMenuSlug(product.categorySlug ?? product.category) === selectedCategory;
}

/** Owner decision 01/12: menu entries with at least one published product (same match as the /mates page filter). */
export function mateCategoriesWithProducts(products: readonly CategorizedPublication[]) {
  return MATE_CATALOG_CATEGORIES.filter((category) => products.some((product) => matchesMateCategory(product, category.matchValue)));
}

export function normalizeMateCategory(value: string) {
  const normalized = normalizeTaxonomyValue(value);
  const category = MATE_CATALOG_CATEGORIES.find(
    (item) =>
      item.hrefValue === normalized || item.matchValue === normalized,
  );

  return category?.matchValue ?? normalized;
}
