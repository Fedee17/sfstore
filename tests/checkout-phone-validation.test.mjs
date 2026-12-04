// Owner report 02/12/2026: an order came in with the phone «356» and the WhatsApp notice went nowhere.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import ts from 'typescript';
import * as workflow from '../lib/orders/workflow.ts';

const require = createRequire(import.meta.url);
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
function load(file, modules = {}) {
  const exports = {};
  const js = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', js)(id => modules[id] ?? require(id), exports);
  return exports;
}
// Owner decision 04/12/2026: the web checkout accepts only Mercado Pago, enabled here.
const contract = load('lib/checkout/contract.ts', { '../orders/workflow.ts': workflow }), parseCheckoutRequest = value => contract.parseCheckoutRequest(value, { mercadopago: true });
const request = phone => ({ operationKey: randomUUID(), customer: { fullName: 'Synthetic', phone }, shipping: { method: 'pickup' }, paymentMethod: 'mercadopago', items: [{ productId: randomUUID(), quantity: 1 }] });

test('the server refuses a phone WhatsApp cannot reach', () => {
  for (const phone of ['356', '351 555', 'synthetic-only']) assert.throws(() => parseCheckoutRequest(request(phone)), { code: 'CHECKOUT_INVALID_REQUEST' }, phone);
  for (const phone of ['351 555-0000', '0351 15 555-0000', '+54 9 11 2345-6789', '+1 415 555 0100']) assert.equal(parseCheckoutRequest(request(phone)).customer.phone, phone);
});

test('the checkout form explains the phone it needs before sending', () => {
  const page = read('app/checkout/page.tsx');
  assert.match(page, /getWhatsAppUrl\(form\.phone\)/);
  assert.match(page, /Ingresá el teléfono con característica, sin 0 ni 15\./);
});
