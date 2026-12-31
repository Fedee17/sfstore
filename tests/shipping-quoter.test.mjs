import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import * as feedback from '../lib/checkout/feedback.ts';
import * as whatsAppWorkflow from '../lib/orders/workflow.ts';

// Owner decision 04/12/2026: the product page quotes Andreani from the postal code alone (approved mockup «sólo Andreani»).
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
function load(file, modules = {}, globals = {}) {
  const exports = {};
  const source = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  new Function('require', 'exports', ...Object.keys(globals), source)(name => {
    if (name === './feedback') return feedback;
    assert.ok(Object.hasOwn(modules, name), `Unexpected dependency ${name}`);
    return modules[name];
  }, exports, ...Object.values(globals));
  return exports;
}
const contract = load('lib/checkout/contract.ts', { '../orders/workflow.ts': whatsAppWorkflow });
const argentina = load('lib/checkout/argentina.ts', { './contract': contract });
const http = load('lib/checkout/http.ts', { './contract': contract });
const table = JSON.parse(read('lib/checkout/postal-codes-ar.json'));
const format = load('lib/checkout/postal-code-format.ts');
const postal = load('lib/checkout/postal-code.ts', { './argentina.ts': argentina, './postal-code-format.ts': format });

test('the postal code table comes from GeoNames, with valid codes and provinces only', () => {
  assert.equal(table.source, 'GeoNames, https://www.geonames.org/');
  assert.equal(table.license, 'CC BY 4.0');
  const entries = Object.entries(table.codes);
  assert.ok(entries.length > 1900);
  for (const [code, provinces] of entries) {
    assert.match(code, /^\d{4}$/);
    assert.ok(provinces.length >= 1 && provinces.every(p => argentina.ARGENTINA_PROVINCES.includes(p)), code);
    assert.equal(new Set(provinces).size, provinces.length, code);
  }
  assert.deepEqual(table.codes['5900'], ['Córdoba']);
  assert.deepEqual(table.codes['2000'], ['Santa Fe', 'Entre Ríos'], 'most localities first');
  assert.match(read('app/ayuda/page.tsx'), /GeoNames/, 'CC BY 4.0 requires credit');
});

test('only 4 digits or a full CPA are accepted as a postal code', () => {
  for (const [input, code] of [['5900', '5900'], [' 5900 ', '5900'], ['x5900abc', '5900'], ['C1425ABC', '1425']]) assert.equal(format.normalizePostalCode(input), code, input);
  for (const input of ['', '59', '59000', 'abcd', '5 900', 'X5900AB', '5900ABC']) assert.equal(format.normalizePostalCode(input), null, input);
});

test('one price, one province, or a choice only when the provinces quote differently', () => {
  assert.deepEqual(postal.resolveQuoterResult('5900', [{ province: 'Córdoba', fee: 9400 }]), { status: 'available', postalCode: '5900', province: 'Córdoba', fee: 9400 });
  assert.deepEqual(postal.resolveQuoterResult('9410', [{ province: 'Tierra del Fuego', fee: null }]), { status: 'quotation_required', postalCode: '9410', province: 'Tierra del Fuego' });
  assert.deepEqual(postal.resolveQuoterResult('2000', [{ province: 'Santa Fe', fee: 10763 }, { province: 'Entre Ríos', fee: 10763 }]),
    { status: 'available', postalCode: '2000', province: 'Santa Fe', fee: 10763 }, 'same price: no question');
  assert.deepEqual(postal.resolveQuoterResult('2000', [{ province: 'Santa Fe', fee: 10763 }, { province: 'Entre Ríos', fee: null }]),
    { status: 'choose_province', postalCode: '2000', provinces: ['Santa Fe', 'Entre Ríos'] });
});

test('the remembered destination survives other products and feeds the delivery step', () => {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) };
  const loaded = load('lib/checkout/postal-code.ts', { './argentina.ts': argentina, './postal-code-format.ts': format }, { localStorage: storage, window: { addEventListener() {}, removeEventListener() {} } });
  loaded.rememberQuoterDestination({ postalCode: '5900', province: 'Córdoba' });
  assert.deepEqual(loaded.parseQuoterDestination(memory.get('sfstore-shipping-destination')), { postalCode: '5900', province: 'Córdoba' });
  for (const text of ['{', 'null', JSON.stringify({ postalCode: '59', province: 'Córdoba' }), JSON.stringify({ postalCode: '5900', province: 'Narnia' })])
    assert.equal(loaded.parseQuoterDestination(text), null, text);
  const step = read('app/checkout/entrega/page.tsx');
  assert.match(step, /useQuoterDestination\(\)/);
  assert.match(step, /draft \?\? \(remembered \? \{ \.\.\.emptyShippingAddress, \.\.\.remembered \} : emptyShippingAddress\)/);
});

function service({ fees = {}, failure } = {}) {
  const calls = [];
  const loaded = load('services/shipping-quoter.ts', {
    'server-only': {},
    'node:crypto': { randomUUID: () => `00000000-0000-4000-8000-00000000000${calls.length}` },
    '@/lib/checkout/postal-codes-ar.json': { default: table },
    '@/lib/checkout/postal-code': postal, '@/lib/checkout/postal-code-format': format,
    '@/lib/checkout/carriers': { SHIPPING_CARRIER: 'Andreani' },
    '@/services/checkout-shipping': { getCheckoutShippingQuote: async (buyer, destination) => {
      calls.push({ buyer, destination });
      if (failure) throw failure;
      const fee = fees[destination.province];
      return fee === undefined ? { status: 'quotation_required', country: 'AR', rates: [] }
        : { status: 'available', country: 'AR', rates: [...fee.map((value, i) => ({ carrier: 'Andreani', fee: value, quoteKey: `k${i}` })), { carrier: 'Via Cargo', fee: 1, quoteKey: 'old' }] };
    } },
  });
  return { loaded, calls };
}

