// Purchase funnel from the store's own data: sessions per step per day, no visitor data, no cookies.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { FUNNEL_STEPS, FUNNEL_WINDOW_DAYS, isSameOriginBeacon, parseFunnelStep, summarizeFunnel } from '../lib/catalog/purchase-funnel.ts';

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const migration = 'supabase/migrations/202611290008_purchase_funnel.sql';

test('only the browsing steps and the WhatsApp opening can be recorded', () => {
  assert.deepEqual(FUNNEL_STEPS, ['product', 'cart', 'checkout', 'whatsapp', 'quote']);
  for (const step of FUNNEL_STEPS) assert.equal(parseFunnelStep(step), step);
  for (const raw of ['', 'order', 'PRODUCT', ' product', 'product\n', null, undefined, 3, 'x'.repeat(5000)]) assert.equal(parseFunnelStep(raw), null, String(raw));
});

test('beacons are accepted only from the store itself', () => {
  const req = (headers, url = 'https://sfstore-ten.vercel.app/api/embudo') => new Request(url, { method: 'POST', headers });
  assert.equal(isSameOriginBeacon(req({ origin: 'https://sfstore-ten.vercel.app' })), true);
  assert.equal(isSameOriginBeacon(req({ 'sec-fetch-site': 'same-origin' })), true);
  assert.equal(isSameOriginBeacon(req({ origin: 'https://evil.example' })), false);
  assert.equal(isSameOriginBeacon(req({ 'sec-fetch-site': 'cross-site' })), false);
  assert.equal(isSameOriginBeacon(req({ origin: 'https://evil.example', 'sec-fetch-site': 'same-origin' })), false);
  assert.equal(isSameOriginBeacon(req({})), false);
});

test('the summary keeps web orders independent of anonymous browsing counts', () => {
  const rows = [
    { day: '2026-11-20', step: 'product', sessions: 80 }, { day: '2026-11-21', step: 'product', sessions: 20 },
    { day: '2026-11-20', step: 'cart', sessions: 25 }, { day: '2026-11-21', step: 'checkout', sessions: 10 },
  ];
  const orders = [{ id: 'a', payment_status: 'paid' }, { id: 'b', payment_status: 'pending' }, { id: 'c', payment_status: 'paid' }, { id: 'd', payment_status: 'cancelled' }];
  const summary = summarizeFunnel(rows, orders);
  assert.deepEqual(summary.steps.map(s => [s.key, s.count, s.fromPrevious]), [
    ['product', 100, null], ['cart', 25, 25], ['checkout', 10, 40], ['order', 4, null], ['paid', 2, 50],
  ]);
  assert.equal(summary.whatsappOpens, 0);
  assert.equal(summary.days, 2);
});

test('an empty window never divides by zero', () => {
  const summary = summarizeFunnel([], []);
  assert.ok(summary.steps.every(s => s.count === 0 && (s.fromPrevious === null)));
  assert.equal(summary.whatsappOpens, 0);
  assert.ok(FUNNEL_WINDOW_DAYS >= 7);
});

