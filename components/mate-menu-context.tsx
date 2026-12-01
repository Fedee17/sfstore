"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { CatalogCategoryOption } from "@/components/catalog/catalog-sidebar";
import { MATE_CATALOG_CATEGORIES } from "@/lib/catalog/mate-filters";

// Owner decision 01/12: the header lists only the Mates subcategories with products. The root layout reads them on the
// server; without a provider the full menu is shown.
const MateMenuContext = createContext<readonly CatalogCategoryOption[]>(MATE_CATALOG_CATEGORIES);

export function MateMenuProvider({ categories, children }: { categories: readonly CatalogCategoryOption[]; children: ReactNode }) {
  return <MateMenuContext.Provider value={categories}>{children}</MateMenuContext.Provider>;
}

export const useMateMenuCategories = () => useContext(MateMenuContext);
