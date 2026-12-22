import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { cashPriceFromCost, listPriceFromCash } from "../lib/products/commercial-pricing.ts";

const playwrightPath = process.env.SFSTORE_TEST_PLAYWRIGHT_MODULE;
const require = createRequire(import.meta.url);
function browserBundle() {
  const modules = {};
  for (const [name, file] of [
    ["react", "react.development.js"], ["react/jsx-runtime", "react-jsx-runtime.development.js"],
    ["react-dom", "react-dom.development.js"], ["react-dom/client", "react-dom-client.development.js"],
    ["scheduler", "scheduler.development.js"],
  ]) {
    const pkg = name.split("/")[0];
    modules[name] = readFileSync(join(dirname(require.resolve(pkg)), "cjs", file), "utf8");
  }
  for (const [name, path] of [
    ["@/components/admin/unsaved-changes-guard", "../components/admin/unsaved-changes-guard.tsx"],
    ["form", "../components/admin/products/product-form.tsx"],
    ["@/lib/products/admin-price-calculation", "../lib/products/admin-price-calculation.ts"],
    ["@/lib/products/commercial-pricing", "../lib/products/commercial-pricing.ts"],
    ["./admin-price-calculation.ts", "../lib/products/admin-price-calculation.ts"],
    ["../catalog/perfume-recommendation.ts", "../lib/catalog/perfume-recommendation.ts"],
    ["../web-transfer-pricing.ts", "../lib/web-transfer-pricing.ts"],
    ["@/lib/web-transfer-pricing", "../lib/web-transfer-pricing.ts"],
    ["@/lib/catalog/attribute-config", "../lib/catalog/attribute-config.ts"],
    ["@/lib/product-taxonomy", "../lib/product-taxonomy.ts"],
    ["@/lib/products/product-image-files", "../lib/products/product-image-files.ts"],
    ["@/lib/uploads/limits", "../lib/uploads/limits.ts"],
  ]) {
    modules[name] = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
  }
  return `
    const process = { env: { NODE_ENV: 'development' } };
    const factories = { ${Object.entries(modules).map(([name, source]) => `${JSON.stringify(name)}: (module, exports, require) => { ${source}\n }`).join(",\n")} };
    const cache = {};
    const mocks = {
      'next/image': { default: (p) => require('react').createElement('img', { src: p.src, alt: p.alt }) },
      'next/link': { default: (p) => require('react').createElement('a', { href: p.href }, p.children) },
      'next/navigation': { useRouter: () => router },
      'browser-image-compression': { default: async () => new Blob(['RIFF0000WEBPtest'], {type: 'image/webp'}) },
      'heic-normalize': { isHeicFile: async (f) => /heic$/.test(f.name), normalizeHeicFile: async (f) => {
        window.heicConversions++; return new File(['jpeg'], f.name, {type: 'image/jpeg'});
      } },
      '@/app/admin/productos/actions': {},
      '@/components/admin/pending-submit-button': { PendingSubmitButton: (p) => require('react').createElement('button', {type: 'submit', disabled: p.disabled}, p.children) }
    };
    for (const mock of Object.values(mocks)) mock.__esModule = true;
    function require(name) {
      const aliases = { './admin-price-calculation.ts': '@/lib/products/admin-price-calculation', './attribute-config.ts': '@/lib/catalog/attribute-config' };
      name = aliases[name] ?? name;
      if (mocks[name]) return mocks[name];
      if (!cache[name]) { const m = {exports: {}}; cache[name] = m; if (!factories[name]) throw Error('Missing module ' + name); factories[name](m, m.exports, require); }
      return cache[name].exports;
    }
    const router = {refresh: () => window.refreshes++, replace: (url) => window.replaced = url};
    window.requests = []; window.refreshes = 0; window.heicConversions = 0;
    window.response = null;
    window.finish = (result) => window.resolveAction(result);
    const root = require('react-dom/client').createRoot(document.getElementById('root'));
    window.mount = (editing = true, overrides = {}) => root.render(require('react').createElement(require('form').ProductForm, {
      key: String(editing) + String(overrides.id ?? ''), submitLabel: 'Guardar', categories: [{id: 'cat', name: 'Perfumes', slug: 'perfumes', is_active: true}],
      product: editing ? {id: '00000000-0000-4000-8000-000000000001', category_id: 'cat', name: 'Original', slug: 'original', status: 'active', price: 100, stock: 0, featured: false, save_version: 'a'.repeat(64), product_images: [], ...overrides} : undefined,
      action: async (_previous, data) => {
        window.requests.push([...data].map(([k,v]) => [k, typeof v === 'string' ? v : {name: v.name, size: v.size, type: v.type}]));
        if (window.response) return window.response;
        return new Promise((resolve) => window.resolveAction = resolve);
      }
    }));
    window.mount();
  `;
}

