import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import * as commercialPricing from '../lib/products/commercial-pricing.ts';
import * as web from '../lib/web-transfer-pricing.ts';
import * as categories from '../lib/catalog/public-product-visibility.ts';

// Checkout presentation approved by the owner on 03/12/2026: Mercado Pago replaces the transfer choice, each option leads
// with its total like the product page, installments read «Hasta 3 cuotas» in whole pesos on what Mercado Pago charges,
// the steps form an animated path and paying cash shows the discount as an amount.
const require = createRequire(import.meta.url);
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const cssModule = { default: new Proxy({}, { get: (_, name) => name }) };
function load(file, modules = {}, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', ...Object.keys(globals), code)(id => modules[id] ?? (id.endsWith('.module.css') ? cssModule : require(id)), exports, ...Object.values(globals));
  return exports;
}
const choiceModule = (env = { NODE_ENV: 'production' }) => load('components/checkout-payment-choice.tsx', {
  react: React, 'react/jsx-runtime': jsx, '@/lib/web-transfer-pricing': web, '@/lib/products/commercial-pricing': commercialPricing,
}, { process: { env } });
const { CheckoutPaymentChoice, installmentLines } = choiceModule();
const text = html => html.replace(/<[^>]+>/g, '|').replace(/ /g, ' ').replace(/\|+/g, '|');
const choice = props => renderToStaticMarkup(React.createElement(CheckoutPaymentChoice,
  { value: 'mp-contado', onChange: () => {}, cashTotal: 67425, listTotal: 89900, shipping: 0, installments: true, ...props }));

test('Mercado Pago cash first and selected, then up to 3 installments, then transfer at the cash price', () => {
  const html = choice();
  assert.equal((html.match(/<button/g) ?? []).length, 3);
  assert.match(text(html), /Hasta 3 cuotas[\s\S]*\|Transferencia\|✓\|\$ 67\.425\|Precio de contado\|Te pasamos los datos por WhatsApp\.\|/);
  assert.match(text(html), /Mercado Pago · 1 pago\|✓\|\$ 67\.425\|Precio de contado · \|Ahorrás \$ 22\.475\|Dinero en cuenta, débito o crédito\.\|/);
  assert.match(text(html), /Mercado Pago · Hasta 3 cuotas\|✓\|\$ 89\.900\|3 cuotas de \$ 29\.967\| o \|2 de \$ 44\.950\|Mismo precio con tarjeta de crédito\.\|CFTEA: \|3 cuotas 486,79%\| · \|2 cuotas 937,50%\|/);
  assert.ok(html.indexOf('aria-pressed="true"') < html.indexOf('Hasta 3 cuotas'));
  assert.equal((choice({ installments: false }).match(/<button/g) ?? []).length, 2);
  assert.match(read('app/checkout/page.tsx'), /=== "installments" \? "mp-cuotas" : "mp-contado"/);
});

test('installments are whole pesos, rounded up, on the list price plus shipping', () => {
  assert.deepEqual(installmentLines(10000, 10000).map(p => [p.installments, p.amount]), [[3, 3334], [2, 5000]]);
  const html = text(choice({ cashTotal: 7500, listTotal: 10000, shipping: 2001 }));
  assert.match(html, /\$ 12\.001\|3 cuotas de \$ 4\.001\| o \|2 de \$ 6\.001/);
  assert.doesNotMatch(html, /,\d\d\|/);
});

test('only a development server previews installments on request', () => {
  const source = read('components/checkout-payment-choice.tsx');
  assert.match(source, /process\.env\.NODE_ENV === "development" && new URLSearchParams\(window\.location\.search\)\.get\("vistaPreviaCuotas"\) === "1"/);
});

test('delivery and payment share one option card; steps are an animated path that rests under reduced motion', () => {
  const page = read('app/checkout/page.tsx');
  assert.equal(page.match(/<CheckoutChoice /g)?.length, 2);
  assert.match(page, /highlight="Sin cargo"/);
  assert.match(page, /<li><strong>Confirmamos tu pedido<\/strong>/);
  const css = read('app/checkout/checkout.module.css');
  assert.match(css, /\.steps > li:not\(:last-child\)::after \{ content: "";/);
  const motion = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference) {\n  .steps'));
  assert.match(motion.slice(0, motion.indexOf('\n}')), /stepPath[^;]*, stepFlow [^;]*infinite;/);
  assert.doesNotMatch(css, /\.paymentTotal|installmentAmount|paymentCftea/);
});

test('paying cash, the summary shows the discount as an amount; with list prices it does not', () => {
  const { CheckoutSummaryLines } = load('app/checkout/checkout-summary-lines.tsx', {
    react: React, 'react/jsx-runtime': jsx, '@/lib/web-transfer-pricing': web, '@/lib/catalog/public-product-visibility': categories,
    '@/components/cart-item-identity': { CartItemIdentity: ({ item }) => React.createElement('span', null, item.name) },
    '@/store/cart-store': { cartItemKey: item => item.productId },
  });
  const items = [{ productId: 'p', name: 'Producto sintético', category: 'perfumes', price: 89900, transferPrice: 67425, quantity: 1 }];
  const summary = listPrices => text(renderToStaticMarkup(React.createElement(CheckoutSummaryLines, { items, totalItems: 1, subtotal: 89900, listPrices })));
  assert.match(summary(false), /Subtotal de lista\|\$ 89\.900\|Descuento por pago de contado\|− \$ 22\.475\|Productos a precio de contado\|\$ 67\.425/);
  assert.doesNotMatch(summary(true), /Descuento/);
});

test('buyer details read large: short title, larger labels and fields, and the phone says it is for WhatsApp', () => {
  const page = read('app/checkout/page.tsx');
  assert.match(page, /<h2>Tus datos<\/h2>\s*<p className=\{`\$\{styles\.muted\} mt-1`\}>Sin registro ni contraseña\.<\/p>/);
  assert.match(page, /hint: "Te avisamos por WhatsApp\."/);
  // The hint describes the input until an error replaces it.
  assert.match(page, /aria-describedby=\{errors\[name\] \? `error-\$\{name\}` : extra\.hint \? `hint-\$\{name\}` : undefined\}/);
  assert.match(page, /errors\[name\] \? <span id=\{`error-\$\{name\}`\}[^\n]*: extra\.hint \? <span id=\{`hint-\$\{name\}`\} className=\{styles\.fieldHint\}>/);
  const css = read('app/checkout/checkout.module.css');
  assert.match(css, /\.panel h2 \{ font-size: 1\.4375rem;/);
  assert.match(css, /\.field > :is\(span, label\):first-child \{ font-size: 1rem; font-weight: 700;/);
  assert.match(css, /\.field :is\(input, select\) \{ width: 100%; min-height: 56px;[^}]*font-size: 1\.0625rem;/);
});
