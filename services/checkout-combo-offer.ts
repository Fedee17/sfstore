import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { getPublicProductBySlug, getRelatedProducts } from "@/services/cached-public-catalog";
import { hasValidWebPrice } from "@/lib/web-transfer-pricing";
import type { PublicProduct } from "@/services/products";

export type ReceiptComboOffer = { id: string; expiresAt: string; product: PublicProduct };

const offerable = (product: PublicProduct | null | undefined, excluded: Set<string>): product is PublicProduct =>
  Boolean(product && product.kind !== "family" && product.kind !== "combo" && product.stock > 0
    && hasValidWebPrice(product.price) && hasValidWebPrice(product.transferPrice) && !excluded.has(product.id));

/**
 * «Combinalo con» (owner request 02/12/2026): the store picks the first related product of the order that can be
 * sold alone, then the database stores one offer per paid order (idempotent) with its 24 h deadline. Nothing is
 * shown when there is no candidate, the offer expired or was used, or the product ran out. Errors hide the section.
 */
export async function getReceiptComboOffer(orderId: string, buyerId: string, lines: { product_id: string; product_slug: string | null }[]): Promise<ReceiptComboOffer | null> {
  try {
    const client = getSupabaseAdminClient();
    const inOrder = new Set(lines.map(line => line.product_id));
    const stored = await client.from("checkout_combo_offers").select("product_id").eq("source_order_id", orderId).eq("buyer_id", buyerId).maybeSingle();
    if (stored.error) return null;
    let productId = stored.data?.product_id as string | undefined;
    if (!productId) {
      for (const slug of new Set(lines.map(line => line.product_slug).filter((slug): slug is string => Boolean(slug)))) {
        const bought = await getPublicProductBySlug(slug).catch(() => null);
        productId = bought ? (await getRelatedProducts(bought)).find(product => offerable(product, inOrder))?.id : undefined;
        if (productId) break;
      }
    }
    if (!productId) return null;
    const { data, error } = await client.rpc("ensure_checkout_combo_offer", { p_order_id: orderId, p_buyer_id: buyerId, p_product_id: productId });
    const offer = data as { id: string; productId: string; expiresAt: string; used: boolean } | null;
    if (error || !offer || offer.used || Date.parse(offer.expiresAt) <= Date.now()) return null;
    const row = await client.from("products").select("slug").eq("id", offer.productId).maybeSingle();
    const product = row.data?.slug ? await getPublicProductBySlug(row.data.slug) : null;
    return offerable(product, inOrder) ? { id: offer.id, expiresAt: offer.expiresAt, product } : null;
  } catch { return null; }
}
