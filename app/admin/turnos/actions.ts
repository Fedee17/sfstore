"use server";

import { revalidatePath } from "next/cache";
import { requireAdminActionSession } from "@/lib/admin-session";
import { showroomCalendar } from "@/lib/showroom";
import { cancelShowroomVisit, refreshShowroom, remindShowroomVisit, setShowroomClosed } from "@/services/showroom";

const SAVE_ERROR = "No se pudo guardar. Recargá y probá de nuevo.";
export type VisitActionResult = { error?: string };

export async function cancelVisit(startsAt: string): Promise<VisitActionResult> {
  await requireAdminActionSession();
  if (typeof startsAt !== "string" || !Number.isFinite(Date.parse(startsAt))) return { error: SAVE_ERROR };
  try { await cancelShowroomVisit(startsAt); } catch { return { error: SAVE_ERROR }; }
  refreshShowroom();
  return {};
}

/** The free times do not change, so only the two panel screens are renewed. */
export async function markReminded(startsAt: string): Promise<VisitActionResult> {
  await requireAdminActionSession();
  if (typeof startsAt !== "string" || !Number.isFinite(Date.parse(startsAt))) return { error: SAVE_ERROR };
  try { await remindShowroomVisit(startsAt); } catch { return { error: SAVE_ERROR }; }
  revalidatePath("/admin");
  revalidatePath("/admin/turnos");
  return {};
}

export async function setTimesClosed(startsAt: string[], closed: boolean): Promise<VisitActionResult> {
  await requireAdminActionSession();
  const known = new Set(showroomCalendar(new Date()).flatMap(day => day.slots.map(slot => slot.startsAt)));
  if (!Array.isArray(startsAt) || !startsAt.length || typeof closed !== "boolean" || !startsAt.every(value => known.has(value))) return { error: SAVE_ERROR };
  try { await setShowroomClosed(startsAt, closed); } catch { return { error: SAVE_ERROR }; }
  refreshShowroom();
  return {};
}
