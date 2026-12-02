import "server-only";
import { requireAdminActionSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { authorizeCheckoutBuyer } from "@/services/checkout-server";
import { recheckMercadoPagoCharge, type MercadoPagoDeps } from "@/lib/payments/mercadopago-handlers";
import { isMercadoPagoChargeId, verifyMercadoPagoRefund, type MercadoPagoOrderRecord, type MercadoPagoPaymentRecord } from "@/lib/payments/mercadopago";

// Production adapters for lib/payments/mercadopago-handlers.ts: Mercado Pago REST API with the server access token
// (never sent to the browser) and Supabase service-role RPCs. Requests time out instead of hanging the checkout.
const API = "https://api.mercadopago.com";

async function mp<T>(path: string, init: RequestInit & { idempotencyKey?: string; accept?: (status: number, body: unknown) => T | undefined } = {}): Promise<T> {
  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!token) throw new Error("MERCADOPAGO_NOT_CONFIGURED");
  const response = await fetch(API + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.idempotencyKey ? { "X-Idempotency-Key": init.idempotencyKey } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (response.ok) return response.json() as Promise<T>;
  const accepted = init.accept?.(response.status, await response.json().catch(() => null));
  if (accepted !== undefined) return accepted;
  throw new Error(`MERCADOPAGO_HTTP_${response.status}`);
}

// POST /v1/orders answers 402 when the card charge failed; the created (failed) order comes in `data`.
const failedOrder = (status: number, body: unknown) => {
  const data = (body as { data?: MercadoPagoOrderRecord } | null)?.data;
  return status === 402 && typeof data?.id === "string" ? data : undefined;
};

export function mercadoPagoDeps(): MercadoPagoDeps {
  return {
    env: process.env,
    nowMs: () => Date.now(),
    authorizeBuyer: authorizeCheckoutBuyer,
    rpc: async (name, args) => {
      const { data, error } = await getSupabaseAdminClient().rpc(name, args);
      if (error) throw new Error(error.message);
      return data;
    },
    createPreference: body => mp("/checkout/preferences", { method: "POST", body: JSON.stringify(body) }),
    expirePreference: async (id, body) => { await mp(`/checkout/preferences/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }); },
    createOrder: request => mp<MercadoPagoOrderRecord>("/v1/orders", { method: "POST", body: JSON.stringify(request.body), idempotencyKey: request.idempotencyKey, accept: failedOrder }),
    getOrder: id => mp<MercadoPagoOrderRecord>(`/v1/orders/${encodeURIComponent(id)}`),
    getPayment: id => mp<MercadoPagoPaymentRecord>(`/v1/payments/${encodeURIComponent(id)}`),
  };
}

export async function resolveMercadoPagoReview(paymentId: string, resolution: string) {
  const admin = await requireAdminActionSession();
  const note = resolution.trim();
  if (!isMercadoPagoChargeId(paymentId) || note.length < 3 || note.length > 300) throw new Error("Resolución inválida.");
  const db = getSupabaseAdminClient();
  const { data: review, error: reviewError } = await db.from("checkout_mercadopago_payments")
    .select("review_kind").eq("provider_payment_id", paymentId).eq("status", "review").single();
  if (reviewError || !review) throw new Error("No se pudo leer la revisión.");

  const args = { p_provider_payment_id: paymentId, p_admin_id: admin.id, p_resolution: note };
  if (review.review_kind === "refund") {
    const refund = await verifyMercadoPagoRefund(paymentId, mercadoPagoDeps()).catch(() => null);
    if (!refund) return { status: "unverified" } as const;
    const { data, error } = await db.rpc("resolve_checkout_mercadopago_refund", { ...args, p_external_reference: refund.reference });
    if (error || typeof data?.reservationReleased !== "boolean") throw new Error("No se pudo registrar el reembolso.");
    return { status: "refunded", reservationReleased: data.reservationReleased } as const;
  }

  const { error } = await db.rpc("resolve_checkout_mercadopago_review", args);
  if (error) throw new Error("No se pudo registrar la resolución.");
  return { status: "resolved" } as const;
}

// Admin recheck of a payment whose webhook was lost: read it from Mercado Pago and settle it like the webhook would.
export async function recheckMercadoPagoPayment(paymentId: string) {
  await requireAdminActionSession();
  return recheckMercadoPagoCharge(paymentId.trim(), mercadoPagoDeps());
}
