import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import { analyticsRenderStubs } from './fixtures/analytics-render-stubs.mjs';
import { loadProductDetailUi } from './fixtures/product-detail-render.mjs';
import * as commercialPricing from '../lib/products/commercial-pricing.ts';
import * as web from '../lib/web-transfer-pricing.ts';

// Product-page price presentation in Mercado Libre order (owner, 03/12/2026): the cash price first, then the list
// price in installments as «Otra opción de compra», wired to the existing list / transfer prices.
const require = createRequire(import.meta.url);
function load(file, overrides = {}, globals = {}) {
  const modules = { ...analyticsRenderStubs, react: React, 'react/jsx-runtime': jsx, ...overrides };
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', ...Object.keys(globals), code)(id => modules[id] ?? require(id), exports, ...Object.values(globals));
  return exports;
}
const ui = loadProductDetailUi(load, { '@/lib/whatsapp': { getProductWhatsAppLink: () => '/synthetic' } });
const { ProductPriceOptions, INITIAL_PAYMENT_OPTION } = ui['@/components/product-price-options'];
const { getPublishedPaymentPrices, paymentPricesFromCalculator } = ui['@/lib/products/payment-prices'];
// Products as the catalog delivers them under today's database policy: cash = 75% of list.
const published = price => { try { return getPublishedPaymentPrices({ price, transferPrice: web.getWebTransferPrice(price) }); } catch { return null; } };
const options = ({ price, ...props }) => renderToStaticMarkup(React.createElement(ProductPriceOptions, { prices: published(price), installments: null, payment: 'cash', onPaymentChange: () => {}, ...props }));
const text = html => html.replace(/<[^>]+>/g, '').replace(/ /g, ' ');
const checkMark = /scale-105 bg-\[var\(--boutique-olive\)\] text-white/g;

test('cash price first: the struck list price, the published cash (transfer) price and the saving', () => {
  const html = options({ price: 17700, installments: 3 });
  assert.match(text(html), /Precio de lista: \$ 17\.700Precio de contado\$ 13\.275Ahorrás\$ 4\.425Otra opción de compra/);
  assert.ok(html.indexOf('variant-transfer-price') < html.indexOf('variant-list-price'));
  assert.doesNotMatch(text(html), /sin interés/i);
});

