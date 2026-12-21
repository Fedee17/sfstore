// «Destacados» in the admin (owner approval 21/12/2026): what the home really shows, and how a move is saved.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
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
const view = load('lib/admin/home-featured-view.ts', { '../catalog/home-selection': selection, '../catalog/perfume-recommendation': recommendations, '../products/public-families': availability, '../web-transfer-pricing': prices });

const product = (id, extra = {}) => ({ id, name: id, slug: id, category: 'perfumes', stock: 1, price: 100, transferPrice: 75, featured: true, primaryImageUrl: '/x.webp', ...extra });
const special = p => p.transferPrice;
const home = (catalog, order, viewed) => {
  // The same calls as FeaturedProducts in app/page.tsx.
  const products = selection.getHomeFeaturedProducts(catalog, order, viewed);
  return selection.sortFeaturedForDisplay(products, selection.homeFeaturedRanking(viewed, order), special).map(p => p.id);
};

test('the admin shows the home row as the home builds it: most visited first, then the order', () => {
  const catalog = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id, i) => product(id, { transferPrice: 10 + i }));
  catalog.push(product('visto', { featured: false }));
  for (const [order, viewed] of [[[], []], [['c', 'a'], []], [[], ['visto']], [['h'], ['visto', 'b']]]) {
    const plan = view.planHomeFeatured(catalog, order, viewed, special);
    assert.deepEqual(plan.shown.slice(0, 6).map(row => row.id), home(catalog, order, viewed), JSON.stringify({ order, viewed }));
    assert.equal(plan.shown.length, viewed.includes('visto') ? 9 : 8);
  }
  const plan = view.planHomeFeatured(catalog, [], ['visto'], special);
  assert.deepEqual(plan.shown[0], { id: 'visto', name: 'visto', image: '/x.webp', price: 75, priceFrom: false, stock: 1, featured: false, viewed: true, href: '/admin/productos/visto/editar' });
  assert.deepEqual(view.movableIds(plan), plan.shown.slice(1).map(row => row.id), 'the most visited are never moved by hand');
});

test('without an order the first six go alphabetically and are shown from the most expensive', () => {
  const catalog = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) => product(id, { transferPrice: 10 + i }));
  const plan = view.planHomeFeatured(catalog, [], [], special);
  assert.deepEqual(plan.shown.map(row => row.id), ['f', 'e', 'd', 'c', 'b', 'a', 'g'], 'g is the most expensive but stays out');
  assert.equal(plan.manual, false);
  assert.deepEqual(plan.automatic, ['f', 'e', 'd', 'c', 'b', 'a']);
  assert.equal(view.planHomeFeatured(catalog, ['g'], [], special).manual, true);
});

test('each featured product the home cannot show says why', () => {
  const catalog = [
    product('ok'),
    product('sin-stock', { stock: 0 }),
    product('sin-foto', { primaryImageUrl: null }),
    product('sin-precio', { transferPrice: null }),
    product('mate', { category: 'mates' }),
    product('combo', { kind: 'combo', category: 'accesorios' }),
    product('no-destacado', { featured: false, stock: 0 }),
    product('familia', { kind: 'family', stock: 0, variants: [product('v1', { stock: 0 }), product('v2', { stock: 0 })] }),
  ];
  const plan = view.planHomeFeatured(catalog, [], [], special);
  assert.deepEqual(plan.shown.map(row => row.id), ['ok']);
  assert.deepEqual(plan.blocked.map(row => [row.id, row.reason]), [['familia', 'Sin stock'], ['sin-foto', 'Falta foto'], ['sin-precio', 'Falta precio'], ['sin-stock', 'Sin stock'], ['mate', 'No es perfume']]);
  assert.equal(plan.blocked[0].href, '/admin/productos/familias/familia');
  assert.deepEqual(plan.candidates.map(row => [row.id, row.reason]), [['no-destacado', 'Sin stock']]);
});

test('a product moves to any place and the list keeps everyone', () => {
  assert.deepEqual(view.moveTo(['a', 'b', 'c', 'd'], 'd', 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(view.moveTo(['a', 'b', 'c', 'd'], 'a', 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(view.moveTo(['a', 'b', 'c'], 'b', 99), ['a', 'c', 'b']);
  assert.deepEqual(view.moveTo(['a', 'b', 'c'], 'b', -3), ['b', 'a', 'c']);
  assert.equal(view.moveTo(['a', 'b'], 'x', 0), null);
  assert.equal(view.moveTo(['a', 'b'], 'a', 0.5), null);
});

test('a featured perfume out of stock keeps its place when another one moves', () => {
  const keep = new Set(['x', 'y']);
  assert.deepEqual(view.keepPlaces(['a', 'x', 'b', 'c'], ['b', 'a', 'c'], keep), ['b', 'a', 'x', 'c'], 'x stays right after a');
  assert.deepEqual(view.keepPlaces(['x', 'a', 'b'], ['b', 'a'], keep), ['x', 'b', 'a'], 'first stays first');
  assert.deepEqual(view.keepPlaces(['a', 'gone', 'b'], ['b', 'a'], keep), ['b', 'a'], 'products no longer featured are forgotten');
  assert.deepEqual(view.keepPlaces([], ['a', 'b'], keep), ['a', 'b']);
});

test('the window reads the order, the visits and the catalog and saves through guarded actions', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const page = read('app/admin/configuracion/destacados/page.tsx');
  for (const call of ['getCatalogPublicationsOrThrow()', 'readHomeFeaturedOrder()', 'getMostViewedProductIds()', 'planHomeFeatured(']) assert.ok(page.includes(call), call);
  const actions = read('app/admin/configuracion/destacados/actions.ts');
  for (const guard of ['requireAdminActionSession()', 'parseFeaturedOrder(', 'moveTo(', 'keepPlaces(', 'revalidateTag(FEATURED_ORDER_CACHE_TAG', 'isUuid(', '.eq("historical_identity", false)']) assert.ok(actions.includes(guard), guard);
  assert.equal((actions.match(/requireAdminActionSession\(\)/g) ?? []).length, 3, 'every action checks the session');
});
