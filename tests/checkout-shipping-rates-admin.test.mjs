import * as whatsAppWorkflow from '../lib/orders/workflow.ts';
// Shipping costs edited from Pedidos web > Costos de envío (owner request 30/11/2026).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';
import * as moneyInput from '../lib/money-input.ts';
import * as adminMoneyModule from '../lib/admin/money.ts';
import * as deliveryChoice from '../lib/checkout/delivery-choice.ts';
import * as carriersModule from '../lib/checkout/carriers.ts';

const require = createRequire(import.meta.url);
function load(file, modules = {}) {
  const out = {};
  const js = ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', js)(id => modules[id] ?? require(id), out);
  return out;
}
const contract = load('lib/checkout/contract.ts',{'../orders/workflow.ts':whatsAppWorkflow});
const argentina = load('lib/checkout/argentina.ts', { './contract': contract });
const rates = load('lib/checkout/shipping-rates-admin.ts', { '../admin/money.ts': adminMoneyModule, '../money-input.ts': moneyInput, './argentina.ts': argentina, './carriers.ts': carriersModule });
const feedback = load('lib/checkout/feedback.ts');

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const migration = 'supabase/migrations/202611300001_checkout_shipping_rates_admin.sql';
const pickup = { method: 'pickup', fee: 0 };
const andreani = { method: 'shipping', enabled: true, carrier: 'Andreani', country: 'AR', destinationRates: [{ province: 'Córdoba', city: 'Córdoba', postalCode: '5000', fee: 12.5, enabled: true }] };
const future = Date.parse('2026-12-01T12:00:00-03:00') - 86400000; // 30/11/2026 at noon in Argentina
const input = (extra = {}) => ({ province: 'Santa Fe', city: '', postalCode: '', fee: '15.000', enabled: true, validUntil: '', ...extra });

test('the stored options are read as carriers and the store pickup is left to the database', () => {
  const state = rates.parseShippingRates([pickup, andreani]);
  assert.equal(state.unsupported, null);
  assert.deepEqual(state.carriers, [andreani]);
  assert.deepEqual(rates.parseShippingRates([pickup]), { carriers: [], unsupported: null });
});

test('anything this screen does not understand blocks saving instead of being dropped', () => {
  const legacy = { method: 'shipping', carrier: 'Andreani', fee: 10, allowedDestinations: [] };
  for (const raw of [null, [legacy], [{ ...andreani, extra: 1 }], [andreani, andreani], [{ ...andreani, carrier: 'OCA' }],
    [{ ...andreani, destinationRates: [{ ...andreani.destinationRates[0], fee: -1 }] }], [{ ...andreani, destinationRates: [{ ...andreani.destinationRates[0], note: 'x' }] }],
    [{ ...andreani, destinationRates: [{ ...andreani.destinationRates[0], city: '' }] }]]) {
    assert.ok(rates.parseShippingRates(raw).unsupported, JSON.stringify(raw));
  }
});

test('the form uses the admin money reading and the official province list', () => {
  assert.deepEqual(rates.parseShippingRateInput(input()), { rate: { province: 'Santa Fe', fee: 15000, enabled: true } });
  assert.deepEqual(rates.parseShippingRateInput(input({ fee: '12.500,50', city: ' Rosario ', postalCode: ' S2000 ' })).rate, { province: 'Santa Fe', city: 'Rosario', postalCode: 'S2000', fee: 12500.5, enabled: true });
  assert.equal(rates.parseShippingRateInput(input({ fee: '0' })).rate.fee, 0);
  for (const fee of ['', '-1', 'abc', '10,555', '1.50.000']) assert.ok(rates.parseShippingRateInput(input({ fee })).error, fee);
  assert.ok(rates.parseShippingRateInput(input({ province: 'Santa Fé' })).error);
  assert.ok(rates.parseShippingRateInput(input({ validUntil: '2026-02-30' })).error);
  assert.equal(rates.parseShippingRateInput(input({ validUntil: '2026-12-31' })).rate.validUntil, '2026-12-31T23:59:59-03:00');
  assert.equal(rates.dateFromValidUntil('2026-12-31T23:59:59-03:00'), '2026-12-31');
  assert.equal(read('lib/checkout/shipping-rates-admin.ts').includes('parseMoneyInputCents'), true);
});

