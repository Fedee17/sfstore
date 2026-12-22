import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { listPriceFromCash } from "../lib/products/commercial-pricing.ts";
import { parseAdminMoneyInput } from "../lib/products/admin-price-calculation.ts";
import { planQuickEdit } from "../lib/products/quick-edit.ts";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const simple = { price: 15600, cash: 13500, cost: 9000, stock: 2, status: "active", web_visible: true, featured: false, family_id: null, cost_usd: null, markup: null, historical_identity: false };
const family = { ...simple, price: 44100, cash: 38200, cost: 22000, stock: 1, family_id: "c0a40b60-e93b-4679-ae1e-d9149e4c013a" };
const usd = { ...simple, cost_usd: 12.5, markup: 50 };
const priced = { ...simple, markup: 40 };
const form = (fields) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.set(k, v); return f; };

// 10/12/2026 owner: the list price is not typed; it is the cash price plus the cost of collecting with Mercado Pago.
test("list price comes from the cash price with the Mercado Pago collection costs, in $300 steps", () => {
  assert.equal(listPriceFromCash(38200), 44100); // Stanley 650 ml, as loaded today.
  assert.equal(listPriceFromCash(13500), 15600);
  assert.equal(listPriceFromCash(14000), 16200);
  assert.equal(listPriceFromCash(31200), 36300);
  for (const cash of [100, 999, 38200, 150000]) {
    const list = listPriceFromCash(cash);
    assert.ok(list >= cash && list % 300 === 0);
  }
  assert.throws(() => listPriceFromCash(0));
});

test("money typed in the admin accepts thousands dots and decimal commas", () => {
  assert.equal(parseAdminMoneyInput("38.200"), BigInt(3820000));
  assert.equal(parseAdminMoneyInput("$ 38.200"), BigInt(3820000));
  assert.equal(parseAdminMoneyInput("22000,5"), BigInt(2200050));
  assert.throws(() => parseAdminMoneyInput("abc"));
});

test("a simple product's new cash price approves it and recalculates the list price", () => {
  const plan = planQuickEdit(simple, form({ cash: "14.000" }));
  assert.deepEqual(plan.update, { transfer_price: 14000, price: 16200 });
  assert.equal(plan.approveCash, true);
  assert.equal(plan.stock, null);
});

test("a family SKU keeps its list price and only approves its cash price", () => {
  assert.deepEqual(planQuickEdit(family, form({ cash: "39000" })).update, { transfer_price: 39000 });
  assert.throws(() => planQuickEdit(family, form({ cash: "45000" })), /lista/);
  assert.throws(() => planQuickEdit(family, form({ webVisible: "false" })), /familia/);
});

test("cash prices are whole pesos above zero", () => {
  assert.throws(() => planQuickEdit(simple, form({ cash: "0" })));
  assert.throws(() => planQuickEdit(simple, form({ cash: "13500,50" })), /enteros/);
});

test("USD-priced products keep the prices and cost the MEP job sets", () => {
  assert.throws(() => planQuickEdit(usd, form({ cash: "20000" })), /dólar/);
  assert.throws(() => planQuickEdit(usd, form({ cost: "9500" })), /dólar/);
  assert.deepEqual(planQuickEdit(usd, form({ featured: "true" })).update, { featured: true });
});

test("a new cost drops its purchase source; status, web and featured are validated", () => {
  assert.deepEqual(planQuickEdit(simple, form({ cost: "9.500" })).update, { cost: 9500, cost_source_purchase_item_id: null });
  assert.deepEqual(planQuickEdit(simple, form({ status: "draft", webVisible: "false", featured: "true" })).update, { status: "draft", web_visible: false, featured: true });
  assert.throws(() => planQuickEdit(simple, form({ status: "deleted" })));
  assert.throws(() => planQuickEdit({ ...simple, historical_identity: true }, form({ featured: "true" })));
});

test("a stock change needs its reason and goes through the audited adjustment", () => {
  assert.throws(() => planQuickEdit(simple, form({ newStock: "5" })), /motivo/);
  assert.throws(() => planQuickEdit(simple, form({ newStock: "-1", reason: "x" })));
  const plan = planQuickEdit(simple, form({ newStock: "5", reason: "Llegó pedido" }));
  assert.deepEqual(plan, { update: {}, approveCash: false, stock: { newStock: 5, reason: "Llegó pedido" } });
});

test("a save with nothing new fails instead of writing", () => {
  assert.throws(() => planQuickEdit(simple, form({ cash: "13500", status: "active" })), /cambios/);
});

test("the products list edits each product in place with one guarded save action", () => {
  const page = source("app/admin/productos/page.tsx");
  const actions = source("app/admin/productos/actions.ts");
  const panel = source("components/admin/products/quick-edit-panel.tsx");
  assert.match(page, /<ProductList /);
  assert.match(source("components/admin/products/product-list.tsx"), /<QuickEditPanel /);
  assert.match(panel, /useActionState\(/);
  assert.match(panel, /quickEditProduct\(/);
  for (const text of [page, panel]) assert.doesNotMatch(text, /InventoryAdjustmentForm|toggleProductFeatured|archiveProduct/);
  assert.match(actions, /export async function quickEditProduct\(/);
  assert.match(actions, /planQuickEdit\(/);
  assert.match(actions, /\.eq\("updated_at", expectedUpdatedAt\)/);
  assert.doesNotMatch(actions, /export async function (toggleProductFeatured|archiveProduct)\(/);
  assert.match(source("components/admin/products/price-preview-model.ts"), /parseAdminMoneyInput/);
});

// Owner decision 21/12/2026: with a cost and its %, the database derives contado and lista.
test("the % is saved from the quick edit; a typed contado over a cost and a % is refused", () => {
  const plan = planQuickEdit(simple, form({ markup: "33,3" }));
  assert.deepEqual(plan.update, { markup_percent: 33.3 });
  assert.deepEqual(planQuickEdit(priced, form({ markup: "" })).update, { markup_percent: null });
  assert.deepEqual(planQuickEdit(priced, form({ cost: "10.000", markup: "40" })).update, { cost: 10000, cost_source_purchase_item_id: null });
  assert.throws(() => planQuickEdit(priced, form({ cash: "14.000" })), /sale del costo y su %/);
  assert.throws(() => planQuickEdit(simple, form({ cash: "14.000", markup: "40" })), /sale del costo y su %/);
  assert.deepEqual(planQuickEdit({ ...priced, cost: 0 }, form({ cash: "14.000" })).update, { transfer_price: 14000, price: 16200 });
  for (const bad of ["abc", "-1", "10000,01", "1,234"]) assert.throws(() => planQuickEdit(simple, form({ markup: bad })), /% de ganancia/);
  assert.throws(() => planQuickEdit(usd, form({ markup: "60" })));
});
