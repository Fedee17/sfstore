import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readCompleteSnapshot, READ_TABLES } from "../lib/commercial-reporting/reader.ts";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("complete snapshot reads every table at the same time", async () => {
  let inFlight = 0, peak = 0;
  await readCompleteSnapshot(async () => { inFlight++; peak = Math.max(peak, inFlight); await new Promise(r => setTimeout(r, 5)); inFlight--; return []; });
  assert.equal(peak, Object.keys(READ_TABLES).length);
});

test("complete snapshot asks for pages of 1000 rows by default", async () => {
  const limits = new Set();
  await readCompleteSnapshot(async (_key, _after, limit) => { limits.add(limit); return []; });
  assert.deepEqual([...limits], [1000]);
});

test("one failing table still fails the whole snapshot", async () => {
  await assert.rejects(() => readCompleteSnapshot(async key => { if (key === "payments") throw new Error("network"); return []; }), /network/);
});

test("commercial history is read once per request, after the admin guard", () => {
  const service = source("services/commercial-history.ts");
  assert.match(service, /import \{ cache \} from "react"/);
  const reader = service.split("const readAdminCommercialSnapshot = cache(")[1].split("});")[0];
  assert.ok(reader.indexOf("await requireAdminSession()") < reader.indexOf("getSupabaseAdminClient()"));
  assert.equal((service.match(/readCompleteSnapshot\(/g) ?? []).length, 1);
  for (const fn of ["getCommercialMonth", "getCommercialAnalytics", "getStockHealth", "getSalesWorkspace"]) {
    const body = service.split(`export async function ${fn}`)[1].split("\nexport ")[0];
    assert.ok(body.indexOf("await requireAdminSession()") < body.indexOf("readAdminCommercialSnapshot()"), fn);
  }
  assert.match(service, /export async function getStockCoverage\(\) \{\s*await requireAdminSession\(\);[\s\S]*?stockCoverageById\(await getStockHealth\(\)\)/);
  assert.doesNotMatch(source("lib/commercial-reporting/reader.ts"), /readCommercialMonth/);
});

test("invalid month is rejected before reading history", () => {
  const body = source("services/commercial-history.ts").split("export async function getCommercialMonth")[1].split("\nexport ")[0];
  assert.ok(body.indexOf("validateMonth(month)") < body.indexOf("readAdminCommercialSnapshot()"));
});

test("Nueva venta loads products and charger recipes at the same time", () => {
  assert.match(source("app/admin/ventas/nueva/page.tsx"), /Promise\.all\(\[listStoreSaleProducts\(\), listComponentRecipes\(\)\]\)/);
});

test("the shared sales read brings the sale number once, so Ventas shows it and can search by it", () => {
  assert.match(READ_TABLES.orders.columns, /(?:^|,)order_number(?:,|$)/);
  assert.doesNotMatch(readFileSync(new URL("../lib/commercial-reporting/list-reader.ts", import.meta.url), "utf8"), /",order_number"/);
});
