/**
 * Purchase funnel from the store's own data. The browser reports each step at most once per tab (no cookie, no
 * identifier, no consent needed); the database keeps only a total per day and step. Orders come from `orders`.
 * Same steps as the table check (202611290008_purchase_funnel.sql, widened by 202612110003_funnel_whatsapp_step.sql).
 * `whatsapp`: the checkout sent the order by WhatsApp (transfer, or Mercado Pago unavailable), which creates no web order.
 * `quote`: the checkout quoted the shipping (202612110004_store_signals.sql); shown inside «Empezaron la compra».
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

const STEP_LABELS = {
  product: "Vieron un producto",
  cart: "Agregaron al carrito",
  checkout: "Empezaron la compra",
  order: "Hicieron el pedido",
  paid: "Pagaron en la web",
} as const;
export type FunnelSummaryStep = { key: keyof typeof STEP_LABELS; label: string; count: number; fromPrevious: number | null; detail: string | null };

const percent = (part: number, whole: number) => whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;

export function summarizeFunnel(rows: FunnelRow[], allOrders: FunnelOrder[]) {
  const orders = allOrders.filter(order => !isTestOrder(order));
  const totals: Record<FunnelStep, number> = { product: 0, cart: 0, checkout: 0, whatsapp: 0, quote: 0 };
  const days = new Set<string>();
  for (const row of rows) {
    const step = parseFunnelStep(row.step);
    if (!step || !Number.isSafeInteger(row.sessions) || row.sessions <= 0) continue;
    totals[step] += row.sessions;
    days.add(row.day);
  }
  const paid = orders.filter(order => order.payment_status === "paid").length;
  const ordered = orders.length + totals.whatsapp;
  // Only web orders can be paid on the web: a WhatsApp order is paid by transfer, outside the store.
  const entry = (key: FunnelSummaryStep["key"], count: number, fromPrevious: number | null, detail: string | null = null): FunnelSummaryStep =>
    ({ key, label: STEP_LABELS[key], count, fromPrevious, detail });
  const steps = [
    entry("product", totals.product, null),
    entry("cart", totals.cart, percent(totals.cart, totals.product)),
    entry("checkout", totals.checkout, percent(totals.checkout, totals.cart), totals.quote > 0 ? `${totals.quote} cotizaron el envío` : null),
    entry("order", ordered, percent(ordered, totals.checkout), totals.whatsapp > 0 ? `${orders.length} por la web · ${totals.whatsapp} por WhatsApp` : null),
    entry("paid", paid, percent(paid, orders.length)),
  ];
  // What the phone and computer lanes do not show: shipping quotes, where the orders went, and web payments.
  const outcome = { quoted: totals.quote, web: orders.length, whatsapp: totals.whatsapp, paid };
  return { steps, outcome, overall: percent(ordered, totals.product), days: days.size };
}
