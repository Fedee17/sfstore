// Mobile review 31/12/2026: nobody pays an order with a useless address, pays twice, or gets stuck after paying.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import { validateShippingAddress } from '../lib/checkout/delivery-choice.ts';
import * as prices from '../lib/web-transfer-pricing.ts';
import * as combos from '../lib/products/component-combos.ts';
import { mercadoPagoUiStubs } from './fixtures/mercadopago-ui-stubs.mjs';

const require = createRequire(import.meta.url);
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
function load(file, modules = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function('require', 'exports', ...Object.keys(globals), code)(name => modules[name] ?? require(name), exports, ...Object.values(globals));
  return exports;
}
const ORDER = '5ec9c08a-1111-4111-8111-111111111111';
const css = { default: new Proxy({}, { get: (_, name) => String(name) }) };

test('a shipping address needs a real postal code', () => {
  const address = { province: 'Córdoba', city: 'San Francisco', address: 'Calle 1', postalCode: '2400' };
  for (const postalCode of ['2400', ' 2400 ', 'X2400ABC']) assert.deepEqual(validateShippingAddress({ ...address, postalCode }), {});
  for (const postalCode of ['abc', '24', '24000', '0', 'sin número']) assert.match(validateShippingAddress({ ...address, postalCode }).postalCode, /4 números/, postalCode);
  assert.equal(validateShippingAddress({ ...address, postalCode: ' ' }).postalCode, 'Ingresá el código postal.');
});

const order = { id: ORDER, order_number: `SF-${ORDER}`, payment_method: 'mercadopago', price_mode: 'contado', payment_status: 'pending', state: 'pending', expired: false, total: 95000,
  expiresAt: '2030-01-01T12:00:00Z', shipping_method: 'pickup', lines: [{ id: '1', product_name: 'Khamrah', quantity: 1, subtotal: 95000 }] };
async function receipt(value, query = {}) {
  const payments = [];
  const Page = load('app/checkout/exito/page.tsx', { ...mercadoPagoUiStubs, 'react/jsx-runtime': jsx, '../checkout.module.css': css,
    'next/link': { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) },
    '@/lib/checkout/contract': { isUuid: value => /^[0-9a-f-]{36}$/.test(value) }, '@/lib/web-transfer-pricing': prices, '@/lib/catalog/perfume-card-notes': { perfumeCardNotes: () => [] },
    '@/lib/brand': { brand: { address: 'A', hours: 'H', delivery: { pickup: 'P' } }, brandLinks: { visits: '/#turnos' } },
    '@/lib/whatsapp': { buildWhatsAppUrl: text => '/wa?' + text }, '@/components/transfer-alias': { TransferAlias: () => null }, '@/components/checkout-payment-report-form': { CheckoutPaymentReportForm: () => null },
    '@/components/catalog/catalog-frame': { CatalogFrame: ({ children }) => children },
    '@/components/checkout-buy-again': { CheckoutBuyAgain: ({ orderId }) => React.createElement('button', null, `buy-again:${orderId}`) },
    '@/components/mercadopago-payment': { MercadoPagoPayment: props => { payments.push(props); return React.createElement('i', null, 'pay-here'); } },
    '@/services/checkout-buyer-receipt': { getBuyerCheckoutReceipt: async () => value } });
  return { html: renderToStaticMarkup(await Page.default({ searchParams: Promise.resolve({ order: ORDER, ...query }) })), payments };
}

test('a pending order opens with its status and payment; the order details come after', async () => {
  const { html, payments } = await receipt(order);
  assert.match(html, /<h1>Todavía no recibimos tu pago<\/h1>/);
  assert.ok(html.indexOf('pay-here') < html.indexOf('Número de pedido'));
  assert.equal(payments[0].confirming, false);
  assert.match(html, new RegExp(`/wa\\?[^"]*SF-${ORDER}`));
  assert.match((await receipt({ ...order, price_mode: 'financiado' })).html, /<h1>Completá el pago<\/h1>/);
});

