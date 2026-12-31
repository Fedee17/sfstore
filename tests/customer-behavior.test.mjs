// Owner request 11/12/2026: Informes › Comportamiento, to adjust the page, campaigns and Instagram content from
// anonymous daily totals — week, sources and campaigns, products and categories, visit hours and devices.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { campaignTag, deviceOf, deviceSignal, parseStoreSignal, summarizeCampaigns } from '../lib/catalog/store-signals.ts';
import { withoutReviewTraffic } from '../lib/catalog/review-traffic.ts';
import { campaignHighlights, deviceGap, suggestActions, summarizeDevices, summarizeProducts, summarizeVisitHours, summarizeWeek } from '../lib/catalog/customer-behavior.ts';

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('the campaign tag becomes a short slug, and only slugs and product ids are accepted', () => {
  assert.equal(campaignTag('?utm_source=instagram&utm_campaign=Historia%209PM'), 'historia-9pm');
  assert.equal(campaignTag('?utm_campaign=Promoción%20—%20Día%20del%20Padre!!'), 'promocion-dia-del-padre');
  assert.equal(campaignTag('?utm_campaign=' + 'a'.repeat(40)), 'a'.repeat(32));
  assert.equal(campaignTag('?utm_campaign=%20%2D%2D'), null);
  assert.equal(campaignTag(''), null);
  assert.deepEqual(parseStoreSignal('campana:historia-9pm'), { kind: 'campaign', key: 'historia-9pm' });
  assert.deepEqual(parseStoreSignal('campedido:historia-9pm'), { kind: 'campaign_order', key: 'historia-9pm' });
  assert.deepEqual(parseStoreSignal(`carrito:${id(1)}`), { kind: 'cart_add', key: id(1) });
  for (const raw of ['campana:', 'campana:Historia', 'campana:a--b', 'campana:-a', `carrito:abc`, 'device_step:movil:visita', 'visit_hour:0-21'])
    assert.equal(parseStoreSignal(raw), null, raw);
});

test('the device is only «movil» or «compu», read on the server', () => {
  assert.equal(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), 'movil');
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 15; Pixel 9)'), 'movil');
  assert.equal(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'compu');
  assert.equal(deviceOf(null), 'compu');
  assert.deepEqual(deviceSignal('iPhone', 'cart'), { kind: 'device_step', key: 'movil:cart' });
});

// Owner review 17/12/2026: the week counted browser beacons as orders («0 pedidos» with real sales) and drew 30 days
// although visits were measured for a few: it counts paid orders from the first measured day.
// Owner request 23/12/2026: this page is only about the website, so sales of other channels are never read.
test('the week counts paid web orders from the first measured day and compares only fully measured weeks', () => {
  const rows = [
    { day: '2026-12-11', kind: 'source', key: 'instagram', hits: 30 }, { day: '2026-12-11', kind: 'source', key: 'directo', hits: 10 },
    { day: '2026-12-05', kind: 'source', key: 'google', hits: 10 }, { day: '2026-12-11', kind: 'source_order', key: 'instagram', hits: 9 },
    { day: '2026-12-04', kind: 'source', key: 'instagram', hits: 25 }, { day: '2026-12-11', kind: 'cart_add', key: id(1), hits: 99 },
  ];
  const sales = ['2026-12-11', '2026-12-11', '2026-12-04', '2026-11-20'];
  const week = summarizeWeek(rows, sales, '2026-12-11');
  assert.equal(week.start, '2026-12-04');
  assert.deepEqual([week.days[0].day, week.days.at(-1).day, week.days.length], ['2026-12-04', '2026-12-11', 8]);
  assert.deepEqual(week.days.at(-1), { day: '2026-12-11', visits: 40, sales: 2 });
  assert.deepEqual(week.current, { visits: 50, sales: 2 });
  assert.equal(week.previous, null, 'the week before was not measured');
  assert.equal(week.measuredDays, 8);
  assert.deepEqual(week.bestDay, { day: '2026-12-11', weekday: 4, visits: 40 });

  const recent = summarizeWeek([{ day: '2026-12-10', kind: 'source', key: 'directo', hits: 5 }], [], '2026-12-11');
  assert.deepEqual([recent.days.length, recent.measuredDays, recent.bestDay], [2, 2, null], 'no best day before a whole week');

  const older = summarizeWeek([{ day: '2026-11-01', kind: 'source', key: 'directo', hits: 5 }, { day: '2026-12-01', kind: 'source', key: 'directo', hits: 7 }], [], '2026-12-11');
  assert.equal(older.days.length, 30);
  assert.deepEqual(older.previous, { visits: 7, sales: 0 });

  const empty = summarizeWeek([], ['2026-12-10'], '2026-12-11');
  assert.deepEqual([empty.start, empty.measuredDays, empty.bestDay, empty.current.sales], [null, 0, null, 1]);
});

