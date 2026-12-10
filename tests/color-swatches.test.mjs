import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { colorSwatch, colorSwatches } from "../lib/products/color-swatch.ts";

// Owner request 09/12/2026: the product page offers colors as circles instead of words.
test("known colors and «color / tapa color» combinations map to a swatch", () => {
  assert.deepEqual(colorSwatch("Verde"), { body: "#4E6B2E", cap: null });
  assert.deepEqual(colorSwatch("Rosa claro"), { body: "#F2C6D0", cap: null });
  assert.deepEqual(colorSwatch("Blanco / tapa gris"), { body: "#F6F6F3", cap: "#9C9C97" });
  assert.deepEqual(colorSwatch("Marfil / Tapa Negra"), { body: "#EAE4D6", cap: "#222222" });
  assert.deepEqual(colorSwatch("  verde OLIVA "), { body: "#4E6B2E", cap: null });
});

test("an unknown color never gets a guessed swatch, and then the whole option stays in words", () => {
  assert.equal(colorSwatch("Turquesa tornasolado"), null);
  assert.equal(colorSwatch("Blanco / tapa fucsia eléctrico"), null);
  assert.equal(colorSwatches(["Verde", "Turquesa tornasolado"]), null);
  assert.equal(colorSwatches(["Verde", "Negro"]).get("Negro").body, "#222222");
});

test("family detail draws round swatches with the color name for screen readers and on hover", () => {
  const view = readFileSync(new URL("../components/product-family-detail.tsx", import.meta.url), "utf8");
  assert.match(view, /const swatches = isColor \? colorSwatches\(values\) : null/);
  assert.match(view, /aria-label=\{label\} title=\{label\}/);
  assert.match(view, /rounded-full/);
});
