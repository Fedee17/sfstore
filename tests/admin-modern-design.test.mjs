// Owner approval 05/12/2026: the admin takes the store palette (one olive) and a modern chrome with a side menu.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const source = path => readFileSync(new URL(path, root), "utf8");
const files = dir => readdirSync(new URL(dir, root)).flatMap(name => {
  const path = join(dir, name).replaceAll("\\", "/");
  return statSync(new URL(path, root)).isDirectory() ? files(path) : /\.(tsx?|css)$/.test(name) ? [path] : [];
});

test("the business palette is defined once and the store reads it", () => {
  const css = source("app/globals.css");
  assert.match(css, /@theme static \{[^}]*--color-sf-olive: #444f25;[^}]*--color-sf-canvas: #fcf7ef;/s);
  const store = source("app/storefront-theme.css");
  for (const [name, token] of [["olive", "olive"], ["canvas", "canvas"], ["danger", "danger"], ["heading", "heading"], ["badge", "olive-soft"], ["savings", "success"]]) {
    assert.match(store, new RegExp(`--boutique-${name}: var\\(--color-sf-${token}\\);`), name);
  }
});

test("admin screens use the palette tokens, not the old loose colors", () => {
  for (const file of [...files("app/admin"), ...files("components/admin")]) {
    const text = source(file);
    assert.doesNotMatch(text, /#556B2F|#465826|#F7F4ED|#1F1F1F|-\[#8B5E3C\]/i, file);
    assert.doesNotMatch(text, /(?<![\w-])bg-white(?![\w-])/, file);
  }
  assert.match(source("components/admin/analytics/chart-parts.tsx"), /CHART_SERIES = \["#444f25", "#8b5e3c", "#c9a227"\]/);
});

test("the admin chrome is a side menu on desktop with a phone menu button, search and «Nueva venta» on top", () => {
  const nav = source("components/admin/admin-nav.tsx");
  assert.match(nav, /<aside data-admin-sidebar/);
  assert.match(nav, /aria-label="Abrir menú" aria-expanded=\{open\}/);
  assert.match(nav, /aria-label="Cerrar menú"/);
  assert.match(nav, /event\.key==="Escape"\)setOpen\(false\)/);
  assert.match(nav, /useEffect\(\(\)=>setOpen\(false\),\[pathname\]\)/);
  assert.match(nav, /<details key=\{group\.label\} open=\{here\|\|undefined\}/);
  assert.match(nav, /href="\/admin\/ventas\/nueva"[^>]*>.*Nueva venta<\/Link>/);
  assert.match(source("app/globals.css"), /@media \(width >= 64rem\) \{\s*body:has\(\[data-admin-sidebar\]\) \{\s*padding-left: 15rem;/);
});

test("home: one «Nueva venta» entry (top bar), greeting, metric cards and an actionable task list", () => {
  const page = source("app/admin/page.tsx");
  assert.doesNotMatch(page, /Registrar venta/);
  assert.match(page, /"Hola, buen "\+/);
  assert.match(page, /function Metric\(/);
  const inbox = source("components/admin/home-inbox.tsx");
  assert.match(inbox, /<span className="sr-only">Prioridad: <\/span>\{toneLabel\[item\.tone\]\}/);
});

test("Ventas: header like the home, no second «Nueva venta», sales as rows in one card", () => {
  const page = source("app/admin/ventas/page.tsx");
  assert.doesNotMatch(page, /Nueva venta/);
  assert.doesNotMatch(page, />Admin</);
  assert.match(page, /<h1 className="text-3xl font-semibold tracking-tight">Ventas<\/h1>/);
  assert.match(page, /<ul className="mt-3 overflow-hidden rounded-2xl border border-sf-border\/80 bg-sf-surface">/);
  assert.doesNotMatch(page, /rounded-\[2rem\]/);
  const ui = source("components/admin/commercial-history-ui.tsx");
  const listHelpers = ui.slice(ui.indexOf("export function HistoryFilters"), ui.indexOf("export function HistoricalDetail"));
  assert.doesNotMatch(listHelpers, /rounded-\[2rem\]|shadow-sm|rounded-full border/);
});

test("the loading screen keeps the side menu and top bar in place", () => {
  const loading = source("app/admin/loading.tsx");
  assert.match(loading, /<aside data-admin-sidebar aria-hidden="true" className="hidden lg:fixed/);
  assert.match(loading, /<header aria-hidden="true" className="sticky top-0/);
});

test("sale rows and the sale detail only say «Venta N» when there is a number", () => {
  assert.match(source("app/admin/ventas/page.tsx"), /\{fact\.original\.order_number\?<>Venta \{fact\.original\.order_number\} · <\/>:null\}/);
  assert.match(source("app/admin/ventas/[id]/page.tsx"), /\{sale\.order_number\?<>Venta \{sale\.order_number\} · <\/>:null\}/);
});

test("sale detail, historical detail and Compras use the new cards (no 2rem cards, shadows or «Admin» eyebrow)", () => {
  const ui = source("components/admin/commercial-history-ui.tsx");
  for (const [name, text] of [["detail", source("app/admin/ventas/[id]/page.tsx")], ["historical", ui], ["compras", source("app/admin/compras/page.tsx")]]) {
    assert.doesNotMatch(text, /rounded-\[2rem\]|shadow-sm|>Admin</, name);
    assert.match(text, /rounded-2xl border border-sf-border\/80 bg-sf-surface/, name);
  }
  assert.match(source("app/admin/compras/page.tsx"), /<h1 className="text-3xl font-semibold tracking-tight">Compras<\/h1>/);
  assert.match(source("app/admin/ventas/[id]/page.tsx"), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a ventas/);
});

test("Encargos (list and detail) and the purchase detail use the new cards and header", () => {
  const files = { list: "app/admin/pedidos/page.tsx", detail: "app/admin/pedidos/[id]/page.tsx", purchase: "app/admin/compras/[id]/page.tsx" };
  for (const [name, file] of Object.entries(files)) {
    const text = source(file);
    assert.doesNotMatch(text, /rounded-\[2rem\]|shadow-sm|>Admin<|text-4xl|rounded-full border|text-sf-heading\/\d/, name);
    assert.match(text, /rounded-2xl border border-sf-border\/80 bg-sf-surface/, name);
  }
  assert.match(source(files.list), /<h1 className="text-3xl font-semibold tracking-tight">Pedidos<\/h1>/);
  assert.match(source(files.list), /<ul className="mt-3 overflow-hidden rounded-2xl border border-sf-border\/80 bg-sf-surface">/);
  assert.match(source(files.detail), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a pedidos/);
  assert.match(source(files.purchase), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a compras/);
});

test("Proveedores (list, detail, new, edit) and their forms use the new cards and header", () => {
  const files = { list: "app/admin/proveedores/page.tsx", detail: "app/admin/proveedores/[id]/page.tsx", create: "app/admin/proveedores/nuevo/page.tsx", edit: "app/admin/proveedores/[id]/editar/page.tsx", form: "components/admin/suppliers/supplier-form.tsx", status: "components/admin/suppliers/supplier-status-form.tsx" };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-\[2rem\]|shadow-sm|>Admin<|text-4xl|rounded-full border|rounded-full bg-sf-olive(?!-soft)|text-sf-heading\/\d|uppercase tracking/, name);
  }
  for (const name of ["list", "detail", "form"]) assert.match(source(files[name]), /rounded-2xl border border-sf-border\/80 bg-sf-surface/, name);
  assert.match(source(files.list), /<h1 className="text-3xl font-semibold tracking-tight">Proveedores<\/h1>/);
  assert.match(source(files.list), /<ul className="mt-3 overflow-hidden rounded-2xl border border-sf-border\/80 bg-sf-surface">/);
  for (const name of ["detail", "create"]) assert.match(source(files[name]), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a proveedores/, name);
  assert.match(source(files.edit), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver al proveedor/);
});

test("Nueva compra, editar borrador and the purchase form use the new cards and header", () => {
  const files = { create: "app/admin/compras/nueva/page.tsx", edit: "app/admin/compras/[id]/editar/page.tsx", form: "components/admin/purchases/purchase-draft-form.tsx" };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-\[2rem\]|shadow-sm|text-4xl|rounded-full|text-sf-heading\/\d|border-sf-brown\/|bg-sf-surface\/70|rounded-2xl border border-sf-brown/, name);
  }
  assert.match(source(files.form), /rounded-2xl border border-sf-border\/80 bg-sf-surface/);
  assert.match(source(files.create), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a compras/);
  assert.match(source(files.edit), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a la compra/);
});

test("supplier rows say «1 compra» in singular", () => {
  assert.match(source("app/admin/proveedores/page.tsx"), /supplier\.purchaseCount === 1 \? "compra" : "compras"/);
});

test("Nuevo pedido, editar pedido and the order form use the new cards and header", () => {
  const files = { create: "app/admin/pedidos/nuevo/page.tsx", edit: "app/admin/pedidos/[id]/editar/page.tsx", form: "components/admin/orders/customer-order-form.tsx" };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-\[2rem\]|shadow-sm|text-4xl|rounded-full|text-sf-heading\/\d|border-sf-brown\/|bg-sf-surface\/70|uppercase/, name);
  }
  assert.match(source(files.form), /rounded-2xl border border-sf-border\/80 bg-sf-surface/);
  assert.match(source(files.create), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a pedidos/);
  assert.match(source(files.edit), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver al pedido/);
  assert.match(source("components/admin/orders/customer-order-actions.tsx"), /"text-sf-danger" : "text-sf-success"/);
});

