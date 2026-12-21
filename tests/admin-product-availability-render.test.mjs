// Renders the real admin product list and quick-edit panel with synthetic rows: what an admin actually sees for each dimension.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as productList from "../lib/admin/product-list.ts";
import * as stockReasons from "../lib/admin/stock-reasons.ts";
import * as adminPrice from "../lib/products/admin-price-calculation.ts";
import * as commercialPricing from "../lib/products/commercial-pricing.ts";
import { isKnownFixture } from "../lib/commercial-reporting/evidence.ts";

const require = createRequire(import.meta.url);
function load(file, modules = {}) {
  const exports = {};
  const output = ts.transpileModule(readFileSync(new URL("../" + file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function("require", "exports", output)((name) => (Object.hasOwn(modules, name) ? modules[name] : name.startsWith("@/") ? loadAlias(name, modules) : require(name)), exports);
  return exports;
}
// Unmocked project files (shared look, list parts, pricing rules) load as they are.
function loadAlias(name, modules) {
  const base = name.slice(2);
  for (const file of [base + ".ts", base + ".tsx"]) {
    try { readFileSync(new URL("../" + file, import.meta.url)); } catch { continue; }
    return load(file, modules);
  }
  return require(name);
}

const h = React.createElement;
const link = { __esModule: true, default: ({ href, children: content, ...rest }) => h("a", { href, ...rest }, content) };
const category = { name: "Mates", slug: "mates", is_active: true };
const product = (id, extra) => ({
  id, name: `Producto ${id}`, slug: id, sku: `SKU-${id}`, status: "active", price: 10000, transfer_price: null, cost: 5000, stock: 2,
  featured: false, web_visible: true, commercial_blocked: false, historical_identity: false, categories: category,
  product_images: [{ url: "https://x/y.jpg", is_primary: true, sort_order: 0, alt: "" }], updated_at: "2026-12-10T12:00:00+00:00", ...extra,
});
const operational = [
  product("habilitado"),
  product("bloqueado", { commercial_blocked: true }),
  product("borrador-oculto", { status: "draft", web_visible: false, stock: 0 }),
  { ...product("combo-cc"), component_offer: true, name: "Cargador combo" },
];
const historical = [product("historico", { historical_identity: true, status: "archived" })];

async function renderPage(params) {
  const calls = [];
  let rows = [];
  const { default: Page } = load("app/admin/productos/page.tsx", {
    "@/components/admin/admin-nav": { AdminNav: () => null },
    "next/link": link,
    "@/components/admin/products/product-list": { ProductList: (props) => { rows = props.rows; return h("ul", null, props.rows.map(row => h("li", { key: row.id }, row.name))); } },
    "@/lib/admin/product-list": productList,
    "@/lib/admin-session": { requireAdminSession: async () => ({}) },
    "@/lib/commercial-reporting/evidence": { isKnownFixture },
    "@/services/admin": {
      getAdminProductPublications: async (filters) => { calls.push(filters); return { data: filters.historical ? historical : operational, error: null }; },
      getAdminCategories: async () => ({ data: [], error: null }),
    },
  });
  const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve(params) }));
  return { html, calls, rows };
}

function renderPanel(row) {
  const { QuickEditPanel } = load("components/admin/products/quick-edit-panel.tsx", {
    "next/link": link,
    "@/app/admin/productos/actions": { quickEditProduct: async () => ({ status: "idle", message: "" }) },
    "@/components/admin/orders/side-panel": { SidePanel: ({ title, subtitle, children: content, footer }) => h("dialog", null, h("h2", null, title), h("p", null, subtitle), content, footer) },
    "@/lib/admin/stock-reasons": stockReasons,
    "@/lib/products/admin-price-calculation": adminPrice,
    "@/lib/products/commercial-pricing": commercialPricing,
  });
  return renderToStaticMarkup(h(QuickEditPanel, { row, onClose: () => {} }));
}

const rendered = (html, id) => html.includes(`Producto ${id}`);
const byId = (rows, id) => rows.find(row => row.id === id);

test("each row carries why it cannot be sold or seen, and the panel says only that", async () => {
  const { rows, calls } = await renderPage({});
  assert.equal(calls[0].historical, undefined);
  assert.equal(byId(rows, "habilitado").notSold, null);
  assert.equal(byId(rows, "habilitado").notOnWeb, null);
  assert.ok(byId(rows, "bloqueado").notSold.includes("Bloqueado para nuevas ventas"));
  assert.ok(byId(rows, "borrador-oculto").notOnWeb.includes("Oculto en la web"));
  // A component combo keeps its row, without a single-product availability that would misstate its rules.
  assert.equal(byId(rows, "combo-cc").notSold, null);
  assert.equal(byId(rows, "combo-cc").combo, true);

  const plain = renderPanel(byId(rows, "habilitado"));
  assert.doesNotMatch(plain, /No se puede vender|No se ve en la web/);
  assert.match(plain, /href="\/admin\/productos\/habilitado\/editar"/);
  assert.match(renderPanel(byId(rows, "bloqueado")), /No se puede vender: [^<]*bloqueado para nuevas ventas/);
  assert.match(renderPanel(byId(rows, "borrador-oculto")), /No se ve en la web: [^<]*oculto en la web/);
});

test("the availability filter separates enabled, not enabled and hidden products", async () => {
  const sellable = (await renderPage({ availability: "sellable" })).html;
  assert.deepEqual(["habilitado", "bloqueado", "borrador-oculto"].map((id) => rendered(sellable, id)), [true, false, false]);
  assert.equal(sellable.includes("Cargador combo"), false);

  const unavailable = (await renderPage({ availability: "unavailable" })).html;
  assert.deepEqual(["habilitado", "bloqueado", "borrador-oculto"].map((id) => rendered(unavailable, id)), [false, true, true]);

  const hidden = (await renderPage({ availability: "hidden" })).html;
  assert.deepEqual(["habilitado", "bloqueado", "borrador-oculto"].map((id) => rendered(hidden, id)), [false, true, true]);

  const unknown = await renderPage({ availability: "todo" });
  assert.equal(unknown.calls[0].historical, undefined);
  assert.ok(rendered(unknown.html, "habilitado"));
});

test("historical identities can be consulted read-only, without edit, stock, featured or archive actions", async () => {
  const { rows, calls } = await renderPage({ availability: "historical" });
  assert.equal(calls[0].historical, true);
  const row = byId(rows, "historico");
  assert.equal(row.readOnly, true);
  assert.equal(row.editable, false);
  const html = renderPanel(row);
  assert.match(html, /Registro viejo: sólo consulta/);
  assert.doesNotMatch(html, /\/admin\/productos\/historico\/editar|<form|name="newStock"|Destacado|Guardar/);
});

test("the quick edit panel edits operational products and leaves combos read-only", async () => {
  const { rows } = await renderPage({});
  const editable = renderPanel(byId(rows, "habilitado"));
  assert.match(editable, /<form/);
  assert.match(editable, /name="productId" value="habilitado"/);
  const combo = renderPanel(byId(rows, "combo-cc"));
  assert.doesNotMatch(combo, /<form/);
  assert.match(combo, /Combo: sus precios/);
  assert.doesNotMatch(combo, /Ver movimientos/);
});
