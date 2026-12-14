"use client";

import { useSyncExternalStore } from "react";
import { orderDeadlineLabel } from "@/lib/seasonal/christmas";

const noSubscription = () => () => {};

/** «Quedan N días» pill of the Christmas ribbon. Worked out on the visitor's clock (pages may be built days earlier),
 * so the server renders nothing and the pill appears after hydration. */
export function ChristmasDaysLeft() {
  const label = useSyncExternalStore(noSubscription, () => orderDeadlineLabel(new Date()), () => null);
  return label ? <span className="xmas-count">{label}</span> : null;
}
