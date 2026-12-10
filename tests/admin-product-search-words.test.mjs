import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { matchesSearchText } from "../lib/catalog/search.ts";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const vaso = ["Vaso Cervecero Stanley", "vaso-cervecero-stanley", "VC-ST", "Vaso cervecero térmico Stanley.", "Vasos Térmicos", "vasos-termicos"];

// 10/12/2026: «vaso t» in the admin found nothing; every word must match anywhere, accents ignored.
test("admin search matches each word anywhere in the product text, ignoring accents and order", () => {
  assert.equal(matchesSearchText(vaso, "vaso t"), true);
  assert.equal(matchesSearchText(vaso, "vaso termico"), true);
  assert.equal(matchesSearchText(vaso, "térmico vaso"), true);
  assert.equal(matchesSearchText(vaso, "vc-st"), true);
  assert.equal(matchesSearchText(vaso, "vaso mate"), false);
});

test("admin product list and charger combos filter with the shared word search", () => {
  const admin = source("services/admin.ts");
  assert.doesNotMatch(admin, /name\.ilike\./);
  assert.match(admin, /matchesSearchText\(\[row\.name, row\.slug, row\.sku/);
  const combos = source("lib/products/admin-component-publications.ts");
  assert.match(combos, /matchesSearchText\(\[row\.name, ?row\.slug\], ?search\)/);
});
