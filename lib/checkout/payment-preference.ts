import { useSyncExternalStore } from "react";

/** How the buyer said they want to pay on a product page. */
export type PaymentOption = "installments" | "cash";

const key = "sfstore-payment-option";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Cash, the most frequent purchase, unless the buyer picked installments. */
function readPaymentPreference(): PaymentOption {
  try { return sessionStorage.getItem(key) === "installments" ? "installments" : "cash"; } catch { return "cash"; }
}

export function savePaymentPreference(option: PaymentOption) {
  try { sessionStorage.setItem(key, option); } catch {}
  for (const listener of listeners) listener();
}

/** One choice for the product page, the cart and the checkout, kept while the tab is open. */
export function usePaymentPreference(): PaymentOption {
  return useSyncExternalStore(subscribe, readPaymentPreference, () => "cash");
}
