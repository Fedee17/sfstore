// Browser calls to this store's Mercado Pago endpoints, shared by checkout (opens Mercado Pago right after creating the
// order) and the receipt (pay button and card payment). A refusal keeps the server's code as the error message.
export async function postMercadoPago(path: string, body: unknown) {
  const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.code ?? "PAYMENT_UNAVAILABLE");
  return data;
}

/** Checkout Pro link of a pending one-payment order; the server reuses the open link, so a retry never charges twice. */
export async function mercadoPagoCheckoutUrl(orderId: string): Promise<string> {
  const data = await postMercadoPago("/api/mercadopago/create-preference", { orderId });
  if (typeof data?.url !== "string") throw new Error("PAYMENT_UNAVAILABLE");
  return data.url;
}
