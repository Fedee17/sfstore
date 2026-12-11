// Owner request 11/12/2026: more anonymous store data in Analítica — where visits come from, out-of-stock inquiries,
// most viewed products against sales, every search and the shipping quote inside the checkout.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { STORE_SOURCES, classifySource, parseStoreSignal, summarizeInquiries, summarizeSources, summarizeViews } from '../lib/catalog/store-signals.ts';
import { searchDemandOutcome, summarizeSearchDemand } from '../lib/catalog/search-demand.ts';
import { FUNNEL_STEPS, summarizeFunnel } from '../lib/catalog/purchase-funnel.ts';

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('the arrival source comes from the campaign tag or the referring site, never from the store itself', () => {
  const host = 'sfstore-ten.vercel.app';
  assert.equal(classifySource('', '?utm_source=IG', host), 'instagram');
  assert.equal(classifySource('https://l.instagram.com/', '', host), 'instagram');
  assert.equal(classifySource('https://www.google.com.ar/', '', host), 'google');
  assert.equal(classifySource('https://lm.facebook.com/l.php', '', host), 'facebook');
  assert.equal(classifySource('https://web.whatsapp.com/', '', host), 'whatsapp');
  assert.equal(classifySource('https://www.tiktok.com/', '', host), 'tiktok');
  assert.equal(classifySource('https://mercadolibre.com.ar/', '', host), 'otros');
  assert.equal(classifySource('', '?utm_source=newsletter', host), 'otros');
  assert.equal(classifySource('', '', host), 'directo');
  assert.equal(classifySource('not a url', '', host), 'directo');
  assert.equal(classifySource('https://sfstore-ten.vercel.app/carrito', '', host), null);
  assert.deepEqual(STORE_SOURCES, ['instagram', 'facebook', 'google', 'whatsapp', 'tiktok', 'otros', 'directo']);
});

test('a signal is only a known kind with a product id or a known source', () => {
  assert.deepEqual(parseStoreSignal(`consulta:${id(1)}`), { kind: 'inquiry', key: id(1) });
  assert.deepEqual(parseStoreSignal('origen:google'), { kind: 'source', key: 'google' });
  assert.deepEqual(parseStoreSignal('pedido:directo'), { kind: 'source_order', key: 'directo' });
  for (const raw of ['', 'origen:', 'origen:yahoo', 'consulta:abc', `CONSULTA:${id(1)}`, `consulta:${id(1)} `, 'otro:google', null, 3, 'x'.repeat(5000)])
    assert.equal(parseStoreSignal(raw), null, String(raw));
});

test('sources add visits and orders over the window, most visits first', () => {
  const rows = [
    { day: '2026-12-01', kind: 'source', key: 'instagram', hits: 10 }, { day: '2026-12-02', kind: 'source', key: 'instagram', hits: 5 },
    { day: '2026-12-02', kind: 'source', key: 'directo', hits: 20 }, { day: '2026-12-02', kind: 'source_order', key: 'instagram', hits: 3 },
    { day: '2026-12-02', kind: 'inquiry', key: id(1), hits: 9 }, { day: '2026-12-02', kind: 'source', key: 'yahoo', hits: 99 },
  ];
  assert.deepEqual(summarizeSources(rows), [
    { source: 'directo', label: 'Directo o sin dato', visits: 20, orders: 0 },
    { source: 'instagram', label: 'Instagram', visits: 15, orders: 3 },
  ]);
});

test('inquiries name the product and its current stock, test products left out', async () => {
  const { COMMERCIAL_EVIDENCE } = await import('../lib/commercial-reporting/evidence.ts');
  const fixture = COMMERCIAL_EVIDENCE.excludedProductIds[0];
  const rows = [
    { day: '2026-12-01', kind: 'inquiry', key: id(1), hits: 2 }, { day: '2026-12-02', kind: 'inquiry', key: id(1), hits: 3 },
    { day: '2026-12-02', kind: 'inquiry', key: id(2), hits: 7 }, { day: '2026-12-02', kind: 'inquiry', key: fixture, hits: 50 },
    { day: '2026-12-02', kind: 'inquiry', key: id(9), hits: 4 },
  ];
  const names = new Map([[id(1), { name: 'Lattafa Asad Bourbon', stock: 0 }], [id(2), { name: 'Afnan 9 PM Elixir', stock: 2 }], [fixture, { name: 'PRUEBA', stock: 1 }]]);
  assert.deepEqual(summarizeInquiries(rows, names), [
    { id: id(2), name: 'Afnan 9 PM Elixir', inquiries: 7, stock: 2 },
    { id: id(1), name: 'Lattafa Asad Bourbon', inquiries: 5, stock: 0 },
  ]);
});

