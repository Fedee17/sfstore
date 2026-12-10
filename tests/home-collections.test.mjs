// Owner decision 10/12: «Perfumes para el verano» and «Perfumes para mujer» under «Los más elegidos».
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';
import * as availability from '../lib/products/public-families.ts';
import * as prices from '../lib/web-transfer-pricing.ts';
import * as recommendations from '../lib/catalog/perfume-recommendation.ts';
import * as attributes from '../lib/catalog/attribute-config.ts';

const require = createRequire(import.meta.url);
function load(file, modules = {}) {
  const out = {};
  const js = ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', js)(id => modules[id] ?? require(id), out);
  return out;
}
const selection = load('lib/catalog/home-selection.ts', { '../products/public-families': availability, '../web-transfer-pricing': prices, './perfume-recommendation': recommendations, './attribute-config': attributes });
const perfume = (id, attrs = {}, extra = {}) => ({ id, name: id, slug: id, category: 'perfumes', stock: 1, price: 100, transferPrice: 75, featured: false, primaryImageUrl: '/x.webp',
  attributes: Object.entries(attrs).map(([name, value]) => ({ name, value })), ...extra });
const rows = (catalog, order) => Object.fromEntries(selection.getHomeCollections(catalog, order).map(c => [c.id, c.products.map(p => p.id)]));

test('summer takes fresh, citrus and aquatic perfumes; women takes the feminine ones', () => {
  const catalog = [
    perfume('b-fresco', { olfactory_family: 'Fresco' }), perfume('a-citrico', { olfactory_family: 'Cítrico' }),
    perfume('c-acuatico', { olfactory_family: 'acuatico' }), perfume('d-dulce', { olfactory_family: 'Dulce' }),
    perfume('e-ella', { gender: 'Femenino', olfactory_family: 'Floral' }), perfume('f-el', { gender: 'Masculino' }),
    perfume('g-mate', { olfactory_family: 'Fresco' }, { category: 'mates' }),
  ];
  assert.deepEqual(rows(catalog), { verano: ['a-citrico', 'b-fresco', 'c-acuatico'], mujer: ['e-ella'] });
  assert.deepEqual(selection.getHomeCollections(catalog).map(c => c.title), ['PERFUMES PARA EL VERANO', 'PERFUMES PARA MUJER'], 'summer goes first');
});

test('a perfume is shown once on the home, and only when it can be sold', () => {
  const catalog = [
    perfume('elegido', { gender: 'Femenino', olfactory_family: 'Fresco' }, { featured: true }),
    perfume('fresca-ella', { gender: 'Femenino', olfactory_family: 'Cítrico' }),
    perfume('ella', { gender: 'Femenino' }),
    perfume('sin-stock', { gender: 'Femenino' }, { stock: 0 }),
    perfume('sin-foto', { olfactory_family: 'Fresco' }, { primaryImageUrl: '' }),
  ];
  assert.deepEqual(rows(catalog), { verano: ['fresca-ella'], mujer: ['ella'] });
});

test('featured first, at most eight per row, and an empty row is left out', () => {
  const many = Array.from({ length: 10 }, (_, i) => perfume('p' + i, { gender: 'Femenino' }));
  many.push(perfume('z-destacada', { gender: 'Femenino' }, { featured: true }));
  const order = Array.from({ length: 7 }, (_, i) => 'otro' + i);
  const result = rows(many, order);
  assert.equal(result.verano, undefined);
  assert.equal(result.mujer.length, selection.HOME_COLLECTION_LIMIT);
  assert.equal(selection.HOME_COLLECTION_LIMIT, 8);
});

test('a family publication counts when any of its SKUs matches', () => {
  const family = perfume('familia', {}, { kind: 'family', variants: [perfume('v1', { gender: 'Femenino' })] });
  assert.deepEqual(rows([family]).mujer, ['familia']);
});

test('the home renders the rows right after «Los más elegidos»', () => {
  const page = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
  assert.ok(page.indexOf('<FeaturedProducts />') < page.indexOf('<HomeCollections />'));
  assert.ok(page.indexOf('<HomeCollections />') < page.indexOf('<HomeRitualMatero />'));
});
