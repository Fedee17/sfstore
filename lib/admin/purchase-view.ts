// What a purchase shows before and after it is confirmed. Pure: the page reads, this decides.

type Money = number | string | null | undefined;
type Line = { id: string; product_id: string; product_name_snapshot: string; quantity: number; effective_unit_cost: Money };
type Product = { stock: number; cost: Money };

/** The database refuses these when confirming; the screen says them before the owner tries. */
export const PURCHASE_BLOCKS = ["COMPONENT_COMPOSITION_REQUIRED", "COMPONENT_COMPOSITION_INVALID", "COMPONENT_SOURCE_STOCK_NOT_EMPTY", "COMPONENT_OPENING_COST_UNKNOWN"] as const;
const blockMessages: Record<(typeof PURCHASE_BLOCKS)[number], string> = {
  COMPONENT_COMPOSITION_REQUIRED: "Falta indicar qué cables vinieron con los cargadores.",
  COMPONENT_COMPOSITION_INVALID: "Los cables tienen que sumar lo mismo que los cargadores de la compra.",
  COMPONENT_SOURCE_STOCK_NOT_EMPTY: "Quedan cargadores completos de antes sin separar en cabezal y cable. Separalos antes de confirmar.",
  COMPONENT_OPENING_COST_UNKNOWN: "Hay productos de esta compra con stock y sin costo. Cargá su costo antes de confirmar.",
};
export function purchaseBlockMessage(code: string) {
  return blockMessages[code as keyof typeof blockMessages] ?? code;
}

const cents = (value: Money) => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Math.round(Number(value) * 100);

/** «Lattafa Asad, Rasasi Hawas y 2 más»: the first two names, then how many are left. */
export function purchaseItemsText(lines: readonly { product_name_snapshot: string }[]) {
  if (!lines.length) return "Sin productos";
  const names = lines.map(line => line.product_name_snapshot);
  if (names.length <= 2) return names.join(" y ");
  return `${names[0]}, ${names[1]} y ${names.length - 2} más`;
}

export type CostChange =
  | { kind: "up"; before: number; after: number; percent: number }
  | { kind: "down"; before: number; after: number; percent: number }
  | { kind: "same"; after: number }
  | { kind: "first"; after: number }
  | { kind: "pieces" }
  | { kind: "unknown" };

/** Same rules as confirm_purchase: stock adds up, the cost with shipping replaces the previous one (not averaged).
 * With complete chargers the cost comes out of splitting them into pieces, so it is not foretold here. */
export function purchasePreview<T extends Line>({ items, products, recipeSources, hasComposition }: {
  items: readonly T[]; products: ReadonlyMap<string, Product>; recipeSources: ReadonlySet<string>; hasComposition: boolean;
}) {
  const components = items.some(item => recipeSources.has(item.product_id));
  const lines = items.map(item => {
    const product = products.get(item.product_id);
    const stockBefore = product ? product.stock : null;
    const after = cents(item.effective_unit_cost), before = product ? cents(product.cost) : null;
    let cost: CostChange;
    if (components) cost = { kind: "pieces" };
    else if (!product || after === null) cost = { kind: "unknown" };
    else if (before === null || before <= 0) cost = { kind: "first", after };
    else if (before === after) cost = { kind: "same", after };
    else cost = { kind: after > before ? "up" : "down", before, after, percent: Math.round(Math.abs(after - before) / before * 100) } as CostChange;
    return { ...item, stockBefore, stockAfter: stockBefore === null ? null : stockBefore + item.quantity, cost };
  });
  const blocks: (typeof PURCHASE_BLOCKS)[number][] = [];
  if (components) {
    if (!hasComposition) blocks.push("COMPONENT_COMPOSITION_REQUIRED");
    else {
      if (items.some(item => recipeSources.has(item.product_id) && (products.get(item.product_id)?.stock ?? 0) !== 0)) blocks.push("COMPONENT_SOURCE_STOCK_NOT_EMPTY");
      if (items.some(item => { const product = products.get(item.product_id); const cost = product ? cents(product.cost) : null; return product && product.stock > 0 && (cost === null || cost <= 0); })) blocks.push("COMPONENT_OPENING_COST_UNKNOWN");
    }
  }
  return {
    lines, components, blocks,
    units: items.reduce((sum, item) => sum + item.quantity, 0),
    changedCosts: lines.filter(line => ["up", "down", "first"].includes(line.cost.kind)).length,
  };
}

/** The one purchase the owner approved splitting by pieces: 20 complete chargers and 9 vapes, already confirmed.
 * Returns the chargers' line, which the «Cuánto costó cada pieza» page simulates; any other purchase gets null. */
export function chargerSplitLine(purchase: { status: string; total_units: number; purchase_items?: readonly { id: string; quantity: number; product_name_snapshot: string }[] }) {
  const items = purchase.purchase_items ?? [];
  if (purchase.status !== "confirmed" || purchase.total_units !== 29 || items.length !== 2) return null;
  const chargers = items.find(item => item.quantity === 20 && /cargador/i.test(item.product_name_snapshot));
  const vapes = items.find(item => item !== chargers && item.quantity === 9 && /vape/i.test(item.product_name_snapshot));
  return chargers && vapes ? chargers.id : null;
}
