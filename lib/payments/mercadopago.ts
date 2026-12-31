import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { parseAdminMoneyCents } from "../products/admin-price-calculation.ts";
import { MAX_INSTALLMENTS } from "../products/commercial-pricing.ts";
import { assertPaymentMatchesOrder, fromMercadoPagoOrder, fromMercadoPagoPayment, type PayableOrder, type ReceivedPayment } from "./payment-eligibility.ts";

// Mercado Pago for web orders (owner decision 25/11/2026): Checkout Pro charges the contado total in one payment;
// Checkout API (card token from the Card Payment Brick, Orders API /v1/orders since 26/11/2026) charges the financiado
// total in 2 or 3 installments. Amounts, installments and the order reference always come from the stored order,
// never from the browser. Nothing here is reachable until MERCADOPAGO_PAYMENTS_ENABLED is set (see isMercadoPagoEnabled).

export type MercadoPagoOrder = PayableOrder & {
  expiresAt: string; // Reservation expiry (ISO 8601): the payment window never outlives the stock hold.
  description: string;
};

export function isMercadoPagoEnabled(env: Record<string, string | undefined>) {
  return env.MERCADOPAGO_PAYMENTS_ENABLED === "1" && !!env.MERCADO_PAGO_ACCESS_TOKEN && !!env.MERCADO_PAGO_WEBHOOK_SECRET;
}

const pesos = (cents: bigint) => {
  if (cents <= BigInt(0)) throw new Error("Importe inválido.");
  return Number(cents) / 100;
};

const amountText = (cents: bigint) => {
  if (cents <= BigInt(0)) throw new Error("Importe inválido.");
  return `${cents / BigInt(100)}.${String(cents % BigInt(100)).padStart(2, "0")}`;
};

/** Buyer and lines of the stored order. Mercado Pago uses them for its fraud checks; they never decide the amount. */
export type MercadoPagoOrderDetail = {
  buyerName: string | null;
  buyerEmail: string | null;
  shippingCents: bigint;
  lines: { productId: string; name: string; category: string | null; quantity: number; unitCents: bigint }[];
};

const isEmail = (value: unknown): value is string => typeof value === "string" && value.length <= 128 && /^\S+@\S+\.\S+$/.test(value);

// Mercado Pago's own list (GET /item_categories): perfumery goes under "fashion" (Health & Beauty).
const itemCategory = (category: string | null) => /perfum/i.test(category ?? "") ? "fashion" : /mate|termo|vaso|bombilla/i.test(category ?? "") ? "home" : "others";

/** First word as the name, the rest as the surname; whatever is missing is left out. */
function buyerNames(detail: MercadoPagoOrderDetail | null) {
  const [first, ...rest] = (detail?.buyerName ?? "").trim().split(/\s+/).filter(Boolean);
  return { first: first || undefined, last: rest.join(" ") || undefined };
}

/** The order's products (and shipping), only when they add up to exactly the total to charge. */
function orderLines(order: MercadoPagoOrder, detail: MercadoPagoOrderDetail | null) {
  if (!detail?.lines.length || detail.lines.length > 99) return null; // Mercado Pago takes up to 100 items, shipping included.
  const lines = detail.lines.map(line => ({ code: line.productId.replaceAll("-", "").slice(0, 30), title: line.name.slice(0, 256),
    description: line.category?.slice(0, 256) || undefined, category: itemCategory(line.category), quantity: line.quantity, unitCents: line.unitCents }));
  if (detail.shippingCents > BigInt(0)) lines.push({ code: "envio", title: "Envío", description: undefined, category: "others", quantity: 1, unitCents: detail.shippingCents });
  if (lines.some(line => !line.title || !Number.isInteger(line.quantity) || line.quantity < 1 || line.unitCents <= BigInt(0))) return null;
  const sum = lines.reduce((total, line) => total + line.unitCents * BigInt(line.quantity), BigInt(0));
  return sum === order.totalCents ? lines : null;
}

