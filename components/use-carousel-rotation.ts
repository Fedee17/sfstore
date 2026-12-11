"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function subscribeToReducedMotion(update: () => void) {
  const query = window.matchMedia(reducedMotionQuery);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

/** Live `prefers-reduced-motion` (true on the server, so nothing rotates before hydration). */
function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribeToReducedMotion, () => window.matchMedia(reducedMotionQuery).matches, () => true);
}

/**
 * Shared automatic rotation for the Home carousels: advances every `interval` ms while `active`,
 * never with reduced motion, and waits while the tab is hidden. The first move after it starts (or resumes)
 * waits `firstDelay` instead (owner report 01/12: the featured carousel took too long to start).
 */
export function useCarouselRotation(active: boolean, advance: () => void, interval = 4000, firstDelay = interval) {
  const reducedMotion = usePrefersReducedMotion();
  const latestAdvance = useRef(advance);

  useEffect(() => {
    latestAdvance.current = advance;
  });

  const running = active && !reducedMotion;

  useEffect(() => {
    if (!running) return;

    function schedule() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      timer = window.setTimeout(() => {
        first = false;
        latestAdvance.current();
        schedule();
      }, first ? firstDelay : interval);
    }

    let timer: number;
    let first = true;
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [running, interval, firstDelay]);

  return running;
}

/**
 * Stop state for a carousel the shopper touches (owner request 10/12): `hold` keeps it still (keyboard focus inside),
 * `pause` keeps it still and lets it slide on by itself again after `resumeAfter` ms without use.
 */
export function useCarouselPause(resumeAfter: number) {
  const [stopped, setStopped] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const hold = useCallback(() => {
    window.clearTimeout(timer.current);
    setStopped(true);
  }, []);
  const pause = useCallback(() => {
    hold();
    timer.current = window.setTimeout(() => setStopped(false), resumeAfter);
  }, [hold, resumeAfter]);
  return { stopped, hold, pause };
}
