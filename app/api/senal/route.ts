import { after } from "next/server";
import { isAdminVisitor } from "@/lib/admin-session";
import { isLikelyBot } from "@/lib/catalog/search-demand";
import { isSameOriginBeacon } from "@/lib/catalog/purchase-funnel";
import { STORE_SIGNAL_MAX_BYTES, parseStoreSignal } from "@/lib/catalog/store-signals";
import { recordStoreSignal } from "@/services/store-signals";

const noContent = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

// Store signal beacon (arrival source, out-of-stock inquiry, order per source): the body is only `kind:key`.
export async function POST(request: Request) {
  if (!isSameOriginBeacon(request) || isLikelyBot(request.headers.get("user-agent")) || await isAdminVisitor()) return noContent();
  if (Number(request.headers.get("content-length") ?? 0) > STORE_SIGNAL_MAX_BYTES) return noContent();
  const body = await request.text().catch(() => "");
  const signal = parseStoreSignal(body);
  if (signal) after(() => recordStoreSignal(signal));
  return noContent();
}
