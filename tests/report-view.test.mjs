// Informes (owner request 22/12/2026): what «Resumen del mes» and «Rotación y horarios» conclude, in plain words,
// and when there is too little data to conclude anything (same criterion as Comportamiento).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  REPORT_MIN_SALES, ROTATION_MIN_PRODUCTS, SALES_PEAK_MIN, TREND_MIN_MONTHS,
  bestMonthTitle, changeText, marginShare, monthLabel, rotationView, salesPeak, sameDaysText, topSellerTitle, wholePercent,
} from "../lib/admin/report-view.ts";
import { adminMoneyFromCents, adminWholeMoneyFromCents } from "../lib/admin/money.ts";

test("report amounts are whole pesos", () => {
  assert.equal(adminWholeMoneyFromCents(123456789), adminMoneyFromCents(123456800));
  assert.doesNotMatch(adminWholeMoneyFromCents(12345), /,\d\d$/);
  assert.equal(adminWholeMoneyFromCents(12350), adminWholeMoneyFromCents(12400));
});

test("months read in Spanish, capitalized where they open a line", () => {
  assert.equal(monthLabel("2026-12", "title"), "Diciembre de 2026");
  assert.equal(monthLabel("2026-12", "name"), "diciembre");
  assert.equal(monthLabel("2026-09", "short"), "Sept 26");
});

test("percentages are whole and never claim 0 % for a real difference", () => {
  assert.equal(wholePercent(1, 3), "33 %");
  assert.equal(wholePercent(0, 0), null);
  assert.equal(wholePercent(1, 1000), "menos del 1 %");
});

test("the comparison with the previous month in plain words", () => {
  assert.equal(changeText({ previousCents: null, differenceCents: null, percent: null }, "noviembre"), null);
  assert.deepEqual(changeText({ previousCents: 100, differenceCents: 18, percent: 18.4 }, "noviembre"), { tone: "up", text: "18 % más que en noviembre" });
  assert.deepEqual(changeText({ previousCents: 100, differenceCents: -5, percent: -5.2 }, "noviembre"), { tone: "down", text: "5 % menos que en noviembre" });
  assert.deepEqual(changeText({ previousCents: 100, differenceCents: 0, percent: 0 }, "noviembre"), { tone: "same", text: "Igual que en noviembre" });
  assert.deepEqual(changeText({ previousCents: 0, differenceCents: 500, percent: null }, "noviembre"), { tone: "up", text: "En noviembre no hubo" });
  assert.deepEqual(changeText({ previousCents: 100000, differenceCents: 10, percent: 0.01 }, "noviembre"), { tone: "same", text: "Casi igual que en noviembre" });
});

// Owner review 31/12/2026: «noviembre, del 1 al 31».
test("the days compared never go past the end of the previous month", () => {
  assert.equal(sameDaysText(17, "2026-11"), ", del 1 al 17");
  assert.equal(sameDaysText(30, "2026-11"), "");
  assert.equal(sameDaysText(31, "2026-11"), "");
  assert.equal(sameDaysText(29, "2026-02"), "");
  assert.equal(sameDaysText(30, "2026-12"), ", del 1 al 30");
  assert.equal(sameDaysText(null, "2026-11"), "");
});

test("the profit share is over what has a cost, and missing without costs", () => {
  assert.equal(marginShare({ grossMarginCents: null, coveredRevenueCents: 0 }), null);
  assert.equal(marginShare({ grossMarginCents: 3600, coveredRevenueCents: 10000 }), "36 %");
});

const trend = sales => sales.map((cents, i) => ({ month: `2026-0${i + 4}`, confirmedSalesCents: cents, purchasesCents: 0, grossMarginCents: null }));
test("the six months name the best one only with enough months and no tie", () => {
  assert.equal(TREND_MIN_MONTHS, 3);
  assert.equal(bestMonthTitle(trend([0, 0, 0, 0, 500, 900]), "2026-09"), null, "two months with sales say nothing");
  assert.equal(bestMonthTitle(trend([0, 0, 0, 900, 500, 900]), "2026-09"), null, "a tie says nothing");
  assert.equal(bestMonthTitle(trend([0, 0, 300, 900, 500, 700]), "2026-09"), "Julio fue el mejor mes de los seis");
  assert.equal(bestMonthTitle(trend([0, 0, 300, 400, 500, 700]), "2026-09"), "Septiembre ya es el mejor mes de los seis", "the open month is the best so far");
});