test('the store counts each step once per tab, through the guarded endpoint, never with personal data', () => {
  const client = read('lib/catalog/purchase-funnel-client.ts');
  assert.match(client, /sessionStorage/);
  assert.match(client, /sendBeacon\("\/api\/embudo"/);
  assert.doesNotMatch(client, /localStorage|document\.cookie|userAgent/);
  const route = read('app/api/embudo/route.ts');
  assert.match(route, /isSameOriginBeacon\(request\)/);
  assert.match(route, /isLikelyBot\(/);
  assert.match(route, /parseFunnelStep\(/);
  assert.match(route, /status: 204/);
  assert.doesNotMatch(route, /export async function GET/);
  for (const [file, pattern] of [['components/analytics-view.tsx', /countFunnelStep\(/], ['components/analytics-consent.tsx', /countFunnelStep\("cart"\)/]]) assert.match(read(file), pattern, file);
});

test('the table keeps only daily totals, is capped and only the server can write it', () => {
  const sql = read(migration);
  const code = sql.replace(/^--.*$/gm, '');
  assert.match(code, /create table public\.purchase_funnel_daily/);
  assert.match(code, /step text not null check \(step in \('product', 'cart', 'checkout'\)\)/);
  assert.match(code, /sessions < 100000/);
  assert.match(code, /revoke all on public\.purchase_funnel_daily from public, anon, authenticated, service_role/);
  assert.match(code, /grant execute on function public\.record_purchase_funnel_step\(text\) to service_role/);
  assert.match(code, /delete from public\.purchase_funnel_daily where day < v_day - 180/);
  assert.doesNotMatch(code, /\b(ip|user_agent|visitor|session_id|email)\b/);
  assert.match(read('reports/purchase-funnel-rollback.sql'), /drop table if exists public\.purchase_funnel_daily/);
  const bytes = readFileSync(resolve(root, migration));
  const entry = JSON.parse(read('staging/migration-manifest.json')).applicationOrder.find(e => e.source === migration);
  assert.ok(entry); assert.equal(bytes.includes(13), false);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sourceSha256);
});

// Owner request 08/12: test orders (the $100 Mercado Pago checks, the ZZZ fixtures) are noise, not demand. The funnel
// skips them with the same reviewed registry the reports use.
test('known test orders never count as orders or payments', async () => {
  const { COMMERCIAL_EVIDENCE } = await import('../lib/commercial-reporting/evidence.ts');
  const real = { id: 'real-pending', payment_status: 'pending', order_items: [{ product_id: 'real-product', products: { category_id: 'real-category' } }] };
  const orders = [
    real,
    { id: 'real-paid', payment_status: 'paid', order_items: [] },
    { id: '61d90046-7737-4e84-8441-78bf19ca594e', payment_status: 'pending', order_items: [] },
    { id: COMMERCIAL_EVIDENCE.excludedOrderIds[0], payment_status: 'paid', order_items: [] },
    { id: 'other', payment_status: 'paid', order_items: [{ product_id: COMMERCIAL_EVIDENCE.excludedProductIds[0], products: null }] },
    { id: 'another', payment_status: 'paid', order_items: [{ product_id: 'p', products: { category_id: COMMERCIAL_EVIDENCE.excludedCategoryIds[0] } }] },
  ];
  const counts = summarizeFunnel([], orders).steps.map(s => [s.key, s.count]);
  assert.deepEqual(counts.slice(3), [['order', 2], ['paid', 1]]);
  assert.equal(summarizeFunnel([], orders).steps[3].detail, null);
  for (const id of ['f78dd2db-94eb-446e-b997-3c3fca025bdb', '3ab8672e-68dd-40d1-99ab-4ddb9e300c88', '61d90046-7737-4e84-8441-78bf19ca594e', '32fe1716-ca06-41c4-8892-99ac1776522d', 'c7b40ba8-a12b-4454-81b7-e472021387b7', 'bc09989c-532b-45c2-b2cb-a1e6ac9f65ca', 'c87ad085-0fff-47e5-a877-ba105792e339'])
    assert.ok(COMMERCIAL_EVIDENCE.excludedOrderIds.includes(id), id);
  const service = read('services/purchase-funnel.ts');
  assert.ok(service.includes('.select("id,payment_status,order_items(product_id,products(category_id))")'));
});

// Owner request 08/12: automated browsers (tests, previews) and the owner's own admin session do not count.
test('automated browsers and admin sessions never add funnel steps', () => {
  const client = read('lib/catalog/purchase-funnel-client.ts');
  assert.ok(client.includes('if (navigator.webdriver) return;'));
  const route = read('app/api/embudo/route.ts');
  assert.ok(route.includes('|| await isAdminVisitor()) return noContent();'));
  const session = read('lib/admin-session.ts');
  assert.ok(session.includes('export async function isAdminVisitor()'));
});

test('opening WhatsApp and closing it records an opening, not an order or payment', () => {
  const summary = summarizeFunnel([{ day: '2026-12-11', step: 'whatsapp', sessions: 1 }], []);
  assert.equal(summary.whatsappOpens, 1);
  assert.deepEqual(summary.steps.slice(3).map(s => [s.key, s.count]), [['order', 0], ['paid', 0]]);
});

test('an unpaid web order counts once as a created order and not as a payment', () => {
  const summary = summarizeFunnel([], [{ id: 'pending-web', payment_status: 'pending' }]);
  assert.deepEqual(summary.steps.slice(3).map(s => [s.label, s.count]), [['Pedidos web creados', 1], ['Pagos web confirmados', 0]]);
});

test('repeated confirmation of the same web order counts as one paid order', () => {
  const order = { id: 'unique-web', payment_status: 'paid' };
  const summary = summarizeFunnel([], [order, { ...order }, { ...order, payment_status: 'pending' }]);
  assert.deepEqual(summary.steps.slice(3).map(s => [s.key, s.count, s.fromPrevious]), [['order', 1, null], ['paid', 1, 100]]);
});

const require = createRequire(import.meta.url);
function loadPanel(file, modules) {
  const exports = {};
  const { outputText } = ts.transpileModule(read(file), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  new Function('require', 'exports', outputText)(name => modules[name] ?? require(name), exports);
  return exports;
}

test('the admin displays all three counts and does not present a mixed signal as orders by source', async () => {
  const base = { '@/lib/catalog/purchase-funnel': { FUNNEL_WINDOW_DAYS } };
  const { PurchaseFunnel } = loadPanel('components/admin/purchase-funnel.tsx', {
    ...base, '@/services/purchase-funnel': { getPurchaseFunnel: async () => summarizeFunnel(
      [{ day: '2026-12-11', step: 'whatsapp', sessions: 3 }],
      [{ id: 'paid-web', payment_status: 'paid' }, { id: 'pending-web', payment_status: 'pending' }],
    ) },
  });
  const funnel = renderToStaticMarkup(await PurchaseFunnel());
  assert.match(funnel, /Abrieron WhatsApp/);
  assert.match(funnel, /Pedidos web creados/);
  assert.match(funnel, /Pagos web confirmados/);
  assert.match(funnel, /No confirma que se haya enviado el mensaje/);
  assert.doesNotMatch(funnel, /hicieron el pedido/i);

  const { StoreSignals } = loadPanel('components/admin/store-signals.tsx', {
    ...base, '@/services/store-signals': { getStoreSignals: async () => ({
      sources: [{ source: 'instagram', label: 'Instagram', visits: 12, orders: 3 }], inquiries: [], views: [],
    }) },
  });
  const sources = renderToStaticMarkup(await StoreSignals());
  assert.match(sources, /3 señales de compra/);
  assert.doesNotMatch(sources, /3 pedidos/);
});

test('the checkout records the WhatsApp opening without changing the flow and the migration only widens the allowed steps', () => {
  const page = read('app/checkout/page.tsx');
  assert.match(page, /countOrderPlaced\("whatsapp"\); window\.open\(whatsAppOrderUrl\("transferencia"\)/);
  assert.match(page, /onClick=\{\(\) => countOrderPlaced\("whatsapp"\)\} href=\{whatsAppOrderUrl\("mercadopago-no-disponible"\)\}/);
  const sql = read('supabase/migrations/202612110003_funnel_whatsapp_step.sql').replace(/^--.*$/gm, '');
  assert.match(sql, /check \(step in \('product', 'cart', 'checkout', 'whatsapp'\)\)/);
  assert.doesNotMatch(sql, /\b(insert|update|delete|drop table)\b/i);
  assert.match(read('components/admin/purchase-funnel.tsx'), /step\.detail/);
});
