// Public web pricing only. Stored transfer prices remain unchanged for internal workflows.
// Reuse the monetary bounds/rounding below without treating a missing price as free.
export function hasValidWebPrice(price: unknown): price is number {
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) return false;
  try { return getWebTransferPrice(price) > 0; } catch { return false; }
}

// Cash price a catalog card highlights: only a valid amount that does not exceed the valid list price.
export function cardCashPrice(product: { price: unknown; transferPrice?: unknown }): number | null {
  return hasValidWebPrice(product.price) && hasValidWebPrice(product.transferPrice) && product.transferPrice <= product.price
    ? product.transferPrice
    : null;
}

// Match PostgreSQL round(price * 0.75, 2) for nonnegative NUMERIC(12,2) prices.
export function getWebTransferPrice(price: number): number {
  const cents = Math.round(price * 100);
  if (!Number.isFinite(price) || price < 0 || !Number.isSafeInteger(cents * 75 + 50)) {
    throw new Error("Invalid web list price");
  }
  return Math.floor((cents * 75 + 50) / 100) / 100;
}

// Mirror of PostgreSQL commercial_cash_unit_price (migrations 202611260001 and 202612020006): the cash price saved with
// the admin calculator once approved, otherwise round(list × 0,75, 2), charged in whole pesos rounded up.
// Admin/server reads; the storefront reads the public_catalog_cash_prices view.
export function getEffectiveCashPrice(product: { price: number | string; transfer_price: number | string | null; cash_price_approved_at?: string | null }): number {
  const list = Number(product.price), stored = product.transfer_price === null ? Number.NaN : Number(product.transfer_price);
  if (product.cash_price_approved_at && Number.isFinite(stored) && stored > 0 && stored <= list && Number.isInteger(Math.round(stored * 100)) && Math.abs(Math.round(stored * 100) - stored * 100) < 1e-6) return displayedWebPrice(stored);
  return displayedWebPrice(getWebTransferPrice(list));
}

// Cash subtotal of cart lines: each unit in whole pesos rounded up, as the server charges it (owner decision 02/12,
// migration 202612020006). A line without a cash price fails instead of guessing.
export function getWebTransferSubtotal(items: { transferPrice?: number | null; quantity: number }[]): number {
  return items.reduce((pesos, item) => {
    if (!hasValidWebPrice(item.transferPrice)) throw new Error("Cart line without cash price");
    return pesos + displayedWebPrice(item.transferPrice) * item.quantity;
  }, 0);
}

const wholePesoFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

// Whole-peso amount, the cent amount rounded up: what the buyer sees and, for cash prices, what is charged
// (owner decision 02/12). The product JSON-LD advertises this same amount.
export function displayedWebPrice(price: number): number {
  return Math.ceil(Math.round(price * 100) / 100);
}

export function formatWebPrice(price: number): string {
  return wholePesoFormatter.format(displayedWebPrice(price));
}

const centsPesoFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// Exact amount (order total, transfer amount, shipping): cents only when it has them, never «,00»
// (audit M1, owner request 01/12), so the amount to transfer is never rounded away.
export function formatExactPesos(amount: number): string {
  const cents = Math.round(amount * 100);
  return cents % 100 === 0 ? wholePesoFormatter.format(cents / 100) : centsPesoFormatter.format(cents / 100);
}

/** Amount of each installment: whole pesos, rounded up (owner rule: no cents, no «aprox.»). */
export function installmentAmount(list: number, installments: number) {
  return Math.ceil(list / installments);
}