test("Inventario, inventario interno and the stock adjustment form use the new cards and header", () => {
  const files = {
    page: "app/admin/inventario/page.tsx",
    availability: "components/admin/inventory-availability.tsx",
    adjustment: "components/admin/products/inventory-adjustment-form.tsx",
    internal: "app/admin/inventario/interno/[slug]/page.tsx",
    internalForm: "app/admin/inventario/interno/[slug]/inventory-form.tsx",
  };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-\[2rem\]|shadow-sm|text-4xl|rounded-full|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-surface\/\d|uppercase|red-\d|amber-\d|text-white/, name);
  }
  assert.match(source(files.page), /<h1 className="text-3xl font-semibold tracking-tight">Inventario<\/h1>/);
  assert.match(source(files.availability), /rounded-2xl border border-sf-border\/80 bg-sf-surface/);
  assert.match(source(files.availability), /bg-sf-warning-soft/);
  assert.match(source(files.internal), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver al inventario/);
  assert.match(source(files.adjustment), /"bg-sf-danger-soft text-sf-danger" : "bg-sf-success-soft text-sf-success"/);
});

test("Consulta rápida, the recommendation form and the product card use the new cards and header", () => {
  const files = {
    page: "app/admin/consulta/page.tsx",
    view: "components/admin/consulta/quick-catalog-view.tsx",
    form: "components/admin/consulta/perfume-recommendation-form.tsx",
    card: "components/admin/consulta/consultation-product-card.tsx",
    actions: "components/admin/consulta/product-quick-actions.tsx",
  };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /shadow-sm|text-4xl|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-surface\/\d|uppercase|rounded-md|rounded-lg|text-white|#[0-9A-Fa-f]{6}|bg-sf-danger\/|bg-sf-olive\/10/, name);
  }
  assert.match(source(files.page), /<h1 className="text-3xl font-semibold tracking-tight">Consulta rápida<\/h1>/);
  for (const name of ["view", "form"]) assert.match(source(files[name]), /rounded-2xl border border-sf-border\/80 bg-sf-surface/, name);
  assert.match(source(files.card), /rounded-2xl border bg-sf-surface/);
});

