// Informes (owner request 22/12/2026): what «Resumen del mes» and «Rotación y horarios» conclude, in plain words.
// With too little data there is no conclusion, only the numbers (same criterion as Comportamiento). Pure: the pages
// read, this decides.
import { BEHAVIOR_MIN_DAYS } from "../catalog/customer-behavior.ts";
import type { AbcRow, CatalogAbc } from "./catalog-abc.ts";
import { WEEKDAYS, type SalesHeatmap } from "./sales-heatmap.ts";

/** Paid sales a month needs before naming what sold most. */
export const REPORT_MIN_SALES = 10;
/** Months with sales the six-month chart needs before naming the best one. */
export const TREND_MIN_MONTHS = 3;
/** Sales with a real hour the heatmap needs before naming the best moment. */
export const SALES_PEAK_MIN = 20;
/** Products sold in 90 days the rotation needs before splitting best and slow sellers. */
export const ROTATION_MIN_PRODUCTS = 10;

const number = new Intl.NumberFormat("es-AR");
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const monthDate = (month: string) => new Date(`${month}-01T12:00:00Z`);

/** «Diciembre de 2026», «diciembre» or «Dic 26». */
export function monthLabel(month: string, style: "title" | "name" | "short") {
  if (style === "short") {
    const name = new Intl.DateTimeFormat("es-AR", { month: "short", timeZone: "UTC" }).format(monthDate(month)).replace(".", "");
    return `${capital(name)} ${month.slice(2, 4)}`;
  }
  const text = new Intl.DateTimeFormat("es-AR", { month: "long", timeZone: "UTC", ...(style === "title" ? { year: "numeric" } : {}) }).format(monthDate(month));
  return style === "title" ? capital(text) : text;
}

/** «33 %»; a real but tiny part never reads as 0 %. */
export function wholePercent(part: number, whole: number) {
  if (!whole) return null;
  const value = Math.round(part / whole * 100);
  return value === 0 && part > 0 ? "menos del 1 %" : `${number.format(value)} %`;
}

type Change = { previousCents: number | null; differenceCents: number | null; percent: number | null };
/** «18 % más que en noviembre». Null when there is no previous month. */
export function changeText(value: Change, previousName: string): { tone: "up" | "down" | "same"; text: string } | null {
  if (value.previousCents === null || value.differenceCents === null) return null;
  if (value.differenceCents === 0) return { tone: "same", text: `Igual que en ${previousName}` };
  const tone = value.differenceCents > 0 ? "up" : "down";
  if (value.percent === null) return { tone, text: `En ${previousName} no hubo` };
  const rounded = Math.round(Math.abs(value.percent));
  if (!rounded) return { tone: "same", text: `Casi igual que en ${previousName}` };
  return { tone, text: `${number.format(rounded)} % ${tone === "up" ? "más" : "menos"} que en ${previousName}` };
}

/** «, del 1 al 17» for an open month; empty once the days compared cover the whole previous month. */
export function sameDaysText(throughDay: number | null, previousMonth: string | null) {
  if (throughDay === null || !previousMonth) return "";
  const [year, month] = previousMonth.split("-").map(Number);
  return throughDay >= new Date(Date.UTC(year, month, 0)).getUTCDate() ? "" : `, del 1 al ${throughDay}`;
}

/** What part of the sold merchandise (with a known cost) is profit. */
export function marginShare(margin: { grossMarginCents: number | null; coveredRevenueCents: number }) {
  return margin.grossMarginCents === null ? null : wholePercent(margin.grossMarginCents, margin.coveredRevenueCents);
}

/** Title of the six-month chart: the best month, once there are enough months and no tie. */
export function bestMonthTitle(trend: readonly { month: string; confirmedSalesCents: number }[], currentMonth: string) {
  const sold = trend.filter(row => row.confirmedSalesCents > 0).sort((a, b) => b.confirmedSalesCents - a.confirmedSalesCents);
  if (sold.length < TREND_MIN_MONTHS || sold[0].confirmedSalesCents === sold[1].confirmedSalesCents) return null;
  const best = sold[0];
  return `${capital(monthLabel(best.month, "name"))} ${best.month === currentMonth ? "ya es" : "fue"} el mejor mes de los seis`;
}

/** Title of «Qué se vendió»: the product with most revenue, once the month has enough sales and no tie. */
export function topSellerTitle(products: readonly { name: string; revenueCents: number }[], paidSales: number) {
  if (paidSales < REPORT_MIN_SALES) return null;
  const ranked = [...products].sort((a, b) => b.revenueCents - a.revenueCents);
  const total = ranked.reduce((n, row) => n + row.revenueCents, 0);
  if (!ranked[0]?.revenueCents || ranked[0].revenueCents === ranked[1]?.revenueCents) return null;
  return `Lo más vendido fue ${ranked[0].name}, con el ${wholePercent(ranked[0].revenueCents, total)} de lo facturado`;
}

const days = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;
const weekdays = (index: number) => { const name = WEEKDAYS[index].toLowerCase(); return name.endsWith("s") ? name : `${name}s`; };

/** The weekday and hour with most sales, once there are enough sales over two weeks and no tie. */
export function salesPeak(data: SalesHeatmap) {
  if (data.totalSales < SALES_PEAK_MIN || days(data.from, data.to) < BEHAVIOR_MIN_DAYS) return null;
  const cells = data.cells.flatMap((row, weekday) => row.map((cell, hour) => ({ weekday, hour, sales: cell.sales }))).sort((a, b) => b.sales - a.sales);
  const [top, next] = cells;
  if (top.sales < 2 || top.sales === next.sales) return null;
  return { ...top, title: `Vendés más los ${weekdays(top.weekday)} de ${top.hour} a ${top.hour + 1} h` };
}

/** The 90-day rotation in two groups, once enough products sold; otherwise one plain list, without advice. */
export function rotationView(abc: CatalogAbc) {
  const enough = abc.rows.length >= ROTATION_MIN_PRODUCTS;
  const best = enough ? abc.rows.filter(row => row.abcClass === "A") : abc.rows;
  const slow = enough ? abc.rows.filter(row => row.abcClass !== "A") : [];
  const sum = (rows: AbcRow[]) => rows.reduce((n, row) => n + row.revenueCents, 0);
  const bestCents = sum(best), slowCents = sum(slow);
  const title = enough ? `${best.length} ${best.length === 1 ? "producto hace" : "productos hacen"} el ${wholePercent(bestCents, abc.totalRevenueCents)} de lo que vendés` : "Lo que se vendió";
  return { enough, best, slow, bestCents, slowCents, title };
}
