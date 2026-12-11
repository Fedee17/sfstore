// Owner decision 04/12/2026: web orders always pay with Mercado Pago, including a manually quoted shipping. If Mercado
// Pago is unavailable, the checkout sends the order by WhatsApp instead; it never falls back to bank transfer.
import * as whatsAppWorkflow from '../lib/orders/workflow.ts';
import * as deliveryChoice from '../lib/checkout/delivery-choice.ts';
import * as prices from '../lib/web-transfer-pricing.ts';
import { analyticsRenderStubs } from './fixtures/analytics-render-stubs.mjs';
import { mercadoPagoUiStubs } from './fixtures/mercadopago-ui-stubs.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import * as feedback from '../lib/checkout/feedback.ts';
const require = createRequire(import.meta.url);
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
function load(file, modules = {}, append = '') {
  if (file === 'app/checkout/page.tsx' && !modules['./checkout-summary-lines']) modules = { './checkout-summary-lines': load('app/checkout/checkout-summary-lines.tsx', modules), ...modules };
  modules = { ...analyticsRenderStubs, './feedback': feedback, ...modules };
  const exports = {};
  new Function('require', 'exports', ts.transpileModule(read(file) + append, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText)(n => Object.hasOwn(modules, n) ? modules[n] : require(n), exports);
  return exports;
}
const contract = load('lib/checkout/contract.ts', { '../orders/workflow.ts': whatsAppWorkflow });
const http = load('lib/checkout/http.ts', { './contract': contract });
const argentina = load('lib/checkout/argentina.ts', { './contract': contract });
const shipping = load('lib/checkout/shipping-http.ts', { './contract': contract, './argentina': argentina, './http': http });
const base = { operationKey: randomUUID(), customer: { fullName: 'Synthetic Buyer', phone: '3515550000' }, shipping: { method: 'pickup' }, items: [{ productId: randomUUID(), quantity: 1 }] };

test('the checkout contract accepts only Mercado Pago, and only while the server enables it', () => {
  const mp = { ...base, paymentMethod: 'mercadopago', priceMode: 'contado' };
  assert.equal(contract.parseCheckoutRequest(mp, { mercadopago: true }).paymentMethod, 'mercadopago');
  for (const options of [{}, { mercadopago: false }]) assert.throws(() => contract.parseCheckoutRequest(mp, options), /CHECKOUT_INVALID_REQUEST/);
  for (const options of [{}, { mercadopago: true }]) assert.throws(() => contract.parseCheckoutRequest({ ...base, paymentMethod: 'transfer' }, options), /CHECKOUT_INVALID_REQUEST/);
});

test('a manual shipping quotation is requested for Mercado Pago at the cash price, never for transfer', async () => {
  const quote = { ...base, shipping: { method: 'shipping', province: 'Córdoba', city: 'Synthetic', postalCode: '5000', address: 'Synthetic 1', carrier: 'Andreani' } };
  const post = body => new Request('http://127.0.0.1:3107/api/checkout/quotation', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3107', host: '127.0.0.1:3107' }, body: JSON.stringify(body) });
  const buyer = randomUUID(); let performed = 0;
  const deps = { authorize: async () => buyer, perform: async (who, input) => { performed++; assert.equal(input.priceMode, 'contado'); return { id: randomUUID(), status: 'requested', createsOrder: false }; }, mercadopagoEnabled: true };
  assert.equal((await shipping.handleShippingAction(post({ ...quote, paymentMethod: 'mercadopago', priceMode: 'contado' }), deps, 'request')).status, 200);
  for (const body of [{ ...quote, paymentMethod: 'transfer' }, { ...quote, paymentMethod: 'mercadopago' }, { ...quote, paymentMethod: 'mercadopago', priceMode: 'financiado' }])
    assert.equal((await shipping.handleShippingAction(post(body), deps, 'request')).status, 400);
  assert.equal((await shipping.handleShippingAction(post({ ...quote, paymentMethod: 'mercadopago', priceMode: 'contado' }), { ...deps, mercadopagoEnabled: false }, 'request')).status, 400);
  assert.equal(performed, 1);
  assert.match(read('app/api/checkout/quotation/route.ts'), /mercadopagoEnabled: isMercadoPagoEnabled\(process\.env\)/);
});

test('the payment choice only builds Mercado Pago requests and starts as «loading» until the server answers', () => {
  let initial;
  const hooks = { ...React, useState: value => { initial ??= value; return React.useState(value); } };
  const choice = load('components/checkout-payment-choice.tsx', { react: hooks, 'react/jsx-runtime': jsx, '@/lib/web-transfer-pricing': prices, '@/lib/products/commercial-pricing': { financedCftea: () => 0, MAX_INSTALLMENTS: 3 }, '@/app/checkout/checkout.module.css': { default: {} } });
  assert.deepEqual(choice.checkoutRequestPayment('mp-contado'), { paymentMethod: 'mercadopago', priceMode: 'contado' });
  assert.deepEqual(choice.checkoutRequestPayment('mp-cuotas'), { paymentMethod: 'mercadopago', priceMode: 'financiado' });
  renderToStaticMarkup(React.createElement(() => { choice.useMercadoPagoAvailable(); return null; }));
  assert.deepEqual(initial, { status: 'loading', installments: false });
  const source = read('components/checkout-payment-choice.tsx');
  assert.doesNotMatch(source, /"transfer"/);
  // Transfer never builds a web order request: it is sent by WhatsApp.
  assert.match(source, /export function checkoutRequestPayment\(payment: MercadoPagoPayment\)/);
  // A failed status request means Mercado Pago is unavailable (the WhatsApp fallback), never transfer.
  assert.match(source, /\.catch\(\(\) => \{ if \(active\) setAvailability\(\{ status: "unavailable", installments: false \}\); \}\)/);
});

const item = { productId: 'synthetic', name: 'Producto de prueba', slug: 'test', category: 'mates', price: 100, transferPrice: 75, quantity: 2, stock: 3 };
const sent = [];
const modules = { '@/lib/checkout/delivery-choice': deliveryChoice, '@/lib/orders/workflow': whatsAppWorkflow, '@/components/catalog/catalog-frame': { CatalogFrame: ({ children }) => React.createElement('main', null, children) }, './checkout.module.css': { default: {} }, '../checkout.module.css': { default: {} }, react: React, 'react/jsx-runtime': jsx, '@/components/cart-item-identity': { CartItemIdentity: () => null }, '@/store/cart-store': { useCartHydrated: () => true, useCartStore: () => ({ items: [item], totalItems: 2, subtotal: 200 }), cartItemKey: () => item.productId }, '@/lib/web-transfer-pricing': prices, '@/lib/catalog/public-product-visibility': { publicCategoryLabels: { mates: 'Mates' }, publicCategoryPaths: { mates: '/mates' } }, '@/lib/whatsapp': { buildCheckoutWhatsAppUrl: order => (sent.push(order), '/synthetic-whatsapp') }, 'next/navigation': { useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }, '@/lib/checkout/guest-client': {}, '@/lib/checkout/argentina': { ARGENTINA_PROVINCES: [] }, '@/components/checkout-captcha': { CheckoutCaptcha: () => null }, '@/services/orders': {} };
const renderCheckout = status => {
  const stubs = { ...mercadoPagoUiStubs['@/components/checkout-payment-choice'], useMercadoPagoAvailable: () => ({ status, installments: false }), CheckoutPaymentChoice: () => null };
  const Checkout = load('app/checkout/page.tsx', { ...mercadoPagoUiStubs, ...modules, '@/components/checkout-payment-choice': stubs }, '\nexport {CheckoutContent};').CheckoutContent;
  return renderToStaticMarkup(React.createElement(Checkout));
};

test('Mercado Pago down: the checkout offers to send the order by WhatsApp and does not offer transfer', () => {
  sent.length = 0;
  const html = renderCheckout('unavailable');
  assert.match(html, /<a[^>]*href="\/synthetic-whatsapp"[^>]*>Enviar pedido por WhatsApp<\/a>/);
  assert.match(html, /Mercado Pago no está disponible/);
  assert.doesNotMatch(html, /type="submit"/);
  assert.doesNotMatch(html, /transfer/i);
  assert.deepEqual(sent.at(-1).items, [item]);
  assert.equal(sent.at(-1).delivery.method, 'pickup');
  assert.equal(sent.at(-1).reason, 'mercadopago-no-disponible');
});

test('while the status loads the order cannot be created; once enabled it goes to Mercado Pago', () => {
  assert.match(renderCheckout('loading'), /<button type="submit"[^>]*disabled=""[^>]*>Continuar al pago con Mercado Pago/);
  const enabled = renderCheckout('enabled');
  assert.match(enabled, /<button type="submit"(?![^>]*disabled)[^>]*>Continuar al pago con Mercado Pago/);
  assert.doesNotMatch(enabled, /Enviar pedido por WhatsApp/);
  assert.doesNotMatch(renderCheckout('loading'), /transfer|Enviar pedido por WhatsApp/i);
});

test('an approved quotation is paid with Mercado Pago in one payment at the cash price', () => {
  const page = read('app/checkout/page.tsx');
  assert.match(page, /paymentMethod:"mercadopago",priceMode:"contado"/);
  assert.match(page, /approvedTotal !== null \? "Aceptar total y pagar con Mercado Pago"/);
  assert.match(page, /const payment: CheckoutPayment = approvedTotal === null && \(paymentChoice !== "mp-cuotas" \|\| mercadoPago\.installments\) \? paymentChoice : "mp-contado";/);
  assert.doesNotMatch(page, /"transfer"|transfieras|unsupportedPayment/i);
  assert.doesNotMatch(deliveryChoice.deliveryStepHref + deliveryChoice.deliveryChoiceHref?.('pickup'), /payment=/);
});

test('the WhatsApp order lists products at the cash price, the delivery and the buyer', () => {
  const whatsapp = load('lib/whatsapp.ts', { '@/lib/brand': { brand: { whatsapp: '3510000000' } }, '@/lib/web-transfer-pricing': prices });
  const url = whatsapp.buildCheckoutWhatsAppUrl({ items: [item], fullName: 'Synthetic Buyer', delivery: { method: 'shipping', address: 'Synthetic 1', city: 'Córdoba', province: 'Córdoba', postalCode: '5000', carrier: 'Andreani' }, shippingFee: 1500 });
  const text = decodeURIComponent(url.split('?text=')[1]);
  assert.match(url, /^https:\/\/wa\.me\/5493510000000\?text=/);
  assert.match(text, /^Hola SFSTORE, quiero hacer este pedido \(Mercado Pago no estaba disponible en la web\):/);
  assert.match(text, /- 2 x Producto de prueba - \$\s150/);
  assert.match(text, /Entrega: envío a Synthetic 1, Córdoba, Córdoba \(5000\) por Andreani/);
  assert.match(text, /Envío: \$\s1\.500/);
  assert.match(text, /Total de contado: \$\s1\.650/);
  assert.match(text, /Nombre: Synthetic Buyer/);
  const pickup = decodeURIComponent(whatsapp.buildCheckoutWhatsAppUrl({ items: [item], fullName: '', delivery: { method: 'pickup' }, shippingFee: null }).split('?text=')[1]);
  assert.match(pickup, /Entrega: retiro en el local\nTotal de contado: \$\s150$/);
  assert.equal(whatsapp.buildCartWhatsAppMessage, undefined);
});

test('transfer (owner 10/12/2026): the order goes by WhatsApp with the buyer data and never creates a web order', () => {
  const whatsapp = load('lib/whatsapp.ts', { '@/lib/brand': { brand: { whatsapp: '3510000000' } }, '@/lib/web-transfer-pricing': prices });
  const text = decodeURIComponent(whatsapp.buildCheckoutWhatsAppUrl({ reason: 'transferencia', items: [item], fullName: 'Synthetic Buyer', phone: '3510000001', email: 'buyer@example.test', delivery: { method: 'pickup' }, shippingFee: null }).split('?text=')[1]);
  assert.match(text, /^Hola SFSTORE, quiero hacer este pedido y pagarlo por transferencia:\n- 2 x Producto de prueba - \$\s150\nEntrega: retiro en el local\nTotal de contado: \$\s150\nNombre: Synthetic Buyer\nTeléfono: 3510000001\nEmail: buyer@example.test$/);
  const page = read('app/checkout/page.tsx');
  const submit = page.slice(page.indexOf('const handleSubmit'), page.indexOf('ensureGuestCheckoutSession(captchaToken)'));
  assert.match(submit, /!validateForm\(\)[\s\S]*if \(payment === "transferencia"\) \{ countOrderPlaced\("whatsapp"\); window\.open\(whatsAppOrderUrl\("transferencia"\), "_blank", "noopener,noreferrer"\); return; \}/);
  assert.match(page, /payment === "transferencia" \? "Enviar pedido por WhatsApp"/);
});
