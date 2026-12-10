import * as whatsAppWorkflow from '../lib/orders/workflow.ts';
// Manual order of the home featured products (owner decision 28/11/2026).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';
import * as availability from '../lib/products/public-families.ts';
import * as prices from '../lib/web-transfer-pricing.ts';
import * as recommendations from '../lib/catalog/perfume-recommendation.ts';
import * as attributes from '../lib/catalog/attribute-config.ts';

const require = createRequire(import.meta.url);
// The checkout contract uses TypeScript syntax that Node cannot strip, so these modules are transpiled.
function load(file, modules = {}) {
  const out = {};
  const js = ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', js)(id => modules[id] ?? require(id), out);
  return out;
}
const loadSelection = () => load('lib/catalog/home-selection.ts', { '../products/public-families': availability, '../web-transfer-pricing': prices, './perfume-recommendation': recommendations, './attribute-config': attributes });
const { moveInOrder, parseFeaturedOrder } = load('lib/catalog/home-featured-order.ts', { '../checkout/contract.ts': load('lib/checkout/contract.ts',{'../orders/workflow.ts':whatsAppWorkflow}) });

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const migration = 'supabase/migrations/202611290010_home_featured_order.sql';
const A = '0f8fad5b-d9cb-469f-a165-70867728950e', B = '7c9e6679-7425-40de-944b-e07fc1f90ae7', C = '16fd2706-8baf-433b-82eb-8c7fada847da';

test('moving a product swaps it with its neighbour and never leaves the list', () => {
  assert.deepEqual(moveInOrder([A, B, C], B, 'up'), [B, A, C]);
  assert.deepEqual(moveInOrder([A, B, C], B, 'down'), [A, C, B]);
  assert.deepEqual(moveInOrder([A, B, C], A, 'up'), [A, B, C]);
  assert.deepEqual(moveInOrder([A, B, C], C, 'down'), [A, B, C]);
  assert.equal(moveInOrder([A, B], C, 'up'), null);
});

test('only a list of unique product ids is accepted', () => {
  assert.deepEqual(parseFeaturedOrder([A, B]), [A, B]);
  assert.deepEqual(parseFeaturedOrder([]), []);
  assert.equal(parseFeaturedOrder([A, A]), null);
  assert.equal(parseFeaturedOrder([A, 'x']), null);
  assert.equal(parseFeaturedOrder(Array.from({ length: 201 }, () => A)), null);
});

test('the home ranks by the saved order and shows the rest after', () => {
  const selection = loadSelection();
  const product = (id, extra = {}) => ({ id, name: id, slug: id, category: 'perfumes', stock: 1, price: 100, transferPrice: 75, featured: true, primaryImageUrl: '/x.webp', ...extra });
  const catalog = ['a', 'b', 'c', 'd'].map(id => product(id, { price: { a: 100, b: 400, c: 300, d: 200 }[id] }));
  assert.deepEqual(selection.getHomeFeaturedProducts(catalog, ['c', 'a']).map(p => p.id), ['c', 'a', 'b', 'd']);
  const special = p => p.price;
  assert.deepEqual(selection.sortFeaturedForDisplay(selection.getHomeFeaturedProducts(catalog), [], special).map(p => p.id), ['b', 'c', 'd', 'a'], 'without an order, most expensive first as before');
  assert.deepEqual(selection.sortFeaturedForDisplay(selection.getHomeFeaturedProducts(catalog, ['c', 'a']), ['c', 'a'], special).map(p => p.id), ['c', 'a', 'b', 'd']);
  const many = Array.from({ length: 8 }, (_, i) => product('p' + i));
  assert.deepEqual(selection.getHomeFeaturedProducts(many, ['p7']).map(p => p.id), ['p7', 'p0', 'p1', 'p2', 'p3', 'p4']);
  assert.equal(selection.getAllHomeFeaturedProducts(many, ['p7']).length, 8);
});

test('the order is a single guarded row, read through a tagged cache with a safe fallback', () => {
  const sql = read(migration).replace(/^--.*$/gm, '');
  assert.match(sql, /create table public\.home_featured_order/);
  assert.match(sql, /product_ids uuid\[\] not null/);
  assert.match(sql, /check \(singleton\)/);
  assert.match(sql, /alter table public\.home_featured_order enable row level security/);
  assert.match(sql, /revoke all on public\.home_featured_order from public, anon, authenticated/);
  assert.match(read('reports/home-featured-order-rollback.sql'), /drop table if exists public\.home_featured_order/);
  const bytes = readFileSync(resolve(root, migration));
  const entry = JSON.parse(read('staging/migration-manifest.json')).applicationOrder.find(e => e.source === migration);
  assert.ok(entry); assert.equal(bytes.includes(13), false);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sourceSha256);
  const service = read('services/home-featured-order.ts');
  assert.match(service, /unstable_cache\(/);
  assert.match(service, /FEATURED_ORDER_CACHE_TAG/);
  assert.match(service, /catch \{[\s\S]*return \[\]/);
  const page = read('app/page.tsx');
  assert.match(page, /getHomeFeaturedOrder\(\)/);
  assert.match(page, /sortFeaturedForDisplay\(/);
  const actions = read('app/admin/configuracion/destacados/actions.ts');
  for (const guard of ['requireAdminActionSession()', 'parseFeaturedOrder(', 'moveInOrder(', 'revalidateTag(FEATURED_ORDER_CACHE_TAG']) assert.ok(actions.includes(guard), guard);
  assert.match(read('components/admin/admin-nav.tsx'), /\["\/admin\/configuracion\/destacados","Destacados de portada"\]/);
});
