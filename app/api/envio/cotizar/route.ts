import { CheckoutError } from "@/lib/checkout/contract";
import { assertCheckoutOrigin, readCheckoutBody } from "@/lib/checkout/http";
import { isArgentinaProvince } from "@/lib/checkout/postal-code";
import { normalizePostalCode } from "@/lib/checkout/postal-code-format";
import { QuoterError, quoteShippingByPostalCode } from "@/services/shipping-quoter";

/** Product page shipping quoter (owner decision 04/12/2026). Public: same-origin JSON only, no buyer data, nothing stored. */
export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const failure = (code: string, status: number) => Response.json({ code }, { status, headers });
  try {
    assertCheckoutOrigin(request);
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return failure("CHECKOUT_INVALID_REQUEST", 415);
    const body = await readCheckoutBody(request);
    const input = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : {};
    const postalCode = typeof input.postalCode === "string" ? normalizePostalCode(input.postalCode) : null;
    if (Object.keys(input).some(key => key !== "postalCode" && key !== "province") || !postalCode
      || (input.province !== undefined && !isArgentinaProvince(input.province))) return failure("POSTAL_CODE_INVALID", 400);
    return Response.json(await quoteShippingByPostalCode(postalCode, input.province as string | undefined), { headers });
  } catch (error) {
    if (error instanceof QuoterError) return failure(error.code, error.code === "POSTAL_CODE_UNKNOWN" ? 404 : 400);
    if (error instanceof CheckoutError && error.status < 500) return failure(error.code, error.status);
    return failure("SHIPPING_QUOTE_UNAVAILABLE", 503);
  }
}
