// Characteristic chips of the Mates-section cards (owner decision 10/12/2026): the perfume card shows note chips there.
import {
  CATALOG_ATTRIBUTE_KEYS,
  getCatalogAttributeOptionLabel,
  getCatalogAttributeValues,
  type CatalogAttribute,
  type CatalogAttributeKey,
} from "./attribute-config.ts";
import { isMateroSubcategory } from "./matero-taxonomy.ts";

/**
 * Free characteristics of a product («1 L», «Acero inoxidable»), one row each, loaded by SQL.
 * Not an admin-managed attribute: the atomic save keeps it. Public after 202612110001_card_feature_attribute.
 */
export const CARD_FEATURE_ATTRIBUTE = "caracteristica";

// Without loaded characteristics, the admin fields that describe the product, in this order.
const DERIVED_KEYS: readonly CatalogAttributeKey[] = [
  CATALOG_ATTRIBUTE_KEYS.mateType,
  CATALOG_ATTRIBUTE_KEYS.material,
  CATALOG_ATTRIBUTE_KEYS.color,
  CATALOG_ATTRIBUTE_KEYS.materoAccessoryType,
];

type FeatureInput = { category: string; categorySlug?: string | null; attributes?: CatalogAttribute[] | null };

const comparable = (text: string) => text.trim().toLocaleLowerCase("es-AR");

function unique(values: readonly string[]) {
  const seen = new Set<string>();
  return values.filter(value => {
    const key = comparable(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function mateCardFeatures(product: FeatureInput): string[] {
  if (!isMateroSubcategory(product.categorySlug ?? product.category)) return [];
  const attributes = product.attributes ?? [];
  const loaded = attributes.filter(({ name }) => comparable(name) === CARD_FEATURE_ATTRIBUTE).map(({ value }) => value.trim());
  if (loaded.length) return unique(loaded);
  return unique(DERIVED_KEYS.flatMap(key => getCatalogAttributeValues(attributes, key).map(value => getCatalogAttributeOptionLabel(key, value))));
}
