// «Responder a un cliente»: what each product says, how it is found and the exact text that is copied.
import { CARD_FEATURE_ATTRIBUTE, mateCardFeatures } from "../catalog/mate-card-features.ts";
import {
  CATALOG_ATTRIBUTE_KEYS,
  getCatalogAttributeField,
  getCatalogAttributeNameAliases,
  getCatalogAttributeOptionLabel,
  getCatalogAttributeValues,
  MANAGED_CATALOG_ATTRIBUTE_KEYS,
  normalizeCatalogAttributeValue,
  type CatalogAttributeKey,
} from "../catalog/attribute-config.ts";
import { normalizeSearch, searchProductsWithRecovery } from "../catalog/search.ts";
import { formatWebPrice } from "../web-transfer-pricing.ts";
import type { QuickCatalogProduct } from "./quick-catalog.ts";

export const STATUS_LABELS: Record<string, string> = { active: "Activo", draft: "Borrador", archived: "Archivado" };
/** Category slug of chargers, cables and heads, next to headphones and speakers. */
export const ELECTRONICS_CATEGORY = "electronica";

const positive = (value: number | null) => value !== null && Number.isFinite(value) && value > 0;
export const hasPrices = (product: QuickCatalogProduct) => positive(product.price) && positive(product.transfer_price);
export const canSell = (product: QuickCatalogProduct) => product.status === "active" && product.stock > 0 && hasPrices(product);
export const units = (count: number) => `${count} ${count === 1 ? "unidad" : "unidades"}`;

const labels = (product: QuickCatalogProduct, key: CatalogAttributeKey) =>
  getCatalogAttributeValues(product.attributes, key).map(value => getCatalogAttributeOptionLabel(key, value));

export type Connector = "cc" | "lightning";
export type ChargerPiece = "completo" | "cable" | "cabezal" | "bateria";
const CONNECTOR_USE: Record<Connector, string> = { cc: "Para iPhone 15 en adelante y USB-C", lightning: "Para iPhone 14 y anteriores" };

/** Chargers have no connector field: only their name says it. Null when the name does not, never a guess. */
export function chargerFacts(product: QuickCatalogProduct): { piece: ChargerPiece | null; connector: Connector | null } {
  if (product.category?.slug !== ELECTRONICS_CATEGORY) return { piece: null, connector: null };
  const name = normalizeSearch(product.name);
  const cable = /\bcables?\b/.test(name), head = /\b(cabezal|adaptador)\b/.test(name);
  const piece = /batt?er[iy]|power ?bank/.test(name) ? "bateria"
    : /\b(completo|combo)\b/.test(name) || (cable && (head || /\bcargador\b/.test(name))) ? "completo"
    : cable ? "cable" : head ? "cabezal" : null;
  const connector = /lightning/.test(name) ? "lightning" : /\b(usb-?)?c a (usb-?)?c\b/.test(name) ? "cc" : null;
  return { piece, connector };
}

export const isCharger = (product: QuickCatalogProduct) =>
  product.category?.slug === ELECTRONICS_CATEGORY && (chargerFacts(product).piece !== null || /\bcargador\b/.test(normalizeSearch(product.name)));

const cardFeatures = (product: QuickCatalogProduct) =>
  mateCardFeatures({ category: product.category?.name ?? "", categorySlug: product.category?.slug, attributes: product.attributes });

/** Capacity in ml of a thermos or cup, from its characteristics or its name. */
export function capacityMl(product: QuickCatalogProduct): number | null {
  for (const text of [...cardFeatures(product), product.name]) {
    const match = normalizeSearch(text).match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s?(ml|lts?|litros?|l)\b/);
    if (match) return Number(match[1].replace(",", ".")) * (match[2] === "ml" ? 1 : 1000);
  }
  return null;
}

/** The few words that tell a product apart, for its row and for the message. */
export function productTraits(product: QuickCatalogProduct): string[] {
  const { piece, connector } = chargerFacts(product);
  const traits = product.category?.slug === "perfumes"
    ? [...labels(product, CATALOG_ATTRIBUTE_KEYS.gender), ...labels(product, CATALOG_ATTRIBUTE_KEYS.olfactoryFamily).slice(0, 2)]
    : connector ? [CONNECTOR_USE[connector]]
    : piece === "cabezal" ? ["Para cables USB-C"]
    : cardFeatures(product).slice(0, 3);
  return traits.length ? traits : product.category ? [product.category.name] : [];
}