/** Checkout Pro preference for a contado order: one installment, no voucher/ATM methods, approve-or-reject only. */
export function contadoPreference(order: MercadoPagoOrder, siteUrl: string, orderId: string, detail: MercadoPagoOrderDetail | null = null) {
  if (order.mode !== "contado") throw new Error("Checkout Pro solo cobra el precio de contado.");
  const site = new URL(siteUrl);
  if (site.protocol !== "https:") throw new Error("Mercado Pago requiere una URL https.");
  // Every return lands on the order receipt, which shows the status stored by the webhook, never the URL outcome.
  const back = new URL(`/checkout/exito?order=${encodeURIComponent(orderId)}`, site).toString();
  const total = pesos(order.totalCents);
  const buyer = buyerNames(detail);
  return {
    items: orderLines(order, detail)?.map(line => ({ id: line.code, title: line.title, description: line.description, category_id: line.category, quantity: line.quantity, unit_price: pesos(line.unitCents), currency_id: "ARS" }))
      ?? [{ id: order.reference, title: order.description, quantity: 1, unit_price: total, currency_id: "ARS" }],
    payer: detail ? { name: buyer.first, surname: buyer.last, email: isEmail(detail?.buyerEmail) ? detail.buyerEmail : undefined } : undefined,
    external_reference: order.reference,
    payment_methods: {
      installments: 1, // A contado price can never be paid in installments (Ley 25.065 art. 37 c).
      default_installments: 1,
      // Any card in one payment (owner rule 04/12/2026): account money, debit, prepaid or credit.
      excluded_payment_types: [{ id: "ticket" }, { id: "atm" }],
    },
    binary_mode: true,
    expires: true,
    expiration_date_to: order.expiresAt,
    date_of_expiration: order.expiresAt,
    notification_url: new URL("/api/mercadopago/webhook", site).toString(),
    back_urls: { success: back, pending: back, failure: back },
    auto_return: "approved",
    statement_descriptor: "SFSTORE",
  };
}

/** Closes a Checkout Pro link once its order is paid, so the same link cannot charge the order a second time. */
export const expiredPreference = (nowIso: string) => ({ expires: true, expiration_date_to: nowIso });

/**
 * Checkout API order (POST /v1/orders) for a financiado order. The browser only supplies the card token, the card
 * brand and the chosen installments; amount, reference and description come from the stored order.
 */
export function financedOrder(order: MercadoPagoOrder, card: { token: string; installments: number; paymentMethodId: string; payerEmail: string }, detail: MercadoPagoOrderDetail | null = null) {
  if (order.mode !== "financiado") throw new Error("Las cuotas solo cobran el precio de lista.");
  if (!Number.isInteger(card.installments) || card.installments < 2 || card.installments > MAX_INSTALLMENTS) throw new Error("Cantidad de cuotas no habilitada.");
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(card.token) || !/^[a-z_]{2,40}$/.test(card.paymentMethodId)) throw new Error("Datos de tarjeta inválidos.");
  const amount = amountText(order.totalCents);
  const buyer = buyerNames(detail);
  return {
    body: {
      type: "online",
      processing_mode: "automatic",
      total_amount: amount,
      external_reference: order.reference,
      description: order.description,
      payer: { email: card.payerEmail, first_name: buyer.first, last_name: buyer.last },
      items: orderLines(order, detail)?.map(line => ({ external_code: line.code, title: line.title, description: line.description, category_id: line.category, quantity: line.quantity, unit_price: amountText(line.unitCents) })),
      transactions: { payments: [{ amount, payment_method: { id: card.paymentMethodId, type: "credit_card", token: card.token, installments: card.installments, statement_descriptor: "SFSTORE" } }] },
    },
    // One charge per card token (tokens are single-use): a retried or double-submitted request cannot charge twice,
    // while a new attempt after a rejection (new token) is still possible. The database accepts one approval per order.
    idempotencyKey: `${order.reference}:${card.installments}:${createHash("sha256").update(card.token).digest("hex").slice(0, 24)}`,
  };
}

/** Checkout Pro payment ID or Orders API ID, whose webhook representation can vary in case. */
export const isMercadoPagoChargeId = (id: string) => /^(?:[0-9]{1,20}|ORD[A-Z0-9]{8,60})$/i.test(id);

/**
 * Webhook authenticity (Mercado Pago «x-signature»): HMAC-SHA256 of `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`
 * with the account's webhook secret. The manifest preserves the case of the received data.id.
 * Old timestamps are rejected to limit replays.
 */
