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
  // Informes charts have one accent (owner request 22/12/2026): olive classes, no series palette.
  const charts = ["components/admin/analytics/chart-parts.tsx", "components/admin/analytics/trend-chart.tsx", "components/admin/analytics/sales-breakdown-chart.tsx"];
  for (const file of charts) assert.doesNotMatch(source(file), /CHART_SERIES|#[0-9a-f]{6}/i, file);
  for (const file of charts.slice(1)) assert.match(source(file), /bg-sf-olive/, file);
});

test("the admin chrome is a side menu on desktop with a phone menu button, search and «Nueva venta» on top", () => {
  const nav = source("components/admin/admin-nav.tsx");
  assert.match(nav, /<aside data-admin-sidebar/);
  assert.match(nav, /aria-label="Abrir menú" aria-expanded=\{open\}/);
  assert.match(nav, /aria-label="Cerrar menú"/);
  assert.match(nav, /event\.key==="Escape"\)setOpenOn\(null\)/);
  assert.match(nav, /const open=openOn===pathname;/);
  assert.match(nav, /aria-current=\{current\?"page":undefined\}/);
  assert.doesNotMatch(nav, /<details/);
  assert.match(nav, /href="\/admin\/ventas\/nueva"[^>]*>.*Nueva venta<\/Link>/);
  assert.match(source("app/globals.css"), /@media \(width >= 64rem\) \{\s*body:has\(\[data-admin-sidebar\]\) \{\s*padding-left: 15.5rem;/);
});

test("home: one «Nueva venta» entry (the menu), the day over a photo and the tasks in two lists", () => {
  const page = source("app/admin/page.tsx");
  assert.doesNotMatch(page, /Registrar venta|Nueva venta/);
  assert.match(page, /<HomeDay data=\{data\} \/>/);
  assert.match(page, /role="alert"[^>]*><span>No se pudo leer lo vendido y cobrado hoy\.<\/span><RetryButton \/>/);
  const inbox = source("components/admin/home-inbox.tsx");
  assert.match(inbox, /title="Para hacer ahora" items=\{urgent\}/);
  assert.match(inbox, /title="Cuando puedas" items=\{later\}/);
});

test("Ventas: shared title, no second «Nueva venta», sales as rows in the shared list", () => {
  const page = source("app/admin/ventas/page.tsx");
  assert.doesNotMatch(page, /Nueva venta/);
  assert.doesNotMatch(page, />Admin</);
  assert.match(page, /<h1 className=\{adminUi\.title[^}]*\}>Ventas<\/h1>/);
  assert.match(page, /<ul className=\{adminUi\.list/);
  assert.doesNotMatch(page, /rounded-\[2rem\]/);
});

test("the loading screen keeps the side menu and top bar in place", () => {
  const loading = source("app/admin/loading.tsx");
  assert.match(loading, /<aside data-admin-sidebar aria-hidden="true" className="hidden lg:fixed/);
  assert.match(loading, /<header aria-hidden="true" className="sticky top-0/);
});

test("sale detail, historical purchase and Compras share the simple admin look (no 2rem cards, shadows or «Admin» eyebrow)", () => {
  const sale = source("components/admin/sales/sale-detail.tsx");
  for (const [name, file] of [["historical", "components/admin/purchases/historical-purchase.tsx"], ["compras", "app/admin/compras/page.tsx"]]) {
    const text = source(file);
    assert.doesNotMatch(text, /rounded-\[2rem\]|shadow-sm|>Admin<|rounded-full border|text-sf-heading\/\d|uppercase tracking/, name);
    assert.match(text, /<ul className=\{adminUi\.list/, name);
  }
  assert.match(source("app/admin/compras/page.tsx"), /<h1 className=\{adminUi\.title\}>Compras<\/h1>/);
  // A sale made here and one brought from the Excel share one screen.
  assert.doesNotMatch(sale, /rounded-\[2rem\]|shadow-sm|>Admin</);
  assert.match(sale, /<ul className=\{adminUi\.list/);
  assert.match(sale, /<AdminIcon name="chevron" className="size-4 rotate-90" \/>Volver a ventas/);
  assert.match(source("app/admin/ventas/[id]/page.tsx"), /<SaleScreen /);
});

test("Encargos (list and detail) use the simple admin style and the purchase detail its cards", () => {
  const files = { list: "app/admin/pedidos/page.tsx", rows: "components/admin/orders/customer-order-list.tsx", detail: "app/admin/pedidos/[id]/page.tsx", purchase: "app/admin/compras/[id]/page.tsx" };
  for (const [name, file] of Object.entries(files)) assert.doesNotMatch(source(file), /rounded-\[2rem\]|shadow-sm|>Admin<|text-4xl|rounded-full border|text-sf-heading\/\d/, name);
  assert.match(source(files.purchase), /<ul className=\{adminUi\.list/);
  assert.match(source(files.list), /<h1 className=\{adminUi\.title\}>Pedidos<\/h1>/);
  for (const name of ["rows", "detail"]) assert.match(source(files[name]), /<ul className=\{adminUi\.list/, name);
  assert.match(source(files.detail), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a encargos/);
  assert.match(source(files.purchase), /<AdminIcon name="chevron" className="size-4 rotate-90" \/>Volver a compras/);
});

test("Proveedores (list, detail and one panel to create and edit) use the shared admin look", () => {
  const files = { list: "components/admin/suppliers/supplier-list.tsx", detail: "app/admin/proveedores/[id]/page.tsx", header: "components/admin/suppliers/supplier-detail-header.tsx", form: "components/admin/suppliers/supplier-form-panel.tsx", purchases: "components/admin/suppliers/supplier-purchases.tsx", contact: "components/admin/suppliers/supplier-contact.tsx" };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-\[2rem\]|shadow-sm|>Admin<|text-4xl|rounded-full border|rounded-full bg-sf-olive(?!-soft)|text-sf-heading\/\d|uppercase tracking/, name);
  }
  assert.match(source(files.list), /<h1 className=\{adminUi\.title \+ " mr-auto"\}>Proveedores<\/h1>/);
  for (const name of ["list", "purchases"]) assert.match(source(files[name]), /<ul className=\{adminUi\.list/, name);
  assert.match(source(files.detail), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a proveedores/);
  assert.match(source(files.form), /<SidePanel id=\{id\} title=\{supplier \? "Editar proveedor" : "Nuevo proveedor"\}/);
  for (const page of ["app/admin/proveedores/nuevo/page.tsx", "app/admin/proveedores/[id]/editar/page.tsx"]) assert.throws(() => source(page), /ENOENT/, page);
  // One olive action per window: the list has none; the detail has the first way to reach the supplier, or saving its WhatsApp.
  assert.doesNotMatch(source(files.list), /adminUi\.primary/);
  assert.doesNotMatch(source(files.header), /adminUi\.primary/);
});

test("Nueva compra, editar borrador and the purchase form use the new cards and header", () => {
  const files = { create: "app/admin/compras/nueva/page.tsx", edit: "app/admin/compras/[id]/editar/page.tsx", form: "components/admin/purchases/purchase-draft-form.tsx" };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-\[2rem\]|shadow-sm|text-4xl|rounded-full|text-sf-heading\/\d|border-sf-brown\/|bg-sf-surface\/70|rounded-2xl border border-sf-brown/, name);
  }
  assert.match(source(files.form), /const list = adminUi\.list\.replace/);
  for (const name of ["create", "edit"]) assert.match(source(files[name]), /<section className=\{adminUi\.screen\}>[\s\S]+className=\{adminUi\.title \+ " mt-1"\}/, name);
  assert.match(source(files.create), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a compras/);
  assert.match(source(files.edit), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a la compra/);
});

test("supplier rows say «1 compra confirmada» in singular", () => {
  assert.match(source("components/admin/suppliers/supplier-list.tsx"), /count\(row\.confirmedCount, "compra confirmada", "compras confirmadas"\)/);
});

test("Nuevo encargo, editar encargo and the order form use the new cards and header", () => {
  const files = { create: "app/admin/pedidos/nuevo/page.tsx", edit: "app/admin/pedidos/[id]/editar/page.tsx", form: "components/admin/orders/customer-order-form.tsx" };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-\[2rem\]|shadow-sm|text-4xl|rounded-full|text-sf-heading\/\d|border-sf-brown\/|bg-sf-surface\/70|uppercase/, name);
  }
  assert.match(source(files.form), /className=\{adminUi\.list/);
  assert.match(source(files.create), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a encargos/);
  assert.match(source(files.edit), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver al encargo/);
  assert.match(source("components/admin/orders/customer-order-actions.tsx"), /"text-sf-danger" : "text-sf-success"/);
});

test("Inventario, inventario interno and the stock adjustment form use the new cards and header", () => {
  const files = {
    page: "app/admin/inventario/page.tsx",
    availability: "components/admin/inventory-availability.tsx",
    adjustment: "components/admin/products/inventory-adjustment-form.tsx",
    internal: "app/admin/inventario/interno/[slug]/page.tsx",
    internalForm: "app/admin/inventario/interno/[slug]/inventory-form.tsx",
    replenish: "components/admin/inventory/stock-replenish.tsx",
    finder: "components/admin/inventory/movement-finder.tsx",
    movements: "components/admin/inventory/movement-list.tsx",
  };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-\[2rem\]|shadow-sm|text-4xl|rounded-full|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-surface\/\d|uppercase|red-\d|amber-\d|text-white/, name);
  }
  assert.match(source(files.availability), /<h1 className=\{adminUi\.title \+ " mr-auto"\}>Stock<\/h1>/);
  assert.match(source(files.page), /<h1 className=\{adminUi\.title \+ " mr-auto"\}>Movimientos<\/h1>/);
  assert.match(source(files.replenish), /className=\{adminUi\.list\}/);
  assert.match(source(files.replenish), /adminUi\.note/);
  assert.match(source(files.internal), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a Stock/);
  assert.match(source(files.adjustment), /"bg-sf-danger-soft text-sf-danger" : "bg-sf-success-soft text-sf-success"/);
});

test("Responder a un cliente uses only the shared look and the palette", () => {
  for (const file of ["app/admin/consulta/page.tsx", ...files("components/admin/consulta")]) {
    assert.doesNotMatch(source(file), /shadow-sm|text-4xl|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-surface\/\d|uppercase|rounded-md|rounded-lg|text-white|#[0-9A-Fa-f]{6}|bg-sf-danger\//, file);
  }
  assert.match(source("app/admin/consulta/page.tsx"), /<h1 className=\{adminUi\.title \+ " mb-5"\}>Responder a un cliente<\/h1>/);
});

test("Productos uses the shared look: header, search, one list and side panels", () => {
  const page = source("app/admin/productos/page.tsx");
  assert.match(page, /<h1 className=\{adminUi\.title\}>Productos<\/h1>/);
  for (const file of ["app/admin/productos/page.tsx", "components/admin/products/product-list.tsx", "components/admin/products/quick-edit-panel.tsx", "components/admin/products/bulk-status-panel.tsx"]) {
    assert.doesNotMatch(source(file), /rounded-\[[0-9.]+rem\]|rounded-3xl|shadow-sm|text-4xl|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-brown\/|bg-sf-surface\/\d|uppercase|tracking-\[|rounded-md|rounded-lg|text-white|bg-sf-olive\/\d|text-sf-on-deep|#[0-9A-Fa-f]{6}/, file);
  }
  assert.match(source("components/admin/products/product-list.tsx"), /className=\{adminUi\.list \+ " mt-3"\}/);
  assert.match(source("components/admin/products/quick-edit-panel.tsx"), /<SidePanel id="producto-panel" open onClose=\{onClose\}/);
  assert.match(source("components/admin/products/bulk-status-panel.tsx"), /<SidePanel id="estado-panel" open onClose=\{onClose\}/);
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
  assert.match(source(files.create), /<h1 className=\{`mt-2 \$\{adminUi\.title\}`\}>Nuevo producto<\/h1>/);
  assert.match(source(files.edit), /<h1 className=\{`mt-2 \$\{adminUi\.title\}`\}>\{product\?\.name \?\? "Producto"\}<\/h1>/);
  for (const name of ["create", "edit"]) assert.match(source(files[name]), /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a productos/, name);
  // The sheet is rows, not cards (approved mockup 21/12): no card inside the form or the history.
  for (const name of ["form", "history"]) assert.doesNotMatch(source(files[name]), /rounded-2xl border border-sf-border\/80 bg-sf-surface/, name);
  assert.match(source(files.form), /\? "text-sf-danger" : "text-sf-success"/);
  assert.match(source(files.history), /<SheetRow label="Historial"/);
});

test("bulk price and family pages use the new cards, fields and header", () => {
  const files = {
    prices: "app/admin/productos/precios/page.tsx",
    familyPrices: "app/admin/productos/familias/precios/page.tsx",
    families: "app/admin/productos/familias/page.tsx",
    family: "app/admin/productos/familias/[id]/page.tsx",
    forms: "components/admin/products/family-forms.tsx",
  };
  for (const [name, file] of Object.entries(files)) {
    const text = source(file);
    assert.doesNotMatch(text, /rounded-\[[0-9.]+rem\]|rounded-3xl|rounded-full border|rounded-full bg-sf-olive|shadow-sm|text-4xl|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-brown\/|bg-sf-surface\/\d|uppercase|tracking-\[|rounded-md|rounded-lg|text-white|red-\d|amber-\d|bg-sf-olive\/\d|text-sf-on-deep|<label>/, name);
    if (name !== "forms") {
      // Part 3 of the simple admin (19/12/2026): the shared title of Ventas and Pedidos; the pages below a tab keep «Volver a».
      assert.match(text, /<h1 className=\{adminUi\.title/, name);
      if (name === "familyPrices" || name === "family") assert.match(text, /<AdminIcon name="chevron" className="size-4 rotate-90"\/>Volver a /, name);
    }
  }
  // The family forms open inside the side panel, so they carry no card of their own.
  assert.doesNotMatch(source(files.forms), /rounded-2xl border border-sf-border\/80 bg-sf-surface/);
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

test("banners: list with side panels and an editor written on the banner, in the admin pieces", () => {
  const files = {
    banners: "app/admin/configuracion/banners/page.tsx",
    newBanner: "app/admin/configuracion/banners/nuevo/page.tsx",
    editBanner: "app/admin/configuracion/banners/[id]/page.tsx",
    form: "components/admin/banners/banner-form.tsx",
    front: "components/admin/banners/banner-front.tsx",
    remove: "components/admin/banners/banner-delete.tsx",
  };
  for (const [name, file] of Object.entries(files)) {
    assert.doesNotMatch(source(file), /rounded-3xl|shadow-sm|text-4xl|text-sf-heading\/\d|text-sf-ink\/\d|border-sf-brown\/|bg-sf-brown\/|bg-sf-surface\/\d|uppercase|text-white|amber-\d|red-\d|bg-sf-olive\/\d|text-sf-brown\b|← /, name);
  }
  for (const name of ["newBanner", "editBanner"]) assert.match(source(files[name]), /<section className=\{adminUi\.screen/, name);
  const list = source(files.banners), form = source(files.form);
  assert.match(list, /<h1 className=\{adminUi\.title\}>Tienda online<\/h1>/);
  assert.match(list, /<ol className=\{adminUi\.list/);
  assert.match(list, /<PanelButton panel=\{`banner-\$\{banner\.id\}`\}/);
  assert.match(list, /<SidePanel key=\{banner\.id\} id=\{`banner-\$\{banner\.id\}`\}/);
  assert.match(form, /<h1 className=\{adminUi\.title\}>\{banner \? "Editar banner" : "Nuevo banner"\}<\/h1>/);
  assert.match(form, /<AdminIcon name="chevron" className="size-4 rotate-90" \/>Volver a banners/);
  assert.match(form, /<UnsavedChangesGuard /);
  assert.match(form, /className=\{adminUi\.field\}/);
  assert.match(form, /<More title="Cuándo se ve"/);
  assert.match(source(files.remove), /className=\{dangerNote/);
});

test("Análisis: report panels, month filter and charts in the store palette", () => {
  const files = ["app/admin/analytics/page.tsx", "app/admin/analytics/rotacion/page.tsx", "app/admin/analytics/comportamiento/page.tsx", "components/admin/analytics/month-summary.tsx", "components/admin/customer-behavior.tsx", "components/admin/search-demand.tsx",
    "components/admin/analytics/chart-parts.tsx", "components/admin/analytics/sales-breakdown-chart.tsx", "components/admin/analytics/sales-heatmap-view.tsx", "components/admin/analytics/trend-chart.tsx"];
  for (const file of files) {
    const text = source(file);
    assert.doesNotMatch(text, /rounded-3xl|shadow-sm|text-4xl|text-sf-ink\/\d|border-sf-ink\/|border-sf-brown\/|bg-sf-brown|text-sf-brown|bg-sf-surface\/\d|amber-|red-\d|text-white|fill-black|bg-sf-heading/, file);
  }
  const page = source("app/admin/analytics/page.tsx");
  assert.match(page, /<h1 className=\{adminUi\.title\}>Resumen del mes<\/h1>/);
  assert.match(page, /const panel = "min-w-0 rounded-2xl border border-sf-border\/80 bg-sf-surface p-4 sm:p-5"/);
  assert.match(page, /type="month" min="1900-01" required defaultValue=\{valid \? month : ""\} className=\{adminUi\.field \+ " w-40"\}/);
  assert.match(page, /<button type="submit" className=\{adminUi\.secondary\}>Ver<\/button>/);
  assert.match(page, /aria-label="Mes anterior"[\s\S]*aria-label="Mes siguiente"/);
  assert.match(source("app/admin/analytics/rotacion/page.tsx"), /<h1 className=\{adminUi\.title\}>Rotación y horarios<\/h1>/);
  assert.match(source("app/admin/analytics/comportamiento/page.tsx"), /<h1 className=\{adminUi\.title\}>Comportamiento de clientes<\/h1>/);
  for (const file of ["app/admin/analytics/page.tsx", "app/admin/analytics/rotacion/page.tsx", "app/admin/analytics/comportamiento/page.tsx"]) assert.match(source(file), /<section className=\{adminUi\.screen\}>/, file);
});

test("Nueva venta: page header, sale form and payment form in the store palette", () => {
  for (const file of ["app/admin/ventas/nueva/page.tsx", "components/admin/sales/store-sale-form.tsx", "components/admin/sales/store-sale-payment-form.tsx"]) {
    const text = source(file);
    assert.doesNotMatch(text, /rounded-\[[0-9.]+rem\]|text-4xl|text-sf-heading\/\d|sf-ink|sf-brown|sf-on-deep|bg-sf-surface\/\d/, file);
    assert.match(text, /adminUi\./, file);
  }
  const page = source("app/admin/ventas/nueva/page.tsx");
  assert.match(page, /<AdminIcon name="chevron" className="size-4 rotate-90" \/>Volver a ventas/);
  assert.match(page, /<h1 className=\{adminUi\.title[^}]*\}>Nueva venta<\/h1>/);
});

test("Admin: no legacy palette left outside the home tile and the balance-due cards", () => {
  const intentional = new Set(["app/admin/page.tsx"]);
  // Comportamiento: the week summary is a deep card too (approved mockup 14/12/2026); «Resumen del mes» opens the same way.
  const deepCards = new Set(["app/admin/page.tsx", "components/admin/analytics/month-summary.tsx", "app/admin/ventas/[id]/page.tsx", "app/admin/pedidos/[id]/page.tsx", "components/admin/customer-behavior.tsx", "components/admin/home-day.tsx", "components/admin/consulta/reply-parts.tsx"]);
  for (const file of [...files("app/admin"), ...files("components/admin")]) {
    const text = source(file);
    if (!intentional.has(file)) assert.doesNotMatch(text, /rounded-3xl|rounded-\[2rem\]|shadow-sm|text-4xl|text-sf-heading\/\d|sf-ink|sf-brown|disabled:bg-\[#/, file);
    if (!deepCards.has(file)) assert.doesNotMatch(text, /sf-on-deep/, file);
  }
  assert.match(source("components/admin/access-denied.tsx"), /<h1 className="mt-2 text-3xl font-semibold tracking-tight">Acceso denegado<\/h1>/);
});

test("Destacados and Datos de la tienda: the shared admin look, one list each, a panel per product", () => {
  const settings = source("app/admin/configuracion/page.tsx");
  assert.match(settings, /<h1 className=\{adminUi\.title\}>Tienda online<\/h1>/);
  assert.match(settings, /adminUi\.list/);
  for (const field of ["brand.whatsapp", "brand.instagram", "brand.address", "brand.hours"]) assert.ok(settings.includes(field), field);
  assert.match(settings, /Sólo consulta/);
  const board = source("components/admin/storefront/featured-board.tsx");
  assert.match(board, /<h1 className=\{adminUi\.title \+ " mr-auto"\}>Tienda online<\/h1>/);
  for (const text of ["Se ven en la portada", "Quedan afuera", "No se pueden mostrar", "Muy visitado", "Volver al orden automático", "Restableciendo…", "Ver destacados en Productos", "Sumar perfume", "Sacar de destacados"]) assert.ok(board.includes(text), text);
  assert.doesNotMatch(board, /los más caros primero|primero los más caros/i, "the old promise is gone");
  // «No es perfume»: readable and quiet, the same tag as the others, in the list and in «Sumar perfume».
  assert.match(board, /reason === "No es perfume" \? adminUi\.tag \+ " bg-sf-bronze-soft text-sf-heading" : warnTag/);
  assert.doesNotMatch(board, /bg-sf-canvas text-sf-muted/);
  assert.equal(board.match(/className=\{reasonTag\(item\.reason\)\}/g)?.length, 2);
  // «Volver al orden automático» on a phone: one full-width button per line; side by side from 640 px.
  assert.match(board, /footer=\{<div className="grid w-full gap-2\.5 sm:flex sm:w-auto sm:justify-end">/);
  assert.match(board, /<form className="grid" action=/);
  for (const file of ["app/admin/configuracion/page.tsx", "app/admin/configuracion/destacados/page.tsx", "components/admin/storefront/featured-board.tsx", "components/admin/storefront/copy-value.tsx"]) {
    assert.doesNotMatch(source(file), /rounded-3xl|shadow-sm|text-4xl|uppercase|text-white|amber-\d|sf-ink|sf-brown|← /, file);
  }
});
