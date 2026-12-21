import { adminMoney } from "../../../lib/admin/money.ts";
import type { ProductAvailability } from "../../../lib/products/product-availability.ts";

// Texts of the product sheet (owner mockup «ficha-producto», 21/12/2026). Pure: the page and the form share them.

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** A typed amount as money, or undefined when it is empty or not a number. */
function amount(value: string | number | null | undefined) {
  if (value === null || value === undefined || String(value).trim() === "") return undefined;
  const number = Number(String(value).trim());
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

/** Only what stops the product from selling or showing on the web; nothing when everything is in order. */
export function availabilityWarnings(availability: ProductAvailability): string[] {
  if (availability.historical) return ["Registro histórico: sólo se consulta. No se vende ni se ve en la web."];
  const lines: string[] = [];
  const sale = availability.newSale.reasons;
  if (!availability.newSale.allowed) lines.push(`No se vende: ${sale.map(lowerFirst).join(", ")}.`);
  if (!availability.web.visible) {
    const web = availability.web.reasons.filter(reason => !sale.includes(reason));
    lines.push(web.length ? `No se ve en la web: ${web.map(lowerFirst).join(", ")}.` : availability.newSale.allowed ? "No se ve en la web." : "Tampoco se ve en la web.");
  }
  return lines;
}

/** «$69.000 contado, $92.000 lista · costo $49.000», with whatever is written. */
export function priceSummary({ cash, list, cost }: { cash: string; list: string; cost: string }) {
  const parts = [amount(cash) ? `${adminMoney(amount(cash)!)} contado` : "Sin contado", amount(list) ? `${adminMoney(amount(list)!)} lista` : "sin lista"];
  const costAmount = amount(cost);
  return `${parts.join(", ")}${costAmount ? ` · costo ${adminMoney(costAmount)}` : ""}`;
}

/** «Activo, visible en la web, destacado». */
export function storeSummary({ status, visible, featured }: { status: string; visible: boolean; featured: boolean }) {
  return [status, visible ? "visible en la web" : "oculto en la web", ...(featured ? ["destacado"] : [])].join(", ");
}

/** «12/12/26: contado, precio de lista, costo». */
export function historySummary(entry: { when: string; changes: { label: string }[] } | undefined) {
  if (!entry) return "Todavía no hay cambios registrados";
  return `${entry.when}: ${[...new Set(entry.changes.map(change => lowerFirst(change.label)))].join(", ")}`;
}

// Fields the save bar names by row. Prices are told apart (describeChanges); control fields are not edits.
const NOT_EDITS = new Set(["productId", "connector", "price", "transferPrice", "cost", "perfumePricePolicy", "listPriceCalculation", "cashPriceApproval", "webVisibleManaged"]);
const ROWS: Record<string, string> = {
  status: "En la tienda", webVisible: "En la tienda", featured: "En la tienda",
  name: "Nombre y categoría", categoryId: "Nombre y categoría",
  shortDescription: "Descripción", description: "Descripción",
  slug: "Código y dirección web", sku: "Código y dirección web",
};

/** The sheet row a form field belongs to; anything else is a characteristic. */
export function rowForField(name: string) {
  return ROWS[name] ?? "Características";
}

/** Rows whose fields differ between two readings of the form, in sheet order, each once. */
export function changedRows(before: Record<string, string>, after: Record<string, string>) {
  const rows = new Set<string>();
  for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (NOT_EDITS.has(name) || (before[name] ?? "") === (after[name] ?? "")) continue;
    rows.add(rowForField(name));
  }
  const order = ["En la tienda", "Nombre y categoría", "Características", "Descripción", "Código y dirección web"];
  return order.filter(row => rows.has(row));
}

/** What the save bar lists: each price that moves, from what to what, then the other rows touched. */
export function describeChanges({ prices, rows }: {
  prices: { label: string; from: string; to: string }[];
  rows: string[];
}) {
  const moved = prices.filter(price => amount(price.from) !== amount(price.to)).map(price => {
    const from = amount(price.from), to = amount(price.to);
    if (to === undefined) return `${price.label}: revisá el importe`;
    return from === undefined ? `${price.label} ${adminMoney(to)}` : `${price.label} de ${adminMoney(from)} a ${adminMoney(to)}`;
  });
  return [...moved, ...rows];
}
