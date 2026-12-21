"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdminActionSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { keepPlaces, movableIds, moveTo, planHomeFeatured } from "@/lib/admin/home-featured-view";
import { revalidateAfterWrite } from "@/lib/catalog/public-catalog-revalidation";
import { FEATURED_ORDER_CACHE_TAG, parseFeaturedOrder } from "@/lib/catalog/home-featured-order";
import { getHomeCardPricing } from "@/lib/catalog/home-card-presentation";
import { isUuid } from "@/lib/checkout/contract";
import { getCatalogPublicationsOrThrow } from "@/services/products";
import { readHomeFeaturedOrder } from "@/services/home-featured-order";
import { getMostViewedProductIds } from "@/services/product-views";

const LIST = "/admin/configuracion/destacados";
const SAVE_ERROR = "No se pudo guardar. Recargá y probá de nuevo.";
export type FeaturedActionResult = { error?: string };

async function saveOrder(productIds: string[]): Promise<FeaturedActionResult> {
  const ids = parseFeaturedOrder(productIds);
  if (!ids) return { error: SAVE_ERROR };
  const { error } = await getSupabaseAdminClient().from("home_featured_order")
    .upsert({ singleton: true, product_ids: ids, updated_at: new Date().toISOString() }, { onConflict: "singleton" });
  if (error) return { error: SAVE_ERROR };
  // The order is already saved: a cache failure is only logged, the next five-minute refresh shows it anyway.
  try { revalidateTag(FEATURED_ORDER_CACHE_TAG, { expire: 0 }); revalidatePath("/"); revalidatePath(LIST); }
  catch { console.warn("[cache] destacados: el orden quedó guardado; no se pudo actualizar la caché."); }
  return {};
}

/**
 * Puts one product in a place of the list the owner can move (the home row without the most visited), read again
 * here so a stale screen never reorders other products. Featured perfumes that cannot be shown now keep their place.
 */
export async function placeFeaturedProduct(id: string, to: number): Promise<FeaturedActionResult> {
  await requireAdminActionSession();
  if (typeof id !== "string" || !isUuid(id) || !Number.isInteger(to)) return { error: SAVE_ERROR };
  try {
    const [catalog, order, viewed] = await Promise.all([getCatalogPublicationsOrThrow(), readHomeFeaturedOrder(), getMostViewedProductIds()]);
    const next = moveTo(movableIds(planHomeFeatured(catalog, order, viewed, product => getHomeCardPricing(product)?.special ?? 0)), id, to);
    if (!next) return { error: "Ese perfume ya no está en la lista. Recargá la página." };
    const featured = new Set(catalog.filter(product => product.featured).map(product => product.id));
    return await saveOrder(keepPlaces(order, next, featured));
  } catch { return { error: SAVE_ERROR }; }
}

/** Forgets the manual order: the home goes back to its automatic order. */
export async function resetFeaturedOrder(): Promise<FeaturedActionResult> {
  await requireAdminActionSession();
  return saveOrder([]);
}

/** Adds a publication to the featured products or takes it out. A family changes in all its products. */
export async function setPublicationFeatured(id: string, featured: boolean): Promise<FeaturedActionResult> {
  await requireAdminActionSession();
  if (typeof id !== "string" || !isUuid(id) || typeof featured !== "boolean") return { error: SAVE_ERROR };
  const single = await getSupabaseAdminClient().from("products").update({ featured }).eq("id", id).is("family_id", null).eq("historical_identity", false).select("id");
  if (single.error) return { error: SAVE_ERROR };
  if (!single.data.length) {
    const family = await getSupabaseAdminClient().from("products").update({ featured }).eq("family_id", id).eq("historical_identity", false).select("id");
    if (family.error || !family.data.length) return { error: "No encontramos ese producto. Recargá la página." };
  }
  revalidateAfterWrite("destacados", ["/", "/perfumes", "/admin/productos", LIST], { publicCatalog: true });
  return {};
}
