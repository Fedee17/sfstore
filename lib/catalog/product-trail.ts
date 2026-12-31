import { MATE_CATALOG_CATEGORIES } from "@/lib/catalog/mate-filters";
import { PERFUME_CATALOG_CATEGORIES, publicationHasCatalogAttribute } from "@/lib/catalog/perfume-filters";
import { CATALOG_ATTRIBUTE_KEYS } from "@/lib/catalog/attribute-config";
import { publicCategoryLabels, publicCategoryPaths } from "@/lib/catalog/public-product-visibility";
import type { PublicProduct } from "@/services/products";

export type TrailStep = { label: string; href: string };

// The long section name of Mates does not fit in a phone trail; the menu already calls it «Mates».
const sectionLabels = { ...publicCategoryLabels, mates: "Mates" };

/** Sections above a product: its section and, when it has one, the category inside it. */
export function productTrail(product: Pick<PublicProduct, "category" | "categorySlug" | "attributes" | "variants">): TrailStep[] {
  const href = publicCategoryPaths[product.category];
  const category = product.category === "perfumes"
    ? PERFUME_CATALOG_CATEGORIES.find(({ matchValue }) => publicationHasCatalogAttribute(product, CATALOG_ATTRIBUTE_KEYS.commercialCategory, matchValue))
    : product.category === "mates"
      ? MATE_CATALOG_CATEGORIES.find(({ matchValue }) => matchValue === product.categorySlug)
      : undefined;
  const section = { label: sectionLabels[product.category], href };
  return [
    section,
    ...(category && category.label !== section.label ? [{ label: category.label, href: `${href}?categoria=${category.hrefValue}` }] : []),
  ];
}
