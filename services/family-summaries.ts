import "server-only";
import { requireAdminActionSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { familyContext } from "@/lib/products/family-summary";

/** One line per family of the page: its colors or models, read with the page (fail-closed, no partial line). */
export async function getFamilyContexts(familyIds: string[]) {
  await requireAdminActionSession();
  if (!familyIds.length) return new Map<string, string>();
  const { data, error } = await getSupabaseAdminClient().from("product_family_options")
    .select("family_id,name,product_family_option_values(label)").in("family_id", familyIds).order("name").limit(familyIds.length * 6 + 1);
  if (error || (data?.length ?? 0) > familyIds.length * 6) throw new Error("No se pudieron consultar los colores y modelos de las familias.");
  return new Map(familyIds.map(id => [id, familyContext((data ?? []).filter(o => o.family_id === id).map(o => ({ values: o.product_family_option_values ?? [] })))]));
}