test("Productos uses the new header, filter panel, list rows and detail cards", () => {
  const page = source("app/admin/productos/page.tsx");
  assert.doesNotMatch(page, /rounded-\[[0-9.]+rem\]|rounded-3xl|shadow-sm|text-4xl|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-brown\/|bg-sf-surface\/\d|bg-sf-canvas\/\d|uppercase|tracking-\[|rounded-md|rounded-lg|text-white|bg-sf-olive\/\d|text-sf-on-deep/);
  assert.match(page, /<h1 className="text-3xl font-semibold tracking-tight">Productos<\/h1>/);
  assert.match(page, /rounded-2xl border border-sf-border\/80 bg-sf-surface p-4/);
  assert.match(page, /rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger/);
  assert.match(page, /border-sf-olive bg-sf-olive text-sf-surface/);
  const card = source("components/admin/products/quick-edit-product-card.tsx");
  assert.doesNotMatch(card, /rounded-\[[0-9.]+rem\]|rounded-3xl|shadow-sm|text-4xl|uppercase|tracking-\[|rounded-md|rounded-lg|text-white|bg-sf-olive\/\d|text-sf-on-deep/);
  assert.match(card, /"bg-sf-danger-soft text-sf-danger"/);
  assert.match(card, /"bg-sf-warning-soft text-sf-warning"/);
  assert.match(card, /"bg-sf-success-soft text-sf-success"/);
});

test("the product form, its pages, gallery, calculator and history use the new cards and header", () => {
  const files = {
    form: "components/admin/products/product-form.tsx",
    fields: "components/admin/products/price-preview-fields.tsx",
    calculator: "components/admin/products/price-calculator-preview.tsx",
    history: "components/admin/products/product-history.tsx",
    create: "app/admin/productos/nuevo/page.tsx",
    edit: "app/admin/productos/[id]/editar/page.tsx",
  };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-\[[0-9.]+rem\]|rounded-3xl|rounded-full border|rounded-full bg-sf-olive(?!-soft)|shadow-sm|text-4xl|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-brown\/|bg-sf-surface\/\d|uppercase|tracking-\[|rounded-md|rounded-lg|text-white|red-\d|amber-\d|bg-sf-olive\/\d|text-sf-on-deep/, name);
  }
  assert.match(source(files.create), /<h1 className="mt-2 text-3xl font-semibold tracking-tight">Nuevo producto<\/h1>/);
  assert.match(source(files.edit), /<h1 className="mt-2 text-3xl font-semibold tracking-tight">Editar producto<\/h1>/);
  for (const name of ["create", "edit"]) assert.match(source(files[name]), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a productos/, name);
  assert.match(source(files.form), /rounded-2xl border border-sf-border\/80 bg-sf-surface/);
  assert.match(source(files.form), /\? "text-sf-danger" : "text-sf-success"/);
  assert.match(source(files.history), /rounded-2xl border border-sf-border\/80 bg-sf-surface/);
});

test("bulk price, bulk status and family pages use the new cards, fields and header", () => {
  const files = {
    prices: "app/admin/productos/precios/page.tsx",
    familyPrices: "app/admin/productos/familias/precios/page.tsx",
    bulkStatus: "app/admin/productos/masivo/page.tsx",
    families: "app/admin/productos/familias/page.tsx",
    family: "app/admin/productos/familias/[id]/page.tsx",
    forms: "components/admin/products/family-forms.tsx",
  };
  for (const [name, file] of Object.entries(files)) {
    const text = source(file);
    assert.doesNotMatch(text, /rounded-\[[0-9.]+rem\]|rounded-3xl|rounded-full border|rounded-full bg-sf-olive|shadow-sm|text-4xl|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-brown\/|bg-sf-surface\/\d|uppercase|tracking-\[|rounded-md|rounded-lg|text-white|red-\d|amber-\d|bg-sf-olive\/\d|text-sf-on-deep|<label>/, name);
    if (name !== "forms") {
      assert.match(text, /<h1 className="(mt-2 )?text-3xl font-semibold tracking-tight">/, name);
      assert.match(text, /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a /, name);
    }
  }
  assert.match(source(files.forms), /rounded-2xl border border-sf-border\/80 bg-sf-surface/);
});

test("search dialog, search page, login and error screen use the new cards, fields and buttons", () => {
  const files = {
    shortcut: "components/admin/global-search-shortcut.tsx",
    search: "app/admin/buscar/page.tsx",
    login: "app/admin/login/page.tsx",
    loginForm: "components/admin/admin-login-form.tsx",
    error: "app/admin/error.tsx",
  };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-\[[0-9.]+rem\]|rounded-3xl|rounded-full|shadow-sm|text-4xl|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-brown\/|bg-sf-surface\/\d|uppercase|tracking-\[|rounded-lg|text-white|red-\d|amber-\d|bg-sf-olive\/\d|text-sf-on-deep|text-sf-brown\b/, name);
  }
  for (const name of ["search", "login"]) assert.match(source(files[name]), /<h1 className="(mt-2 )?text-3xl font-semibold tracking-tight">/, name);
  for (const name of ["search", "login", "error"]) assert.match(source(files[name]), /rounded-2xl border border-sf-border\/80 bg-sf-surface/, name);
  for (const name of ["shortcut", "search", "loginForm"]) assert.match(source(files[name]), /h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas/, name);
  assert.match(source(files.search), /role="alert" className="[^"]*text-sf-danger/);
});