test('back from an approved payment the page waits for the confirmation and never claims it is paid', async () => {
  for (const query of [{ status: 'approved' }, { collection_status: 'approved' }, { status: ['approved', 'x'] }]) {
    const { html, payments } = await receipt(order, query);
    assert.match(html, /<h1>Estamos confirmando tu pago<\/h1>/);
    assert.equal(payments[0].confirming, true);
    assert.doesNotMatch(html, /Gracias por tu compra/);
  }
  for (const query of [{ status: 'rejected' }, { status: 'null' }]) assert.equal((await receipt(order, query)).payments[0].confirming, false);
});

test('an expired or cancelled order offers buying again and WhatsApp with its number', async () => {
  const expired = (await receipt({ ...order, expired: true }, { status: 'approved' })).html;
  assert.match(expired, /<h1>Tu reserva venció<\/h1>/);
  assert.match((await receipt({ ...order, state: 'cancelled' })).html, /<h1>Pedido cancelado<\/h1>/);
  assert.match(expired, new RegExp(`buy-again:${ORDER}`));
  assert.match(expired, new RegExp(`/wa\\?[^"]*SF-${ORDER}`));
  assert.doesNotMatch(expired, /pay-here/);
});

test('an order this browser cannot show says so without mentioning a transfer and keeps its number', async () => {
  const { html } = await receipt(null);
  assert.match(html, /No podemos mostrar tu pedido acá/);
  assert.match(html, /no pagues de nuevo/);
  assert.doesNotMatch(html, /transferencia/i);
  assert.match(html, new RegExp(`/wa\\?[^"]*SF-${ORDER}`));
  assert.doesNotMatch((await receipt(null, { order: '"><b>' })).html, /SF-|<b>/);
});

test('the ordered cart comes back from this browser for its own order only, next to what the cart already has', () => {
  const memory = new Map(), storage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k) };
  const store = load('store/cart-store.ts', { '@/lib/products/component-combos': combos, '@/lib/web-transfer-pricing': prices }, { localStorage: storage });
  const ordered = load('lib/checkout/ordered-cart.ts', { '@/store/cart-store': store }, { localStorage: storage });
  const line = (productId, quantity) => ({ productId, name: productId, slug: productId, category: 'mates', price: 1000, transferPrice: 750, quantity, stock: 5 });
  ordered.saveOrderedCart(ORDER, [line('a', 2), line('b', 1)]);
  assert.equal(ordered.buyOrderedCartAgain('otro'), false);
  store.useCartStore.getState().restoreItems([line('b', 3), line('c', 1)]);
  assert.equal(ordered.buyOrderedCartAgain(ORDER), true);
  assert.deepEqual(store.useCartStore.getState().items.map(i => [i.productId, i.quantity]), [['b', 3], ['c', 1], ['a', 2]]);
  for (const broken of ['{', 'null', JSON.stringify({ orderId: ORDER, items: [{ productId: 1 }, null] })]) { memory.set('sfstore-ordered-cart', broken); assert.equal(ordered.buyOrderedCartAgain(ORDER), false); }
  assert.match(read('app/checkout/page.tsx'), /saveOrderedCart\(createdOrder\.id, items\);\s*setOpeningReceipt\(true\);\s*clearCart\(\);/);
});

test('the security check sits beside the button that needs it', () => {
  const page = read('app/checkout/page.tsx');
  assert.match(page, /const quotesShipping = shippingRequired && !freeShipping;/);
  assert.match(page, /<CheckoutCaptcha onToken=\{setCaptchaToken\} \/>\s*<button type="button" disabled=\{isSubmitting\} onClick=\{calculateShipping\}/);
  assert.match(page, /\{quotesShipping \|\| mercadoPagoDown \|\| payment === "transferencia" \? null : <CheckoutCaptcha onToken=\{setCaptchaToken\} \/>\}/);
});
