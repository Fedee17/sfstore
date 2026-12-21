"use server";

import { redirect } from "next/navigation";
import { requireAdminActionSession } from "@/lib/admin-session";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { BULK_STATUS_LIMIT, parseBulkTarget, sameSelection, type BulkStatusPlan, type BulkStatusRow } from "@/lib/admin/bulk-status";
import { isUuid } from "@/lib/checkout/contract";
import { revalidateProducts } from "@/lib/catalog/public-catalog-revalidation";
import { planFromRows } from "@/services/bulk-status";

/** A preview reads at most this many chosen products; more than the limit can never be confirmed anyway. */
const PREVIEW_READ_LIMIT = BULK_STATUS_LIMIT * 3;
const SELECT = "id,name,sku,slug,status,historical_identity";

export type BulkPreview = { plan: BulkStatusPlan } | { error: string };

/** Preview of a status change for the products chosen in the list. Reads only; the same plan guards the write. */
export async function previewBulkStatus(ids: string[], targetValue: string): Promise<BulkPreview> {
  await requireAdminActionSession();
  const target = parseBulkTarget(targetValue);
  const unique = Array.isArray(ids) ? [...new Set(ids)] : [];
  if (!target || !unique.length || !unique.every(id => typeof id === "string" && isUuid(id))) return { error: "La selección no es válida. No se cambió nada." };
  if (unique.length > PREVIEW_READ_LIMIT) return { error: `Son más de ${BULK_STATUS_LIMIT}. Elegí menos productos; no se cambia una parte sola.` };
  const client = getSupabaseAdminClient();
  const { data, error } = await client.from("products").select(SELECT).in("id", unique);
  if (error || (data ?? []).length !== unique.length) return { error: "No pudimos leer los productos. No se cambió nada." };
  try { return { plan: await planFromRows(client, (data ?? []) as BulkStatusRow[], target) }; }
  catch { return { error: "No pudimos verificar los combos de cargador. No se cambió nada." }; }
}

function back(returnQuery: FormDataEntryValue | null, outcome: string): never {
  const query = new URLSearchParams(String(returnQuery ?? ""));
  for (const key of ["done", "of", "error", "producto"]) query.delete(key);
  const text = query.toString();
  redirect(`/admin/productos?${text ? `${text}&` : ""}${outcome}`);
}

/** Applies a previewed status change. Re-reads and re-plans; any difference with the preview aborts the write. */
export async function applyBulkStatus(form: FormData) {
  await requireAdminActionSession();
  const target = parseBulkTarget(form.get("target"));
  const ids = form.getAll("productId").map(String);
  const returnQuery = form.get("returnQuery");
  if (!target || !ids.length || ids.length > BULK_STATUS_LIMIT || !ids.every(isUuid)) back(returnQuery, "error=invalid");

  const client = getSupabaseAdminClient();
  const { data, error } = await client.from("products").select(SELECT).in("id", ids);
  if (error) back(returnQuery, "error=read");
  const plan = await planFromRows(client, (data ?? []) as BulkStatusRow[], target).catch(() => null);
  if (!plan) back(returnQuery, "error=read");
  if (plan.tooMany || !sameSelection(ids, plan.change.map(row => row.id))) back(returnQuery, "error=changed");

  // One atomic statement; its guards repeat the plan. A row changed meanwhile is left out and shows in the count.
  const { data: written, error: writeError } = await client.from("products")
    .update({ status: target })
    .in("id", ids)
    .eq("historical_identity", false)
    .neq("status", target)
    .select("id,slug");
  if (writeError) back(returnQuery, "error=write");
  revalidateProducts("estado en lote", (written ?? []).map(row => ({ productId: row.id, slug: row.slug })));
  back(returnQuery, `done=${(written ?? []).length}&of=${ids.length}`);
}
