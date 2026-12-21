import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("local sale: one tap adds what is missing to a payment and invalid amounts are explained", () => {
  const form = source("components/admin/sales/store-sale-form.tsx");
  assert.match(form, /moneyInputText\(parseAmount\(payment\.amount\) \+ remaining\)/);
  assert.match(form, /Sumar a \{methodLabels\[payment\.method\]\}/);
  assert.match(form, /Escribí el importe como 15000 o 15\.000,50/);
  assert.doesNotMatch(form, /function parseAmount\(value: string\) \{\s*return Number\(value\.replace/);
});

test("product editor: every save shows a fresh confirmation and later edits are guarded again", () => {
  const form = source("components/admin/products/product-form.tsx");
  assert.match(form, /<UnsavedChangesGuard savedRevision=\{actionState\.status === "success" \? actionState\.submissionId : undefined\} \/>/);
  assert.match(form, /actionState\.message && !isSubmitting \? \(\s*<p\s+key=\{actionState\.submissionId \?\? actionState\.status\}/);
  const guard = source("components/admin/unsaved-changes-guard.tsx");
  assert.match(guard, /savedRevision/);
  assert.match(guard, /changedSince/);
});

test("archive and image removal ask for confirmation before acting", () => {
  const button = source("components/admin/pending-submit-button.tsx");
  assert.match(button, /confirmMessage/);
  assert.match(button, /window\.confirm\(confirmMessage\)/);
  // Archiving from the list is a status change that waits for Guardar, with Descartar to undo it.
  assert.match(source("components/admin/products/quick-edit-panel.tsx"), /\["archived", "Archivado"\][\s\S]*>Descartar</);
  assert.match(source("components/admin/products/product-form.tsx"), /confirmMessage="¿Eliminar esta foto del producto\?/);
});

test("the quick edit saves in place, keeping the page and product, and image actions only return inside the products admin", () => {
  // A link (?producto=<id>) reopens the product's panel; saving keeps the list and the panel where they were.
  assert.match(source("components/admin/products/product-list.tsx"), /useState<string \| null>\(openId\)/);
  const quickEdit = source("app/admin/productos/actions.ts").split("export async function quickEditProduct")[1].split("export type InventoryAdjustmentActionState")[0];
  assert.doesNotMatch(quickEdit, /redirect\(/);
  const actions = source("app/admin/productos/actions.ts");
  assert.match(actions, /function safeProductsReturn\(/);
  assert.doesNotMatch(actions, /const returnTo = String\(formData\.get\("returnTo"\) \?\? "\/admin\/productos"\);/);
});
