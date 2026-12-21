import { test } from "node:test";
import assert from "node:assert/strict";
import { purchaseItemsText, purchasePreview, purchaseBlockMessage, PURCHASE_BLOCKS } from "../lib/admin/purchase-view.ts";

const item = (id, quantity, effective, extra = {}) => ({ id, product_id: "p-" + id, product_name_snapshot: "Producto " + id, quantity, effective_unit_cost: effective, ...extra });

test("the row names the first two products and counts the rest", () => {
  assert.equal(purchaseItemsText([]), "Sin productos");
  assert.equal(purchaseItemsText([item("a", 6, "1")]), "Producto a");
  assert.equal(purchaseItemsText([item("a", 6, "1"), item("b", 2, "1")]), "Producto a y Producto b");
  assert.equal(purchaseItemsText([item("a", 6, "1"), item("b", 2, "1"), item("c", 1, "1"), item("d", 1, "1")]), "Producto a, Producto b y 2 más");
});

test("a common purchase adds stock and replaces the cost with the one including shipping", () => {
  const products = new Map([["p-a", { stock: 2, cost: "38900" }], ["p-b", { stock: 1, cost: 64500 }], ["p-c", { stock: 3, cost: "36000.00" }], ["p-d", { stock: 0, cost: null }]]);
  const preview = purchasePreview({ items: [item("a", 6, "41800"), item("b", 4, "62800"), item("c", 8, "36000"), item("d", 2, "48800")], products, recipeSources: new Set(), hasComposition: false });
  assert.deepEqual(preview.lines.map(line => [line.stockBefore, line.stockAfter, line.cost.kind]), [[2, 8, "up"], [1, 5, "down"], [3, 11, "same"], [0, 2, "first"]]);
  assert.equal(preview.lines[0].cost.percent, 7);
  assert.equal(preview.lines[1].cost.percent, 3);
  assert.equal(preview.units, 20);
  assert.equal(preview.changedCosts, 3);
  assert.equal(preview.components, false);
  assert.deepEqual(preview.blocks, []);
});

test("a product that could not be read is shown as unknown, never as zero", () => {
  const preview = purchasePreview({ items: [item("a", 1, "10")], products: new Map(), recipeSources: new Set(), hasComposition: false });
  assert.equal(preview.lines[0].stockBefore, null);
  assert.equal(preview.lines[0].stockAfter, null);
  assert.equal(preview.lines[0].cost.kind, "unknown");
});

test("complete chargers block confirming until their cables are given, as the database does", () => {
  const products = new Map([["p-a", { stock: 0, cost: null }], ["p-b", { stock: 0, cost: "5" }]]);
  const input = { items: [item("a", 10, "100"), item("b", 5, "5")], products, recipeSources: new Set(["p-a"]) };
  const missing = purchasePreview({ ...input, hasComposition: false });
  assert.equal(missing.components, true);
  assert.deepEqual(missing.blocks, ["COMPONENT_COMPOSITION_REQUIRED"]);
  assert.ok(missing.lines.every(line => line.cost.kind === "pieces"));
  assert.deepEqual(purchasePreview({ ...input, hasComposition: true }).blocks, []);
});

test("chargers left from before and stock without a known cost block it too", () => {
  const products = new Map([["p-a", { stock: 1, cost: "100" }], ["p-b", { stock: 3, cost: "0" }]]);
  const preview = purchasePreview({ items: [item("a", 10, "100"), item("b", 5, "5")], products, recipeSources: new Set(["p-a"]), hasComposition: true });
  assert.deepEqual(preview.blocks, ["COMPONENT_SOURCE_STOCK_NOT_EMPTY", "COMPONENT_OPENING_COST_UNKNOWN"]);
});

test("every database block has one message in the owner's words, and unknown codes pass through", () => {
  for (const code of PURCHASE_BLOCKS) assert.ok(purchaseBlockMessage(code).length > 20, code);
  assert.equal(purchaseBlockMessage("La compra no existe."), "La compra no existe.");
});

test("only the approved 20 chargers + 9 vapes purchase links to the pieces page", async () => {
  const { chargerSplitLine } = await import("../lib/admin/purchase-view.ts");
  const items = [{ id: "c", quantity: 20, product_name_snapshot: "Cargador Apple completo" }, { id: "v", quantity: 9, product_name_snapshot: "Vape Ignite" }];
  assert.equal(chargerSplitLine({ status: "confirmed", total_units: 29, purchase_items: items }), "c");
  assert.equal(chargerSplitLine({ status: "draft", total_units: 29, purchase_items: items }), null);
  assert.equal(chargerSplitLine({ status: "confirmed", total_units: 30, purchase_items: items }), null);
  assert.equal(chargerSplitLine({ status: "confirmed", total_units: 29, purchase_items: [items[0], { ...items[1], product_name_snapshot: "Bombilla" }] }), null);
});
