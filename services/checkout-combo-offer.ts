import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { getPublicProductBySlug, getRelatedProducts } from "@/services/cached-public-catalog";
import { hasValidWebPrice } from "@/lib/web-transfer-pricing";
import type { PublicProduct } from "@/services/products";

/** Owner decision 03/12/2026: the receipt offers up to two products, one offer each, with one shared deadline. */
const COMBO_OFFER_PRODUCTS = 2;

export type ReceiptComboOffer = { expiresAt: string; items: { id: string; product: PublicProduct }[] };
type StoredOffer = { id: string; productId: string; expiresAt: string; used: boolean };

const offerable = (product: PublicProduct | null | undefined, excluded: Set<string>): product is PublicProduct =>
  Boolean(product && product.kind !== "family" && product.kind !== "combo" && product.stock > 0
    && hasValidWebPrice(product.price) && hasValidWebPrice(product.transferPrice) && !excluded.has(product.id));

/**
 * «Combinalo con» (owner requests 02/12 and 03/12/2026): the store picks the first two related products of the order
 * that can be sold alone, then the database stores one offer per product (idempotent, at most two per paid order)
 * with the order's 24 h deadline. Only offers still unused, in time and in stock are shown; none at all hides the
 * section, and so does any error.
 */
export async function getReceiptComboOffer(orderId: string, buyerId: string, lines: { product_id: string; product_slug: string | null }[]): Promise<ReceiptComboOffer | null> {
  try {
    const client = getSupabaseAdminClient();
    const inOrder = new Set(lines.map(line => line.product_id));
    const stored = await client.from("checkout_combo_offers").select("product_id").eq("source_order_id", orderId).eq("buyer_id", buyerId).order("offer_rank");
    if (stored.error) return null;
    const productIds = stored.data.map(row => row.product_id as string);
    if (!productIds.length) {
      for (const slug of new Set(lines.map(line => line.product_slug).filter((slug): slug is string => Boolean(slug)))) {
        const bought = await getPublicProductBySlug(slug).catch(() => null);
        for (const product of bought ? await getRelatedProducts(bought) : [])
          if (productIds.length < COMBO_OFFER_PRODUCTS && !productIds.includes(product.id) && offerable(product, inOrder)) productIds.push(product.id);
        if (productIds.length === COMBO_OFFER_PRODUCTS) break;
      }
    }
    if (!productIds.length) return null;
    const { data, error } = await client.rpc("ensure_checkout_combo_offers", { p_order_id: orderId, p_buyer_id: buyerId, p_product_ids: productIds });
    if (error || !Array.isArray(data)) return null;
    const open = (data as StoredOffer[]).filter(offer => !offer.used && Date.parse(offer.expiresAt) > Date.now());
    if (!open.length) return null;
    const rows = await client.from("products").select("id,slug").in("id", open.map(offer => offer.productId));
    if (rows.error) return null;
    const items: ReceiptComboOffer["items"] = [];
    for (const offer of open) {
      const slug = rows.data.find(row => row.id === offer.productId)?.slug;
      const product = slug ? await getPublicProductBySlug(slug) : null;
      if (offerable(product, inOrder)) items.push({ id: offer.id, product });
    }
    return items.length ? { expiresAt: open[0].expiresAt, items } : null;
  } catch { return null; }
}