test("real React form: HEIC success, lost-response retry, double submit, new version and stale edit", { skip: !playwrightPath }, async () => {
  const { chromium } = require(playwrightPath);
  const bundle = browserBundle();
  const server = createServer((_req, res) => { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(`<div id="root"></div><script>${bundle}</script>`); });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, channel: process.env.SFSTORE_TEST_BROWSER_CHANNEL });
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.locator('input[name="name"]').fill("Producto editado");
    await page.locator('input[name="productImages"]').setInputFiles({ name: "iphone.heic", mimeType: "image/heic", buffer: Buffer.from("fixture") });
    await page.getByText("Nuevas imágenes", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await page.waitForFunction(() => window.requests.length === 1);
    assert.equal(await page.getByRole("button", { name: "Subiendo imágenes...", exact: true }).isDisabled(), true);
    await page.evaluate(() => document.querySelector('form').requestSubmit());
    assert.equal(await page.evaluate(() => window.requests.length), 1);
    await page.evaluate(() => window.finish({status: 'error', retryMode: 'retry', message: 'Reintentar'}));
    await page.getByRole("button", { name: "Reintentar guardado", exact: true }).waitFor();
    assert.equal(await page.locator('input[name="name"]').isDisabled(), true);
    assert.equal(await page.locator('input[name="name"]').inputValue(), "Producto editado");
    const success = { status: "success", submissionId: "one", productId: "00000000-0000-4000-8000-000000000001", version: "b".repeat(64), message: "Guardado", persistedProduct: {status: "active"} };
    await page.evaluate((value) => { window.response = value; }, success);
    await page.getByRole("button", { name: "Reintentar guardado", exact: true }).click();
    await page.waitForFunction(() => window.refreshes === 1);
    const requests = await page.evaluate(() => window.requests);
    assert.deepEqual(requests[0], requests[1]);
    assert.equal(await page.locator('input[name="productImages"]').evaluate((el) => el.files.length), 0);
    assert.equal(await page.getByText("Nuevas imágenes", { exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Guardar", exact: true }).isEnabled(), true);
    assert.equal(await page.evaluate(() => window.heicConversions), 1);
    await page.locator('input[name="name"]').fill("Otro cambio");
    await page.locator('input[name="productImages"]').setInputFiles({ name: "second.png", mimeType: "image/png", buffer: Buffer.from("fixture2") });
    await page.getByText("Nuevas imágenes", { exact: true }).waitFor();
    assert.equal(await page.locator('input[name="name"]').inputValue(), "Otro cambio");
    await page.evaluate(() => { window.response = null; });
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await page.waitForFunction(() => window.requests.length === 3);
    const third = new Map(await page.evaluate(() => window.requests[2]));
    assert.notEqual(third.get("operationKey"), new Map(requests[0]).get("operationKey"));
    assert.equal(third.get("expectedVersion"), "b".repeat(64));
    await page.evaluate(() => window.finish({ status: 'error', retryMode: 'reload', message: 'Version obsoleta' }));
    await page.getByRole("button", { name: "Recargar producto", exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Guardar", exact: true }).isDisabled(), true);
    await page.evaluate(() => { window.response = null; window.mount(false); });
    await page.locator('input[name="name"]').fill("Nuevo producto");
    await page.locator('select[name="categoryId"]').selectOption("cat");
    await page.locator('input[name="price"]').fill("100");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await page.waitForFunction(() => window.requests.length === 4);
    await page.evaluate(() => window.finish({ status: 'error', retryMode: 'retry', message: 'Reintentar' }));
    await page.getByRole("button", { name: "Reintentar guardado", exact: true }).waitFor();
    await page.evaluate((value) => { window.response = value; }, { ...success, submissionId: "two" });
    await page.getByRole("button", { name: "Reintentar guardado", exact: true }).click();
    await page.waitForFunction(() => Boolean(window.replaced));
    const creates = await page.evaluate(() => window.requests.slice(3));
    assert.deepEqual(creates[0], creates[1]);
    assert.match(new Map(creates[0]).get("productId"), /^[0-9a-f-]{36}$/);
    assert.equal(new Map(creates[0]).has("expectedVersion"), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
});


test("real pricing editor: hand-set prices without a %, prices from the cost with one, creation and family SKUs", { skip: !playwrightPath }, async () => {
  const { chromium } = require(playwrightPath);
  const bundle=browserBundle();
  const server=createServer((_req,res)=>{res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});res.end('<div id="root"></div><script>'+bundle+'</script>');});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser=await chromium.launch({headless:true,channel:process.env.SFSTORE_TEST_BROWSER_CHANNEL});
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:1000}});
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.goto('http://127.0.0.1:'+server.address().port);
      await page.evaluate(()=>window.mount(true,{id:"00000000-0000-4000-8000-000000000004",cost:10000,transfer_price:16500,price:21999}));
      const list=page.locator('input[name="price"]'),special=page.locator('input[name="transferPrice"]'),cost=page.locator('input[name="cost"]'),markup=page.locator('input[name="markupPercent"]');
      await page.waitForFunction(()=>document.querySelector('input[name="price"]')?.value==='21999');assert.equal(await list.inputValue(),'21999');assert.equal(await special.inputValue(),'16500');
      // Without a %: a cost alone never moves prices; a typed contado brings its Mercado Pago list; a typed list is kept.
      await cost.fill('20000');assert.equal(await list.inputValue(),'21999');assert.equal(await special.inputValue(),'16500');
      await special.fill('23000');assert.equal(await list.inputValue(),String(listPriceFromCash(23000)));
      await list.fill('40000');await special.fill('11850');assert.equal(await list.inputValue(),String(listPriceFromCash(11850)));
      await list.fill('40000');assert.equal(await list.inputValue(),'40000');
      // With a %: both prices follow the cost, read-only, and the % travels with the save.
      await markup.fill('40');assert.equal(await special.inputValue(),String(cashPriceFromCost(20000,40)));
      assert.equal(await list.inputValue(),String(listPriceFromCash(cashPriceFromCost(20000,40))));
      assert.equal(await special.getAttribute('readonly'),'');assert.equal(await list.getAttribute('readonly'),'');
      await cost.fill('66700');assert.equal(await special.inputValue(),'93400');assert.equal(await list.inputValue(),String(listPriceFromCash(93400)));
      await page.locator('input[name="name"]').fill('Otro nombre');assert.equal(await special.inputValue(),'93400');
      await page.evaluate(()=>{window.response={status:'error',retryMode:'new',message:'Error sintético para revisar valores'};});
      await page.getByRole('button',{name:'Guardar',exact:true}).click();
      await page.waitForFunction(()=>window.requests.length===1);
      const sent=Object.fromEntries(await page.evaluate(()=>window.requests[0]));
      assert.equal(sent.markupPercent,'40');assert.equal(sent.cost,'66700');assert.equal(sent.transferPrice,'93400');assert.equal(sent.price,String(listPriceFromCash(93400)));
      assert.equal('listPriceCalculation' in sent,false);assert.equal('perfumePricePolicy' in sent,false);
      await page.evaluate(()=>window.mount(false));await page.waitForFunction(()=>document.querySelector('input[name="price"]')?.value==='0');
      await special.fill('23000');assert.equal(await list.inputValue(),String(listPriceFromCash(23000)));
      await cost.fill('123');assert.equal(await special.inputValue(),'23000');
      await page.evaluate(()=>window.mount(true,{id:'00000000-0000-4000-8000-000000000005',family_id:'family',price:200,transfer_price:150,cost:100}));
      await page.waitForFunction(()=>document.querySelector('input[name="price"]')?.value==='200');
      assert.equal(await list.getAttribute('readonly'),'');
      await cost.fill('300');assert.equal(await list.inputValue(),'200');assert.equal(await special.inputValue(),'150');
      assert.deepEqual(errors,[]);await page.close();
    }
  } finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
});

test("catalog attribute selects keep their height beside taller attribute groups", () => {
  const source = readFileSync(new URL("../components/admin/products/product-form.tsx", import.meta.url), "utf8");
  const selectBranch = source.slice(source.indexOf('if (field.input === "select")'), source.indexOf("<select", source.indexOf('if (field.input === "select")')));
  // The label is a stretched grid item: without content-start its rows absorb the row height and stretch the select.
  assert.match(selectBranch, /<label className="[^"]*\bcontent-start\b[^"]*">/);
});
