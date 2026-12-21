import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  adminProductAvailability,
  describeProductAvailability,
  storeSaleUnavailableReason,
} from "../lib/products/product-availability.ts";
import { resolvePublicCatalogSection } from "../lib/catalog/public-product-visibility.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = (...parts) => readFileSync(join(root, ...parts), "utf8");

const sellable = {
  status: "active",
  historicalIdentity: false,
  webVisible: true,
  commercialBlocked: false,
  categorySlug: "mates",
  categoryIsActive: true,
  stock: 3,
};

test("an active, visible, unblocked product with stock is on the web and enabled for a new sale", () => {
  const availability = describeProductAvailability(sellable);
  assert.equal(availability.statusLabel, "Activo");
  assert.deepEqual(availability.web, { visible: true, reasons: [] });
  assert.deepEqual(availability.newSale, { allowed: true, reasons: [] });
});

test("each dimension reports its own reason for not being enabled for a new sale", () => {
  const cases = [
    [{ status: "draft" }, "En borrador"],
    [{ status: "archived" }, "Archivado"],
    [{ commercialBlocked: true }, "Bloqueado para nuevas ventas"],
    [{ historicalIdentity: true }, "Identidad histórica: sólo conserva registros"],
    [{ stock: 0 }, "Sin stock"],
  ];
  for (const [change, reason] of cases) {
    const availability = describeProductAvailability({ ...sellable, ...change });
    assert.equal(availability.newSale.allowed, false, reason);
    assert.ok(availability.newSale.reasons.includes(reason), `${reason}: ${availability.newSale.reasons}`);
  }
});

test("web visibility alone does not block a counter sale, and stock alone does not hide a product", () => {
  const hidden = describeProductAvailability({ ...sellable, webVisible: false });
  assert.deepEqual(hidden.web, { visible: false, reasons: ["Oculto en la web"] });
  assert.equal(hidden.newSale.allowed, true);

  const soldOut = describeProductAvailability({ ...sellable, stock: 0 });
  assert.equal(soldOut.web.visible, true);
  assert.deepEqual(soldOut.newSale.reasons, ["Sin stock"]);
});

test("an inactive or missing category hides the product from the web", () => {
  assert.deepEqual(describeProductAvailability({ ...sellable, categoryIsActive: false }).web.reasons, ["Categoría inactiva"]);
  assert.deepEqual(describeProductAvailability({ ...sellable, categorySlug: null }).web.reasons, ["Sin categoría"]);
});

test("several blockers are all listed, without duplicates", () => {
  const availability = describeProductAvailability({ ...sellable, status: "archived", commercialBlocked: true, stock: 0, webVisible: false });
  assert.deepEqual(availability.newSale.reasons, ["Archivado", "Bloqueado para nuevas ventas", "Sin stock"]);
  assert.deepEqual(availability.web.reasons, ["Archivado", "Bloqueado para nuevas ventas", "Oculto en la web"]);
});

test("web visibility matches the public catalog rule for every combination", () => {
  for (const status of ["draft", "active", "archived"]) {
    for (const historicalIdentity of [false, true]) {
      for (const webVisible of [false, true]) {
        for (const commercialBlocked of [false, true]) {
          for (const categoryIsActive of [false, true]) {
            for (const categorySlug of ["perfumes", "bombillas", "cargadores", null]) {
              const input = { status, historicalIdentity, webVisible, commercialBlocked, categoryIsActive, categorySlug, stock: 1 };
              const expected = webVisible && !commercialBlocked && resolvePublicCatalogSection(input) !== null;
              const { web } = describeProductAvailability(input);
              assert.equal(web.visible, expected, JSON.stringify(input));
              assert.equal(web.reasons.length === 0, expected, JSON.stringify(input));
            }
          }
        }
      }
    }
  }
});

test("an unknown status is reported and never enabled (fail-closed)", () => {
  const availability = describeProductAvailability({ ...sellable, status: "pending" });
  assert.equal(availability.statusLabel, "Estado desconocido");
  assert.equal(availability.newSale.allowed, false);
  assert.equal(availability.web.visible, false);
});

test("admin rows without the commercial columns are treated as blocked and hidden (fail-closed)", () => {
  const availability = adminProductAvailability({ status: "active", stock: 2, categories: { slug: "mates", is_active: true } });
  assert.equal(availability.newSale.allowed, false);
  assert.ok(availability.newSale.reasons.includes("Bloqueado para nuevas ventas"));
  assert.equal(availability.web.visible, false);
});

test("admin rows map their columns onto the shared rule", () => {
  const availability = adminProductAvailability({
    status: "active", stock: 2, web_visible: true, commercial_blocked: false, historical_identity: false,
    categories: { slug: "perfumes", is_active: true },
  });
  assert.deepEqual(availability.newSale, { allowed: true, reasons: [] });
  assert.equal(availability.web.visible, true);
});

