import { normalizeSearch } from "../catalog/search.ts";

/** Search while typing over people and orders: every word must appear, and four or more digits also match inside phones and numbers. */
export function matchesOrderSearch(query: string, values: readonly (string | null | undefined)[]) {
  const wanted = normalizeSearch(query);
  if (!wanted) return true;
  const digits = wanted.replace(/[\s-]/g, "");
  if (/^\d{4,}$/.test(digits) && values.some(value => value?.replace(/\D/g, "").includes(digits))) return true;
  const text = normalizeSearch(values.filter(Boolean).join(" "));
  return wanted.split(/\s+/).every(word => text.includes(word));
}
