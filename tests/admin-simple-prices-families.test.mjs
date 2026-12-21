// Part 3 of the simple admin (owner approval 19/12/2026): Familias, Cargadores and Precios keep every task with less noise.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { countLabel, groupByReason } from "../lib/admin/price-groups.ts";
import { isUsdRateStale, usdNumber } from "../lib/admin/usd-rate-age.ts";
import { chargerGrid, chargerLimit } from "../lib/products/charger-grid.ts";
import { familyContext, familyItemWord } from "../lib/products/family-summary.ts";

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("what is not adjusted is grouped by reason, in the order it was found", () => {
  const groups = groupByReason([{ reason: "Sin precio de lista", id: 1 }, { reason: "Variante de familia", id: 2 }, { reason: "Sin precio de lista", id: 3 }]);
  assert.deepEqual(groups.map(g => [g.reason, g.items.map(i => i.id)]), [["Sin precio de lista", [1, 3]], ["Variante de familia", [2]]]);
  assert.deepEqual(groupByReason([]), []);
  assert.equal(countLabel(1, "familia", "familias"), "1 familia");
  assert.equal(countLabel(7, "producto", "productos"), "7 productos");
});

test("each crossing of head and cable makes the smaller stock, and says which piece limits it", () => {
  const recipes = [
    { id: "r1", head_product: "arg", cable_cc_product: "cc", cable_lightning_product: "li" },
    { id: "r2", head_product: "com", cable_cc_product: "cc", cable_lightning_product: "li" },
  ];
  const grid = chargerGrid(recipes, [{ id: "arg", name: "Pata argentina", stock: 6 }, { id: "com", name: "Pata común", stock: 2 }, { id: "cc", name: "Cable C", stock: 9 }, { id: "li", name: "Cable L", stock: 0 }]);
  assert.deepEqual(grid.rows.map(r => r.cells.map(c => [c.combos, c.limit])), [[[6, "limita el cabezal"], [0, "falta el cable"]], [[2, "limita el cabezal"], [0, "falta el cable"]]]);
  // Shared cables: one head and one cable per charger, so min(6 + 2, 9 + 0).
  assert.equal(grid.total, 8);
  assert.deepEqual(grid.missing.map(c => c.id), ["li"]);
  assert.equal(chargerLimit(3, 3), null);
  assert.equal(chargerLimit(5, 2), "limita el cable");
  assert.equal(chargerLimit(0, 4), "falta el cabezal");
  assert.equal(chargerLimit(0, 0), "faltan las dos piezas");
});

test("the charger total is not invented when heads use different cables, and a piece not read fails closed", () => {
  const recipes = [
    { id: "r1", head_product: "h1", cable_cc_product: "c1", cable_lightning_product: "l1" },
    { id: "r2", head_product: "h2", cable_cc_product: "c2", cable_lightning_product: "l1" },
  ];
  const pieces = ["h1", "h2", "c1", "c2", "l1"].map(id => ({ id, name: id, stock: 3 }));
  assert.equal(chargerGrid(recipes, pieces).total, null);
  assert.throws(() => chargerGrid(recipes, pieces.slice(1)), /piezas/);
  assert.equal(chargerGrid([], pieces).total, null);
});

test("a family row says its colors or models, and the family names its products by its option", () => {
  assert.equal(familyContext([{ values: [{ label: "Negro" }, { label: "Verde" }] }]), "Negro, Verde");
  assert.equal(familyContext([{ values: "ABCDEFG".split("").map(label => ({ label })) }]), "A, B, C, D, E y 2 más");
  assert.equal(familyContext([]), "Falta cargar los colores o modelos");
  assert.equal(familyItemWord([{ name: "Color" }]), "color");
  assert.equal(familyItemWord([{ name: "Color" }, { name: "Bombilla" }]), "variante");
  assert.equal(familyItemWord([]), "variante");
});

test("the dollar warns after an hour without a new quote, and USD amounts read the owner's way", () => {
  const now = new Date("2026-12-19T20:00:00Z");
  assert.equal(isUsdRateStale("2026-12-19T19:30:00Z", now), false);
  assert.equal(isUsdRateStale("2026-12-19T18:30:00Z", now), true);
  assert.equal(isUsdRateStale(null, now), false);
  assert.equal(isUsdRateStale("no es fecha", now), false);
  assert.equal(usdNumber(2.25), "2,25");
  assert.equal(usdNumber("271.93"), "271,93");
});

test("Precios: sub-tabs, one primary confirm, fields and confirmations kept", () => {
  const percent = source("app/admin/productos/precios/page.tsx");
  const usd = source("app/admin/productos/dolar/page.tsx");
  const family = source("app/admin/productos/familias/precios/page.tsx");
  assert.match(percent, /<PriceTabs current="percent"/);
  assert.match(usd, /<PriceTabs current="usd"/);
  for (const [name, text] of [["percent", percent], ["family", family]]) {
    assert.match(text, /name="percent"[\s\S]*name="returnQuery"/, name);
    assert.match(text, /name=\{`seen-\$\{/, name);
    assert.match(text, /roundingLabel\(/, name);
    assert.equal(text.match(/adminUi\.primary/g)?.length, 1, name);
  }
  assert.match(percent, /type="checkbox" name="productId"/);
  assert.match(family, /type="checkbox" name="familyId"/);
  // «En dólares»: one form per product in its panel, «Volver a pesos» still skips validation.
  assert.match(usd, /name="productId" value=\{row\.id\}/);
  assert.match(usd, /name="clear" value="1" formNoValidate/);
  assert.match(usd, /if \(rate\.error \|\| usd\.error \|\| all\.error\) throw/);
});

test("Cargadores: the grid replaces the open form; the six pieces and the action stay", () => {
  const page = source("app/admin/productos/componentes/page.tsx");
  const form = source("components/admin/component-recipe-form.tsx");
  assert.match(page, /chargerGrid\(recipes, products\)/);
  assert.match(page, /<SidePanel id="charger-new" title="Sumar otro cabezal">/);
  for (const key of ["head", "cc", "lightning", "source", "presentation", "legacy"]) assert.match(form, new RegExp(`select\\("${key}"`), key);
  assert.match(form, /name="name" maxLength=\{160\} required/);
  assert.match(form, /useActionState\(registerComponentRecipe/);
  assert.doesNotMatch(page + form, /SKU existente|composición sin convertir|Componentes/);
});

test("Familias: rows open the family, products open their panel, the send fields stay", () => {
  const list = source("app/admin/productos/familias/page.tsx");
  const detail = source("app/admin/productos/familias/[id]/page.tsx");
  const forms = source("components/admin/products/family-forms.tsx");
  assert.match(list, /<h1 className=\{adminUi\.title\}>Familias<\/h1>/);
  assert.match(list, /<ul className=\{adminUi\.list/);
  assert.match(detail, /<SidePanel key=\{v\.id\} id=\{`variant-\$\{v\.id\}`\}/);
  for (const name of ["familyId", "revision", "name", "slug", "categoryId", "price", "productId", "version", "new", "sku", "override", "webVisible", "blocked", "optionId", "label", "values"]) {
    assert.match(forms, new RegExp(`name="${name}"`), name);
  }
  // Inherit is still «on» or not: the action reads f.get("inherit")==="on".
  assert.match(forms, /type="radio" name="inherit" value="on"/);
  assert.match(forms, /type="radio" name="inherit" value=""/);
  assert.match(forms, /name=\{locked\?undefined:`option:\$\{o\.id\}`\}/);
});