test("store settings, banners and featured order use the new cards, fields and header", () => {
  const files = {
    settings: "app/admin/configuracion/page.tsx",
    banners: "app/admin/configuracion/banners/page.tsx",
    newBanner: "app/admin/configuracion/banners/nuevo/page.tsx",
    editBanner: "app/admin/configuracion/banners/[id]/page.tsx",
    form: "components/admin/banners/banner-form.tsx",
    featured: "app/admin/configuracion/destacados/page.tsx",
  };
  for (const [name, file] of Object.entries(files)) {
    const text = source(file);
    assert.doesNotMatch(text, /rounded-\[[0-9.]+rem\]|rounded-3xl|rounded-full border|rounded-full bg-sf-olive(?!-soft)|shadow-sm|text-4xl|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-ink\/|border-sf-brown\/|bg-sf-brown\/|bg-sf-surface\/\d|bg-black\/|uppercase|tracking-\[|text-white|amber-\d|bg-sf-olive\/\d|bg-sf-heading|text-sf-brown\b|← /, name);
    if (name !== "form") assert.match(text, /<h1 className="(mt-2 )?(mb-6 )?(mt-2 )?text-3xl font-semibold tracking-tight">/, name);
    if (!["settings", "form"].includes(name)) assert.match(text, /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a /, name);
    if (!["newBanner", "editBanner"].includes(name)) assert.match(text, /rounded-2xl border border-sf-border\/80 bg-sf-surface/, name);
  }
  assert.match(source(files.form), /h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas/);
});

test("Análisis: report panels, month filter and charts in the store palette", () => {
  const files = ["app/admin/analytics/page.tsx", "app/admin/analytics/comportamiento/page.tsx", "components/admin/customer-behavior.tsx", "components/admin/purchase-funnel.tsx", "components/admin/search-demand.tsx",
    "components/admin/analytics/chart-parts.tsx", "components/admin/analytics/sales-breakdown-chart.tsx", "components/admin/analytics/sales-heatmap-view.tsx", "components/admin/analytics/trend-chart.tsx"];
  for (const file of files) {
    const text = source(file);
    assert.doesNotMatch(text, /rounded-3xl|shadow-sm|text-4xl|text-sf-ink\/\d|border-sf-ink\/|border-sf-brown\/|bg-sf-brown|text-sf-brown|bg-sf-surface\/\d|amber-|red-\d|text-white|fill-black|bg-sf-heading/, file);
  }
  const page = source("app/admin/analytics/page.tsx");
  assert.match(page, /<h1 className="text-3xl font-semibold tracking-tight">Resumen del mes<\/h1>/);
  assert.match(page, /const panel = "min-w-0 rounded-2xl border border-sf-border\/80 bg-sf-surface p-4 sm:p-5"/);
  assert.match(page, /h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal/);
  assert.match(page, /h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong">Ver mes/);
});

test("Nueva venta: page header, sale form and payment form in the store palette", () => {
  for (const file of ["app/admin/ventas/nueva/page.tsx", "components/admin/sales/store-sale-form.tsx", "components/admin/sales/store-sale-payment-form.tsx"]) {
    const text = source(file);
    assert.doesNotMatch(text, /rounded-\[[0-9.]+rem\]|rounded-full|shadow-sm|text-4xl|h-12|text-sf-heading\/\d|sf-ink|sf-brown|sf-on-deep|bg-sf-surface\/\d/, file);
  }
  const page = source("app/admin/ventas/nueva/page.tsx");
  assert.match(page, /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a ventas/);
  assert.match(page, /<h1 className="mt-2 text-3xl font-semibold tracking-tight">Nueva venta local<\/h1>/);
  const form = source("components/admin/sales/store-sale-form.tsx");
  assert.match(form, /rounded-2xl border border-sf-border\/80 bg-sf-surface p-4 sm:p-5/);
  assert.match(form, /h-11 min-w-0 w-full rounded-xl border border-sf-border bg-sf-surface px-3 font-normal/);
  assert.match(form, /bg-sf-olive-soft\/30/);
});

test("Admin: no legacy palette left outside the home tile and the balance-due cards", () => {
  const intentional = new Set(["app/admin/page.tsx"]);
  // Comportamiento: the week summary is a deep card too (approved mockup 14/12/2026).
  const deepCards = new Set(["app/admin/page.tsx", "app/admin/ventas/[id]/page.tsx", "app/admin/pedidos/[id]/page.tsx", "components/admin/customer-behavior.tsx"]);
  for (const file of [...files("app/admin"), ...files("components/admin")]) {
    const text = source(file);
    if (!intentional.has(file)) assert.doesNotMatch(text, /rounded-3xl|rounded-\[2rem\]|shadow-sm|text-4xl|text-sf-heading\/\d|sf-ink|sf-brown|disabled:bg-\[#/, file);
    if (!deepCards.has(file)) assert.doesNotMatch(text, /sf-on-deep/, file);
  }
  assert.match(source("components/admin/access-denied.tsx"), /<h1 className="mt-2 text-3xl font-semibold tracking-tight">Acceso denegado<\/h1>/);
});
