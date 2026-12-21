import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const testDirectory = dirname(fileURLToPath(import.meta.url));
const read = (...segments) => readFileSync(join(testDirectory, "..", ...segments), "utf8");
const form = read("components", "admin", "purchases", "purchase-draft-form.tsx");
const picker = read("components", "admin", "purchases", "draft", "product-picker.tsx");

test("the product search owns its dropdown: it opens on focus or typing and hides once a product is chosen", () => {
  assert.match(picker, /onFocus=\{\(\) => setOpen\(true\)\} onBlur=\{\(\) => setOpen\(false\)\}/);
  assert.match(picker, /onChange=\{\(event\) => \{ onType\(event\.target\.value\); setMarked\(0\); setOpen\(true\); \}\}/);
  // With the search empty it lists what was bought before to the supplier; typing searches the catalog.
  assert.match(picker, /const options: \(PurchaseProduct \| null\)\[\] = empty \? suggestions : exact \? matches : \[\.\.\.matches, null\];/);
  assert.match(picker, /const shown = open && !chosen && options\.length > 0;/);
  assert.match(form, /suggestions=\{suggestions\} suggestionsTitle=\{supplier \? `Le compraste antes a \$\{supplier\.name\}` : ""\}/);
  assert.match(form, /initialCategoryId=\{guessDraftCategory\(creating\.name, products, lastCategoryId/);
  assert.match(picker, /onMouseDown=\{\(event\) => event\.preventDefault\(\)\}/);
});

test("choosing an option closes the dropdown; «Crear …» opens the short form with the searched name", () => {
  const block = picker.slice(picker.indexOf("function choose"), picker.indexOf("return <div"));
  assert.match(block, /setOpen\(false\)/);
  assert.match(block, /if \(option\) onPick\(option\);\s*else onCreate\(query\.trim\(\)\.replace\(\/\\s\+\/g, " "\)\);/);
  assert.match(form, /onCreate=\{\(name\) => openCreate\(ENTRY, name\)\}/);
  assert.match(read("components", "admin", "purchases", "draft", "quick-create.tsx"), /autoFocus=\{Boolean\(initialName\)\}/);
});

test("typing over a chosen product forgets the product and its proposed cost", () => {
  assert.match(form, /onType=\{\(query\) => \{ setEntry\(\(current\) => \(\{ \.\.\.current, query, productId: "", cost: current\.productId \? "" : current\.cost \}\)\)/);
  assert.match(form, /onType=\{\(query\) => \{ updateLine\(line\.key, \{ query, productId: "", cost: "" \}\)/);
});

test("cancelling or finishing the creation goes back to the line, and a created product moves on to Cantidad", () => {
  const cancel = form.slice(form.indexOf("function cancelCreate"), form.indexOf("function submitProductCreate"));
  assert.match(cancel, /setCreating\(null\)/);
  assert.match(cancel, /focusLater\(at === ENTRY \? entryQueryRef : editQueryRef\)/);
  const create = form.slice(form.indexOf("function submitProductCreate"), form.indexOf("function submitSupplierCreate"));
  assert.match(create, /setCreating\(null\)/);
  assert.match(create, /if \(line\) pickForLine\(line, product, result\.message\);\s*else pickEntry\(product, result\.message\);/);
  assert.match(form.slice(form.indexOf("function pickEntry"), form.indexOf("function addEntry")), /focusLater\(entryQtyRef, true\)/);
});

test("a product already loaded is not repeated: the search says where it is and opens that line", () => {
  assert.match(picker, /ya está en el renglón \$\{line\}/);
  assert.match(form, /ya estaba cargado: corregí la cantidad en su renglón\./);
  assert.match(form, /Ese producto ya está en el renglón \$\{other\}\./);
});
