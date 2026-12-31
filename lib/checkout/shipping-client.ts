import { checkoutConnectionError, checkoutErrorMessage } from "./feedback";

/** POST to a checkout shipping endpoint. Every failure throws a message the buyer can act on. */
export async function postShippingAction<Result>(url: string, body: unknown, failure: string): Promise<Result> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => { throw new Error(checkoutConnectionError); });
  const result = await response.json().catch(() => null) as (Result & { code?: unknown }) | null;
  if (!response.ok || !result) throw new Error(checkoutErrorMessage(result?.code, failure));
  return result;
}