test('campaigns add visits and orders per tag', () => {
  const rows = [
    { day: '2026-12-10', kind: 'campaign', key: 'historia-9pm', hits: 12 }, { day: '2026-12-11', kind: 'campaign', key: 'historia-9pm', hits: 8 },
    { day: '2026-12-11', kind: 'campaign_order', key: 'historia-9pm', hits: 1 }, { day: '2026-12-11', kind: 'campaign', key: 'reel-mates', hits: 30 },
    { day: '2026-12-11', kind: 'campaign', key: 'NO VALE', hits: 99 },
  ];
  assert.deepEqual(summarizeCampaigns(rows), [
    { campaign: 'reel-mates', visits: 30, orders: 0 },
    { campaign: 'historia-9pm', visits: 20, orders: 1 },
  ]);
});

test('products show visits, carts and units sold, by category, and the stock nobody opened', async () => {
  const { COMMERCIAL_EVIDENCE } = await import('../lib/commercial-reporting/evidence.ts');
  const fixture = COMMERCIAL_EVIDENCE.excludedProductIds[0];
  const views = [
    { day: '2026-12-01', product_id: id(1), views: 30 }, { day: '2026-12-02', product_id: id(2), views: 12 },
    { day: '2026-12-02', product_id: fixture, views: 99 },
  ];
  const signals = [{ day: '2026-12-02', kind: 'cart_add', key: id(2), hits: 4 }, { day: '2026-12-02', kind: 'cart_add', key: id(3), hits: 1 }];
  const sales = [{ product_id: id(4), family_id_snapshot: id(2), quantity: 2 }, { product_id: id(3), family_id_snapshot: null, quantity: 1 }];
  const products = new Map([
    [id(1), { name: 'Termo Stanley', stock: 3, category: 'Termos' }], [id(2), { name: 'Mate imperial', stock: 4, category: 'Mates' }],
    [id(3), { name: 'Bombilla pico', stock: 9, category: 'Bombillas' }], [fixture, { name: 'PRUEBA', stock: 1, category: 'Mates' }],
  ]);
  const catalog = [{ id: id(1), name: 'Termo Stanley', stock: 3 }, { id: id(5), name: 'Yerbera', stock: 6 }, { id: id(6), name: 'Matero sin stock', stock: 0 }, { id: id(7), name: 'Azucarera', stock: 2 }];
  const result = summarizeProducts(views, signals, sales, products, catalog);
  assert.deepEqual(result.items, [
    { id: id(1), name: 'Termo Stanley', views: 30, carts: 0, sold: 0, stock: 3, zone: 'stuck' },
    { id: id(2), name: 'Mate imperial', views: 12, carts: 4, sold: 2, stock: 4, zone: 'quiet' },
    { id: id(3), name: 'Bombilla pico', views: 0, carts: 1, sold: 1, stock: 9, zone: 'few' },
  ]);
  assert.deepEqual(result.categories, [
    { name: 'Termos', views: 30, carts: 0, sold: 0 }, { name: 'Mates', views: 12, carts: 4, sold: 2 }, { name: 'Bombillas', views: 0, carts: 1, sold: 1 },
  ]);
  assert.deepEqual(result.unseen, { count: 2, items: [{ id: id(5), name: 'Yerbera', stock: 6 }, { id: id(7), name: 'Azucarera', stock: 2 }] });
});

