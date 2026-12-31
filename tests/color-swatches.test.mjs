import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { availableColors, colorSwatch, colorSwatches } from "../lib/products/color-swatch.ts";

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

test("a card shows only the colors that can be bought, and none for other choices", () => {
  const variant = (Color, stock = 1) => ({ stock, variantOptions: { Color } });
  const colors = availableColors([variant("Verde", 0), variant("Negro"), variant("Gris")]);
  assert.deepEqual(colors.names, ["Gris", "Negro"]);
  assert.deepEqual([...colors.swatches.keys()], ["Gris", "Negro"]);
  assert.equal(availableColors([variant("Negro"), variant("Turquesa/Rosa")]).swatches, null);
  assert.equal(availableColors([variant("Negro", 0)]), null);
  assert.equal(availableColors([{ stock: 1, variantOptions: { Capacidad: "1 L" } }]), null);
  assert.equal(availableColors(undefined), null);
});

test("family detail draws round swatches with the color name for screen readers and on hover", () => {
  const view = readFileSync(new URL("../components/product-family-detail.tsx", import.meta.url), "utf8");
  assert.match(view, /const swatches = isColor \? colorSwatches\(values\) : null/);
  assert.match(view, /aria-label=\{label\} title=\{label\}/);
  assert.match(view, /rounded-full/);
});

// Mobile review 31/12/2026.
test("a sold-out color says so under its circle, and the filters follow the list on phones", () => {
  const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
  assert.match(read("components/product-family-detail.tsx"), /top-full[^>]*>Agotado<\/span>/);
  assert.match(read("components/product-grid.tsx"), /<p className="sr-only">Colores: \{colors\.names\.join\(", "\)\}<\/p>/);
  assert.match(read("components/catalog/catalog.module.css"), /\.filterBar \{ position: sticky;/);
  assert.match(read("app/mates/page.tsx"), /selectedCategory=\{selectedCategory\} categoryChips productValues=\{productValues\}>\{sortControl\}<\/MobileCatalogFilters>/);
});
