import { useMemo, useSyncExternalStore } from "react";
import { parseQuoterDestination, readQuoterDestinationText } from "./postal-code.ts";

const listeners = new Set<() => void>();

/** Lets the quoter tell every subscriber on this page that the remembered destination changed. */
export function notifyQuoterDestination() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
}

/** Postal code and province remembered by the product page quoter (null on the server and before there is one). */
export function useQuoterDestination() {
  const text = useSyncExternalStore(subscribe, readQuoterDestinationText, () => null);
  return useMemo(() => parseQuoterDestination(text), [text]);
}
