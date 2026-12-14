/** Christmas look of the store (owner decisions 14/12): from 1/12 until the 26th inclusive, Argentina time. New Year
 * and Reyes get looks of their own. Andreani orders placed until Thursday 18/12 arrive before Christmas. */
const SEASON_START = Date.parse("2026-12-01T00:00:00-03:00");
const SEASON_END = Date.parse("2026-12-27T00:00:00-03:00");
const ORDER_DEADLINE = Date.parse("2026-12-19T00:00:00-03:00");
const DAY = 86_400_000;

/** «pedidos» while orders still arrive for Christmas, «fiestas» after that, null outside the season. */
export type ChristmasPhase = "pedidos" | "fiestas";

export function christmasPhase(now: Date): ChristmasPhase | null {
  const time = now.getTime();
  if (time < SEASON_START || time >= SEASON_END) return null;
  return time < ORDER_DEADLINE ? "pedidos" : "fiestas";
}

/** «Quedan N días» to the order deadline, «Último día» on Thursday 18/12, null once it passed. */
export function orderDeadlineLabel(now: Date): string | null {
  if (christmasPhase(now) !== "pedidos") return null;
  const days = Math.ceil((ORDER_DEADLINE - now.getTime()) / DAY);
  return days <= 1 ? "Último día" : `Quedan ${days} días`;
}

/** Runs in <head> before the first paint: marks <html> with the season and phase so the decorations (hidden by default
 * in app/navidad.css) show on static and dynamic pages alike, by the visitor's clock rather than the build date.
 * Built only from the constants above, with the same rules as christmasPhase. */
export function christmasSeasonScript(): string {
  return `(function(){var t=Date.now(),e=document.documentElement;if(t>=${SEASON_START}&&t<${SEASON_END}){e.dataset.season="navidad";e.dataset.xmasPhase=t<${ORDER_DEADLINE}?"pedidos":"fiestas"}})()`;
}
