import { normalizeSearch } from "./search.ts";

/** Same limits as the table checks in 202611290002_search_demand.sql (`found` added by 202612110004_store_signals.sql). */
export const SEARCH_DEMAND_MAX_LENGTH = 60;
export const SEARCH_DEMAND_WINDOW_DAYS = 30;
export const SEARCH_DEMAND_TOP = 20;
export type SearchDemandOutcome = "none" | "approximate" | "found";
export type SearchDemandRow = { day: string; term: string; outcome: string; searches: number };
export type SearchDemandItem = { term: string; searches: number; days: number };

/**
 * The normalized term, or null when it must not be stored: too short or long, or anything that could be
 * personal data (e-mail, URL, a phone, ID or card number).
 */
export function searchDemandTerm(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const lower = raw.toLowerCase();
  if (lower.includes("@") || lower.includes("http") || lower.includes("www.")) return null;
  const term = normalizeSearch(raw).replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
  if (term.length < 2 || term.length > SEARCH_DEMAND_MAX_LENGTH) return null;
  if (/[0-9]{6}/.test(term) || (term.match(/[0-9]/g)?.length ?? 0) >= 8) return null;
  return term;
}

/** Every store search is kept (owner request 11/12/2026); only `none` and `approximate` are unmet demand. */
export function searchDemandOutcome(resultCount: number, recovered: boolean): SearchDemandOutcome {
  if (resultCount === 0) return "none";
  return recovered ? "approximate" : "found";
}

export function isLikelyBot(userAgent: string | null | undefined) {
  return !userAgent || /bot|crawl|spider|slurp|preview|externalhit|headless|lighthouse|monitor/i.test(userAgent);
}

/** Terms typed while testing the store (owner request 08/12): never demand. */
const TEST_TERMS = new Set(["prueba", "prueba-mp-100", "xyzxyz"]);

/** Totals per term over the window, most searched first: all searches, and one list per unmet outcome. */
export function summarizeSearchDemand(rows: SearchDemandRow[]) {
  const lists: Record<SearchDemandOutcome, Map<string, SearchDemandItem>> = { none: new Map(), approximate: new Map(), found: new Map() };
  const all = new Map<string, SearchDemandItem>();
  const allDays = new Set<string>();
  let total = 0;
  for (const row of rows) {
    const list = lists[row.outcome as SearchDemandOutcome];
    if (!list || TEST_TERMS.has(row.term)) continue;
    for (const target of [list, all]) {
      const item = target.get(row.term) ?? { term: row.term, searches: 0, days: 0 };
      item.searches += row.searches;
      // One term can have two outcomes on the same day; the combined list counts that day once.
      if (target === list || !allDays.has(`${row.day}|${row.term}`)) item.days += 1;
      target.set(row.term, item);
    }
    allDays.add(`${row.day}|${row.term}`);
    total += row.searches;
  }
  const top = (list: Map<string, SearchDemandItem>) => [...list.values()].sort((a, b) => b.searches - a.searches || a.term.localeCompare(b.term, "es-AR")).slice(0, SEARCH_DEMAND_TOP);
  return { top: top(all), none: top(lists.none), approximate: top(lists.approximate), total };
}
