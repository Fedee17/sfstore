import type { CatalogFilterGroup, CatalogFilterOption } from "@/components/catalog/catalog-sidebar";
import {
  CATALOG_ATTRIBUTE_KEYS,
  getCatalogAttributeField,
  getCatalogAttributeValues,
  normalizeCatalogAttributeValue,
  type CatalogAttributeKey,
} from "@/lib/catalog/attribute-config";
import { catalogCardPrice } from "@/lib/catalog/availability-order";
import { perfumeTraits } from "@/lib/catalog/perfume-card-notes";
import { PERFUME_CATALOG_CATEGORIES, publicationHasCatalogAttribute } from "@/lib/catalog/perfume-filters";
import type { PublicProduct } from "@/services/products";

/** Key of the filters shown while no category is chosen. */
export const ALL_PERFUMES = "";

// Cash price shown on the card, in pesos. A price on a limit belongs to the cheaper range.
const PRICE_RANGES = [
  { value: "hasta-60000", label: "Hasta $ 60.000", above: 0, upTo: 60000 },
  { value: "60000-80000", label: "$ 60.000 a $ 80.000", above: 60000, upTo: 80000 },
  { value: "80000-100000", label: "$ 80.000 a $ 100.000", above: 80000, upTo: 100000 },
  { value: "mas-de-100000", label: "Más de $ 100.000", above: 100000, upTo: Infinity },
] as const;
// A note only one or two perfumes have is not worth a line in the list.
const MIN_PERFUMES_PER_NOTE = 3;
const MAX_NOTES = 18;

type CountedOption = { option: CatalogFilterOption; count: number };
type Filter = {
  label: string;
  param: string;
  /** Values of one publication; a family has those of every SKU. */
  options: (product: PublicProduct) => CatalogFilterOption[];
  /** Fixed order of the list; without it, alphabetical. */
  order?: readonly { value: string }[];
  /** Which of the found options are worth listing; all of them by default. */
  select?: (found: CountedOption[]) => CountedOption[];
};

const skus = (product: PublicProduct) => [product, ...(product.variants ?? [])];
const named = (label: string): CatalogFilterOption => ({ label, value: normalizeCatalogAttributeValue(label) });

function attributeFilter(label: string, param: string, key: CatalogAttributeKey): Filter {
  const managed = getCatalogAttributeField(key)?.options ?? [];
  return {
    label, param, order: managed,
    options: (product) => {
      const values = new Set(skus(product).flatMap((sku) => getCatalogAttributeValues(sku.attributes, key)));
      return managed.filter((option) => values.has(option.value));
    },
  };
}

const FILTERS: readonly Filter[] = [
  attributeFilter("Género", "genero", CATALOG_ATTRIBUTE_KEYS.gender),
  {
    label: "Precio de contado", param: "precio", order: PRICE_RANGES,
    options: (product) => {
      const price = catalogCardPrice(product);
      return price === null ? [] : PRICE_RANGES.filter(({ above, upTo }) => price > above && price <= upTo);
    },
  },
  {
    label: "Marca", param: "marca",
    options: (product) => skus(product).flatMap((sku) => perfumeTraits(sku).brand ?? []).map(named),
  },
  attributeFilter("Familia olfativa", "familia", CATALOG_ATTRIBUTE_KEYS.olfactoryFamily),
  {
    label: "Notas", param: "nota",
    options: (product) => skus(product).flatMap((sku) => perfumeTraits(sku).noteNames).map(named),
    select: (found) => found.filter(({ count }) => count >= MIN_PERFUMES_PER_NOTE).sort((a, b) => b.count - a.count).slice(0, MAX_NOTES),
  },
  attributeFilter("Intensidad", "intensidad", CATALOG_ATTRIBUTE_KEYS.intensity),
  attributeFilter("Momento", "momento", CATALOG_ATTRIBUTE_KEYS.occasion),
  attributeFilter("Contenido", "contenido", CATALOG_ATTRIBUTE_KEYS.volume),
];

function filterGroups(products: readonly PublicProduct[]): CatalogFilterGroup[] {
  return FILTERS.flatMap(({ label, param, options, order, select }) => {
    const found = new Map<string, CountedOption>();
    for (const product of products) {
      const own = new Map(options(product).map((option) => [option.value, option]));
      for (const option of own.values()) {
        const entry = found.get(option.value);
        if (entry) entry.count += 1;
        else if (option.value) found.set(option.value, { option, count: 1 });
      }
    }
    const position = (value: string) => order?.findIndex((item) => item.value === value) ?? 0;
    const listed = (select?.([...found.values()]) ?? [...found.values()])
      .map(({ option }) => ({ label: option.label, value: option.value }))
      .sort((a, b) => position(a.value) - position(b.value) || a.label.localeCompare(b.label, "es"));
    return listed.length ? [{ label, param, options: listed }] : [];
  });
}

/** Filters of the whole catalog and of each category, listing only what their perfumes have: no option leads nowhere. */
export function perfumeFiltersByCategory(products: readonly PublicProduct[]): Record<string, CatalogFilterGroup[]> {
  return {
    [ALL_PERFUMES]: filterGroups(products),
    ...Object.fromEntries(PERFUME_CATALOG_CATEGORIES.map(({ matchValue }) => [matchValue, filterGroups(
      products.filter((product) => publicationHasCatalogAttribute(product, CATALOG_ATTRIBUTE_KEYS.commercialCategory, matchValue)),
    )])),
  };
}

/** Whether a publication meets every filter in the URL; a value nobody has matches nothing. */
export function matchesPerfumeFilters(product: PublicProduct, query: URLSearchParams) {
  return FILTERS.every(({ param, options }) => {
    const wanted = query.get(param);
    return !wanted || options(product).some(({ value }) => value === normalizeCatalogAttributeValue(wanted));
  });
}

/** Values of one publication under every filter and its categories, so the phone sheet counts results before applying. */
export function perfumeFilterValues(product: PublicProduct): Record<string, string[]> {
  return {
    categoria: PERFUME_CATALOG_CATEGORIES.map(({ matchValue }) => matchValue)
      .filter((value) => publicationHasCatalogAttribute(product, CATALOG_ATTRIBUTE_KEYS.commercialCategory, value)),
    ...Object.fromEntries(FILTERS.map(({ param, options }) => [param, options(product).map(({ value }) => value)])),
  };
}
