// Purchase funnel from the store's own data: sessions per step per day, no visitor data, no cookies.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { FUNNEL_STEPS, FUNNEL_WINDOW_DAYS, isSameOriginBeacon, parseFunnelStep, summarizeFunnel } from '../lib/catalog/purchase-funnel.ts';

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const migration = 'supabase/migrations/202611290008_purchase_funnel.sql';

test('only the browsing steps and the WhatsApp order can be recorded', () => {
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

test('the summary adds the window: web orders and payments on one side, WhatsApp openings on the other', () => {
  const rows = [
    { day: '2026-12-10', step: 'checkout', sessions: 6 }, { day: '2026-12-10', step: 'quote', sessions: 4 },
    { day: '2026-12-10', step: 'whatsapp', sessions: 1 }, { day: '2026-12-11', step: 'whatsapp', sessions: 2 },
    { day: '2026-12-11', step: 'whatsapp', sessions: -5 }, { day: '2026-12-11', step: 'other', sessions: 9 },
  ];
  assert.deepEqual(summarizeFunnel(rows, [{ payment_status: 'paid' }, { payment_status: 'pending' }]), { quoted: 4, web: 2, whatsapp: 3, paid: 1 });
  assert.deepEqual(summarizeFunnel([{ day: '2026-12-11', step: 'whatsapp', sessions: 1 }], []), { quoted: 0, web: 0, whatsapp: 1, paid: 0 }, 'opening WhatsApp is not an order');
  assert.deepEqual(summarizeFunnel([], []), { quoted: 0, web: 0, whatsapp: 0, paid: 0 });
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
  assert.deepEqual(summarizeFunnel([], orders), { quoted: 0, web: 2, whatsapp: 0, paid: 1 });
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

// Review of PR 207 (23/12/2026): opening WhatsApp does not prove an order, so Informes never calls it one.
test('the report never presents WhatsApp openings as orders or sales', () => {
  const view = read('components/admin/customer-behavior.tsx');
  assert.doesNotMatch(view, /Hicieron el pedido|hacen el pedido|pedido por la web|mejor vendió|qué origen vende|pedidos cada 100/);
  assert.match(view, /pedido: "Pidieron o pasaron a WhatsApp"/);
  assert.equal(view.match(/count\(row\.orders, \.\.\.ORDERED\)/g)?.length, 2, 'sources and campaigns');
});

test('the checkout counts the WhatsApp opening and the migration only widens the allowed steps', () => {
  const page = read('app/checkout/page.tsx');
  assert.match(page, /countOrderPlaced\("whatsapp"\); window\.open\(whatsAppOrderUrl\("transferencia"\)/);
  assert.match(page, /onClick=\{\(\) => countOrderPlaced\("whatsapp"\)\} href=\{whatsAppOrderUrl\("mercadopago-no-disponible"\)\}/);
  const sql = read('supabase/migrations/202612110003_funnel_whatsapp_step.sql').replace(/^--.*$/gm, '');
  assert.match(sql, /check \(step in \('product', 'cart', 'checkout', 'whatsapp'\)\)/);
  assert.doesNotMatch(sql, /\b(insert|update|delete|drop table)\b/i);
  assert.match(read('components/admin/customer-behavior.tsx'), /funnel\.whatsapp/);
});
