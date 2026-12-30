"use server";

import { requireAdminActionSession } from "@/lib/admin-session";
import { showroomCalendar } from "@/lib/showroom";
import { cancelShowroomVisit, refreshShowroom, setShowroomClosed } from "@/services/showroom";

const SAVE_ERROR = "No se pudo guardar. Recargá y probá de nuevo.";
export type VisitActionResult = { error?: string };

export async function cancelVisit(startsAt: string): Promise<VisitActionResult> {
  await requireAdminActionSession();
  if (typeof startsAt !== "string" || !Number.isFinite(Date.parse(startsAt))) return { error: SAVE_ERROR };
  try { await cancelShowroomVisit(startsAt); } catch { return { error: SAVE_ERROR }; }
  refreshShowroom();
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