/** Everything loaded on the product, with its field name. */
export function productDetails(product: QuickCatalogProduct): [label: string, value: string][] {
  const managedNames = new Set(MANAGED_CATALOG_ATTRIBUTE_KEYS.flatMap(key => getCatalogAttributeNameAliases(key).map(normalizeCatalogAttributeValue)));
  const rows = new Map<string, string[]>();
  for (const key of MANAGED_CATALOG_ATTRIBUTE_KEYS) {
    const values = labels(product, key);
    if (values.length) rows.set(getCatalogAttributeField(key)?.label ?? key, values);
  }
  for (const { name, value } of product.attributes) {
    const normalized = normalizeCatalogAttributeValue(name);
    if (managedNames.has(normalized)) continue;
    const label = normalized === CARD_FEATURE_ATTRIBUTE ? "Características" : name.charAt(0).toUpperCase() + name.slice(1);
    rows.set(label, [...(rows.get(label) ?? []), value]);
  }
  return [...rows].map(([label, values]) => [label, values.join(", ")]);
}

/** The store's own search, plus SKU, link name and field names. Sellable products come first. */
export function findProducts(products: QuickCatalogProduct[], query: string) {
  const entries = products.map(product => ({
    product,
    name: product.name,
    shortDescription: [product.slug, product.sku, ...productDetails(product).flat()].filter(Boolean).join(" "),
    categoryName: product.category?.name,
    categorySlug: product.category?.slug,
    attributes: product.attributes,
  }));
  const { products: found, recovered } = searchProductsWithRecovery(entries, query);
  const first = normalizeSearch(query).split(/\s+/)[0] ?? "";
  const starts = (name: string) => Number(normalizeSearch(name).startsWith(first));
  return {
    recovered,
    products: found.map(entry => entry.product).sort((a, b) =>
      Number(b.status === "active") - Number(a.status === "active")
      || Number(b.stock > 0) - Number(a.stock > 0)
      || starts(b.name) - starts(a.name)
      || a.name.localeCompare(b.name, "es")),
  };
}

/** In-stock products of the same category that share the most, closest in price. Never another connector. */
export function similarProducts(product: QuickCatalogProduct, products: QuickCatalogProduct[], limit = 3) {
  const facts = chargerFacts(product);
  const cash = product.transfer_price ?? 0;
  const shared = (other: QuickCatalogProduct) => MANAGED_CATALOG_ATTRIBUTE_KEYS.reduce((total, key) => {
    const values = getCatalogAttributeValues(product.attributes, key);
    return total + getCatalogAttributeValues(other.attributes, key).filter(value => values.includes(value)).length;
  }, 0);
  return products
    .filter(other => other.id !== product.id && other.category?.slug === product.category?.slug && canSell(other))
    .filter(other => !facts.connector || chargerFacts(other).connector === facts.connector)
    .map(other => ({ other, score: shared(other) - (cash > 0 ? Math.abs(Number(other.transfer_price) - cash) / cash * 2 : 0) }))
    .sort((a, b) => b.score - a.score || a.other.name.localeCompare(b.other.name, "es"))
    .slice(0, limit)
    .map(({ other }) => other);
}

export function priceText(product: QuickCatalogProduct) {
  return `${product.name}\nContado: ${formatWebPrice(Number(product.transfer_price))}\nLista: ${formatWebPrice(product.price)}${product.status === "active" && product.stock > 0 ? "" : "\nSin stock disponible"}`;
}

/** WhatsApp message with several products; asterisks are WhatsApp bold. */
export function optionsText(products: QuickCatalogProduct[], greeting: string) {
  const blocks = products.map(product =>
    `*${product.name}*\nContado ${formatWebPrice(Number(product.transfer_price))} · Lista ${formatWebPrice(product.price)}\n${productTraits(product).join(", ")}${product.stock === 1 ? " (queda 1)" : ""}`);
  return [greeting, ...blocks, products.length > 1 ? "¿Te reservo alguno?" : "¿Te lo reservo?"].join("\n\n");
}
