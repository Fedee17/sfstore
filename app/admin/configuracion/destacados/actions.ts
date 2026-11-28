"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminActionSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { FEATURED_ORDER_CACHE_TAG, moveInOrder, parseFeaturedOrder } from "@/lib/catalog/home-featured-order";
import { getHomeCardPricing } from "@/lib/catalog/home-card-presentation";
import { getHomeFeaturedSequence } from "@/lib/catalog/home-selection";
import { getCatalogPublications } from "@/services/products";
import { readHomeFeaturedOrder } from "@/services/home-featured-order";

const LIST = "/admin/configuracion/destacados";

async function save(productIds: string[]) {
  const ids = parseFeaturedOrder(productIds);
  if (!ids) redirect(`${LIST}?error=1`);
  const { error } = await getSupabaseAdminClient().from("home_featured_order")
    .upsert({ singleton: true, product_ids: ids, updated_at: new Date().toISOString() }, { onConflict: "singleton" });
  if (error) redirect(`${LIST}?error=1`);
  // The order is already saved: a cache failure is only logged, the next five-minute refresh shows it anyway.
  try { revalidateTag(FEATURED_ORDER_CACHE_TAG, { expire: 0 }); revalidatePath("/"); revalidatePath(LIST); }
  catch { console.warn("[cache] destacados: el orden quedó guardado; no se pudo actualizar la caché."); }
}

/** Moves one product a place over the list the home shows now, so a stale screen never reorders other products. */
export async function moveFeaturedProduct(form: FormData) {
  await requireAdminActionSession();
  const id = String(form.get("id") ?? ""), direction = form.get("direction");
  if (direction !== "up" && direction !== "down") redirect(`${LIST}?error=1`);
  let current: string[] = [];
  try {
    const [catalog, order] = await Promise.all([getCatalogPublications(), readHomeFeaturedOrder()]);
    current = getHomeFeaturedSequence(catalog, order, product => getHomeCardPricing(product)?.special ?? 0).map(product => product.id);
  } catch { redirect(`${LIST}?error=1`); }
  const next = moveInOrder(current, id, direction);
  if (!next) redirect(`${LIST}?error=1`);
  await save(next);
  redirect(LIST);
}

/** Forgets the manual order: the home goes back to showing the most expensive first. */
export async function resetFeaturedOrder() {
  await requireAdminActionSession();
  await save([]);
  redirect(`${LIST}?restablecido=1`);
}
