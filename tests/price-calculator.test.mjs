import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';

// Approved admin price calculator (Codex, 26/11/2026). Synthetic amounts only; nothing is saved.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const nodeRequire = createRequire(import.meta.url), cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {}; cache.set(file, exports);
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  const local = id => { const base = id.startsWith('@/') ? resolve(root, id.slice(2)) : resolve(dirname(file), id); return [base, base + '.ts', base + '.tsx'].find(p => /\.tsx?$/.test(p) && existsSync(p)); };
  new Function('require', 'exports', code)(id => id === 'react' ? React : id === 'react/jsx-runtime' ? jsx : id.startsWith('.') || id.startsWith('@/') ? load(local(id)) : nodeRequire(id), exports);
  return exports;
}
const pricing = load(resolve(root, 'lib/products/commercial-pricing.ts'));
const model = load(resolve(root, 'components/admin/products/price-preview-model.ts'));
const { PriceCalculatorPreview } = load(resolve(root, 'components/admin/products/price-calculator-preview.tsx'));
const B = BigInt;
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/ /g, ' ').replace(/\s+/g, ' ');

test('without an explicit profit the calculator keeps the 50% rule for existing callers', () => {
  const r = pricing.calculateCommercialPrices({ cost: '10000', fixedCost: '0', sellingCostPpm: B(0) });
  assert.equal(r.cashCents, B(1530000));
  assert.equal(r.financedCents, B(1770000));
});

test('approved example with the 15% budget for 3 installments: cost $40.000 and profit $15.000 → lista $64.800 (3 × $21.600), contado $56.100', () => {
  const costs = model.readCosts({ purchase: '40000', acquisition: '', selling: '' });
  const target = model.profitTarget(costs.total, { unit: 'money', value: '15000' });
  assert.equal(target.counterpart, '37,5');
  const preview = model.makePricePreview({ transferRate: '', overrides: {} }, costs, target.cents);
  assert.equal(preview.list.price, B(6480000));
  assert.equal(preview.cash.price, B(5610000));
  for (const method of [...preview.list.results, ...preview.cash.results]) assert.ok(method.profitCents >= B(1500000), method.id);
  assert.equal(model.profitTarget(costs.total, { unit: 'percent', value: '37,5' }).cents, B(1500000));
});

test('manual adjustments replace the suggestion; invalid or zero amounts leave no price to apply', () => {
  const costs = model.readCosts({ purchase: '40000', acquisition: '1000', selling: '500' });
  assert.equal(costs.total, B(4150000));
  const target = model.profitTarget(costs.total, { unit: 'money', value: '15000' }).cents;
  const preview = model.makePricePreview({ transferRate: '', overrides: { list: '65000' } }, costs, target);
  assert.equal(preview.list.price, B(6500000));
  assert.equal(preview.list.suggestion, B(6660000));
  assert.equal(preview.cash.price, B(5760000));
  for (const list of ['0', 'abc']) assert.equal(model.makePricePreview({ transferRate: '', overrides: { list } }, costs, target).list.price, null);
  assert.throws(() => model.readCosts({ purchase: '-1', acquisition: '', selling: '' }));
});

test('the price row offers the suggestion once and keeps fees and costs folded (owner mockup 21/12)', () => {
  const html = renderToStaticMarkup(React.createElement(PriceCalculatorPreview, { purchase: '40000', onPurchaseChange() {}, onApply() {}, onKeep() {} }));
  const t = text(html);
  for (const expected of ['¿Cuánto te costó?', '¿Cuánto querés ganar?', 'O en % sobre el costo', 'Para ganar lo que querés', '$ 56.100', 'contado', '$ 64.800', 'lista', 'Usar estos precios', 'Gastos y comisiones', 'Sin gastos extra']) {
    assert.ok(t.includes(expected), expected);
  }
  assert.doesNotMatch(html, /<details[^>]*open/);
  assert.equal((t.match(/¿Cuánto te costó\?/g) ?? []).length, 1, 'the cost is asked once');
});

test('typed prices are told in what they leave; a loss or less than wanted is said plainly', () => {
  const render = props => text(renderToStaticMarkup(React.createElement(PriceCalculatorPreview, { purchase: '40000', onPurchaseChange() {}, onApply() {}, onKeep() {}, ...props })));
  const fine = render({ prices: { list: '64800', cash: '56100' }, current: { list: B(6480000), cash: B(5610000) } });
  assert.match(fine, /Te quedan \$\s?\d/);
  assert.doesNotMatch(fine, /Usar estos precios/, 'no suggestion when the typed prices are the suggestion');
  assert.doesNotMatch(fine, /Volver a los precios de hoy/);
  const loss = render({ prices: { list: '42000', cash: '40000' }, current: { list: B(6480000), cash: B(5610000) } });
  assert.match(loss, /Perdés \$\s?\d/);
  assert.match(loss, /Volver a los precios de hoy/);
  const low = render({ prices: { list: '60000', cash: '52000' }, current: { list: B(6480000), cash: B(5610000) } });
  assert.match(low, /Es menos de lo que querías ganar/);
  // The form's own cost field replaces the calculator's.
  const slot = render({ cost: React.createElement('input', { name: 'cost' }) });
  assert.doesNotMatch(slot, /¿Cuánto te costó\?/);
});

test('installments and cash saving read the same whole pesos', () => {
  assert.equal(text(model.installmentText(B(6480000))), '3 de $ 21.600');
  assert.deepEqual(model.cashSaving(B(6480000), B(5610000)), { cents: B(870000), percentage: 13.43 });
  assert.equal(model.cashSaving(B(5610000), B(5610000)), undefined);
  assert.equal(model.methodShortName('mercadopago-3'), '3 cuotas');
  assert.equal(model.methodShortName('mercadopago-1'), '1 pago');
});

test('the 15% budget sets the list price while the real Mercado Pago costs stay separate; a higher real cost prevails', () => {
  const table = pricing.SFSTORE_PAYMENT_COSTS;
  assert.equal(table.financedBudgetPpm, B(150000));
  assert.deepEqual(table.financed.map(pricing.effectiveRatePpm), [B(113135), B(145805)]); // real rates, IVA included
  const r = pricing.calculateCommercialPrices({ cost: '40000', fixedCost: '0', sellingCostPpm: B(0), desiredProfitCents: B(1500000) });
  assert.equal(r.financedRatePpm, B(150000));
  assert.equal(r.financedCents, B(6480000));
  // Records keep the real fee: 3 installments on $64.800 cost $9.448,16, not the budgeted $9.720.
  assert.equal(r.modalities.find(m => m.id === 'mercadopago-3').feeCents, B(944816));
  const pricier = { ...table, financed: [{ ...table.financed[1], commissionPpm: B(150000) }] }; // 18,15% real
  assert.equal(pricing.calculateCommercialPrices({ cost: '40000', fixedCost: '0', sellingCostPpm: B(0), desiredProfitCents: B(1500000) }, pricier).financedRatePpm, B(181500));
  for (const financedBudgetPpm of [B(-1), B(1000000)]) assert.throws(() => pricing.calculateCommercialPrices({ cost: '1', fixedCost: '0', sellingCostPpm: B(0) }, { ...table, financedBudgetPpm }));
});
