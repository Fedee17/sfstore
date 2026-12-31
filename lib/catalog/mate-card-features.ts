// Characteristics of the Mates-section products, used by the WhatsApp replies in the admin (off the store cards, owner 31/12/2026).
import {
  CATALOG_ATTRIBUTE_KEYS,
  getCatalogAttributeOptionLabel,
  getCatalogAttributeValues,
  type CatalogAttribute,
  type CatalogAttributeKey,
} from "./attribute-config.ts";
import { isMateroSubcategory } from "./matero-taxonomy.ts";

/**
 * Free characteristics of a product («1 L», «Acero inoxidable»), one row each. Edited in the admin product form
 * (202612110002_card_features_admin: a family SKU shares them with its family); public after 202612110001.
 */
export const CARD_FEATURE_ATTRIBUTE = "caracteristica";

/** Admin field: as many boxes as chips fit a wide card, each short enough for one chip. */
export const CARD_FEATURE_LIMIT = 4;
export const CARD_FEATURE_MAX_LENGTH = 30;
export const CARD_FEATURE_INPUT = "cardFeature";
/** Sent only by a form that renders the field, so a save without it keeps the stored characteristics. */
export const CARD_FEATURE_MARKER = "cardFeaturesManaged";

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

/** Values typed in the admin boxes, in order: trimmed, single-spaced, without empty boxes or repeats. */
export function parseCardFeatures(values: readonly unknown[]): string[] {
  const features = unique(values.map(value => String(value).replace(/\s+/g, " ").trim()));
  if (features.length > CARD_FEATURE_LIMIT) throw new Error(`Cargá hasta ${CARD_FEATURE_LIMIT} características.`);
  if (features.some(feature => feature.length > CARD_FEATURE_MAX_LENGTH)) throw new Error(`Cada característica admite hasta ${CARD_FEATURE_MAX_LENGTH} caracteres.`);
  return features;
}

/** Stored characteristics, in card order. */
export function storedCardFeatures(attributes: readonly (CatalogAttribute & { sort_order?: number | null })[] | null | undefined): string[] {
  return unique([...(attributes ?? [])].filter(({ name }) => comparable(name) === CARD_FEATURE_ATTRIBUTE)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(({ value }) => value.trim()));
}

export function mateCardFeatures(product: FeatureInput): string[] {
  if (!isMateroSubcategory(product.categorySlug ?? product.category)) return [];
  const attributes = product.attributes ?? [];
  const loaded = storedCardFeatures(attributes);
  if (loaded.length) return loaded;
  return unique(DERIVED_KEYS.flatMap(key => getCatalogAttributeValues(attributes, key).map(value => getCatalogAttributeOptionLabel(key, value))));
}
