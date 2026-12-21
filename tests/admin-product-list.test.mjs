import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { filterProducts, parseProductListOptions, productReadFilters, productRow, productsHref, rowContext, stockText } from "../lib/admin/product-list.ts";

const product = (id, stock, extra = {}) => ({
  id, name: `Producto ${id}`, sku: `S${id}`, slug: `producto-${id}`, status: "active", price: 1000, cost: 500, stock,
  featured: false, updated_at: "2026-12-01T00:00:00Z", historical_identity: false, web_visible: true, commercial_blocked: false,
  product_images: [{ url: "https://x/y.jpg", is_primary: true, sort_order: 0, alt: "" }], categories: { name: "Mates", slug: "mates", is_active: true }, ...extra,
});

test("options come from the address; unknown values fall back to the default list", () => {
  const options = parseProductListOptions({ search: "  mate ", stock: "out", status: "otro", review: "incomplete", availability: "nada" });
  assert.deepEqual(options, { search: "mate", category: "", status: "", availability: "", stock: "out", featured: false, review: true, quality: false });
  const read = productReadFilters(options);
  assert.equal(read.excludeArchived, true, "archived stay hidden by default");
  assert.equal(read.stock, undefined, "stock is filtered in memory so its button can count");
  assert.equal(productsHref(options, { producto: "abc" }), "/admin/productos?search=mate&stock=out&review=incomplete&producto=abc");
});

test("quick buttons count the result without their own filter", () => {
  const rows = [product(1, 0), product(2, 2), product(3, 9, { product_images: [] }), product(4, 0, { cost: null })];
  const all = filterProducts(rows, parseProductListOptions({}));
  assert.deepEqual(all.counts, { out: 2, low: 1, review: 2 });
  const out = filterProducts(rows, parseProductListOptions({ stock: "out" }));
  assert.deepEqual(out.products.map(row => row.id), [1, 4]);
  assert.deepEqual(out.counts, { out: 2, low: 1, review: 1 }, "review counts inside «Sin stock»; stock counts ignore it");
  const both = filterProducts(rows, parseProductListOptions({ stock: "out", review: "incomplete" }));
  assert.deepEqual(both.products.map(row => row.id), [4]);
});

test("a row says only what is out of the ordinary", () => {
  const plain = productRow(product(1, 9));
  assert.deepEqual(rowContext(plain, false), { text: "Mates", warnings: [] });
  assert.equal(plain.editable, true);
  const missing = productRow(product(2, 1, { product_images: [], status: "draft" }));
  assert.deepEqual(rowContext(missing, false), { text: "Mates, borrador", warnings: ["sin foto"] });
  assert.deepEqual(stockText(missing), { text: "Queda 1", danger: false });
  assert.deepEqual(stockText({ stock: 0, combo: false }), { text: "Sin stock", danger: true });
  assert.deepEqual(stockText({ stock: 3, combo: true }), { text: "3 disponibles", danger: false });
  assert.deepEqual(stockText({ stock: 6, combo: false }), { text: "6 en stock", danger: false });
  const usd = productRow(product(3, 9, { cost_usd: 12 }));
  assert.equal(usd.usd, true);
});

test("the list page shows one list with a panel, and bulk status lives inside it", () => {
  const page = readFileSync(new URL("../app/admin/productos/page.tsx", import.meta.url), "utf8");
  const list = readFileSync(new URL("../components/admin/products/product-list.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../components/admin/products/quick-edit-panel.tsx", import.meta.url), "utf8");
  const bulk = readFileSync(new URL("../components/admin/products/bulk-status-panel.tsx", import.meta.url), "utf8");
  assert.match(page, /<ProductList /);
  assert.match(page, /Nuevo producto/);
  assert.match(list, /Elegir varios/);
  assert.match(list, /fuera de esta búsqueda/);
  assert.match(list, /Nombre, código o categoría/);
  assert.match(panel, /listPriceFromCash/, "the list price is derived, never typed");
  assert.match(panel, /Motivo del cambio de stock/);
  assert.match(panel, /STOCK_REASON_SUGGESTIONS/);
  assert.match(bulk, /previewBulkStatus/);
  assert.match(bulk, /action=\{applyBulkStatus\}/);
  assert.match(bulk, /Confirmar \$\{confirmed.length\}/);
});