test('product zones split by the median of visits and the overall sales per visit, from 10 visits up', () => {
  const products = new Map([1, 2, 3, 4].map(n => [id(n), { name: `P${n}`, stock: 1, category: null }]));
  const views = [[1, 100], [2, 80], [3, 10], [4, 5]].map(([n, v]) => ({ day: '2026-12-01', product_id: id(n), views: v }));
  const sales = [[1, 10], [3, 2]].map(([n, q]) => ({ product_id: id(n), family_id_snapshot: null, quantity: q }));
  const zones = Object.fromEntries(summarizeProducts(views, [], sales, products, []).items.map(item => [item.name, item.zone]));
  assert.deepEqual(zones, { P1: 'star', P2: 'stuck', P3: 'quiet', P4: 'few' });
  const low = summarizeProducts([[1, 40], [2, 30], [3, 20]].map(([n, v]) => ({ day: '2026-12-01', product_id: id(n), views: v })), [],
    [{ product_id: id(1), family_id_snapshot: null, quantity: 4 }, { product_id: id(3), family_id_snapshot: null, quantity: 1 }], products, []);
  assert.deepEqual(low.items.map(item => item.zone), ['star', 'stuck', 'low']);
});

test('campaign highlights: the one that converts best (20 visits or more) and the one that brings most', () => {
  const rows = [{ campaign: 'reel', visits: 640, orders: 9 }, { campaign: 'historia', visits: 415, orders: 11 }, { campaign: 'prueba', visits: 10, orders: 5 }];
  assert.deepEqual(campaignHighlights(rows), { best: 'historia', widest: 'reel' });
  assert.deepEqual(campaignHighlights([{ campaign: 'reel', visits: 50, orders: 0 }]), { best: null, widest: 'reel' });
  assert.deepEqual(campaignHighlights([]), { best: null, widest: null });
});

test('the device gap names the step where the phone loses most against the computer', () => {
  const device = (label, steps) => ({ device: label === 'Celular' ? 'movil' : 'compu', label, steps, conversion: null });
  const gap = deviceGap([
    device('Celular', { visita: 4120, product: 2380, cart: 290, checkout: 118, pedido: 66 }),
    device('Computadora', { visita: 1007, product: 702, cart: 95, checkout: 51, pedido: 35 }),
  ]);
  assert.equal(gap.from, 'cart');
  assert.equal(gap.to, 'checkout');
  assert.equal(Math.round(gap.phone), 41);
  assert.equal(Math.round(gap.compu), 54);
  assert.equal(deviceGap([device('Celular', { visita: 5, product: 1, cart: 0, checkout: 0, pedido: 0 }), device('Computadora', { visita: 5, product: 4, cart: 0, checkout: 0, pedido: 0 })]), null);
});

// Owner review 31/12/2026: 35 against 36 of every 100 was shown as «Ahí se pierde más».
test('a difference of a few tabs between phone and computer is not a step to fix', () => {
  const lane = (device, product) => ({ device, label: device, steps: { visita: 100, product, cart: 0, checkout: 0, pedido: 0 }, conversion: null });
  assert.equal(deviceGap([lane('movil', 35), lane('compu', 36)]), null);
  assert.equal(deviceGap([lane('movil', 35), lane('compu', 45)]).to, 'product');
});