test('the quote reuses the checkout rates per province, never a city rate, and only Andreani', async () => {
  const one = service({ fees: { 'Córdoba': [9400, 8900] } });
  assert.deepEqual(await one.loaded.quoteShippingByPostalCode('5900'), { status: 'available', postalCode: '5900', province: 'Córdoba', fee: 8900 });
  assert.deepEqual(one.calls, [{ buyer: '00000000-0000-4000-8000-000000000000', destination: { province: 'Córdoba', city: '5900', postalCode: '5900' } }]);
  const caba = service({ fees: { 'Ciudad Autónoma de Buenos Aires': [12000] } });
  assert.equal((await caba.loaded.quoteShippingByPostalCode('1425')).province, 'Ciudad Autónoma de Buenos Aires', 'GeoNames has no CABA rows');
  const shared = service({ fees: { 'Santa Fe': [10763] } });
  assert.equal((await shared.loaded.quoteShippingByPostalCode('2000')).status, 'choose_province');
  assert.deepEqual(await shared.loaded.quoteShippingByPostalCode('2000', 'Entre Ríos'), { status: 'quotation_required', postalCode: '2000', province: 'Entre Ríos' });
  assert.equal(shared.calls.at(-1).destination.province, 'Entre Ríos');
  await assert.rejects(shared.loaded.quoteShippingByPostalCode('2000', 'Córdoba'), e => e.code === 'POSTAL_CODE_PROVINCE_MISMATCH');
  await assert.rejects(shared.loaded.quoteShippingByPostalCode('0001'), e => e.code === 'POSTAL_CODE_UNKNOWN');
});

function request(body, headers = {}) {
  return new Request('http://localhost/api/envio/cotizar', { method: 'POST', headers: { origin: 'http://localhost', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
}

test('the public endpoint blocks other origins, validates the input and redacts failures', async () => {
  const seen = [];
  const quoterError = class extends Error { constructor(code) { super(code); this.code = code; } };
  let next = async () => ({ status: 'available', postalCode: '5900', province: 'Córdoba', fee: 9400 });
  const route = load('app/api/envio/cotizar/route.ts', {
    '@/lib/checkout/contract': contract, '@/lib/checkout/http': http, '@/lib/checkout/argentina': argentina, '@/lib/checkout/postal-code': postal, '@/lib/checkout/postal-code-format': format,
    '@/services/shipping-quoter': { QuoterError: quoterError, quoteShippingByPostalCode: async (...args) => { seen.push(args); return next(); } },
  });
  for (const [body, headers, status] of [[{ postalCode: '5900' }, { origin: 'https://attacker.invalid' }, 403], [{ postalCode: '5900' }, { 'content-type': 'text/plain' }, 415],
    [{ postalCode: '59' }, {}, 400], [{ postalCode: '5900', extra: 1 }, {}, 400], [{ postalCode: '5900', province: 'Narnia' }, {}, 400]]) {
    const response = await route.POST(request(body, headers));
    assert.equal(response.status, status, JSON.stringify(body));
  }
  assert.equal(seen.length, 0);
  const ok = await route.POST(request({ postalCode: 'X5900ABC' }));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await ok.json(), { status: 'available', postalCode: '5900', province: 'Córdoba', fee: 9400 });
  assert.deepEqual(seen.at(-1), ['5900', undefined]);
  next = async () => { throw new quoterError('POSTAL_CODE_UNKNOWN'); };
  assert.equal((await route.POST(request({ postalCode: '0001' }))).status, 404);
  next = async () => { throw Error('synthetic database secret'); };
  const broken = await route.POST(request({ postalCode: '5900' }));
  assert.equal(broken.status, 503);
  assert.doesNotMatch(await broken.text(), /secret/);
});

test('the product page shows the quoter and the local Andreani prototype is gone', () => {
  for (const file of ['components/decant-shipping-preview.tsx', 'lib/checkout/andreani-preview.ts']) assert.equal(existsSync(new URL('../' + file, import.meta.url)), false, file);
  const page = read('app/producto/[slug]/page.tsx');
  assert.match(page, /<ShippingQuoter \/>/);
  assert.doesNotMatch(page, /showShippingPreview|isDecantProduct/);
  assert.match(read('components/product-family-detail.tsx'), /<ShippingQuoter \/>/);
  const quoter = read('components/shipping-quoter.tsx');
  for (const text of ['Calculá el envío', 'Envío por Andreani', 'Retiro en {town}', 'Sin cargo', 'brand.location.addressLocality', 'Cambiar', 'Te cotizamos el envío al hacer el pedido. Pagás recién cuando aceptás el total.',
    'Ingresá los 4 números de tu código postal.', 'No encontramos ese código postal.', '¿en qué provincia?']) assert.ok(quoter.includes(text), text);
  assert.doesNotMatch(quoter, /aprox|Correo Argentino|Via Cargo/i);
  assert.match(read('lib/checkout/shipping-fee.ts'), /fetch\("\/api\/envio\/cotizar"/);
});
