import "server-only";

import { requireAdminSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { getPurchaseComposition } from "@/services/component-inventory";

/** Products that arrive as complete chargers and are split into pieces when the purchase is confirmed (sources), and
 * the charger combos, whose price is set apart from the cost (presentations). */
async function readChargerRecipes() {
  const { data, error } = await getSupabaseAdminClient().from("component_recipes").select("source_product,presentation_product").order("id").limit(101);
  if (error || !data || data.length > 100) throw new Error("No se pudo consultar cuáles productos son cargadores completos.");
  return { sources: new Set(data.map(row => String(row.source_product))), presentations: new Set(data.map(row => String(row.presentation_product))) };
}

export type PurchaseDraftRow = {
  id: string; supplier_name_snapshot: string | null; total_cost: number | string; total_units: number; created_at: string;
  purchase_items: { id: string; product_id: string; product_name_snapshot: string; quantity: number }[];
  missingCables: boolean;
};

/** Drafts are shown apart, above the list: no search or filter hides them. */
export async function listPurchaseDrafts(): Promise<PurchaseDraftRow[]> {
  await requireAdminSession();
  const client = getSupabaseAdminClient();
  const [{ data, error }, { sources }] = await Promise.all([
    client.from("purchases").select("id,supplier_name_snapshot,total_cost,total_units,created_at,purchase_items(id,product_id,product_name_snapshot,quantity)")
      .eq("status", "draft").eq("historical_import", false).order("created_at", { ascending: false }).limit(51),
    readChargerRecipes(),
  ]);
  if (error || !data) throw new Error("No se pudieron consultar las compras sin confirmar.");
  if (data.length > 50) throw new Error("Hay más de 50 compras sin confirmar. Confirmá o cancelá algunas para verlas.");
  const withChargers = data.filter(row => row.purchase_items.some(item => sources.has(item.product_id))).map(row => row.id);
  let composed = new Set<string>();
  if (withChargers.length) {
    const { data: rows, error: compositionError } = await client.from("component_purchase_compositions").select("purchase_id").in("purchase_id", withChargers);
    if (compositionError || !rows) throw new Error("No se pudo consultar qué cables vinieron con los cargadores.");
    composed = new Set(rows.map(row => String(row.purchase_id)));
  }
  return data.map(row => ({ ...row, missingCables: withChargers.includes(row.id) && !composed.has(row.id) }) as PurchaseDraftRow);
}

/** Current stock and cost of the draft's products, read again on every visit: the preview never uses old numbers. */
export async function getPurchaseDraftState(purchaseId: string, productIds: readonly string[]) {
  await requireAdminSession();
  const client = getSupabaseAdminClient();
  const ids = [...new Set(productIds)];
  const [products, recipes, composition] = await Promise.all([
    ids.length ? client.from("products").select("id,stock,cost,markup_percent,transfer_price,price,historical_identity").in("id", ids) : Promise.resolve({ data: [], error: null }),
    readChargerRecipes(),
    getPurchaseComposition(purchaseId),
  ]);
  if (products.error || !products.data) throw new Error("No se pudo consultar el stock, el costo y los precios de los productos.");
  return {
    products: new Map(products.data.map(row => [String(row.id), {
      stock: Number(row.stock), cost: row.cost as number | string | null, markup_percent: row.markup_percent as number | string | null,
      transfer_price: row.transfer_price as number | string | null, price: row.price as number | string | null,
      fixedPrice: row.historical_identity === true || recipes.presentations.has(String(row.id)),
    }])),
    recipeSources: recipes.sources,
    composition,
  };
}