test('adding to a carrier without configuration creates it inactive; editing and disabling keep the rest', () => {
  const added = rates.applyShippingRateChange([], { kind: 'rate', carrier: 'Andreani', index: null, rate: { province: 'Salta', fee: 9000, enabled: true } });
  assert.deepEqual(added.carriers, [{ method: 'shipping', enabled: false, carrier: 'Andreani', country: 'AR', destinationRates: [{ province: 'Salta', fee: 9000, enabled: true }] }]);
  const turnedOn = rates.applyShippingRateChange(added.carriers, { kind: 'carrier', carrier: 'Andreani', enabled: true });
  assert.equal(turnedOn.carriers[0].enabled, true);
  const edited = rates.applyShippingRateChange([andreani], { kind: 'rate', carrier: 'Andreani', index: 0, rate: { province: 'Córdoba', fee: 14000, enabled: true } });
  assert.deepEqual(edited.carriers[0].destinationRates, [{ province: 'Córdoba', fee: 14000, enabled: true }]);
  const disabled = rates.applyShippingRateChange([andreani], { kind: 'rateEnabled', carrier: 'Andreani', index: 0, enabled: false });
  assert.equal(disabled.carriers[0].destinationRates[0].enabled, false);
  assert.equal(andreani.destinationRates[0].enabled, true, 'the input is not mutated');
  assert.ok(rates.applyShippingRateChange([andreani], { kind: 'rateEnabled', carrier: 'Andreani', index: 3, enabled: false }).error);
  assert.ok(rates.applyShippingRateChange([], { kind: 'rate', carrier: 'Andreani', index: 0, rate: { province: 'Salta', fee: 1, enabled: true } }).error);
  // Owner decision 04/12/2026: only Andreani. A stored option of another carrier blocks the screen instead of being dropped.
  for (const carrier of ['Correo Argentino', 'Via Cargo']) assert.ok(rates.parseShippingRates([andreani, { ...andreani, carrier }]).unsupported, carrier);
});

test('duplicates, past validity on active rates and invalid amounts are rejected with a plain message', () => {
  const rate = (extra = {}) => ({ province: 'Córdoba', city: 'Córdoba', postalCode: '5000', fee: 100, enabled: true, ...extra });
  const carrier = list => [{ ...andreani, destinationRates: list }];
  assert.equal(rates.validateShippingRates(carrier([rate(), rate({ city: 'Villa María' })]), future), null);
  assert.match(rates.validateShippingRates(carrier([rate(), rate({ city: 'CÓRDOBA', postalCode: '50 00', fee: 1 })]), future), /ya tiene una tarifa/);
  assert.match(rates.validateShippingRates(carrier([rate({ enabled: false }), rate()]), future), /ya tiene una tarifa/, 'an inactive rate still counts');
  assert.match(rates.validateShippingRates(carrier([rate({ validUntil: '2026-11-29T23:59:59-03:00' })]), future), /ya pasó/);
  assert.equal(rates.validateShippingRates(carrier([rate({ validUntil: '2026-11-29T23:59:59-03:00', enabled: false })]), future), null, 'an expired rate can stay stored once disabled');
  assert.equal(rates.validateShippingRates(carrier([rate({ validUntil: '2026-12-01T23:59:59-03:00' })]), future), null);
  assert.match(rates.validateShippingRates(carrier([rate({ fee: 1.005 })]), future), /importe/);
  assert.match(rates.validateShippingRates(carrier([rate({ province: 'Santa Fé' })]), future), /provincia/);
  assert.match(rates.validateShippingRates([andreani, andreani], future), /repetidos/);
});

test('every change is described for the history in the owner words', () => {
  assert.equal(rates.describeShippingRateChange([andreani], { kind: 'carrier', carrier: 'Andreani', enabled: false }), 'Andreani: transporte desactivado.');
  assert.match(rates.describeShippingRateChange([andreani], { kind: 'rate', carrier: 'Andreani', index: 0, rate: { ...andreani.destinationRates[0], fee: 14000 } }), /^Andreani: tarifa de Córdoba, Córdoba \(CP 5000\) editada \(\$\s?12,50 → \$\s?14\.000\)\.$/);
  assert.match(rates.describeShippingRateChange([], { kind: 'rate', carrier: 'Andreani', index: null, rate: { province: 'Salta', fee: 9000, enabled: true } }), /^Andreani: tarifa nueva para Salta, \$\s?9\.000\.$/);
  assert.equal(rates.describeShippingRateChange([andreani], { kind: 'rateEnabled', carrier: 'Andreani', index: 0, enabled: false }), 'Andreani: tarifa de Córdoba, Córdoba (CP 5000) desactivada.');
});

