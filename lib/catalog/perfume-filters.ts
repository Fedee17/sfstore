import type { CatalogCategoryOption } from "@/components/catalog/catalog-sidebar";
import {
  getCatalogAttributeValues,
  normalizeCatalogAttributeValue,
  PERFUME_COMMERCIAL_CATEGORY_OPTIONS,
} from "@/lib/catalog/attribute-config";
import type { CatalogAttributeKey } from "@/lib/catalog/attribute-config";
import { normalizeTaxonomyValue } from "@/lib/product-taxonomy";

const retiredPerfumeCategories = new Set(["disenador", "de-disenador", "nicho", "otro"]);

export function isRetiredPerfumeCategory(value: string) {
  return retiredPerfumeCategories.has(normalizeTaxonomyValue(value));
}

export const PERFUME_CATALOG_CATEGORIES: CatalogCategoryOption[] =
  PERFUME_COMMERCIAL_CATEGORY_OPTIONS
    .filter(({ value }) => !retiredPerfumeCategories.has(value))
    .map((item) => ({
      label: item.label,
      hrefValue: item.value,
      matchValue: item.value,
    }));

type FilterablePublication = {
  attributes?: { name: string; value: string }[] | null;
  variants?: FilterablePublication[];
};

/** A family publication matches when any of its SKUs does: its variants may differ, for example in volume. */
export function publicationHasCatalogAttribute(product: FilterablePublication, key: CatalogAttributeKey, value: string) {
  const wanted = normalizeCatalogAttributeValue(value);
  return [product, ...(product.variants ?? [])].some((sku) => getCatalogAttributeValues(sku.attributes, key).includes(wanted));
}

const legacyCategoryValues = new Map(
  PERFUME_COMMERCIAL_CATEGORY_OPTIONS.map((item) => [
    normalizeTaxonomyValue(item.label),
    item.value,
  ]),
);

export function normalizePerfumeCategory(value: string) {
  const normalized = normalizeTaxonomyValue(value);
  const directMatch = PERFUME_CATALOG_CATEGORIES.find(
    (item) => item.hrefValue === normalized,
  );

  return directMatch?.matchValue ?? legacyCategoryValues.get(normalized) ?? normalized;
}
