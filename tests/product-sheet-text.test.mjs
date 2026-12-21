import assert from "node:assert/strict";
import { test } from "node:test";
import { adminMoney } from "../lib/admin/money.ts";
import { availabilityWarnings, changedRows, describeChanges, historySummary, priceSummary, rowForField, storeSummary } from "../components/admin/product-sheet/sheet-text.ts";

// Product sheet texts (owner mockup «ficha-producto», 21/12/2026). Synthetic values only.
const availability = (over = {}) => ({ statusLabel: "Activo", historical: false, web: { visible: true, reasons: [] }, newSale: { allowed: true, reasons: [] }, ...over });

test("the availability strip says nothing when the product sells and shows", () => {
  assert.deepEqual(availabilityWarnings(availability()), []);
});

test("the strip names what stops the sale, then the web reasons not already told", () => {
  assert.deepEqual(availabilityWarnings(availability({ newSale: { allowed: false, reasons: ["Sin stock"] }, web: { visible: false, reasons: ["Sin stock", "Oculto a mano"] } })), ["No se vende: sin stock.", "No se ve en la web: oculto a mano."]);
  assert.deepEqual(availabilityWarnings(availability({ newSale: { allowed: false, reasons: ["Borrador"] }, web: { visible: false, reasons: ["Borrador"] } })), ["No se vende: borrador.", "Tampoco se ve en la web."]);
  assert.deepEqual(availabilityWarnings(availability({ web: { visible: false, reasons: [] } })), ["No se ve en la web."]);
  assert.deepEqual(availabilityWarnings(availability({ historical: true })), ["Registro histórico: sólo se consulta. No se vende ni se ve en la web."]);
});

test("closed rows summarize their current value", () => {
  assert.equal(priceSummary({ cash: "69000", list: "92000", cost: "49000" }), `${adminMoney(69000)} contado, ${adminMoney(92000)} lista · costo ${adminMoney(49000)}`);
  assert.equal(priceSummary({ cash: "", list: "abc", cost: "" }), "Sin contado, sin lista");
  assert.equal(storeSummary({ status: "Activo", visible: true, featured: true }), "Activo, visible en la web, destacado");
  assert.equal(storeSummary({ status: "Borrador", visible: false, featured: false }), "Borrador, oculto en la web");
  assert.equal(historySummary(undefined), "Todavía no hay cambios registrados");
  assert.equal(historySummary({ when: "12/12/26", changes: [{ label: "Contado" }, { label: "Precio de lista" }, { label: "Contado" }] }), "12/12/26: contado, precio de lista");
});

test("the save bar names each touched row once, in sheet order, and ignores control fields", () => {
  assert.equal(rowForField("featured"), "En la tienda");
  assert.equal(rowForField("catalog_attribute_material"), "Características");
  const before = { name: "Mate", status: "active", sku: "A1", price: "100", perfumePricePolicy: "manual", brand: "" };
  const after = { name: "Mate imperial", status: "draft", sku: "A1", price: "200", perfumePricePolicy: "applied", brand: "SF" };
  assert.deepEqual(changedRows(before, after), ["En la tienda", "Nombre y categoría", "Características"]);
  // A checkbox that is unticked leaves the form: its absence is a change too.
  assert.deepEqual(changedRows({ featured: "on" }, {}), ["En la tienda"]);
  assert.deepEqual(changedRows(before, before), []);
});

test("price changes read from and to; an unreadable amount asks to check it", () => {
  assert.deepEqual(describeChanges({ prices: [
    { label: "Contado", from: "16500", to: "18000" },
    { label: "Precio de lista", from: "21999", to: "21999.00" },
    { label: "Costo", from: "", to: "9000" },
  ], rows: ["Descripción"] }), [`Contado de ${adminMoney(16500)} a ${adminMoney(18000)}`, `Costo ${adminMoney(9000)}`, "Descripción"]);
  assert.deepEqual(describeChanges({ prices: [{ label: "Contado", from: "16500", to: "" }], rows: [] }), ["Contado: revisá el importe"]);
});
