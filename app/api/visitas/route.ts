import { after } from "next/server";
import { isAdminVisitor } from "@/lib/admin-session";
import { isLikelyBot } from "@/lib/catalog/search-demand";
import { isSameOriginBeacon } from "@/lib/catalog/purchase-funnel";
import { parseViewedProductId } from "@/lib/catalog/product-views";
import { recordProductView } from "@/services/product-views";

const noContent = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

// Product-page beacon from the store itself: the body is only the product id. Anything else is dropped without detail.
export async function POST(request: Request) {
  if (!isSameOriginBeacon(request) || isLikelyBot(request.headers.get("user-agent")) || await isAdminVisitor()) return noContent();
  if (Number(request.headers.get("content-length") ?? 0) > 36) return noContent();
  const body = await request.text().catch(() => "");
  const productId = parseViewedProductId(body.length <= 36 ? body : "");
  if (productId) after(() => recordProductView(productId));
  return noContent();
}
