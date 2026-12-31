import type {
  CatalogCategoryOption,
  CatalogFilterGroup,
  CatalogFilterOption,
} from "@/components/catalog/catalog-sidebar";
import {
  CATALOG_ATTRIBUTE_KEYS,
  getCatalogAttributeField,
  getCatalogAttributeValues,
  MATE_COLOR_OPTIONS,
  MATE_MATERIAL_OPTIONS,
  MATE_TYPE_OPTIONS,
  MATE_USE_CASE_OPTIONS,
  type CatalogAttributeKey,
} from "@/lib/catalog/attribute-config";
import { normalizeTaxonomyValue } from "@/lib/product-taxonomy";
import { MATERO_ACCESSORIES_CATEGORY, MATERO_SUBCATEGORIES } from "@/lib/catalog/matero-taxonomy";

// Menu entries come from the shared matero taxonomy, in its order.
export const MATE_CATALOG_CATEGORIES: CatalogCategoryOption[] = MATERO_SUBCATEGORIES.flatMap(({ slug, menu }) =>
  menu ? [{ label: menu.label, hrefValue: menu.hrefValue, matchValue: slug }] : []);

const MATE_FILTER_GROUPS: CatalogFilterGroup[] = [
  { label: "Tipo", param: "tipo", options: [...MATE_TYPE_OPTIONS] },
  { label: "Material", param: "material", options: [...MATE_MATERIAL_OPTIONS] },
  { label: "Color", param: "color", options: [...MATE_COLOR_OPTIONS] },
  { label: "Uso", param: "uso", options: [...MATE_USE_CASE_OPTIONS] },
];

type FilterablePublication = {
  category?: string | null;
  categorySlug?: string | null;
  attributes?: { name: string; value: string }[] | null;
  variants?: FilterablePublication[];
};

export const MATE_FILTER_KEYS: Record<string, CatalogAttributeKey> = {
  tipo: CATALOG_ATTRIBUTE_KEYS.mateType,
  material: CATALOG_ATTRIBUTE_KEYS.material,
  color: CATALOG_ATTRIBUTE_KEYS.color,
  uso: CATALOG_ATTRIBUTE_KEYS.useCase,
};

/**
 * Only options that return at least one product are offered (mobile review 31/12: «Suela» and «Marrón» gave none).
 * Owner decision 01/12: Accesorios materos get a «Subcategoría» filter listing only the subcategories loaded among
 * its products (a family counts through any of its variants), in the approved order; none loaded, no filter.
 */
export function mateFiltersByCategory(products: readonly FilterablePublication[]): Record<string, CatalogFilterGroup[]> {
  const withProducts = (category: string, key: CatalogAttributeKey, options: readonly CatalogFilterOption[]) => {
    const loaded = new Set(products.filter((product) => (product.categorySlug ?? product.category) === category)
      .flatMap((product) => [product, ...(product.variants ?? [])])
      .flatMap((sku) => getCatalogAttributeValues(sku.attributes, key)));
    return options.filter((option) => loaded.has(option.value));
  };
  const accessoryKey = CATALOG_ATTRIBUTE_KEYS.materoAccessoryType;
  const groups: Record<string, CatalogFilterGroup[]> = {
    mates: MATE_FILTER_GROUPS.map((group) => ({ ...group, options: withProducts("mates", MATE_FILTER_KEYS[group.param], group.options) })),
    [MATERO_ACCESSORIES_CATEGORY]: [{ label: "Subcategoría", param: "subcategoria", options: withProducts(MATERO_ACCESSORIES_CATEGORY, accessoryKey, getCatalogAttributeField(accessoryKey)?.options ?? []) }],
  };
  return Object.fromEntries(Object.entries(groups)
    .map(([category, list]) => [category, list.filter((group) => group.options.length)] as const)
    .filter(([, list]) => list.length));
}

/** Owner decision 01/12: menu entries with at least one published product (same match as the /mates page filter). */
export function mateCategoriesWithProducts(products: readonly { category?: string | null; categorySlug?: string | null }[]) {
  const present = new Set(products.map((product) => product.categorySlug ?? product.category));
  return MATE_CATALOG_CATEGORIES.filter((category) => present.has(category.matchValue));
}

export function normalizeMateCategory(value: string) {
  const normalized = normalizeTaxonomyValue(value);
  const category = MATE_CATALOG_CATEGORIES.find(
    (item) =>
      item.hrefValue === normalized || item.matchValue === normalized,
  );

  return category?.matchValue ?? normalized;
}
