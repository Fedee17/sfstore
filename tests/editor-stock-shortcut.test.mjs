import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the Stock row of the sheet offers Ajustar stock and Ver movimientos (approved mockups 27/11 and 21/12)", () => {
  const page = source("app/admin/productos/[id]/editar/page.tsx");
  assert.match(page, /const showStockShortcut = Boolean\(product && !connector && !product\.family_id && !adminProductAvailability\(product\)\.historical\)/);
  assert.match(page, /stockActions=\{showStockShortcut && product \? \(\s*<Link href=\{stockAdjustmentHref\(product\)\}[^>]*>\s*Ajustar stock/);
  const form = source("components/admin/products/product-form.tsx");
  assert.match(form, /<SheetRow label="Stock" summary=\{`\$\{stock\} \$\{stock === 1 \? "unidad" : "unidades"\}`\}>[\s\S]{0,200}\{stockActions\}/);
  assert.match(form, /href=\{`\/admin\/inventario\?view=movements&product=\$\{encodeURIComponent\(product\.id\)\}`\}[^>]*>Ver movimientos/);
  // The audited adjustment stays on its own screen; the form never builds that link itself.
  assert.doesNotMatch(form, /stockAdjustmentHref/);
});
