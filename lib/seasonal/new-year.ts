/** New Year look of the store (mockup approved 17/12): from the 27th, right after Christmas, until 1/1 inclusive,
 * Argentina time. Reyes gets a look of its own. */
const SEASON_START = Date.parse("2026-12-27T00:00:00-03:00");
const NEW_YEAR = Date.parse("2027-01-01T00:00:00-03:00");
const SEASON_END = Date.parse("2027-01-02T00:00:00-03:00");
const DAY = 86_400_000;

/** «despedida» while 2026 lasts, «feliz» on 1/1, null outside the season. */
export type NewYearPhase = "despedida" | "feliz";

export function newYearPhase(now: Date): NewYearPhase | null {
  const time = now.getTime();
  if (time < SEASON_START || time >= SEASON_END) return null;
  return time < NEW_YEAR ? "despedida" : "feliz";
}

/** «Faltan N días para el 2027», «Último día del 2026» on the 31st, null from 1/1. */
export function newYearCountdownLabel(now: Date): string | null {
  if (newYearPhase(now) !== "despedida") return null;
  const days = Math.ceil((NEW_YEAR - now.getTime()) / DAY);
  return days <= 1 ? "Último día del 2026" : `Faltan ${days} días para el 2027`;
}

/** Runs in <head> before the first paint, like christmasSeasonScript: marks <html> with the season and phase so the
 * decorations of app/anio-nuevo.css show by the visitor's clock. Built only from the constants above. */
export function newYearSeasonScript(): string {
  return `(function(){var t=Date.now(),e=document.documentElement;if(t>=${SEASON_START}&&t<${SEASON_END}){e.dataset.season="anio-nuevo";e.dataset.nyPhase=t<${NEW_YEAR}?"despedida":"feliz"}})()`;
}
