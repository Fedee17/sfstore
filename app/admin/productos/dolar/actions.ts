"use server";

import { redirect } from "next/navigation";
import { requireAdminActionSession } from "@/lib/admin-session";
import { isUuid } from "@/lib/checkout/contract";
import { revalidateAfterWrite } from "@/lib/catalog/public-catalog-revalidation";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { fetchMepQuote, parseUsdDecimal } from "@/lib/usd-pricing";

/** Saves a product's USD cost and percentage («Volver a pesos» keeps the peso cost and the %, which keep pricing it); priced at once with the last MEP. */
export async function saveUsdPricing(form: FormData) {
  await requireAdminActionSession();
  const id = String(form.get("productId") ?? "");
  const costText = String(form.get("costUsd") ?? "").trim(), markupText = String(form.get("markup") ?? "").trim();
  const clearing = form.get("clear") === "1";
  const cost = clearing ? null : parseUsdDecimal(costText, 0.01, 9999999.99);
  const markup = clearing ? null : parseUsdDecimal(markupText, 0, 10000);
  if (!isUuid(id) || (!clearing && (cost === null || markup === null))) redirect("/admin/productos/dolar?error=invalid");
  const client = getSupabaseAdminClient();
  const save = () => client.rpc("set_product_usd_pricing", { p_product: id, p_cost_usd: cost, p_markup: markup });
  let { error } = await save();
  // First product before the schedule ever ran: apply the current MEP once, then save again.
  if (error?.message.includes("USD_RATE_MISSING")) {
    const quote = await fetchMepQuote();
    const applied = quote ? await client.rpc("apply_usd_pricing", { p_rate: quote.rate, p_quoted_at: quote.quotedAt }) : null;
    if (applied && !applied.error) ({ error } = await save());
  }
  if (error) redirect(`/admin/productos/dolar?error=${error.message.includes("USD_RATE_MISSING") ? "rate" : "write"}`);
  revalidateAfterWrite("usd-pricing", ["/admin/productos/dolar"], { publicCatalog: true });
  redirect(`/admin/productos/dolar?done=${clearing ? "cleared" : "saved"}`);
}
