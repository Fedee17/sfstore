import { CheckoutError } from "@/lib/checkout/contract";
import { assertCheckoutOrigin, readCheckoutBody } from "@/lib/checkout/http";
import { parseVisitRequest } from "@/lib/showroom";
import { bookShowroomVisit, readFreeShowroomDays } from "@/services/showroom";

/** Books a showroom visit (owner request 30/12/2026). Public: same-origin JSON only; it never says who has a time. */
export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const failure = (code: string, status: number) => Response.json({ code }, { status, headers });
  try {
    assertCheckoutOrigin(request);
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return failure("VISIT_INVALID", 415);
    const visit = parseVisitRequest(await readCheckoutBody(request), new Date());
    if (!visit) return failure("VISIT_INVALID", 400);
    const status = await bookShowroomVisit(visit);
    return Response.json(status === "taken" ? { status, days: await readFreeShowroomDays() } : { status }, { headers });
  } catch (error) {
    if (error instanceof CheckoutError && error.status < 500) return failure(error.code, error.status);
    return failure("VISIT_UNAVAILABLE", 503);
  }
}
