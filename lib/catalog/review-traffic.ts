/**
 * Days when the store was reviewed with automated browsers that look like a shopper (videos of 30/12/2026, design
 * reviews of 31/12/2026). Their anonymous totals cannot be split afterwards, so Informes leaves them out of every
 * page metric. A reviewer opens the store directly: visits that came from a named source or campaign are real and stay.
 */
const REVIEW_DAYS = new Set(["2026-12-30", "2026-12-31"]);
const ARRIVALS = new Set(["source", "source_order", "campaign", "campaign_order"]);

export function withoutReviewTraffic<T extends { day: string; kind?: string; key?: string }>(rows: T[]): T[] {
  return rows.filter(row => !REVIEW_DAYS.has(row.day) || (ARRIVALS.has(row.kind ?? "") && row.key !== "directo"));
}
