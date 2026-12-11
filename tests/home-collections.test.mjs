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

// Floral, non-feminine perfumes only fit the «¿Cómo querés oler?» tabs, which show what these rows leave.
const tabs = Array.from({ length: 8 }, (_, i) => perfume('a-tab' + i, { olfactory_family: 'Floral' }));

test('summer takes fresh, citrus and aquatic perfumes; women takes the feminine ones', () => {
  const catalog = [...tabs,
    perfume('b-fresco', { olfactory_family: 'Fresco' }), perfume('b-citrico', { olfactory_family: 'Cítrico' }),
    perfume('c-acuatico', { olfactory_family: 'acuatico' }),
    perfume('e-ella', { gender: 'Femenino' }), perfume('f-el', { gender: 'Masculino' }),
    perfume('g-mate', { olfactory_family: 'Fresco' }, { category: 'mates' }),
  ];
  assert.deepEqual(rows(catalog), { verano: ['b-citrico', 'b-fresco', 'c-acuatico'], mujer: ['e-ella'] });
  assert.deepEqual(selection.getHomeCollections(catalog).map(c => c.title), ['PERFUMES PARA EL VERANO', 'PERFUMES PARA MUJER'], 'summer goes first');
  // The rows choose before the tabs: the fresh ones are no longer under «Frescos & Cítricos».
  assert.ok(!selection.getHomeScentGroups(catalog).some(g => g.label === 'Frescos & Cítricos'));
});

test('a perfume is shown once on the home, and only when it can be sold', () => {
  const catalog = [...tabs, ...Array.from({ length: 30 }, (_, i) => perfume('p' + String(i).padStart(2, '0'), { gender: 'Femenino', olfactory_family: 'Fresco' })),
    perfume('elegido', { gender: 'Femenino', olfactory_family: 'Fresco' }, { featured: true }),
    perfume('sin-stock', { gender: 'Femenino' }, { stock: 0 }),
    perfume('sin-foto', { olfactory_family: 'Fresco' }, { primaryImageUrl: '' }),
  ];
  const shown = [...selection.getHomeScentGroups(catalog), ...selection.getHomeCollections(catalog)].flatMap(row => row.products.map(p => p.id));
  assert.equal(new Set(shown).size, shown.length, 'no perfume repeats');
  for (const id of ['elegido', 'sin-stock', 'sin-foto']) assert.ok(!shown.includes(id), id);
});

test('a row holds one perfume per product line, and lines already on the home go last', () => {
  const lattafa = (id, name, extra) => perfume(id, { gender: 'Femenino', Marca: 'Lattafa' }, { name, ...extra });
  const catalog = [...tabs,
    lattafa('yara', 'Lattafa Yara', { featured: true }), lattafa('yara-tous', 'Lattafa Yara Tous'), lattafa('yara-candy', 'Lattafa Yara Candy'),
    lattafa('mayar', 'Lattafa Mayar'), lattafa('mayar-intense', 'Lattafa Mayar Natural Intense'), lattafa('asad', 'Lattafa Asad'),
  ];
  // «Lattafa Yara» is featured: one Yara still fits, after the lines the home does not show yet.
  assert.deepEqual(rows(catalog).mujer, ['asad', 'mayar', 'yara-candy']);
});

test('at most eight per row, and an empty row is left out', () => {
  const many = [...tabs, ...Array.from({ length: 20 }, (_, i) => perfume('p' + String(i).padStart(2, '0'), { gender: 'Femenino' }))];
  const result = rows(many);
  assert.equal(result.verano, undefined);
  assert.equal(result.mujer.length, selection.HOME_COLLECTION_LIMIT);
  assert.equal(selection.HOME_COLLECTION_LIMIT, 8);
});

test('a family publication counts when any of its SKUs matches', () => {
  const family = perfume('familia', {}, { kind: 'family', variants: [perfume('v1', { gender: 'Femenino' })] });
  assert.deepEqual(rows([...tabs, family]).mujer, ['familia']);
});
