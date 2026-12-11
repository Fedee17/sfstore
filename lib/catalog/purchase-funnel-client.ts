import type { FunnelStep } from "./purchase-funnel";

const KEY = "sfstore-funnel-v1:";
const VIEW_KEY = "sfstore-view-v1:";

/**
 * Counts a funnel step once per browser tab: the mark lives in sessionStorage and is never sent. The beacon carries
 * only the step name; any failure (storage blocked, no beacon) silently skips the count and never affects the shop.
 */
export function countFunnelStep(step: FunnelStep) {
  countOnce(KEY + step, () => navigator.sendBeacon("/api/embudo", step));
}

/** «Los más elegidos» (owner decision 10/12): one anonymous visit per product and tab; the beacon carries only the id. */
export function countProductView(productId: string) {
  countOnce(VIEW_KEY + productId, () => navigator.sendBeacon("/api/visitas", productId));
}

function countOnce(mark: string, send: () => boolean) {
  try {
    // Automated browsers (tests, previews) are not shoppers.
    if (navigator.webdriver) return;
    if (window.sessionStorage.getItem(mark)) return;
    if (!send()) return;
    window.sessionStorage.setItem(mark, "1");
  } catch { /* Counting is optional. */ }
}
