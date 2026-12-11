import type { FunnelStep } from "./purchase-funnel";
import { classifySource } from "./store-signals";

const KEY = "sfstore-funnel-v1:";
const VIEW_KEY = "sfstore-view-v1:";
const SIGNAL_KEY = "sfstore-signal-v1:";
const SOURCE_KEY = "sfstore-source-v1";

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

/** An order was sent (web or WhatsApp): the WhatsApp funnel step, and one order for the tab's arrival source. */
export function countOrderPlaced(channel: "web" | "whatsapp") {
  if (channel === "whatsapp") countFunnelStep("whatsapp");
  try {
    const source = window.sessionStorage.getItem(SOURCE_KEY);
    if (source) countOnce(SIGNAL_KEY + "pedido", () => navigator.sendBeacon("/api/senal", `pedido:${source}`));
  } catch { /* Counting is optional. */ }
}

/** «Sin stock: consultar»: one anonymous inquiry per product and tab. */
export function countStockInquiry(productId: string) {
  countOnce(SIGNAL_KEY + "consulta:" + productId, () => navigator.sendBeacon("/api/senal", `consulta:${productId}`));
}

/**
 * Where the tab came from, read once on its first store page: the campaign tag or the referring site's name only.
 * The source stays in sessionStorage so an order from this tab can be counted for it; nothing else is kept.
 */
export function countArrival() {
  try {
    if (navigator.webdriver || window.sessionStorage.getItem(SOURCE_KEY)) return;
    const source = classifySource(document.referrer, window.location.search, window.location.hostname);
    if (!source) return;
    window.sessionStorage.setItem(SOURCE_KEY, source);
    countOnce(SIGNAL_KEY + "origen", () => navigator.sendBeacon("/api/senal", `origen:${source}`));
  } catch { /* Counting is optional. */ }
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
