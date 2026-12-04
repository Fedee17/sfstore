import "server-only";
import { randomUUID } from "node:crypto";
import table from "@/lib/checkout/postal-codes-ar.json";
import { resolveQuoterResult, type QuoterResult } from "@/lib/checkout/postal-code";
import { SHIPPING_CARRIER } from "@/lib/checkout/carriers";
import { getCheckoutShippingQuote } from "@/services/checkout-shipping";

export class QuoterError extends Error {
  constructor(readonly code: "POSTAL_CODE_UNKNOWN" | "POSTAL_CODE_PROVINCE_MISMATCH") { super(code); }
}

const codes: Record<string, string[] | undefined> = table.codes;

/** GeoNames lists no Ciudad Autónoma de Buenos Aires rows; its codes are 1000-1499 and nothing else uses them. */
function provincesFor(postalCode: string) {
  const number = Number(postalCode);
  if (number >= 1000 && number <= 1499) return ["Ciudad Autónoma de Buenos Aires"];
  return codes[postalCode] ?? [];
}

/** Same rates the checkout charges: get_checkout_shipping_quote, per candidate province. The buyer id only has to be
 *  present (the quote writes nothing), so a fresh one is used. The city is the postal code itself, which no city
 *  rate matches: a rate loaded for a specific city shows up in the checkout once the buyer types it. When several
 *  Andreani rates apply (province and postal code), the lowest is the one shown, the cheapest the checkout offers. */
export async function quoteShippingByPostalCode(postalCode: string, province?: string): Promise<QuoterResult> {
  const candidates = provincesFor(postalCode);
  if (!candidates.length) throw new QuoterError("POSTAL_CODE_UNKNOWN");
  if (province !== undefined && !candidates.includes(province)) throw new QuoterError("POSTAL_CODE_PROVINCE_MISMATCH");
  const outcomes = [];
  for (const candidate of province === undefined ? candidates : [province]) {
    const quote = await getCheckoutShippingQuote(randomUUID(), { province: candidate, city: postalCode, postalCode });
    const fees = quote.rates.filter(rate => rate.carrier === SHIPPING_CARRIER).map(rate => rate.fee);
    outcomes.push({ province: candidate, fee: fees.length ? Math.min(...fees) : null });
  }
  return resolveQuoterResult(postalCode, outcomes);
}
