import { timingSafeEqual } from "node:crypto";
import { revalidateAfterWrite } from "@/lib/catalog/public-catalog-revalidation";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { fetchMepQuote } from "@/lib/usd-pricing";

/**
 * Vercel schedule «dolar-mep» (every 30 minutes, vercel.json): reprices the products that have a USD cost with the
 * MEP seller rate. Fail-closed: no secret, a bad quote or a held move (>10%) change nothing.
 */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const secret = process.env.CRON_SECRET ?? "";
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (secret.length < 16 || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ code: "UNAUTHORIZED" }, { status: 401, headers });
  }
  const quote = await fetchMepQuote();
  if (!quote) return Response.json({ code: "MEP_QUOTE_UNAVAILABLE" }, { status: 502, headers });
  const { data, error } = await getSupabaseAdminClient().rpc("apply_usd_pricing", { p_rate: quote.rate, p_quoted_at: quote.quotedAt });
  if (error) return Response.json({ code: "USD_PRICING_FAILED" }, { status: 500, headers });
  if ((data as { changed?: number })?.changed) revalidateAfterWrite("dolar-mep", [], { publicCatalog: true });
  console.info("dolar-mep", JSON.stringify(data));
  return Response.json(data, { status: (data as { status?: string })?.status === "held" ? 409 : 200, headers });
}