// Owner review 31/12/2026: the reviews of the store with automated browsers were counted as visits.
test('review days keep only the visits with a named source or campaign, in every page metric', () => {
  const rows = [
    { day: '2026-12-31', kind: 'source', key: 'directo', hits: 150 }, { day: '2026-12-31', kind: 'source', key: 'instagram', hits: 20 },
    { day: '2026-12-31', kind: 'campaign', key: 'historia', hits: 3 }, { day: '2026-12-31', kind: 'visit_hour', key: '3-12', hits: 90 },
    { day: '2026-12-30', kind: 'device_step', key: 'movil:visita', hits: 9 }, { day: '2026-12-29', kind: 'source', key: 'directo', hits: 2 },
  ];
  assert.deepEqual(withoutReviewTraffic(rows).map(row => row.hits), [20, 3, 2]);
  assert.deepEqual(withoutReviewTraffic([{ day: '2026-12-31', product_id: id(1), views: 9 }, { day: '2027-01-01', product_id: id(1), views: 1 }]).map(row => row.views), [1]);
  assert.match(read('services/customer-behavior.ts'), /signals = withoutReviewTraffic\(allSignals\), views = withoutReviewTraffic\(allViews\)/);
  assert.match(read('services/purchase-funnel.ts'), /summarizeFunnel\(withoutReviewTraffic\(/);
  assert.match(read('services/search-demand.ts'), /summarizeSearchDemand\(withoutReviewTraffic\(rows\)\)/);
});

test('suggested actions follow fixed rules: restock, when to post, which page to review', () => {
  const actions = suggestActions({
    inquiries: [{ id: id(1), name: 'Asad', inquiries: 17, stock: 0 }, { id: id(2), name: 'Yara', inquiries: 9, stock: 0 }],
    items: [{ id: id(1), name: 'Asad', views: 412, carts: 38, sold: 14, stock: 0 }, { id: id(3), name: 'Mate', views: 184, carts: 7, sold: 0, stock: 12 }],
    peak: { weekday: 2, hour: 21, visits: 66 },
    best: { campaign: 'historia', visits: 415, orders: 11 },
  });
  assert.deepEqual(actions, [
    { kind: 'restock', id: id(1), name: 'Asad', inquiries: 17, views: 412 },
    { kind: 'post', weekday: 2, hour: 21, campaign: { campaign: 'historia', visits: 415, orders: 11 } },
    { kind: 'review', id: id(3), name: 'Mate', views: 184 },
  ]);
  assert.deepEqual(suggestActions({ inquiries: [{ id: id(1), name: 'A', inquiries: 3, stock: 2 }], items: [{ id: id(3), name: 'M', views: 19, carts: 0, sold: 0, stock: 1 }], peak: null, best: null }), []);
});

test('visit hours fill a weekday × hour grid and name the busiest slot', () => {
  const hours = summarizeVisitHours([
    { day: '2026-12-10', kind: 'visit_hour', key: '2-21', hits: 7 }, { day: '2026-12-03', kind: 'visit_hour', key: '2-21', hits: 3 },
    { day: '2026-12-07', kind: 'visit_hour', key: '6-10', hits: 4 }, { day: '2026-12-07', kind: 'visit_hour', key: '7-10', hits: 50 },
    { day: '2026-12-07', kind: 'visit_hour', key: '1-24', hits: 50 }, { day: '2026-12-07', kind: 'source', key: '2-21', hits: 50 },
  ]);
  assert.equal(hours.cells[2][21], 10);
  assert.equal(hours.cells[6][10], 4);
  assert.equal(hours.total, 14);
  assert.deepEqual(hours.peak, { weekday: 2, hour: 21, visits: 10 });
  assert.equal(summarizeVisitHours([]).peak, null);
  const slot = (key, hits) => ({ day: '2026-12-10', kind: 'visit_hour', key, hits });
  assert.equal(summarizeVisitHours([slot('1-15', 4)]).peak, null, 'a handful of visits is not a best hour');
  assert.equal(summarizeVisitHours([slot('1-15', 8), slot('2-15', 8)]).peak, null, 'a tie names nothing');
});

test('devices split every step and the share of visits that ended in an order', () => {
  const devices = summarizeDevices([
    { day: '2026-12-10', kind: 'device_step', key: 'movil:visita', hits: 80 }, { day: '2026-12-10', kind: 'device_step', key: 'movil:cart', hits: 8 },
    { day: '2026-12-10', kind: 'device_step', key: 'movil:pedido', hits: 2 }, { day: '2026-12-10', kind: 'device_step', key: 'compu:visita', hits: 20 },
    { day: '2026-12-10', kind: 'device_step', key: 'compu:pedido', hits: 2 }, { day: '2026-12-10', kind: 'device_step', key: 'tablet:visita', hits: 9 },
  ]);
  assert.deepEqual(devices.map(d => [d.label, d.steps.visita, d.steps.cart, d.steps.pedido, d.conversion]), [
    ['Celular', 80, 8, 2, 2.5], ['Computadora', 20, 0, 2, 10],
  ]);
});

test('the store sends cart adds and campaigns once per tab; the routes add the device', () => {
  const client = read('lib/catalog/purchase-funnel-client.ts');
  assert.match(client, /`carrito:\$\{productId\}`/);
  assert.match(client, /`campana:\$\{campaign\}`/);
  assert.match(client, /`campedido:\$\{campaign\}`/);
  assert.doesNotMatch(client, /localStorage|document\.cookie|userAgent/);
  assert.match(read('components/analytics-consent.tsx'), /!line\.comboConnector\) countCartAdd\(line\.familyId \?\? line\.productId\)/);
  assert.match(read('app/api/senal/route.ts'), /deviceSignal\(userAgent, step\)/);
  assert.match(read('app/api/embudo/route.ts'), /deviceSignal\(userAgent, step\)/);
});

test('the page has the five blocks and moved the funnel and searches out of the monthly report', () => {
  const page = read('app/admin/analytics/comportamiento/page.tsx');
  assert.match(page, /requireAdminSession\(\)/);
  for (const block of ['<BehaviorWeek', '<BehaviorSources', '<BehaviorProducts', '<BehaviorHours', '<BehaviorFriction', '<BehaviorInquiries', '<SearchDemand'])
    assert.match(page, new RegExp(block), block);
  assert.doesNotMatch(page, /PurchaseFunnel/, 'the phone and computer lanes replace the general funnel');
  const view = read('components/admin/customer-behavior.tsx');
  for (const title of ['Cómo va la semana', 'Qué hacer esta semana', 'Qué trae clientes', 'Qué miran y qué compran', 'Cuándo entran', 'Celular y computadora', 'Consultas sin stock', 'Ver como tabla', 'Ahí se pierde más'])
    assert.ok(view.includes(title), title);
  const monthly = read('app/admin/analytics/page.tsx');
  assert.doesNotMatch(monthly, /PurchaseFunnel|SearchDemand|StoreSignals/);
  assert.match(read('services/customer-behavior.ts'), /await requireAdminSession\(\)/);
  const service = read('services/customer-behavior.ts');
  assert.match(service, /summarizeWeek\(signals, real\.map\(order => commercialDate\(order\.created_at\)\), today\)/, 'the week counts paid orders, not beacons');
  assert.match(service, /\.eq\("channel", "web"\)\.eq\("payment_status", "paid"\)/, 'only web orders: other channels are not page metrics');
  assert.doesNotMatch(view, /todos los canales|De esas, por la web/);
  assert.match(view, /placed >= MAP_MIN_PRODUCTS && split\.rate > 0/, 'no zones before a web sale');
  assert.match(service, /const hours = enough \? visitHours : \{ \.\.\.visitHours, peak: null \}/, 'no best hour before two measured weeks');
  assert.match(view, /title=\{showMap \? "Cada punto es un producto" : "Productos más mirados"\}/, 'no map, no «Ver como tabla»: the list is shown as is');
  assert.doesNotMatch(view, /hace 30 días|puntos: días con pedidos|al carrito \/ |utm_source=|Enlaces con \?utm/);
});

test('the migration widens the kinds, validates every key and writes the visit hour itself', () => {
  const sql = read('supabase/migrations/202612110005_customer_behavior.sql').replace(/^--.*$/gm, '');
  assert.match(sql, /check \(kind in \('inquiry', 'source', 'source_order', 'campaign', 'campaign_order', 'cart_add', 'device_step', 'visit_hour'\)\)/);
  assert.match(sql, /p_kind in \('inquiry', 'cart_add'\)/);
  assert.match(sql, /\^\(movil\|compu\):\(visita\|product\|cart\|checkout\|pedido\)\$/);
  assert.match(sql, /'visit_hour', \(extract\(isodow from v_now\)::int - 1\)/);
  assert.match(sql, /hits < 100000/);
  assert.match(sql, /delete from public\.store_signals_daily where day < v_day - 180/);
  assert.match(sql, /revoke all on function public\.record_store_signal\(text, text\) from public, anon, authenticated/);
  assert.match(sql, /grant execute on function public\.record_store_signal\(text, text\) to service_role/);
  assert.doesNotMatch(sql, /\b(ip|user_agent|visitor|session_id|email|referrer)\b/);
});