test('while installments are disabled only the cash price shows, with no option to choose', () => {
  const html = options({ price: 17700 });
  assert.doesNotMatch(html, /cuotas|price-installments|price-cftea|variant-list-price|Otra opción de compra|disabled/);
  assert.equal((html.match(/<input type="radio"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /✓/);
  assert.match(text(html), /Precio de lista: \$ 17\.700Precio de contado\$ 13\.275Ahorrás\$ 4\.425/);
});

test('enabled installments: «Otra opción de compra» with the list price in whole-peso installments and the CFTEA', () => {
  assert.match(text(options({ price: 17700, installments: 3 })), /Otra opción de compra✓\$ 17\.700Mismo precio en 3 cuotas de \$ 5\.900CFTEA: [\d.]+,\d{2}%$/);
  // Owner rule: no cents and no «aprox.»; a list price that does not split evenly rounds the installment up.
  const uneven = text(options({ price: 10000, installments: 3 }));
  assert.match(uneven, /Mismo precio en 3 cuotas de \$ 3\.334CFTEA/);
  assert.doesNotMatch(uneven, /aprox|,33/);
  assert.equal((options({ price: 10000, installments: 3 }).match(/<input type="radio"/g) ?? []).length, 2);
});

test('the chosen option shows the check; a family before choosing a variant reads «Desde»', () => {
  const cash = options({ price: 100, installments: 3 });
  const installments = options({ price: 100, installments: 3, payment: 'installments' });
  assert.equal((cash.match(checkMark) ?? []).length, 1);
  assert.ok(cash.search(checkMark) < cash.indexOf('Otra opción de compra'));
  assert.ok(installments.search(checkMark) > installments.indexOf('Otra opción de compra'));
  assert.match(text(options({ price: 100, from: true, installments: 3 })), /Desde \$ 75.*Desde \$ 100/);
});

test('the cash box sheen is the shared repeating one', () => {
  assert.match(options({ price: 100 }), /<span class="cashShineLoop [^"]*bg-\[var\(--boutique-soft\)\]/);
});

test('cents keep the existing display rounding; invalid prices ask for a quote and offer no option', () => {
  const html = text(options({ price: 129333.67 }));
  assert.match(html, /\$ 129\.334/); assert.match(html, /\$ 97\.001/); assert.match(html, /Ahorrás\$ 32\.333,42/);
  for (const price of [null, 0, -1, Number.NaN, Infinity, '100']) {
    const invalid = options({ price, installments: 3 });
    assert.match(invalid, /Precio a confirmar/); assert.doesNotMatch(invalid, /radio|NaN|\$\s*0/);
  }
});

test('the saving is the difference between list and cash prices, e.g. the admin calculator proposal', () => {
  const proposal = paymentPricesFromCalculator(commercialPricing.calculateCommercialPrices({ cost: '10000', fixedCost: '0', sellingCostPpm: 0n }));
  assert.deepEqual(proposal, { list: 17700, cash: 15300 });
  // Res. 4/2025: with installments the page adds the CFTEA (here 142,33%) to the price, number and amount of installments.
  assert.match(text(options({ prices: proposal, installments: 3 })), /Precio de lista: \$ 17\.700Precio de contado\$ 15\.300Ahorrás\$ 2\.400Otra opción de compra✓\$ 17\.700Mismo precio en 3 cuotas de \$ 5\.900CFTEA: 142,33%$/);
  for (const prices of [{ list: 100, cash: 120 }, { list: 100, cash: 0 }, { list: Number.NaN, cash: 1 }, null]) {
    assert.match(options({ prices }), /Precio a confirmar/);
  }
  assert.doesNotMatch(text(options({ prices: { list: 100, cash: 100 } })), /Ahorrás|Precio de lista:/);
});

test('cash, the most frequent purchase, starts selected', () => {
  assert.equal(INITIAL_PAYMENT_OPTION, 'cash');
});

test('a product whose cash price is missing or above its list price asks for a quote', () => {
  assert.equal(getPublishedPaymentPrices({ price: 17700 }), null);
  assert.equal(getPublishedPaymentPrices({ price: 17700, transferPrice: null }), null);
  assert.equal(getPublishedPaymentPrices({ price: 17700, transferPrice: 17800 }), null);
  assert.deepEqual(getPublishedPaymentPrices({ price: 17700, transferPrice: 15300 }), { list: 17700, cash: 15300 });
});

test('Agregar al carrito works with either option, starting from cash', () => {
  const product = { id: 'p', name: 'Producto sintético', slug: 'p', kind: 'simple', category: 'mates', price: 17700, transferPrice: 13275, stock: 2, featured: false, imagePlaceholder: 'P', shortDescription: '' };
  const render = (payment, extra = {}, installments = 3) => {
    let added = 0;
    const store = { useCartStore: select => select({ items: [], addItem: () => { added++; } }), cartItemKey: item => item.id };
    const { ProductActions } = load('app/producto/[slug]/product-actions.tsx', {
      ...ui, react: { ...React, useState: init => [payment === undefined ? (typeof init === 'function' ? init() : init) : payment, () => {}] }, '@/store/cart-store': store,
      '@/components/add-to-cart-button': load('components/add-to-cart-button.tsx', { ...ui, '@/store/cart-store': store }),
    });
    return renderToStaticMarkup(React.createElement(ProductActions, { product: { ...product, ...extra }, installments }));
  };
  for (const html of [render(undefined), render('cash'), render('installments'), render(undefined, {}, null)]) {
    assert.match(html, /<button type="button"[^>]*>.*Agregar al carrito/);
    assert.doesNotMatch(html, /<button type="button" disabled=""|todavía no está habilitado/);
  }
  assert.equal((render(undefined).match(/checked=""/g) ?? []).length, 1);
  assert.match(render(undefined, { stock: 0 }), /Consultar disponibilidad/);
});

test('production never advertises installments; a development server can preview them on request', () => {
  const installments = env => load('lib/payments/installments.ts', { '@/lib/products/commercial-pricing': commercialPricing }, { process: { env } });
  assert.equal(installments({ NODE_ENV: 'production' }).getPublicInstallments(true), null);
  assert.equal(installments({ NODE_ENV: 'development' }).getPublicInstallments(false), null);
  assert.equal(installments({ NODE_ENV: 'development' }).getPublicInstallments(true), 3);
});

test('the obsolete comparison with the Codex mockup is gone', () => {
  for (const file of ['app/producto/[slug]/page.tsx', 'app/producto/[slug]/product-actions.tsx', 'lib/products/payment-prices.ts', 'components/product-price-options.tsx']) {
    assert.doesNotMatch(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), /vistaPreviaPrecios|APPROVED_MOCKUP_PRICES|showCftea|reference\?:/);
  }
});
