import { CATALOG_STOCK_PARAM } from "./availability-order.ts";
import type { CatalogCategoryOption, CatalogFilterGroup } from "@/components/catalog/catalog-sidebar";

// Chosen next to the product grid, not in the filter lists: changing a filter or the category keeps them.
const GRID_PARAMS = [CATALOG_STOCK_PARAM, "orden"];

/** Only existing options enter the draft/URL; the server remains the filter authority. */
export function readMobileFilterDraft(groups: CatalogFilterGroup[], params: URLSearchParams) {
  return Object.fromEntries(groups.flatMap((group) => {
    const value = params.get(group.param);
    return group.options.some((option) => option.value === value) ? [[group.param, value!]] : [];
  }));
}

export function mobileFilterHref(basePath: string, category: CatalogCategoryOption | undefined, groups: CatalogFilterGroup[], draft: Record<string, string>, current?: URLSearchParams) {
  const params = new URLSearchParams();
  if (category) params.set("categoria", category.hrefValue);
  for (const group of groups) {
    if (group.options.some((option) => option.value === draft[group.param])) {
      params.set(group.param, draft[group.param]);
    }
  }
  for (const param of GRID_PARAMS) {
    const value = current?.get(param);
    if (value) params.set(param, value);
  }
  return params.size ? `${basePath}?${params}` : basePath;
}

/** Products the draft would show, from the filter values of each one. */
export function countDraftMatches(products: Record<string, string[]>[], groups: CatalogFilterGroup[], draft: Record<string, string>, category?: string) {
  return products.filter((values) => (!category || values.categoria?.includes(category)) &&
    groups.every(({ param }) => !draft[param] || values[param]?.includes(draft[param]))).length;
}
