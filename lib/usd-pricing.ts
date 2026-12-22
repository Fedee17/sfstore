/**
 * Prices in dollars (owner decision 09/12/2026): a product with a USD cost and its own profit percentage gets its
 * peso cost from the MEP seller rate, cost × MEP, and the database prices it like any product with a % (cost ×
 * (1 + %) up to the hundred, list with the Mercado Pago rule). The database functions apply_usd_pricing and
 * set_product_usd_pricing write the cost and hold big moves (>10%); this module only reads the MEP quote and the
 * admin inputs.
 */
export const MEP_QUOTE_URL = "https://dolarapi.com/v1/dolares/bolsa";
const MEP_MIN_RATE = 100;
const MEP_MAX_RATE = 100000;

export type MepQuote = { rate: number; quotedAt: string };

/** Accepts only dolarapi's «bolsa» (MEP) answer with a sane seller rate and date; anything else is null. */
export function parseMepQuote(body: unknown): MepQuote | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const quote = body as Record<string, unknown>;
  const rate = quote.venta, quotedAt = quote.fechaActualizacion;
  if (quote.casa !== "bolsa" || typeof rate !== "number" || !Number.isFinite(rate) || rate < MEP_MIN_RATE || rate > MEP_MAX_RATE) return null;
  if (typeof quotedAt !== "string" || !Number.isFinite(Date.parse(quotedAt))) return null;
  return { rate: Math.round(rate * 100) / 100, quotedAt: new Date(quotedAt).toISOString() };
}

/** Parses an admin decimal («2,25» or «2.25») with up to two decimals, within [min, max]; otherwise null. */
export function parseUsdDecimal(text: unknown, min: number, max: number) {
  if (typeof text !== "string" || !/^\d{1,7}([.,]\d{1,2})?$/.test(text.trim())) return null;
  const value = Number(text.trim().replace(",", "."));
  return value >= min && value <= max ? value : null;
}

/** Reads the current MEP quote; null on any failure (fail-closed: callers change nothing). */
export async function fetchMepQuote(): Promise<MepQuote | null> {
  try {
    const response = await fetch(MEP_QUOTE_URL, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    return response.ok ? parseMepQuote(await response.json()) : null;
  } catch {
    return null;
  }
}