test('most viewed products show the units sold, by product or by family', () => {
  const views = [
    { day: '2026-12-01', product_id: id(1), views: 30 }, { day: '2026-12-02', product_id: id(2), views: 12 },
    { day: '2026-12-02', product_id: id(3), views: 8 },
  ];
  const sales = [
    { product_id: id(4), family_id_snapshot: id(2), quantity: 2 }, { product_id: id(3), family_id_snapshot: null, quantity: 1 },
  ];
  const names = new Map([[id(1), { name: 'Termo Stanley', stock: 3 }], [id(2), { name: 'Mate imperial', stock: 4 }], [id(3), { name: 'Bombilla pico', stock: 9 }]]);
  assert.deepEqual(summarizeViews(views, sales, names), [
    { id: id(1), name: 'Termo Stanley', views: 30, sold: 0 },
    { id: id(2), name: 'Mate imperial', views: 12, sold: 2 },
    { id: id(3), name: 'Bombilla pico', views: 8, sold: 1 },
  ]);
});

test('every store search is kept, and the most searched terms add all outcomes', () => {
  assert.equal(searchDemandOutcome(3, false), 'found');
  assert.equal(searchDemandOutcome(0, false), 'none');
  const s = summarizeSearchDemand([
    { day: '2026-12-01', term: 'stanley', outcome: 'found', searches: 6 }, { day: '2026-12-01', term: 'yara', outcome: 'none', searches: 2 },
    { day: '2026-12-02', term: 'yara', outcome: 'approximate', searches: 5 },
  ]);
  assert.deepEqual(s.top.map(r => [r.term, r.searches]), [['yara', 7], ['stanley', 6]]);
  assert.deepEqual(s.none.map(r => r.term), ['yara']);
  assert.equal(s.total, 13);
});

test('the checkout counts the shipping quote and shows it inside «Empezaron la compra»', () => {
  assert.ok(FUNNEL_STEPS.includes('quote'));
  const summary = summarizeFunnel([{ day: '2026-12-02', step: 'checkout', sessions: 6 }, { day: '2026-12-02', step: 'quote', sessions: 4 }], []);
  const checkout = summary.steps.find(s => s.key === 'checkout');
  assert.equal(checkout.detail, '4 cotizaron el envío');
  assert.equal(summary.steps.length, 5);
  assert.match(read('app/checkout/page.tsx'), /countFunnelStep\("quote"\)/);
});

test('the store sends the signals once per tab, through a guarded endpoint, without personal data', () => {
  const client = read('lib/catalog/purchase-funnel-client.ts');
  assert.match(client, /sendBeacon\("\/api\/senal"/);
  assert.doesNotMatch(client, /localStorage|document\.cookie|userAgent/);
  const route = read('app/api/senal/route.ts');
  for (const pattern of [/isSameOriginBeacon\(request\)/, /isLikelyBot\(/, /isAdminVisitor\(\)/, /parseStoreSignal\(/, /status: 204/]) assert.match(route, pattern);
  assert.match(read('components/analytics-consent.tsx'), /countArrival\(\)/);
  assert.match(read('components/analytics-consent.tsx'), /link\.dataset\.inquiry/);
  for (const file of ['components/product-grid.tsx', 'app/producto/[slug]/product-actions.tsx', 'components/product-family-detail.tsx'])
    assert.match(read(file), /inquiry=/, file);
  const page = read('app/checkout/page.tsx');
  assert.equal(page.match(/countOrderPlaced\("whatsapp"\)/g)?.length, 2);
  assert.match(page, /countOrderPlaced\("web"\)/);
});

test('the migration keeps only daily totals, capped, written only by the server', () => {
  const sql = read('supabase/migrations/202612110004_store_signals.sql').replace(/^--.*$/gm, '');
  assert.match(sql, /create table public\.store_signals_daily/);
  assert.match(sql, /kind text not null check \(kind in \('inquiry', 'source', 'source_order'\)\)/);
  assert.match(sql, /hits < 100000/);
  assert.match(sql, /revoke all on public\.store_signals_daily from public, anon, authenticated, service_role/);
  assert.match(sql, /grant execute on function public\.record_store_signal\(text, text\) to service_role/);
  assert.match(sql, /delete from public\.store_signals_daily where day < v_day - 180/);
  assert.match(sql, /check \(step in \('product', 'cart', 'checkout', 'whatsapp', 'quote'\)\)/);
  assert.match(sql, /check \(outcome in \('none', 'approximate', 'found'\)\)/);
  assert.doesNotMatch(sql, /\b(ip|user_agent|visitor|session_id|email|referrer)\b/);
});
