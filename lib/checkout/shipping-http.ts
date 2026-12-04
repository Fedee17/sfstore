import { CheckoutError, isUuid, parseCheckoutRequest, type CheckoutRequest } from "./contract";
import { parseShippingDestination, type ShippingDestination } from "./argentina";
import { assertCheckoutOrigin, readCheckoutBody } from "./http";
export async function handleShippingAction(request: Request, dependencies: {
  authorize: () => Promise<string|null>;
  perform: (buyer: string, input: ShippingDestination | CheckoutRequest) => Promise<unknown>;
  // Set by the route from lib/payments/mercadopago.ts isMercadoPagoEnabled; a quotation is paid with Mercado Pago.
  mercadopagoEnabled?: boolean;
}, mode: "rates" | "request") {
  const headers = { "Cache-Control": "no-store" };
  try {
    assertCheckoutOrigin(request);
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") throw new CheckoutError("CHECKOUT_INVALID_REQUEST",415);
    const buyer = await dependencies.authorize();
    if (!isUuid(buyer)) throw new CheckoutError("CHECKOUT_UNAUTHORIZED",401);
    const input = mode === "rates" ? parseShippingDestination(await readCheckoutBody(request)) : parseCheckoutRequest(await readCheckoutBody(request), { mercadopago: dependencies.mercadopagoEnabled === true });
    if ("shipping" in input) {
      // Owner decision 04/12/2026: the approved total is the cash price plus shipping, paid in one Mercado Pago payment.
      if (input.shipping.method !== "shipping" || input.priceMode !== "contado") throw new CheckoutError("CHECKOUT_INVALID_REQUEST",400);
      parseShippingDestination({ province: input.shipping.province, city: input.shipping.city, postalCode: input.shipping.postalCode });
    }
    return Response.json(await dependencies.perform(buyer,input),{ headers });
  } catch (error) {
    return Response.json({ code: error instanceof CheckoutError ? error.code : "CHECKOUT_UNAVAILABLE", error: "No se pudo procesar el envío. No se creó un pedido ni una reserva." },{ status: error instanceof CheckoutError ? error.status : 503, headers });
  }
}