test('the save is one locked, validated, audited database transaction that keeps the pickup option', () => {
  const sql = read(migration).replace(/^\s*--.*$/gm, '');
  assert.match(sql, /create function public\.checkout_delivery_version\(/);
  assert.match(sql, /create function public\.get_checkout_shipping_rates_admin\(\)/);
  assert.match(sql, /create function public\.update_checkout_shipping_rates\(p_admin_id uuid,\s*p_expected_version text,\s*p_shipping_options jsonb,\s*p_summary text\)/);
  assert.match(sql, /from public\.checkout_configuration where enabled for update/);
  assert.match(sql, /CHECKOUT_SHIPPING_RATES_CONFLICT/);
  assert.match(sql, /CHECKOUT_SHIPPING_RATES_INVALID/);
  assert.match(sql, /CHECKOUT_SHIPPING_RATES_UNSUPPORTED/);
  assert.match(sql, /value->>'method' is distinct from 'shipping'/, 'non-shipping options such as pickup are copied unchanged');
  assert.match(sql, /insert into public\.checkout_audit\(actor_id,event,details\)/);
  assert.match(sql, /'shipping_rates_updated'/);
  assert.match(sql, /clock_timestamp\(\)/, 'validity is checked against the database clock');
  assert.doesNotMatch(sql, /approved_revision\s*=/, 'approved_revision is not rewritten');
  assert.doesNotMatch(sql, /security definer/);
  assert.match(sql, /revoke all on function public\.checkout_delivery_version\(uuid,text,jsonb\),public\.get_checkout_shipping_rates_admin\(\),public\.update_checkout_shipping_rates\(uuid,text,jsonb,text\) from public,anon,authenticated/);
  assert.match(sql, /grant execute on function public\.checkout_delivery_version\(uuid,text,jsonb\),public\.get_checkout_shipping_rates_admin\(\),public\.update_checkout_shipping_rates\(uuid,text,jsonb,text\) to service_role/);
  for (const province of argentina.ARGENTINA_PROVINCES) assert.ok(sql.includes(`'${province}'`), province);
  for (const carrier of carriersModule.SHIPPING_CARRIERS) assert.ok(sql.includes(`'${carrier}'`), carrier);
  assert.match(read('reports/checkout-shipping-rates-admin-rollback.sql'), /drop function if exists public\.update_checkout_shipping_rates/);
  const bytes = readFileSync(resolve(root, migration));
  assert.equal(bytes.includes(13), false);
  const entry = JSON.parse(read('staging/migration-manifest.json')).applicationOrder.find(e => e.source === migration);
  assert.ok(entry);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sourceSha256);
});

