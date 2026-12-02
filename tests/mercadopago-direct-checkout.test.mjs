import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Owner request 02/12: «Continuar al pago con Mercado Pago» takes the buyer straight to Mercado Pago, and the paid
// receipt thanks the buyer with WhatsApp and Instagram buttons.
const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
function loadBrowserHelper(fetch) {
  const exports = {};
  const source = ts.transpileModule(read('lib/payments/mercadopago-browser.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('exports', 'fetch', source)(exports, fetch);
  return exports;
}

test('the Mercado Pago link comes from the shared browser helper, refusals keep their code', async () => {
  const calls = [];
  const ok = loadBrowserHelper(async (path, options) => { calls.push([path, JSON.parse(options.body)]); return { ok: true, json: async () => ({ url: 'https://mp.invalid/pay' }) }; });
  assert.equal(await ok.mercadoPagoCheckoutUrl('order-1'), 'https://mp.invalid/pay');
  assert.deepEqual(calls, [['/api/mercadopago/create-preference', { orderId: 'order-1' }]]);
  const refused = loadBrowserHelper(async () => ({ ok: false, json: async () => ({ code: 'CHECKOUT_EXPIRED' }) }));
  await assert.rejects(refused.mercadoPagoCheckoutUrl('order-1'), /CHECKOUT_EXPIRED/);
  const noUrl = loadBrowserHelper(async () => ({ ok: true, json: async () => ({}) }));
  await assert.rejects(noUrl.mercadoPagoCheckoutUrl('order-1'), /PAYMENT_UNAVAILABLE/);
  // The receipt's pay button uses the same helper: one request shape for both entry points.
  const payment = read('components/mercadopago-payment.tsx');
  assert.match(payment, /from "@\/lib\/payments\/mercadopago-browser"/);
  assert.match(payment, /window\.location\.assign\(await mercadoPagoCheckoutUrl\(orderId\)\)/);
  assert.doesNotMatch(payment, /async function post\(/);
});

test('checkout opens Mercado Pago right after creating a one-payment order and falls back to the receipt', () => {
  const page = read('app/checkout/page.tsx');
  assert.match(page, /if \(payment === "mp-contado"\) \{/);
  // Back from Mercado Pago lands on the receipt, never on a checkout whose cart is already empty.
  assert.match(page, /window\.history\.replaceState\(null, "", receipt\);\s*window\.location\.assign\(url\);\s*return;/);
  assert.match(page, /router\.push\(receipt\);/);
  assert.match(page, /addEventListener\("pageshow", reloadReceipt\)/);
  assert.match(page, /Abriendo Mercado Pago…/);
});

test('the paid receipt thanks the buyer by first name and offers WhatsApp and Instagram', () => {
  const thanks = read('components/checkout-paid-thanks.tsx');
  assert.match(thanks, /¡Gracias por tu compra/);
  assert.match(thanks, /brandLinks\.instagram/);
  assert.match(thanks, /buildWhatsAppUrl\(`Hola SFSTORE, tengo una consulta sobre el pedido \$\{orderNumber\}\.`\)/);
  const receipt = read('app/checkout/exito/page.tsx');
  assert.equal(receipt.match(/<CheckoutPaidThanks /g)?.length, 2, 'transfer and Mercado Pago receipts');
  const service = read('services/checkout-buyer-receipt.ts');
  assert.match(service, /customers\(full_name\)/);
  assert.match(service, /\bfirst_name, state:/);
});

test('reservation deadlines use one formatter without a doubled period', async () => {
  const { formatReservationDeadline } = await import('../lib/checkout/reservation-deadline.ts');
  const text = formatReservationDeadline('2026-12-03T17:35:00.000Z');
  assert.equal(text, '03/12/2026, 14:35 hs');
  const receipt = read('app/checkout/exito/page.tsx');
  assert.equal(receipt.match(/formatReservationDeadline\(order\.expiresAt\)/g)?.length, 2);
  assert.doesNotMatch(receipt, /toLocaleString\("es-AR"/);
});
