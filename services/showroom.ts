import "server-only";

import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { requireAdminSession } from "@/lib/admin-session";
import { freeShowroomDays, SHOWROOM_CACHE_TAG, type ShowroomDay, type VisitRow, type VisitStatus } from "@/lib/showroom";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

async function readUpcoming(): Promise<VisitRow[]> {
  const { data, error } = await getSupabaseAdminClient().from("showroom_visits").select("starts_at,closed,name,phone,reminded_at")
    .gte("starts_at", new Date().toISOString()).order("starts_at").limit(1000);
  if (error) throw new Error("SHOWROOM_VISITS_READ_FAILED");
  return (data ?? []) as VisitRow[];
}

// Only the instants are cached, never who comes. Every booking and every change in the panel renews it.
const readTaken = unstable_cache(async () => (await readUpcoming()).map(row => Date.parse(row.starts_at)), ["showroom-taken-v1"], { tags: [SHOWROOM_CACHE_TAG], revalidate: 60 });

/** The change is already saved: a cache failure is only logged, the next minute shows it anyway. */
export function refreshShowroom() {
  try { revalidateTag(SHOWROOM_CACHE_TAG, { expire: 0 }); revalidatePath("/admin/turnos"); }
  catch { console.warn("[cache] turnos: el cambio quedó guardado; no se pudo actualizar la caché."); }
}

/** Store side: the free times. If they cannot be read, the home goes without the section. */
export async function getFreeShowroomDays(): Promise<ShowroomDay[]> {
  try { return freeShowroomDays(new Date(), await readTaken()); }
  catch { console.warn("SHOWROOM_VISITS_UNAVAILABLE"); return []; }
}

/** The free times read now, for whoever just lost one. */
export async function readFreeShowroomDays() {
  return freeShowroomDays(new Date(), (await readUpcoming()).map(row => Date.parse(row.starts_at)));
}

export async function bookShowroomVisit(visit: { startsAt: string; name: string; phone: string }): Promise<VisitStatus> {
  const { data, error } = await getSupabaseAdminClient().rpc("book_showroom_visit", { p_starts_at: visit.startsAt, p_name: visit.name, p_phone: visit.phone });
  if (error || !["booked", "taken", "limit", "busy"].includes(data)) throw new Error("SHOWROOM_VISIT_SAVE_FAILED");
  if (data === "booked") refreshShowroom();
  return data as VisitStatus;
}

export async function listShowroomVisits() {
  await requireAdminSession();
  return readUpcoming();
}

export async function cancelShowroomVisit(startsAt: string) {
  const { error } = await getSupabaseAdminClient().from("showroom_visits").delete().eq("starts_at", startsAt).eq("closed", false);
  if (error) throw new Error("SHOWROOM_VISIT_SAVE_FAILED");
}

export async function remindShowroomVisit(startsAt: string) {
  const { error } = await getSupabaseAdminClient().from("showroom_visits").update({ reminded_at: new Date().toISOString() }).eq("starts_at", startsAt).eq("closed", false);
  if (error) throw new Error("SHOWROOM_VISIT_SAVE_FAILED");
}

/** Closing never touches a booked time; reopening only removes closed ones. */
export async function setShowroomClosed(startsAt: string[], closed: boolean) {
  const table = getSupabaseAdminClient().from("showroom_visits");
  const { error } = closed ? await table.upsert(startsAt.map(starts_at => ({ starts_at, closed: true })), { onConflict: "starts_at", ignoreDuplicates: true })
    : await table.delete().in("starts_at", startsAt).eq("closed", true);
  if (error) throw new Error("SHOWROOM_VISIT_SAVE_FAILED");
}
