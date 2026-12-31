// Mobile review 31/12/2026, points 1, 2, 4 and 5, and the paid price larger than the struck list price.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseContactDraft } from '../lib/checkout/contact-draft.ts';
import { requestQuote } from '../lib/checkout/shipping-fee.ts';
import { savePaymentPreference } from '../lib/checkout/payment-preference.ts';
import { installmentAmount } from '../lib/web-transfer-pricing.ts';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('the installments picked on a product page reach the cart and the checkout', () => {
  const memory = new Map();
  globalThis.sessionStorage = { setItem: (key, value) => memory.set(key, value) };
  try {
    savePaymentPreference('installments');
    assert.equal(memory.get('sfstore-payment-option'), 'installments');
  } finally { delete globalThis.sessionStorage; }
  assert.doesNotThrow(() => savePaymentPreference('cash'), 'without storage the page still works');
  for (const file of ['app/producto/[slug]/product-actions.tsx', 'components/product-family-detail.tsx']) {
    assert.match(read(file), /const payment = usePaymentPreference\(\);/, file);
    assert.match(read(file), /onPaymentChange=\{savePaymentPreference\}/, file);
  }
  for (const file of ['components/cart-content.tsx', 'app/checkout/entrega/page.tsx']) assert.match(read(file), /<InstallmentsNotice listTotal=\{subtotal\} \/>/, file);
  assert.match(read('components/installments-notice.tsx'), /usePaymentPreference\(\) === "installments" \? getPublicInstallments\(\) : null/);
  const checkout = read('app/checkout/page.tsx');
  assert.match(checkout, /usePaymentPreference\(\) === "installments" \? "mp-cuotas" : "mp-contado"/);
  assert.match(checkout, /const wanted = paymentChoice \?\? preferred;/);
  // The checkout still falls back to one payment when Mercado Pago does not offer installments.
  assert.match(checkout, /\(wanted !== "mp-cuotas" \|\| mercadoPago\.installments\) \? wanted : "mp-contado"/);
  assert.equal(installmentAmount(100, 3), 34);
});

test('phones keep price and purchase at hand on both kinds of product page', () => {
  for (const file of ['app/producto/[slug]/product-actions.tsx', 'components/product-family-detail.tsx']) assert.match(read(file), /<ProductBuyBar watch=\{actionsRef\}/, file);
  assert.match(read('components/product-family-detail.tsx'), /"Elegí tu color" : "Elegí una opción"/);
  const css = read('components/product-buy-bar.module.css');
  assert.match(css, /^\.bar \{ display: none; \}\n\n@media \(width < 768px\)/);
  assert.match(css, /safe-area-inset-bottom/);
});

test('name, phone and email survive a reload and are removed once the order exists', () => {
  assert.deepEqual(parseContactDraft(JSON.stringify({ fullName: 'Ana', phone: '3564551234', email: 1, extra: 'x' })), { fullName: 'Ana', phone: '3564551234', email: '' });
  for (const text of [null, '{', '5']) assert.deepEqual(parseContactDraft(text), { fullName: '', phone: '', email: '' });
  assert.match(read('app/checkout/page.tsx'), /clearShippingDraft\(\);\s*clearContactDraft\(\);/);
  assert.doesNotMatch(read('lib/checkout/contact-draft.ts'), /localStorage/);
});

test('the delivery step shows the shipping cost of the known destination', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ status: 'available', postalCode: '2400', province: 'Córdoba', fee: 9400 });
    assert.deepEqual(await requestQuote('2400', 'Córdoba'), { result: { status: 'available', postalCode: '2400', province: 'Córdoba', fee: 9400 } });
    for (const [status, error] of [[404, 'unknown'], [400, 'invalid'], [503, 'unavailable']]) {
      globalThis.fetch = async () => new Response('{}', { status });
      assert.deepEqual(await requestQuote('2400'), { error });
    }
    globalThis.fetch = async () => { throw Error('offline'); };
    assert.deepEqual(await requestQuote('2400'), { error: 'unavailable' });
  } finally { globalThis.fetch = original; }
  const step = read('app/checkout/entrega/page.tsx');
  assert.match(step, /useShippingFee\(hasItems && !freeShipping \? postalCode : null, address\.province\)/);
  assert.match(step, /\{formatExactPesos\(shippingFee\)\} por Andreani/);
});

test('cards show the price paid larger than the struck list price', () => {
  const css = read('components/product-price-panel.module.css');
  const size = rule => css.match(new RegExp(rule + ' \\{[^}]*font-size: clamp\\(([\\d.]+)rem, [\\d.]+cqi, ([\\d.]+)rem\\)')).slice(1).map(Number);
  const cash = size('\\n\\.optionsValue');
  const list = size('\\n\\.options:has\\(\\.optionsStrike\\) \\.optionsList');
  assert.ok(cash[0] > list[0] && cash[1] > list[1]);
});
