// «Los más elegidos» from the most visited perfumes (owner decision 10/12/2026): the perfumes shoppers open most in
// the last 30 days lead the row, and the owner's saved order fills what visits do not cover yet.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';
import * as availability from '../lib/products/public-families.ts';
import * as prices from '../lib/web-transfer-pricing.ts';
import * as recommendations from '../lib/catalog/perfume-recommendation.ts';
import * as attributes from '../lib/catalog/attribute-config.ts';
import { PRODUCT_VIEWS_MIN, PRODUCT_VIEWS_WINDOW_DAYS, parseViewedProductId } from '../lib/catalog/product-views.ts';

const require = createRequire(import.meta.url);
function load(file, modules = {}) {
  const out = {};
  const js = ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', js)(id => modules[id] ?? require(id), out);
  return out;
}
const selection = load('lib/catalog/home-selection.ts', { '../products/public-families': availability, '../web-transfer-pricing': prices, './perfume-recommendation': recommendations, './attribute-config': attributes });
const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const migration = 'supabase/migrations/202612100003_product_views.sql';
const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

test('only a product id is accepted from the beacon', () => {
  assert.equal(parseViewedProductId(ID), ID);
  assert.equal(parseViewedProductId(ID.toUpperCase()), ID);
  for (const raw of ['', 'product', ID + 'x', ` ${ID}`, null, undefined, 3, 'x'.repeat(5000)]) assert.equal(parseViewedProductId(raw), null, String(raw));
  assert.equal(PRODUCT_VIEWS_WINDOW_DAYS, 30);
  assert.equal(PRODUCT_VIEWS_MIN, 3);
});

test('the most visited perfumes lead, and the saved order fills the rest', () => {
  const product = (id, extra = {}) => ({ id, name: id, slug: id, category: 'perfumes', stock: 1, price: 100, transferPrice: 75, featured: true, primaryImageUrl: '/x.webp', ...extra });
  const catalog = [
    ...['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => product(id)),
    product('visto', { featured: false }),
    product('mate', { category: 'mates' }),
    product('agotado', { featured: false, stock: 0 }),
  ];
  const viewed = ['visto', 'mate', 'agotado', 'c'];
  assert.deepEqual(selection.getHomeFeaturedProducts(catalog, ['g', 'a'], viewed).map(p => p.id), ['visto', 'c', 'g', 'a', 'b', 'd'],
    'a visited perfume shows even when not marked featured; mates and unavailable ones never do');
  assert.deepEqual(selection.getHomeFeaturedProducts(catalog, ['g', 'a']).map(p => p.id), ['g', 'a', 'b', 'c', 'd', 'e'], 'no visits yet: the saved order as before');
  assert.deepEqual(selection.homeFeaturedRanking(['c', 'g'], ['g', 'a']), ['c', 'g', 'a']);
  const shown = selection.getHomeFeaturedProducts(catalog, ['g', 'a'], viewed);
  assert.deepEqual(selection.sortFeaturedForDisplay(shown, selection.homeFeaturedRanking(viewed, ['g', 'a']), p => p.price).map(p => p.id), ['visto', 'c', 'g', 'a', 'b', 'd']);
  const rows = selection.getHomeCollections([...catalog, product('fresco', { featured: false, attributes: [] })], ['g', 'a'], viewed);
  for (const row of rows) for (const p of row.products) assert.ok(!['visto', 'c'].includes(p.id), 'a perfume is shown once on the home');
});

test('visits are a daily total per product, guarded and bounded', () => {
  const sql = read(migration).replace(/^--.*$/gm, '');
  assert.match(sql, /create table public\.product_views_daily/);
  assert.match(sql, /primary key \(day, product_id\)/);
  assert.match(sql, /alter table public\.product_views_daily enable row level security/);
  assert.match(sql, /revoke all on public\.product_views_daily from public, anon, authenticated, service_role/);
  assert.match(sql, /security definer\s+set search_path = pg_catalog, public/g);
  assert.match(sql, /from public\.products where id = p_product_id/);
  assert.match(sql, /from public\.product_families where id = p_product_id/);
  assert.match(sql, /views < 100000/);
  assert.match(sql, /delete from public\.product_views_daily where day < v_day - 60/);
  assert.match(sql, /having sum\(views\) >= p_min/);
  for (const fn of ['record_product_view\\(uuid\\)', 'most_viewed_products\\(integer, integer, integer\\)']) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn} from public, anon, authenticated`));
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn} to service_role`));
  }
  assert.doesNotMatch(sql, /grant [^;]* to (anon|authenticated)/);
});

test('the beacon counts real shoppers only, once per product per tab, and the home falls back to the saved order', () => {
  const route = read('app/api/visitas/route.ts');
  for (const guard of ['isSameOriginBeacon(request)', 'isLikelyBot(', 'await isAdminVisitor()', 'parseViewedProductId(', 'after(() => recordProductView(']) assert.ok(route.includes(guard), guard);
  assert.match(route, /content-length"\) \?\? 0\) > 36/);
  const client = read('lib/catalog/purchase-funnel-client.ts');
  assert.match(client, /export function countProductView\(productId: string\)/);
  assert.match(client, /sendBeacon\("\/api\/visitas", productId\)/);
  assert.match(read('components/analytics-view.tsx'), /if \(event === "view_item"\) countProductView\(identity\)/);
  const service = read('services/product-views.ts');
  assert.match(service, /unstable_cache\(/);
  assert.match(service, /revalidate: 3600/);
  assert.match(service, /return \[\];/, 'a read error leaves the saved order');
  const page = read('app/page.tsx');
  assert.match(page, /getMostViewedProductIds\(\)/);
  assert.match(page, /homeFeaturedRanking\(viewed, order\)/);
});
