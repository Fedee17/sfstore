import { ARGENTINA_PROVINCES } from "./argentina.ts";
import { normalizePostalCode } from "./postal-code-format.ts";

/** Owner decision 04/12/2026: the product page quotes Andreani from the postal code alone. Shared by the quoter,
 *  its endpoint and the delivery step; the code → province table stays on the server (services/shipping-quoter.ts). */
export type QuoterResult =
  | { status: "available"; postalCode: string; province: string; fee: number }
  | { status: "quotation_required"; postalCode: string; province: string }
  | { status: "choose_province"; postalCode: string; provinces: string[] };
export type QuoterDestination = { postalCode: string; province: string };

export function isArgentinaProvince(value: unknown): value is string {
  return ARGENTINA_PROVINCES.some(province => province === value);
}

/** Outcomes come in the table's order (most localities first). The buyer is asked for the province only when the
 *  provinces of a shared code would show different prices; otherwise the first province stands. */
export function resolveQuoterResult(postalCode: string, outcomes: { province: string; fee: number | null }[]): QuoterResult {
  if (outcomes.some(outcome => outcome.fee !== outcomes[0].fee)) return { status: "choose_province", postalCode, provinces: outcomes.map(outcome => outcome.province) };
  const { province, fee } = outcomes[0];
  return fee === null ? { status: "quotation_required", postalCode, province } : { status: "available", postalCode, province, fee };
}

const destinationKey = "sfstore-shipping-destination";

/** Remembered on this device so other products open already quoted and the delivery step comes prefilled. */
export function rememberQuoterDestination(value: QuoterDestination) {
  try { localStorage.setItem(destinationKey, JSON.stringify(value)); } catch {}
}

export function readQuoterDestinationText() {
  try { return localStorage.getItem(destinationKey); } catch { return null; }
}

export function forgetQuoterDestination() {
  try { localStorage.removeItem(destinationKey); } catch {}
}

export function parseQuoterDestination(text: string | null | undefined): QuoterDestination | null {
  try {
    const raw: unknown = JSON.parse(text ?? "null");
    if (!raw || typeof raw !== "object") return null;
    const { postalCode, province } = raw as Record<string, unknown>;
    const code = typeof postalCode === "string" ? normalizePostalCode(postalCode) : null;
    return code && isArgentinaProvince(province) ? { postalCode: code, province } : null;
  } catch { return null; }
}
