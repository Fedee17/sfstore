// «Recomendados» (owner decision 31/12/2026): most sold, then most visited, featured and name; sold out always last.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';
import * as popularity from '../lib/catalog/popularity.ts';
import * as periods from '../lib/commercial-reporting/periods.ts';
import * as productViews from '../lib/catalog/product-views.ts';
import { readAll } from '../lib/supabase/read-all.ts';
import { availableFirst, orderCatalog } from '../lib/catalog/availability-order.ts';
import { COMMERCIAL_EVIDENCE } from '../lib/commercial-reporting/evidence.ts';

const item = (id, extra = {}) => ({ id, name: id, slug: id, stock: 1, featured: false, category: 'perfumes', price: 100, transferPrice: 75, shortDescription: '', imagePlaceholder: '', ...extra });
const line = (product_id, presentation = null) => ({ product_id, presentation, products: null });
const order = (id, lines, extra = {}) => ({ id, status: 'completed', payment_status: 'paid', historical_occurred_on: null, order_items: lines, ...extra });
const ids = products => products.map(product => product.id);
const since = '2025-12-31';

test('sales lead, then visits, featured and name; what is sold out stays last', () => {
  const totals = { sold: { dos: 2, uno: 1, agotado: 9 }, views: { visto: 40, dos: 3, uno: 3, pocas: 2 } };
  const products = [item('agotado', { stock: 0 }), item('pocas'), item('alfa'), item('destacado', { featured: true }), item('visto'), item('uno'), item('dos')];
  assert.deepEqual(ids(availableFirst(products, totals)), ['dos', 'uno', 'visto', 'destacado', 'alfa', 'pocas', 'agotado']);
  assert.deepEqual(ids(orderCatalog(products, null, totals)), ids(availableFirst(products, totals)));
  assert.deepEqual(ids(orderCatalog([item('a'), item('uno'), item('caro', { price: 200, transferPrice: 150 })], 'menor-precio', totals)), ['uno', 'a', 'caro'], 'equal prices keep the recommended order');
  assert.deepEqual(ids(availableFirst(products)), ['destacado', 'alfa', 'dos', 'pocas', 'uno', 'visto', 'agotado'], 'without totals, as before');
});

test('only real paid sales of the last year count, once per purchase', () => {
  const totals = popularity.summarizePopularity([
    order('1', [line('a'), line('a')]),
    order('2', [line('a')], { payment_status: 'approved', status: 'pending' }),
    order('3', [line('b')], { payment_status: 'pending', status: 'pending' }),
    order('4', [line('b')], { payment_status: 'refunded' }),
    order('5', [line('b')], { status: 'cancelled' }),
    order('6', [line('b')], { historical_occurred_on: '2025-12-30' }),
    order('7', [line('c')], { historical_occurred_on: since }),
    order(COMMERCIAL_EVIDENCE.excludedOrderIds[0], [line('b')]),
    order('8', [line('cabezal', 'combo'), line('cable', 'combo'), line(null)]),
    order('9', null),
  ], [], since);
  assert.deepEqual(totals.sold, { a: 2, c: 1, combo: 1 });
});

test('visits leave the review days out, and a family or a combo uses its own ids', () => {
  const { views } = popularity.summarizePopularity([], [
    { day: '2026-12-29', product_id: 'a', views: 2 }, { day: '2026-12-28', product_id: 'a', views: 3 }, { day: '2026-12-31', product_id: 'a', views: 90 },
  ], since);
  assert.deepEqual(views, { a: 5 });
  const totals = { sold: { negro: 1, gris: 2, familia: 1, combo: 4 }, views: { familia: 2, gris: 1 } };
  assert.deepEqual(popularity.publicationPopularity(item('familia', { variants: [item('negro'), item('gris')] }), totals), { sold: 4, views: 3 });
  assert.deepEqual(popularity.publicationPopularity(item('x', { combo: { presentationId: 'combo' } }), totals), { sold: 4, views: 0 });
});

test('the service reads totals only, and a failed read keeps the previous order', async () => {
  const calls = [];
  const load = failing => {
    const out = {};
    const query = table => {
      const chain = { select: columns => (calls.push([table, columns]), chain), gte: () => chain, order: () => chain,
        range: async () => failing ? { data: null, error: { code: 'X' } } : { data: table === 'orders' ? [order('1', [line('a')])] : [{ day: '2026-12-01', product_id: 'a', views: 4 }], error: null } };
      return chain;
    };
    const modules = { 'server-only': {}, 'next/cache': { unstable_cache: read => read }, '@/lib/catalog/popularity': popularity, '@/lib/catalog/product-views': productViews,
      '@/lib/commercial-reporting/periods': periods, '@/lib/supabase/read-all': { readAll }, '@/lib/supabase/server': { getSupabaseAdminClient: () => ({ from: query }) } };
    const js = ts.transpileModule(readFileSync(new URL('../services/product-popularity.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function('require', 'exports', js)(id => modules[id] ?? createRequire(import.meta.url)(id), out);
    return out.getCatalogPopularity();
  };
  assert.deepEqual(await load(false), { sold: { a: 1 }, views: { a: 4 } });
  for (const [, columns] of calls) assert.doesNotMatch(columns, /customer|total|amount|phone|email|price(?!_snapshot)/);
  const warn = console.warn; console.warn = () => {};
  try { assert.deepEqual(await load(true), popularity.NO_POPULARITY); } finally { console.warn = warn; }
});