test("the store sale list keeps drafts and blocked products so the form can say why they cannot be added", () => {
  const storeSales = source("services", "store-sales.ts");
  const list = storeSales.slice(storeSales.indexOf("export async function listStoreSaleProducts"), storeSales.indexOf("export async function createStoreSale"));
  assert.match(list, /\.eq\("historical_identity", false\)/);
  assert.match(list, /\.in\("status", \["active", "draft"\]\)/);
  assert.doesNotMatch(list, /\.eq\("commercial_blocked", false\)/);
  assert.match(list, /\bcommercial_blocked\b/);
  assert.match(list, /unavailableReason: storeSaleUnavailableReason\(/);
});

test("a store sale product says why it cannot be added, in the shared order, and needs a price", () => {
  const row = { status: "active", commercial_blocked: false, stock: 2, price: 1000 };
  assert.equal(storeSaleUnavailableReason(row), null);
  assert.equal(storeSaleUnavailableReason({ ...row, stock: 0 }), "Sin stock");
  assert.equal(storeSaleUnavailableReason({ ...row, status: "draft" }), "En borrador");
  assert.equal(storeSaleUnavailableReason({ ...row, commercial_blocked: true }), "Bloqueado para nuevas ventas");
  assert.equal(storeSaleUnavailableReason({ ...row, price: 0 }), "Sin precio");
  assert.equal(storeSaleUnavailableReason({ ...row, status: "draft", stock: 0 }), "En borrador · Sin stock");
  // A row without the column is blocked, never sellable (fail-closed).
  assert.equal(storeSaleUnavailableReason({ status: "active", stock: 2, price: 1000 }), "Bloqueado para nuevas ventas");
});

test("the store sale form disables an unavailable result and shows its reason instead of the price", () => {
  const form = source("components", "admin", "sales", "store-sale-form.tsx");
  assert.match(form, /disabled=\{product\.unavailableReason !== null\}/);
  assert.doesNotMatch(form, /disabled=\{product\.stock < 1\}/);
  assert.match(form, /product\.unavailableReason \?\? adminMoney\(/);
  assert.match(form, /if \(product\.unavailableReason !== null\) return;/);
});

test("the admin product list reads the commercial columns and can query historical identities", () => {
  const admin = source("services", "admin.ts");
  const list = admin.slice(admin.indexOf("export async function getAdminProducts"), admin.indexOf("export async function getAdminCategories"));
  for (const column of ["web_visible", "commercial_blocked", "historical_identity", "is_active"]) {
    assert.match(list, new RegExp(`\\b${column}\\b`), column);
  }
  assert.match(list, /\.eq\("historical_identity", false\)\.neq\("id", YARA_ROSA\.archivedId\)/);
  assert.match(list, /if \(filters\.historical\) return products\.data/);
});

test("the editor reads the commercial columns of the product it shows", () => {
  const admin = source("services", "admin.ts");
  const editor = admin.slice(admin.indexOf("export async function getAdminProductById"), admin.indexOf("export async function getAdminDashboardData"));
  for (const column of ["web_visible", "commercial_blocked", "is_active"]) {
    assert.match(editor, new RegExp(`\\b${column}\\b`), column);
  }
  const page = source("app", "admin", "productos", "[id]", "editar", "page.tsx");
  // Only what is wrong shows, above the sheet (approved sheet mockup 21/12).
  assert.match(page, /<AvailabilityStrip availability=\{availability\} \/>/);
  assert.match(page, /readOnly=\{Boolean\(availability\?\.historical\) && !connector\}/);
});

test("the admin list shows the reason and filters by availability through the shared rule", () => {
  const page = source("lib", "admin", "product-list.ts");
  assert.match(page, /adminProductAvailability\(/);
  for (const value of ["sellable", "unavailable", "hidden", "historical"]) {
    assert.match(page, new RegExp(`"${value}"`), value);
  }
  // Historical identities are read-only: no edit link, stock adjustment, featured toggle or archive.
  assert.match(page, /readOnly/);
  assert.match(source("components", "admin", "products", "quick-edit-panel.tsx"), /No se puede vender: /);
});

test("the quick edit re-checks the historical guard in the write and fails closed when nothing was updated", () => {
  const actions = source("app", "admin", "productos", "actions.ts");
  const save = actions.slice(actions.indexOf("export async function quickEditProduct"), actions.indexOf("export type InventoryAdjustmentActionState"));
  assert.match(save, /\.update\([\s\S]*\.eq\("historical_identity", false\)[\s\S]*\.select\("id"\)/);
  assert.match(save, /if \(!written\)/);
});
