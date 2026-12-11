import { after } from "next/server";
import { isAdminVisitor } from "@/lib/admin-session";
import { isLikelyBot } from "@/lib/catalog/search-demand";
import { isSameOriginBeacon } from "@/lib/catalog/purchase-funnel";
import { STORE_SIGNAL_MAX_BYTES, deviceSignal, parseStoreSignal } from "@/lib/catalog/store-signals";
import { recordStoreSignal } from "@/services/store-signals";

const noContent = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

// Store signal beacon (source, campaign, cart addition, inquiry, order): the body is only `kind:key`. A visit and an
// order also count for the device type, read here from the header and kept only as «movil» or «compu».
export async function POST(request: Request) {
  const userAgent = request.headers.get("user-agent");
  if (!isSameOriginBeacon(request) || isLikelyBot(userAgent) || await isAdminVisitor()) return noContent();
  if (Number(request.headers.get("content-length") ?? 0) > STORE_SIGNAL_MAX_BYTES) return noContent();
  const body = await request.text().catch(() => "");
  const signal = parseStoreSignal(body);
  if (!signal) return noContent();
  const step = signal.kind === "source" ? "visita" : signal.kind === "source_order" ? "pedido" : null;
  after(async () => {
    await recordStoreSignal(signal);
    if (step) await recordStoreSignal(deviceSignal(userAgent, step));
  });
  return noContent();
}
