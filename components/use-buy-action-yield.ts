"use client";

import { useEffect, useRef, useState } from "react";
import { browserYieldEnvironment, watchBuyActionsUnder } from "@/lib/floating-button-yield";

/**
 * Mobile review 07/12 (owner choice A): a floating button steps aside while a buy action sits under it.
 * `remeasure` restarts the watch when what places the button changes (the route, the button being shown).
 */
export function useBuyActionYield<T extends Element>(active: boolean, remeasure?: unknown) {
  const ref = useRef<T>(null);
  const [covering, setCovering] = useState(false);
  useEffect(() => {
    if (!active || !ref.current) return;
    return watchBuyActionsUnder(ref.current, setCovering, browserYieldEnvironment());
  }, [active, remeasure]);
  return { ref, covering: active && covering };
}