const product = (key, name, revenueCents) => ({ key, name, quantity: 1, revenueCents, unpricedQuantity: 0 });
test("what sold names the top product only with enough sales", () => {
  const rows = [product("a", "Asad", 2000), product("b", "Hawas", 6000), product("c", "Termo", 2000)];
  assert.equal(topSellerTitle(rows, REPORT_MIN_SALES - 1), null);
  assert.equal(topSellerTitle(rows, REPORT_MIN_SALES), "Lo más vendido fue Hawas, con el 60 % de lo facturado");
  assert.equal(topSellerTitle([], 40), null);
  assert.equal(topSellerTitle([product("a", "Asad", 2000), product("b", "Hawas", 2000)], 40), null, "a tie says nothing");
});

const heatmap = (cells, from = "2026-09-24", totalSales = cells.reduce((n, [, , s]) => n + s, 0)) => {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ sales: 0, amountCents: 0 })));
  for (const [day, hour, sales] of cells) grid[day][hour] = { sales, amountCents: sales * 1000 };
  return { windowDays: 90, from, to: "2026-12-22", cells: grid, totalSales, skippedLateEntry: 0, skippedHistorical: 0 };
};
test("the best selling hour is named only with enough sales and days, and no tie", () => {
  assert.equal(SALES_PEAK_MIN, 20);
  assert.deepEqual(salesPeak(heatmap([[5, 17, 6], [1, 12, 3], [2, 11, 11]])), { weekday: 2, hour: 11, sales: 11, title: "Vendés más los miércoles de 11 a 12 h" });
  assert.equal(salesPeak(heatmap([[5, 17, 6], [1, 12, 3]])), null, "nine sales say nothing");
  assert.equal(salesPeak(heatmap([[5, 17, 10], [1, 12, 10], [2, 3, 5]])), null, "a tie says nothing");
  assert.equal(salesPeak(heatmap([[5, 17, 16], [1, 12, 10]], "2026-12-15")), null, "fewer than two weeks say nothing");
  assert.equal(salesPeak(heatmap([[6, 23, 21]])).title, "Vendés más los domingos de 23 a 24 h");
});

const abcRow = (id, revenueCents, abcClass) => ({ id, name: id, variant_label: "", sku: null, available: 1, units: 1, revenueCents, marginCents: null, cumulativeShare: 0, abcClass });
test("rotation splits best and slow sellers only with enough products sold", () => {
  const abc = (rows, idle = []) => ({ from: "2026-09-24", to: "2026-12-22", rows, idle, totalRevenueCents: rows.reduce((n, r) => n + r.revenueCents, 0), counts: { A: 0, B: 0, C: 0 }, idleRetainedCents: 0, recentExcluded: 0, uncertainSales: 0, unidentifiedLines: 0 });
  const many = Array.from({ length: ROTATION_MIN_PRODUCTS }, (_, i) => abcRow(`p${i}`, i < 2 ? 4000 : 250, i < 2 ? "A" : "C"));
  const view = rotationView(abc(many));
  assert.equal(view.enough, true);
  assert.deepEqual([view.best.length, view.slow.length, view.bestCents, view.slowCents], [2, ROTATION_MIN_PRODUCTS - 2, 8000, 2000]);
  assert.equal(view.title, "2 productos hacen el 80 % de lo que vendés");
  const few = rotationView(abc(many.slice(0, ROTATION_MIN_PRODUCTS - 1)));
  assert.equal(few.enough, false);
  assert.equal(few.title, "Lo que se vendió");
  assert.equal(few.best.length + few.slow.length, ROTATION_MIN_PRODUCTS - 1, "every sold product is still listed");
  const one = [abcRow("solo", 9000, "A"), ...Array.from({ length: ROTATION_MIN_PRODUCTS - 1 }, (_, i) => abcRow(`c${i}`, 100, "C"))];
  assert.equal(rotationView(abc(one)).title, "1 producto hace el 91 % de lo que vendés");
});
