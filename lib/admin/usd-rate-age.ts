/** The schedule applies the MEP every 30 minutes; after an hour without a new one the prices stay on the old dollar. */
export const USD_RATE_STALE_MS = 60 * 60 * 1000;

export function isUsdRateStale(appliedAt: string | null | undefined, now: Date) {
  if (!appliedAt) return false;
  const applied = Date.parse(appliedAt);
  return Number.isFinite(applied) && now.getTime() - applied > USD_RATE_STALE_MS;
}

/** «2,25» the way the owner writes it: comma decimals, no trailing zeros. */
export function usdNumber(value: number | string) {
  return Number(value).toLocaleString("es-AR", { maximumFractionDigits: 2 });
}
