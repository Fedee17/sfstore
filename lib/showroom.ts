import { brand } from "./brand.ts";
import { COMMERCIAL_TIME_ZONE, commercialDate, commercialDayBounds } from "./commercial-reporting/periods.ts";
import { getWhatsAppUrl } from "./orders/workflow.ts";

/** Showroom visits (owner request 30/12/2026): the store opens by appointment, one visit per time. */
const SLOT_MINUTES = 30;
const DAYS_AHEAD = 14;
/** The owner opens for the visit, so the web leaves room to get there. */
const NOTICE_MINUTES = 120;
export const SHOWROOM_CACHE_TAG = "showroom-visits";
export const VISIT_NAME_MAX = 80;

export type ShowroomSlot = { startsAt: string; time: string };
export type ShowroomDay = { date: string; weekday: string; day: string; month: string; slots: ShowroomSlot[] };
export type VisitStatus = "booked" | "taken" | "limit" | "busy";
export type VisitRow = { starts_at: string; closed: boolean; name: string | null; phone: string | null; reminded_at: string | null };

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const clock = (value: number) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-AR", { timeZone: COMMERCIAL_TIME_ZONE, ...options });
const weekday = part({ weekday: "short" }), dayNumber = part({ day: "numeric" }), month = part({ month: "short" });
const longDay = part({ weekday: "long", day: "numeric", month: "long" }), hour = part({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Every time of the calendar from now on, free or not. */
export function showroomCalendar(now: Date): ShowroomDay[] {
  const [y, m, d] = commercialDate(now.toISOString()).split("-").map(Number);
  return Array.from({ length: DAYS_AHEAD }, (_, index) => {
    const civil = new Date(Date.UTC(y, m - 1, d + index)), date = civil.toISOString().slice(0, 10);
    const midnight = Date.parse(commercialDayBounds(date).startInclusive);
    const slots = brand.visitHours.filter(({ days }) => (days as readonly number[]).includes(civil.getUTCDay())).flatMap(({ opens, closes }) => {
      const times: ShowroomSlot[] = [];
      for (let at = minutes(opens); at + SLOT_MINUTES <= minutes(closes); at += SLOT_MINUTES) times.push({ startsAt: new Date(midnight + at * 60000).toISOString(), time: clock(at) });
      return times;
    }).filter(slot => Date.parse(slot.startsAt) > now.getTime());
    const noon = new Date(midnight + 12 * 3600000);
    return { date, weekday: weekday.format(noon).replace(".", ""), day: dayNumber.format(noon), month: month.format(noon).replace(".", ""), slots };
  }).filter(day => day.slots.length);
}

/** What the store offers: free times with enough notice. `taken` holds instants in milliseconds. */
export function freeShowroomDays(now: Date, taken: readonly number[]): ShowroomDay[] {
  const earliest = now.getTime() + NOTICE_MINUTES * 60000, busy = new Set(taken);
  return showroomCalendar(now).map(day => ({ ...day, slots: day.slots.filter(slot => Date.parse(slot.startsAt) >= earliest && !busy.has(Date.parse(slot.startsAt))) }))
    .filter(day => day.slots.length);
}

/** «sábado 2 de enero a las 10:30» */
export function visitLabel(startsAt: string) {
  const date = new Date(startsAt);
  return `${longDay.format(date).replace(",", "")} a las ${hour.format(date)}`;
}
export const visitTime = (startsAt: string) => hour.format(new Date(startsAt));

/** The visit is tomorrow and the owner has not reminded it yet. `today` is the Argentine date. */
export const visitNeedsReminder = (row: VisitRow, today: string) =>
  !row.closed && !row.reminded_at && commercialDate(new Date(Date.parse(row.starts_at) - 86400000).toISOString()) === today;

/** Full international number, as it is stored. */
export function visitPhone(value: string) {
  const url = getWhatsAppUrl(value);
  return url ? "+" + url.slice("https://wa.me/".length) : null;
}

/** Name, phone and a time of the calendar that is still offered; whether it is free is decided by the database. */
export function parseVisitRequest(input: unknown, now: Date) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const { startsAt, name, phone, ...rest } = input as Record<string, unknown>;
  if (Object.keys(rest).length || typeof startsAt !== "string" || typeof name !== "string" || typeof phone !== "string" || phone.length > 40) return null;
  const cleanName = name.replace(/\s+/g, " ").trim(), cleanPhone = visitPhone(phone);
  if (cleanName.length < 2 || cleanName.length > VISIT_NAME_MAX || !cleanPhone) return null;
  if (!freeShowroomDays(now, []).some(day => day.slots.some(slot => slot.startsAt === startsAt))) return null;
  return { startsAt, name: cleanName, phone: cleanPhone };
}
