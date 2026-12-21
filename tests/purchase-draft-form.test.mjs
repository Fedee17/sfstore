import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const {
  searchDraftProducts,
  draftLineProblem,
  draftCostText,
  preselectedSupplierId,
  draftDateHint,
  guessDraftCategory,
  supplierSuggestions,
  draftSnapshotKey,
  readDraftSnapshot,
} = await import(new URL("../lib/purchases/draft-form.ts", import.meta.url).href);
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

const products = [
  { id: "a", name: "Lattafa Asad 100 ml", sku: "LAT-ASAD-100" },
  { id: "b", name: "Lattafa Asad Bourbon 100 ml", sku: "LAT-ASADB-100" },
  { id: "c", name: "Termo Stanley Mate System 1,2 litros", sku: null },
  { id: "d", name: "Bombilla de alpaca plana", sku: "BOM-ALP-01" },
  ...Array.from({ length: 12 }, (_, index) => ({ id: `m${index}`, name: `Mate imperial ${index}`, sku: null })),
];

test("product search accepts skipped words, codes and missing accents", () => {
  assert.deepEqual(searchDraftProducts(products, "asad bourbon").matches.map((p) => p.id), ["b"]);
  assert.deepEqual(searchDraftProducts(products, "stanley  litros").matches.map((p) => p.id), ["c"]);
  assert.deepEqual(searchDraftProducts(products, "bom-alp").matches.map((p) => p.id), ["d"]);
  assert.deepEqual(searchDraftProducts([{ id: "x", name: "Yerbera de cuero rústico", sku: null }], "rustico").matches.map((p) => p.id), ["x"]);
  assert.deepEqual(searchDraftProducts(products, "   "), { matches: [], exact: false });
});

test("product search shows at most 8 results and knows when the typed name or code already exists", () => {
  assert.equal(searchDraftProducts(products, "mate imperial").matches.length, 8);
  assert.equal(searchDraftProducts(products, "lattafa asad 100 ML").exact, true);
  assert.equal(searchDraftProducts(products, "lat-asad-100").exact, true);
  assert.equal(searchDraftProducts(products, "Lattafa Asad").exact, false);
});

test("a line names what is missing before the purchase total is calculated", () => {
  assert.equal(draftLineProblem({ productId: "", quantity: "1", cost: "100" }), "Falta elegir el producto");
  for (const quantity of ["0", "1,5", "", "1000001", "-2"]) {
    assert.equal(draftLineProblem({ productId: "a", quantity, cost: "100" }), "La cantidad no es válida", quantity);
  }
  for (const cost of ["", "15.00.0", "abc"]) {
    assert.equal(draftLineProblem({ productId: "a", quantity: "2", cost }), "Falta el costo o está mal escrito", cost);
  }
  for (const cost of ["0", "15000", "15.000", "15.000,50"]) {
    assert.equal(draftLineProblem({ productId: "a", quantity: "1000000", cost }), "", cost);
  }
});

test("the proposed cost is the current one without «0.00»; a product without cost proposes nothing", () => {
  assert.equal(draftCostText(null), "");
  assert.equal(draftCostText("38500.00"), "38500");
  assert.equal(draftCostText(15000.5), "15000,50");
});

test("a supplier from the address is used only when it is a known, active one", () => {
  const id = "0b8f8a52-6f7e-4f5e-9d0a-2d6c1c1b1a10";
  const off = "1b8f8a52-6f7e-4f5e-9d0a-2d6c1c1b1a10";
  const suppliers = [{ id, is_active: true }, { id: off, is_active: false }];
  assert.equal(preselectedSupplierId(id, suppliers), id);
  assert.equal(preselectedSupplierId(id.toUpperCase(), suppliers), "");
  assert.equal(preselectedSupplierId(off, suppliers), "");
  assert.equal(preselectedSupplierId("0b8f8a52", suppliers), "");
  assert.equal(preselectedSupplierId([id, id], suppliers), "");
  assert.equal(preselectedSupplierId(undefined, suppliers), "");
});

test("the folded date reads «hoy», a plain date or what is missing", () => {
  assert.equal(draftDateHint("2026-12-21", "2026-12-21"), "hoy");
  assert.equal(draftDateHint("2026-12-16", "2026-12-21"), "16/12/2026");
  assert.equal(draftDateHint("", "2026-12-21"), "falta la fecha");
});

test("a new product takes the category of products named alike, else the last one loaded, else the only one", () => {
  const catalog = [
    { name: "Lattafa Asad 100 ml", category_id: "perfumes" },
    { name: "Lattafa Yara 100 ml", category_id: "perfumes" },
    { name: "Termo Stanley 1 litro", category_id: "termos" },
  ];
  const active = ["perfumes", "termos", "mates"];
  assert.equal(guessDraftCategory("lattafa khamrah", catalog, "termos", active), "perfumes");
  assert.equal(guessDraftCategory("Afnan 9pm", catalog, "termos", active), "termos");
  assert.equal(guessDraftCategory("Afnan 9pm", catalog, "", active), "");
  assert.equal(guessDraftCategory("Afnan 9pm", catalog, "", ["mates"]), "mates");
  assert.equal(guessDraftCategory("Lattafa nuevo", catalog, "", ["termos", "mates"]), "", "an inactive category is never proposed");
});

