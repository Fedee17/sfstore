import { after } from "next/server";
import { isAdminVisitor } from "@/lib/admin-session";
import { isLikelyBot } from "@/lib/catalog/search-demand";
import { isSameOriginBeacon, parseFunnelStep } from "@/lib/catalog/purchase-funnel";
import { deviceSignal } from "@/lib/catalog/store-signals";
import { recordFunnelStep } from "@/services/purchase-funnel";
import { recordStoreSignal } from "@/services/store-signals";

const noContent = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

// Funnel beacon from the store itself: the body is only the step name. Anything else is dropped without detail.
// Product, cart and checkout also count for the device type (only «movil» or «compu» is kept).
export async function POST(request: Request) {
  const userAgent = request.headers.get("user-agent");
  if (!isSameOriginBeacon(request) || isLikelyBot(userAgent) || await isAdminVisitor()) return noContent();
  if (Number(request.headers.get("content-length") ?? 0) > 16) return noContent();
  const body = await request.text().catch(() => "");
  const step = parseFunnelStep(body.length <= 16 ? body : "");
  if (!step) return noContent();
  after(async () => {
    await recordFunnelStep(step);
    if (step === "product" || step === "cart" || step === "checkout") await recordStoreSignal(deviceSignal(userAgent, step));
  });
  return noContent();
}