export function verifyWebhookSignature(input: { signature: string | null; requestId: string | null; dataId: string; secret: string; nowMs: number; toleranceMs?: number }) {
  if (!input.signature || !input.requestId || !isMercadoPagoChargeId(input.dataId)) return false;
  const parts = Object.fromEntries(input.signature.split(",").map(part => part.trim().split("=", 2) as [string, string]));
  const ts = parts.ts, v1 = parts.v1;
  if (!ts || !v1 || !/^\d{10,13}$/.test(ts) || !/^[0-9a-f]{64}$/.test(v1)) return false;
  const tsMs = ts.length === 10 ? Number(ts) * 1000 : Number(ts);
  if (Math.abs(input.nowMs - tsMs) > (input.toleranceMs ?? 5 * 60 * 1000)) return false;
  const expected = createHmac("sha256", input.secret).update(`id:${input.dataId};request-id:${input.requestId};ts:${ts};`).digest();
  return timingSafeEqual(expected, Buffer.from(v1, "hex"));
}

export type MercadoPagoPaymentRecord = {
  id: number;
  status: string;
  payment_type_id: string;
  installments: number;
  transaction_amount: number;
  currency_id: string;
  external_reference: string;
  status_detail?: string;
  /** Total refunded so far (full: status "refunded"; partial: approved + status_detail "partially_refunded"). */
  transaction_amount_refunded?: number;
};

/** GET /v1/orders/{id} (Orders API). Amounts are decimal strings; paid_amount includes any interest Mercado Pago adds. */
export type MercadoPagoOrderRecord = {
  id: string;
  status: string;
  status_detail: string;
  external_reference: string;
  total_amount: string;
  currency: string;
  transactions?: { payments?: { id: string; amount: string; paid_amount?: string; status: string; status_detail: string;
    payment_method: { id: string; type: string; installments: number } }[] };
};

export type SettlementOutcome = "approved" | "review" | "pending" | "rejected" | "refunded";
export type SettlementDeps = {
  loadOrder: (reference: string) => Promise<MercadoPagoOrder | null>;
  // The database decides: "approved", or "review" when the order can no longer take it (already paid, expired…).
  approve: (input: { reference: string; providerPaymentId: string; amountCents: bigint; installments: number; method: string }) => Promise<"approved" | "review">;
  // amountCents: what Mercado Pago charged, when readable, so the administrator knows what a refund would return.
  review: (input: { reference: string | null; providerPaymentId: string; reason: string; amountCents: bigint | null }) => Promise<void>;
  // refundedCents: total Mercado Pago reports as refunded. The database registers it only for the charge that paid the order.
  refund: (input: { providerPaymentId: string; reference: string; refundedCents: bigint }) => Promise<"refunded" | "partial" | "replayed" | "ignored">;
};
type Charge = { status: "approved" | "pending" | "rejected"; reference: string; received: () => ReceivedPayment };

/**
 * Settles a charge read back from Mercado Pago (the only source of truth). The order is confirmed only when Mercado Pago
 * reports it approved and the method, installments, currency, reference and amount match the stored order exactly;
 * anything else goes to manual review (and, when charged, to a refund decision) without confirming. Infrastructure
 * failures propagate (the webhook answers non-2xx and Mercado Pago retries); only real mismatches become reviews.
 */
async function settleCharge(providerId: string, charge: Charge, deps: SettlementDeps): Promise<SettlementOutcome> {
  if (charge.status !== "approved") return charge.status; // Not charged: the reservation simply runs its course.
  let received: ReceivedPayment | null = null;
  let mismatch: unknown = null;
  try { received = charge.received(); } catch (error) { mismatch = error; }
  const amountCents = received?.amountCents ?? null;
  const order = charge.reference ? await deps.loadOrder(charge.reference) : null;
  if (!order) {
    await deps.review({ reference: null, providerPaymentId: providerId, reason: "Pago aprobado sin pedido asociado.", amountCents });
    return "review";
  }
  try {
    if (!received) throw mismatch;
    assertPaymentMatchesOrder(order, received);
  } catch (error) {
    await deps.review({ reference: order.reference, providerPaymentId: providerId, reason: error instanceof Error ? error.message : "Pago no coincidente.", amountCents });
    return "review";
  }
  return deps.approve({ reference: order.reference, providerPaymentId: providerId, amountCents: received.amountCents, installments: received.installments, method: received.method });
}

