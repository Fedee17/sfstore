import { useEffect, useState } from "react";
import type { QuoterResult } from "@/lib/checkout/postal-code";

export type QuoteError = "invalid" | "unknown" | "unavailable";
export type QuoteOutcome = { result: QuoterResult } | { error: QuoteError };

export async function requestQuote(postalCode: string, province?: string): Promise<QuoteOutcome> {
  try {
    const response = await fetch("/api/envio/cotizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postalCode, province }) });
    if (response.ok) return { result: await response.json() as QuoterResult };
    return { error: response.status === 404 ? "unknown" : response.status === 400 ? "invalid" : "unavailable" };
  } catch { return { error: "unavailable" }; }
}

/** Andreani fee of a destination, or null while it is incomplete, being asked or has no published rate. Informative:
 *  the checkout quotes again before charging. */
export function useShippingFee(postalCode: string | null, province: string): number | null {
  const [quoted, setQuoted] = useState<{ postalCode: string; province: string; fee: number | null } | null>(null);
  useEffect(() => {
    if (!postalCode || !province) return;
    let active = true;
    void requestQuote(postalCode, province).then(outcome => {
      if (active) setQuoted({ postalCode, province, fee: "result" in outcome && outcome.result.status === "available" ? outcome.result.fee : null });
    });
    return () => { active = false; };
  }, [postalCode, province]);
  return quoted && quoted.postalCode === postalCode && quoted.province === province ? quoted.fee : null;
}
