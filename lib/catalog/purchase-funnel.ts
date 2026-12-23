/**
 * Purchase funnel from the store's own data. The browser reports each step at most once per tab (no cookie, no
 * identifier, no consent needed); the database keeps only a total per day and step. Orders come from `orders`.
 * Same steps as the table check (202611290008_purchase_funnel.sql, widened by 202612110003_funnel_whatsapp_step.sql).
 * `whatsapp`: the checkout opened WhatsApp (transfer, or Mercado Pago unavailable). It creates no web order and does not
 * prove that the message was sent.
 * `quote`: the checkout quoted the shipping (202612110004_store_signals.sql).
 */
import { isKnownFixture } from "../commercial-reporting/evidence.ts";

export const FUNNEL_STEPS = ["product", "cart", "checkout", "whatsapp", "quote"] as const;
export const FUNNEL_WINDOW_DAYS = 30;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];
export type FunnelRow = { day: string; step: string; sessions: number };
export type FunnelOrder = {
  id: string;
  payment_status: string | null;
  order_items?: { product_id: string | null; products: { category_id: string | null } | null }[] | null;
};

/** Reviewed test orders (by id, product or category) are left out, same registry as the reports. */
export function isTestOrder(order: FunnelOrder) {
  return isKnownFixture("order", order.id) || (order.order_items ?? []).some(item =>
    (item.product_id !== null && isKnownFixture("product", item.product_id))
    || (item.products?.category_id != null && isKnownFixture("category", item.products.category_id)));
}

export function parseFunnelStep(raw: unknown): FunnelStep | null {
  return typeof raw === "string" && (FUNNEL_STEPS as readonly string[]).includes(raw) ? raw as FunnelStep : null;
}

/** sendBeacon cannot carry a token: only same-origin requests count, and a stated foreign Origin always loses. */
export function isSameOriginBeacon(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) {
    try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
  }
  return request.headers.get("sec-fetch-site") === "same-origin";
}

/** What the phone and computer lanes do not show: shipping quotes, web orders, those paid, and WhatsApp openings. */
export function summarizeFunnel(rows: FunnelRow[], allOrders: FunnelOrder[]) {
  const orders = allOrders.filter(order => !isTestOrder(order));
  const totals: Record<FunnelStep, number> = { product: 0, cart: 0, checkout: 0, whatsapp: 0, quote: 0 };
  for (const row of rows) {
    const step = parseFunnelStep(row.step);
    if (step && Number.isSafeInteger(row.sessions) && row.sessions > 0) totals[step] += row.sessions;
  }
  return { quoted: totals.quote, web: orders.length, whatsapp: totals.whatsapp, paid: orders.filter(order => order.payment_status === "paid").length };
}