const REJECTED_PAYMENT = new Set(["rejected", "cancelled", "charged_back"]);

/** Total refunded, in cents (0 when nothing was refunded). Fails closed when Mercado Pago reports an unreadable amount. */
function refundedCents(payment: MercadoPagoPaymentRecord): bigint {
  const full = payment.status === "refunded";
  const partial = payment.status === "approved" && payment.status_detail === "partially_refunded";
  const reported = payment.transaction_amount_refunded;
  if (!full && !partial && !(typeof reported === "number" && reported > 0)) return BigInt(0);
  // A full refund without the amount returned the whole charge; a partial one without it is unreadable.
  const value = reported == null && full ? payment.transaction_amount : reported;
  let cents: bigint;
  try { cents = parseAdminMoneyCents(String(value)); } catch { throw new Error("Reembolso de Mercado Pago con importe ilegible."); }
  if (cents <= BigInt(0) || cents > parseAdminMoneyCents(String(payment.transaction_amount))) throw new Error("Reembolso de Mercado Pago con importe inválido.");
  return cents;
}

/** Checkout Pro payment (GET /v1/payments/{id}). A refund read here is registered for the order the payment confirmed. */
export async function settleMercadoPagoPayment(paymentId: string, deps: SettlementDeps & { fetchPayment: (id: string) => Promise<MercadoPagoPaymentRecord> }): Promise<SettlementOutcome> {
  if (!/^\d{1,20}$/.test(paymentId)) throw new Error("Pago inválido.");
  const payment = await deps.fetchPayment(paymentId);
  if (String(payment.id) !== paymentId) throw new Error("Respuesta de Mercado Pago inconsistente.");
  const refunded = refundedCents(payment);
  const status = payment.status === "approved" ? "approved" : REJECTED_PAYMENT.has(payment.status) || payment.status === "refunded" ? "rejected" : "pending";
  // A partially refunded payment is still approved: it settles first (idempotent), then the refund is recorded.
  const settled = await settleCharge(paymentId, { status, reference: payment.external_reference, received: () => fromMercadoPagoPayment(payment) }, deps);
  if (refunded === BigInt(0) || !payment.external_reference) return settled;
  const result = await deps.refund({ providerPaymentId: paymentId, reference: payment.external_reference, refundedCents: refunded });
  return result === "ignored" ? settled : "refunded";
}

const REJECTED_ORDER = new Set(["failed", "canceled", "expired", "refunded"]);

export async function verifyMercadoPagoRefund(id: string, deps: {
  getPayment: (id: string) => Promise<MercadoPagoPaymentRecord>;
  getOrder: (id: string) => Promise<MercadoPagoOrderRecord>;
}): Promise<{ reference: string | null } | null> {
  if (!isMercadoPagoChargeId(id)) return null;
  if (/^[0-9]+$/.test(id)) {
    const payment = await deps.getPayment(id);
    return String(payment?.id) === id && payment.status === "refunded"
      ? { reference: payment.external_reference ?? null }
      : null;
  }
  const order = await deps.getOrder(id);
  return order?.id === id && order.status === "refunded" && order.status_detail === "refunded"
    ? { reference: order.external_reference ?? null }
    : null;
}

/** Checkout API order (GET /v1/orders/{id}). Approved means processed/accredited; failed, canceled or expired means not charged. */
export async function settleMercadoPagoOrder(orderId: string, deps: SettlementDeps & { fetchOrder: (id: string) => Promise<MercadoPagoOrderRecord> }) {
  if (!/^ORD[A-Z0-9]{8,60}$/.test(orderId)) throw new Error("Orden inválida.");
  const order = await deps.fetchOrder(orderId);
  if (order.id !== orderId) throw new Error("Respuesta de Mercado Pago inconsistente.");
  const status = order.status === "processed" && order.status_detail === "accredited" ? "approved" : REJECTED_ORDER.has(order.status) ? "rejected" : "pending";
  return settleCharge(orderId, { status, reference: order.external_reference, received: () => fromMercadoPagoOrder(order) }, deps);
}
