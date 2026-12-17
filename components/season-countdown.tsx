"use client";

import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/** Countdown pill of a seasonal ribbon («Quedan N días», «Faltan N días para el 2027»). Worked out on the visitor's
 * clock (pages may be built days earlier), so the server renders nothing and the pill appears after hydration. */
export function SeasonCountdown({ label, className }: { label: (now: Date) => string | null; className: string }) {
  const text = useSyncExternalStore(noSubscription, () => label(new Date()), () => null);
  return text ? <span className={className}>{text}</span> : null;
}
