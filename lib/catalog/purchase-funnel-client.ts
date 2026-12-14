import type { FunnelStep } from "./purchase-funnel";
import { campaignTag, classifySource } from "./store-signals";

const KEY = "sfstore-funnel-v1:";
const VIEW_KEY = "sfstore-view-v1:";
const SIGNAL_KEY = "sfstore-signal-v1:";
const SOURCE_KEY = "sfstore-source-v1";
const CAMPAIGN_KEY = "sfstore-campaign-v1";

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

/** An order was sent (web or WhatsApp): the WhatsApp funnel step, and one order for the tab's source and campaign. */
export function countOrderPlaced(channel: "web" | "whatsapp") {
  if (channel === "whatsapp") countFunnelStep("whatsapp");
  try {
    const source = window.sessionStorage.getItem(SOURCE_KEY);
    if (source) countOnce(SIGNAL_KEY + "pedido", () => navigator.sendBeacon("/api/senal", `pedido:${source}`));
    const campaign = window.sessionStorage.getItem(CAMPAIGN_KEY);
    if (campaign) countOnce(SIGNAL_KEY + "campedido", () => navigator.sendBeacon("/api/senal", `campedido:${campaign}`));
  } catch { /* Counting is optional. */ }
}

/** A product (or family publication) reached the cart: once per product and tab, only its id. */
export function countCartAdd(productId: string) {
  countOnce(SIGNAL_KEY + "carrito:" + productId, () => navigator.sendBeacon("/api/senal", `carrito:${productId}`));
}

/** «Sin stock: consultar»: one anonymous inquiry per product and tab. */
export function countStockInquiry(productId: string) {
  countOnce(SIGNAL_KEY + "consulta:" + productId, () => navigator.sendBeacon("/api/senal", `consulta:${productId}`));
}

/**
 * Where the tab came from, read once on its first store page: the source tag or the referring site's name, and the
 * campaign tag if the link had one. Both stay in sessionStorage so an order from this tab counts for them.
 */
export function countArrival() {
  try {
    if (navigator.webdriver || window.sessionStorage.getItem(SOURCE_KEY)) return;
    const source = classifySource(document.referrer, window.location.search, window.location.hostname);
    if (!source) return;
    window.sessionStorage.setItem(SOURCE_KEY, source);
    countOnce(SIGNAL_KEY + "origen", () => navigator.sendBeacon("/api/senal", `origen:${source}`));
    const campaign = campaignTag(window.location.search);
    if (!campaign) return;
    window.sessionStorage.setItem(CAMPAIGN_KEY, campaign);
    countOnce(SIGNAL_KEY + "campana", () => navigator.sendBeacon("/api/senal", `campana:${campaign}`));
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
