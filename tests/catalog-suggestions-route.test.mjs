import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { publicationAvailable } from "../lib/products/public-families.ts";
import * as search from "../lib/catalog/search.ts";

// CONV-02 (26/11): the header suggestions use the same recovery as the search page.
const require = createRequire(import.meta.url);
const catalog = [
  { slug: "termo-stanley", name: "Termo Stanley 1L", stock: 2, shortDescription: "", categorySlug: "termos" },
  { slug: "yara", name: "Yara Rosa", stock: 1, shortDescription: "", categorySlug: "perfumes", attributes: [{ name: "Género", value: "Femenino" }] },
  { slug: "botella-azul", name: "Botella azul", stock: 0, shortDescription: "", categorySlug: "vasos" },
  { slug: "botella-roja", name: "Botella roja", kind: "family", stock: 0, variants: [{ name: "Roja", stock: 0 }, { name: "Roja mate", stock: 3 }], shortDescription: "", categorySlug: "vasos" },
];
function route() {
  const code = ts.transpileModule(readFileSync(new URL("../app/api/catalog/suggestions/route.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const modules = { "next/cache": { unstable_cache: fn => fn }, '@/lib/catalog/public-catalog-revalidation':{publicCatalogCacheOptions:{tags:['public-catalog'],revalidate:60}}, "@/lib/catalog/search": search, "@/lib/products/public-families": { publicationAvailable }, "@/services/products": { getCatalogPublications: async () => catalog } };
  new Function("require", "exports", code)(name => Object.hasOwn(modules, name) ? modules[name] : require(name), exports);
  return exports;
}
const suggest = async q => (await route().GET(new Request(`https://example.test/api/catalog/suggestions?q=${encodeURIComponent(q)}`))).json();

test("exact suggestions are unchanged", async () => {
  assert.deepEqual(await suggest("termo"), [{ slug: "termo-stanley", name: "Termo Stanley 1L", soldOut: false, image: null }]);
  assert.deepEqual(await suggest("x"), []);
});

test("typos and synonyms also suggest products", async () => {
  assert.deepEqual(await suggest("stanly"), [{ slug: "termo-stanley", name: "Termo Stanley 1L", soldOut: false, image: null }]);
  assert.deepEqual(await suggest("perfume mujer"), [{ slug: "yara", name: "Yara Rosa", soldOut: false, image: null }]);
});

// Mobile review 31/12, point 10: a sold-out product says so and goes last; a family is available through any variant.
test("sold-out suggestions are marked and shown last", async () => {
  assert.deepEqual(await suggest("botella"), [
    { slug: "botella-roja", name: "Botella roja", soldOut: false, image: null },
    { slug: "botella-azul", name: "Botella azul", soldOut: true, image: null },
  ]);
  assert.match(readFileSync(new URL("../components/catalog-search-box.tsx", import.meta.url), "utf8"), /item\.soldOut \? <span className=\{styles\.soldOut\}>Agotado<\/span>/);
});
