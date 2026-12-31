// Owner request 10/12: «¿Cómo querés oler?» under «Los más elegidos» and «Armá tu set» under Ritual Matero.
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
const item = (id, attrs = {}, extra = {}) => ({ id, name: id, slug: id, category: 'perfumes', kind: 'simple', stock: 1, price: 100, transferPrice: 75, featured: false, primaryImageUrl: '/x.webp',
  attributes: Object.entries(attrs).map(([name, value]) => ({ name, value })), ...extra });
const groups = catalog => Object.fromEntries(selection.getHomeScentGroups(catalog).map(g => [g.label, g.products.map(p => p.id)]));

test('scent tabs group perfumes by olfactory family; floral only under Todos; nothing repeats', () => {
  // Owner request 10/12: «Todos» takes up to eight perfumes, so the family tabs show the ones it left; fresh, citrus and
  // aquatic perfumes go to «Perfumes para el verano» first (home-collections.test.mjs), aromatic ones stay here.
  const fillers = Array.from({ length: 8 }, (_, i) => item('a' + i, { olfactory_family: 'Floral' }));
  const catalog = [...fillers,
    item('b-fresco', { olfactory_family: 'Aromático' }), item('c-gourmand', { olfactory_family: 'Gourmand' }),
    item('b-fresco-2', { olfactory_family: 'Aromático' }), item('c-gourmand-2', { olfactory_family: 'Gourmand' }),
    item('d-cuero', { olfactory_family: 'Cuero' }),
    item('z-elegido', { olfactory_family: 'Cítrico' }, { featured: true }),
    item('sin-stock', { olfactory_family: 'Fresco' }, { stock: 0 }),
    item('mate', { olfactory_family: 'Fresco' }, { category: 'mates' }),
  ];
  assert.deepEqual(groups(catalog), {
    'Todos': fillers.map(p => p.id),
    'Frescos & Cítricos': ['b-fresco', 'b-fresco-2'],
    'Dulces & Nocturnos': ['c-gourmand', 'c-gourmand-2'],
    // «Amaderados» has a single perfume left: no tab (mobile review 31/12).
  });
});

test('empty scent tabs are dropped and each tab holds at most eight perfumes', () => {
  assert.deepEqual(selection.getHomeScentGroups([]), []);
  const many = Array.from({ length: 20 }, (_, i) => item(`p${i}`, { olfactory_family: 'Aromático' }));
  assert.deepEqual(selection.getHomeScentGroups(many).map(g => [g.label, g.products.length]), [['Todos', 8], ['Frescos & Cítricos', 8]]);
});

test('set options are single mates, bombillas and termos that can go to the cart', () => {
  const mate = (id, slug, extra = {}) => item(id, {}, { category: 'mates', categorySlug: slug, ...extra });
  const options = selection.getHomeSetOptions([
    mate('camionero', 'mates'), mate('familia', 'mates', { kind: 'family' }), mate('agotado', 'mates', { stock: 0 }),
    mate('pico', 'bombillas'), mate('termo', 'termos'), mate('vaso', 'vasos-termicos'), item('perfume'),
  ]);
  assert.deepEqual({ mates: options.mates.map(p => p.id), bombillas: options.bombillas.map(p => p.id), termos: options.termos.map(p => p.id) },
    { mates: ['camionero'], bombillas: ['pico'], termos: ['termo'] });
  // Owner report 10/12: a short choice — three mates, two bombillas and two termos (each column then three rows with «Sin …»).
  const lots = slug => Array.from({ length: 6 }, (_, i) => mate(`${slug}${i}`, slug));
  const short = selection.getHomeSetOptions([...lots('mates'), ...lots('bombillas'), ...lots('termos')]);
  assert.deepEqual([short.mates.length, short.bombillas.length, short.termos.length], [3, 2, 2]);
});

test('gift «desde» prices are the lowest cash price of perfumes, mates and bombillas/accessories that can be bought', () => {
  const mate = (id, slug, extra = {}) => item(id, {}, { category: 'mates', categorySlug: slug, ...extra });
  const from = selection.getHomeGiftFromPrices([
    item('caro', {}, { price: 200, transferPrice: 150 }), item('barato', {}, { price: 90, transferPrice: 60 }),
    item('agotado', {}, { price: 10, transferPrice: 5, stock: 0 }),
    mate('camionero', 'mates', { price: 40, transferPrice: 30 }), mate('termo', 'termos', { price: 20, transferPrice: 10 }),
    mate('pico', 'bombillas', { price: 12, transferPrice: 9 }), mate('yerbera', 'accesorios-materos', { price: 11, transferPrice: 8 }),
  ]);
  assert.deepEqual(from, { perfumes: 60, mates: 30, detalles: 8 });
  assert.deepEqual(selection.getHomeGiftFromPrices([]), { perfumes: null, mates: null, detalles: null });
});
