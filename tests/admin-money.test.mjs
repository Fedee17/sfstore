import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { adminMoney, adminMoneyFromCents } from "../lib/admin/money.ts";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const nbsp = (text) => text.replace(/ /g, " ");

// Owner review 05/12/2026: whole amounts without «,00»; real cents (costs, exact totals) are never rounded away.
test("admin amounts show cents only when they have them", () => {
  assert.equal(nbsp(adminMoney(16000)), "$ 16.000");
  assert.equal(nbsp(adminMoney(0)), "$ 0");
  assert.equal(nbsp(adminMoney("107852.73")), "$ 107.852,73");
  assert.equal(nbsp(adminMoney("63000.00")), "$ 63.000");
  assert.equal(nbsp(adminMoneyFromCents(1234567)), "$ 12.345,67");
  assert.equal(nbsp(adminMoneyFromCents(1500000)), "$ 15.000");
});

test("web orders and shipping-rate history use the same admin format", async () => {
  const { checkoutMoney } = await import("../lib/admin/checkout-presentation.ts");
  assert.equal(nbsp(checkoutMoney(150)), "$ 150");
  assert.equal(nbsp(checkoutMoney(87400.5)), "$ 87.400,50");
  assert.equal(checkoutMoney(NaN), "Importe no disponible");
  for (const file of ["lib/admin/checkout-presentation.ts", "lib/checkout/shipping-rates-admin.ts", "lib/admin/money.ts"]) {
    assert.doesNotMatch(source(file), /Intl\.NumberFormat\("es-AR",\s*\{\s*style:\s*"currency"/, file);
  }
  assert.match(source("lib/admin/money.ts"), /import \{ formatExactPesos \} from "\.\.\/web-transfer-pricing\.ts";/);
});

test("admin screens share one money formatter instead of their own copies", () => {
  const files = [
    "app/admin/analytics/page.tsx", "app/admin/compras/[id]/page.tsx", "components/admin/orders/customer-order-list.tsx",
    "app/admin/pedidos/[id]/page.tsx", "components/admin/suppliers/supplier-list.tsx", "components/admin/suppliers/supplier-purchases.tsx",
    "app/admin/ventas/[id]/page.tsx", "components/admin/commercial-history-ui.tsx",
    "components/admin/consulta/guide-customer.tsx", "components/admin/home-day.tsx",
    "components/admin/orders/customer-order-form.tsx", "components/admin/products/product-form.tsx",
    "components/admin/purchases/charger-components-preview.tsx", "components/admin/purchases/purchase-draft-form.tsx",
    "components/admin/sales/store-sale-form.tsx", "components/admin/products/family-forms.tsx",
    "app/admin/productos/familias/page.tsx", "app/admin/productos/familias/[id]/page.tsx",
  ];
  for (const file of files) {
    const text = source(file);
    assert.doesNotMatch(text, /Intl\.NumberFormat\("es-AR",\s*\{\s*style:\s*"currency"/, file);
    assert.match(text, /from "@\/lib\/admin\/money"/, file);
  }
  // Prices told to a customer are the whole pesos the store shows, with the store's own formatter.
  const row = source("components/admin/consulta/product-row.tsx");
  assert.doesNotMatch(row, /Intl\.NumberFormat/);
  assert.match(row, /formatWebPrice.* from "@\/lib\/web-transfer-pricing"/);
});