test('the server re-reads, applies, validates and saves with the version it was given', () => {
  const service = read('services/checkout-shipping-rates-admin.ts');
  assert.match(service, /^import "server-only";/);
  for (const guard of ['requireAdminActionSession()', 'getSupabaseAdminClient()', 'parseShippingRates(', 'applyShippingRateChange(', 'validateShippingRates(', 'describeShippingRateChange(',
    '"get_checkout_shipping_rates_admin"', '"update_checkout_shipping_rates"', 'p_expected_version', 'CHECKOUT_SHIPPING_RATES_CONFLICT']) assert.ok(service.includes(guard), guard);
  const actions = read('app/admin/checkout/actions.ts');
  assert.match(actions, /export async function updateShippingRates\(/);
  assert.match(actions, /parseShippingRateInput\(/);
  assert.doesNotMatch(actions, /\\d\+\(\\\.\\d\{1,2\}\)\?/, 'no local amount regex: the shared admin money reading is used');
  assert.match(actions, /parseMoneyInputCents/);
  const page = read('app/admin/checkout/page.tsx');
  assert.match(page, /envios: \{ label: "Costos de envío"/);
  assert.match(page, /getCheckoutShippingRatesAdmin\(\)/);
  assert.match(page, /<ShippingRatesEditor/);
  const editor = read('components/admin/checkout/shipping-rates-editor.tsx');
  assert.match(editor, /^"use client";/);
  assert.match(editor, /name="version"/);
  assert.match(editor, /ARGENTINA_PROVINCES/);
});

test('a buyer who quoted before a price change gets a clear message at checkout', () => {
  assert.match(feedback.checkoutErrorMessage('CHECKOUT_SHIPPING_QUOTE_CHANGED'), /cambió o venció\. Volvé a calcular el envío/);
  assert.match(read('services/checkout-server.ts'), /CHECKOUT_SHIPPING_QUOTE_CHANGED: 409/);
});

test('the screen lists each carrier with its rates, a disabled carrier warning and version-bound forms', async () => {
  const React = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const jsx = await import('react/jsx-runtime');
  const out = {};
  const js = ts.transpileModule(read('components/admin/checkout/shipping-rates-editor.tsx'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const presentation = load('lib/admin/checkout-presentation.ts', { './money.ts': adminMoneyModule, '../orders/workflow.ts': load('lib/orders/workflow.ts'), '../brand.ts': load('lib/brand.ts'), '../checkout/shipment.ts': load('lib/checkout/shipment.ts', { './carriers.ts': carriersModule }) });
  const box = ({ title, children }) => React.createElement('div', null, title, children);
  const { adminUi } = load('components/admin/admin-ui.ts');
  const modules = { react: React, 'react/jsx-runtime': jsx, '@/components/admin/admin-ui': { adminUi }, '@/components/admin/consulta/reply-parts': { More: box }, '@/components/admin/orders/side-panel': { PanelButton: box, SidePanel: box },
    '@/components/admin/orders/list-parts': { RowFigure: ({ amount, detail }) => React.createElement('span', null, amount, detail) }, '@/app/admin/checkout/actions': { updateShippingRates: () => {} },
    '@/components/admin/checkout-manual-forms': { ActionStatus: () => null, ActionField: ({ label, defaultValue, ...props }) => React.createElement('label', null, label, React.createElement('input', { ...props, defaultValue })) },
    '@/lib/admin/checkout-presentation': presentation, '@/lib/checkout/argentina': argentina, '@/lib/checkout/carriers': carriersModule, '@/lib/checkout/shipping-rates-admin': rates };
  new Function('require', 'exports', js)(id => modules[id] ?? require(id), out);
  const version = 'a'.repeat(64);
  const html = renderToStaticMarkup(React.createElement(out.ShippingRatesEditor, { version, unsupported: null, checkedAt: future, history: [{ created_at: '2026-11-30T15:00:00Z', summary: 'Andreani: tarifa nueva para Córdoba' }],
    carriers: [{ ...andreani, enabled: false, destinationRates: [...andreani.destinationRates, { province: 'Salta', fee: 9000, enabled: true, validUntil: '2026-11-01T23:59:59-03:00' }] }] }));
  assert.doesNotMatch(html, /Correo Argentino|Via Cargo|Sin configurar/);
  for (const text of ['Apagado', 'Activar transporte', 'Córdoba, Córdoba · CP 5000', 'Vencida', 'Este transporte está apagado', 'Andreani: tarifa nueva para Córdoba', 'El retiro en el local no cambia'])
    assert.ok(html.includes(text), text);
  assert.ok(html.includes(`name="version" value="${version}"`));
  assert.equal((html.match(/<option value="Tucumán"/g) ?? []).length, 3, 'one province list per rate form (2 edit + 1 add)');
});

test('server code reaches the carrier list without client-only React hooks (Vercel build 01/12)', () => {
  const rules = read('lib/checkout/shipping-rates-admin.ts');
  assert.doesNotMatch(rules, /delivery-choice/, 'delivery-choice uses useSyncExternalStore and cannot enter a Server Component graph');
  assert.match(rules, /SHIPPING_CARRIERS[^;]*from "\.\/carriers\.ts"/);
  for (const file of ['lib/checkout/carriers.ts', 'lib/checkout/argentina.ts', 'lib/checkout/contract.ts', 'lib/money-input.ts']) assert.doesNotMatch(read(file), /from "react"/, file);
  assert.doesNotMatch(read('services/checkout-shipping-rates-admin.ts'), /delivery-choice/);
  assert.deepEqual([...carriersModule.SHIPPING_CARRIERS], ['Andreani']);
  assert.equal(carriersModule.SHIPPING_CARRIER, 'Andreani');
  assert.equal('carriers' in deliveryChoice, false, 'the checkout steps no longer offer a carrier choice');
});
