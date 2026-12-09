import "server-only";
import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { ComponentRecipe } from "@/lib/products/component-combos";

export async function listComponentRecipes(): Promise<ComponentRecipe[]> {
  await requireAdminSession();
  const { data, error } = await getSupabaseAdminClient().from("component_recipes")
    .select("id,name,source_product,head_product,cable_cc_product,cable_lightning_product,presentation_product,legacy_cable_product").order("id").limit(101);
  if (error) throw new Error("No se pudo consultar la composición de cargadores. Verificá el contrato de componentes.");
  if ((data?.length ?? 0) > 100) throw new Error("Hay más de 100 composiciones. Se requiere paginación antes de continuar.");
  // The publication holds the price derived from the pieces, the same one checkout charges.
  const { data: offers, error: offerError } = await getSupabaseAdminClient().from("component_offer_publications")
    .select("recipe_id,connector,name,combo_list_price,combo_transfer_price,price_version").limit(201);
  if (offerError || (offers?.length ?? 0) > 200) throw new Error("No se pudieron consultar los precios de conjuntos.");
  return (data ?? []).map(r => ({
    ...r,
    offers: Object.fromEntries((offers ?? []).filter(o => o.recipe_id === r.id && (o.connector === "cc" || o.connector === "lightning"))
      .map(o => [o.connector, { name: o.name, listPrice: Number(o.combo_list_price), transferPrice: Number(o.combo_transfer_price), version: o.price_version }])),
  })) as ComponentRecipe[];
}
export async function getPurchaseComposition(purchaseId: string) {
  await requireAdminSession();
  const { data, error } = await getSupabaseAdminClient().from("component_purchase_compositions")
    .select("recipe_id,cable_cc,cable_lightning").eq("purchase_id", purchaseId).maybeSingle();
  if (error) throw new Error("No se pudo consultar la recepción por componentes.");
  return data as { recipe_id: string; cable_cc: number; cable_lightning: number } | null;
}

export async function getComponentReceipt(purchaseId: string) {
  await requireAdminSession();
  const { data, error } = await getSupabaseAdminClient().from("component_inventory_operations")
    .select("operation_key,created_at,plan").eq("purchase_id", purchaseId).maybeSingle();
  if (error) throw new Error("No se pudo consultar la trazabilidad de los componentes.");
  return data as { operation_key: string; created_at: string; plan: { physical_pieces: number; allocations: { key: string; quantity: number; total_cents: number; residual_cents: number }[] } } | null;
}