test("with the search empty, the supplier's products bought before are offered first, without those already loaded", () => {
  const catalog = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }];
  assert.deepEqual(supplierSuggestions(catalog, ["c", "x", "a", "b"], ["b"]).map((product) => product.id), ["c", "a"]);
  assert.deepEqual(supplierSuggestions(catalog, undefined, []), []);
});

test("what is being loaded comes back after a reload only when it is well formed, recent, of the same draft and not empty", () => {
  const now = Date.UTC(2026, 11, 21);
  const snap = { savedAt: now - 60_000, base: "", supplierId: "s1", purchaseDate: "2026-12-21", notes: "", shipping: "",
    lines: [{ key: "k", productId: "a", query: "A", quantity: "2", cost: "100" }], entry: { productId: "", query: "", quantity: "1", cost: "" },
    products: [{ id: "a", name: "A", slug: "a", sku: null, cost: 100, status: "draft" }] };
  const text = JSON.stringify(snap);
  assert.equal(draftSnapshotKey(), "sfstore:compra:nueva");
  assert.equal(draftSnapshotKey("p1"), "sfstore:compra:p1");
  assert.deepEqual(readDraftSnapshot(text, "", now), snap);
  assert.equal(readDraftSnapshot(text, "2026-12-20T10:00:00Z", now), null, "a draft saved again since then is not overwritten");
  assert.equal(readDraftSnapshot(text, "", now + 8 * 86_400_000), null);
  assert.equal(readDraftSnapshot("{roto", "", now), null);
  assert.equal(readDraftSnapshot(JSON.stringify({ ...snap, lines: [{ key: 1 }] }), "", now), null);
  assert.equal(readDraftSnapshot(JSON.stringify({ ...snap, lines: [] }), "", now), null, "nothing loaded, nothing to offer");
  assert.ok(readDraftSnapshot(JSON.stringify({ ...snap, lines: [], entry: { ...snap.entry, query: "Lattafa" } }), "", now));
  assert.equal(readDraftSnapshot(null, "", now), null);
});

test("Nueva compra keeps a supplier, one entry row, the loaded lines, folded extras and one olive save", () => {
  const form = read("components/admin/purchases/purchase-draft-form.tsx");
  const picker = read("components/admin/purchases/draft/product-picker.tsx");
  const page = read("app/admin/compras/nueva/page.tsx");
  const actions = read("app/admin/compras/actions.ts");
  assert.match(page, /preselectedSupplierId\(isUuid\(requested\) \? requested : "", suppliers\)/);
  assert.match(form, /Proveedor nuevo/);
  assert.match(form, /createSupplierAction\(/);
  assert.match(actions, /export async function createSupplierAction\(input: \{ name: string; notes: string \}\)/);
  assert.doesNotMatch(actions, /redirect\(\s*result\.created/);
  assert.match(form, /title="Envío"[\s\S]+title="Fecha de compra"[\s\S]+title="Notas"/);
  assert.equal(form.match(/adminUi\.primary/g)?.length, 1);
  assert.match(form, /El stock y los costos cambian recién al confirmar la compra\./);
  assert.match(form, /Tenés cambios|UnsavedChangesGuard/);
  assert.match(picker, /role="combobox"/);
  assert.match(picker, /Crear «/);
  assert.match(picker, /ya está en el renglón/);
  assert.match(actions, /export async function savePurchaseDraftAction\(\s*_previousState: SavePurchaseDraftActionState,/);
  assert.doesNotMatch(form, /\.toFixed\(2\)|"0\.00"/);
});

test("Nueva compra keeps what is being loaded in the browser and forgets it once the draft is saved", () => {
  const form = readFileSync("components/admin/purchases/purchase-draft-form.tsx", "utf8");
  const detail = readFileSync("app/admin/compras/[id]/page.tsx", "utf8");
  assert.match(form, /readDraftSnapshot\(localStorage\.getItem\(snapshotKey\), snapshotBase, Date\.now\(\)\)/);
  assert.match(form, /localStorage\.setItem\(snapshotKey, JSON\.stringify\(snapshot\)\)/);
  assert.match(form, /Recuperé lo que estabas cargando\./);
  assert.match(form, /Empezar de cero/);
  assert.match(form, /\.catch\(\(\): CreatePurchaseProductActionResult => \(\{ status: "error", message: CONNECTION_PROBLEM \}\)\)/);
  assert.match(detail, /saved \? <ForgetDraftSnapshot purchaseId=\{purchase\.id\} \/> : null/);
});
