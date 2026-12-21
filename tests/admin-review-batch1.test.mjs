import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { saleDetailPath } from "../lib/admin/history-navigation.ts";
import { moneyInputText, parseMoneyInputCents } from "../lib/money-input.ts";

// Admin review 05/12/2026, batch «errores y rápidas».
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("each sale opens where it lives: store and historical in Ventas, encargos in Pedidos, web orders in Pedidos de la web", () => {
  assert.equal(saleDetailPath({ id: "s", original: { channel: "store", historical_import: false } }), "/admin/ventas/s");
  assert.equal(saleDetailPath({ id: "h", original: { channel: "web", historical_import: true } }), "/admin/ventas/h");
  assert.equal(saleDetailPath({ id: "o", original: { channel: "order", historical_import: false } }), "/admin/pedidos/o");
  assert.equal(saleDetailPath({ id: "w", original: { channel: "web", historical_import: false } }), "/admin/checkout?view=orders&order=w");
  for (const file of ["app/admin/ventas/page.tsx", "lib/admin/global-search.ts"]) {
    assert.match(source(file), /saleDetailPath\(/, file);
    assert.doesNotMatch(source(file), /`\/admin\/pedidos\/\$\{fact\.id\}`|`\/admin\/checkout\?view=orders&order=\$\{s\.id\}`/, file);
  }
});

test("a new purchase proposes today's date in Argentina, not the UTC date", () => {
  const form = source("components/admin/purchases/purchase-draft-form.tsx");
  assert.doesNotMatch(form, /new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/);
  assert.match(form, /commercialDate\(new Date\(\)\.toISOString\(\)\)/);
});

test("statuses read in Spanish: product form, inventory list and sale detail", () => {
  assert.match(source("components/admin/products/product-form.tsx"), /\{productStatusLabel\(productStatus\)\}/);
  assert.match(source("lib/admin/stock-replenish.ts"), /productStatusLabel\(item\.status\)/);
  const sale = source("components/admin/sales/sale-detail.tsx");
  assert.doesNotMatch(sale, />\{payment\.status\}</);
  assert.match(sale, /paymentLabels\[payment\.status\]/);
  assert.doesNotMatch(source("app/admin/ventas/[id]/page.tsx"), />\{sale\.payment_status\}</);
});

test("amount inputs are prefilled without «,00» and keep real cents", () => {
  assert.equal(moneyInputText(15000), "15000");
  assert.equal(moneyInputText(15000.5), "15000,50");
  assert.equal(moneyInputText(0.1 + 0.2), "0,30");
  for (const value of [15000, 15000.5, 87400.25]) assert.equal(Number(parseMoneyInputCents(moneyInputText(value))), Math.round(value * 100));
  for (const file of ["components/admin/sales/store-sale-form.tsx", "components/admin/sales/store-sale-payment-form.tsx", "components/admin/orders/customer-order-form.tsx", "components/admin/orders/customer-order-actions.tsx"]) {
    const text = source(file);
    assert.doesNotMatch(text, /function moneyInputText|placeholder="0,00"/, file);
    assert.doesNotMatch(text.replace(/name="unitPrice" value=\{suggested\.toFixed\(2\)\}/, ""), /\.toFixed\(2\)/, file);
  }
});

test("quick wins: no duplicated home tasks, real movement total, confirmations and search links", () => {
  assert.doesNotMatch(source("app/admin/page.tsx"), /También revisá|function Task\(/);
  assert.match(source("app/admin/inventario/page.tsx"), /const totalMovements = result\.total \?\? movements\.length/);
  // Cancelling a purchase draft asks in a panel that says what is cancelled, not in a browser box.
  assert.match(source("components/admin/purchases/confirm-purchase-form.tsx"), /<SidePanel id="cancelar-compra" title="¿Cancelar el borrador\?"[\s\S]+>Cancelar borrador<\/Submit>/);
  assert.match(source("components/admin/orders/customer-order-actions.tsx"), /title="¿Cancelar este encargo\?">[\s\S]+name="nextStatus" value="cancelled"/);
  assert.match(source("app/admin/buscar/page.tsx"), /group\.more \? <Link href=\{group\.allHref\}/);
});
