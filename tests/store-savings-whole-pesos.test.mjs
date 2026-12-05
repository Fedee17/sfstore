import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';
import * as prices from '../lib/web-transfer-pricing.ts';
import * as pricing from '../lib/pricing.ts';

// Owner review 05/12/2026: «Ahorrás» is the gap between the two whole-peso prices the buyer sees, never cents.
const require = createRequire(import.meta.url);
function loadPanel() {
  const js = ts.transpileModule(readFileSync(new URL('../components/product-price-panel.tsx', import.meta.url), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const modules = { '@/lib/web-transfer-pricing': prices, '@/lib/pricing': pricing, '@/lib/products/payment-prices': { isValidPaymentPrices: () => true } };
  const out = {};
  new Function('require', 'exports', js)(id => modules[id] ?? (id.endsWith('.module.css') ? { default: {} } : require(id)), out);
  return out;
}
const { getProductPriceDisplay } = loadPanel();
const plain = value => value.replace(/\s/g, ' ');

test('saving is the difference of the displayed whole-peso prices', () => {
  const display = getProductPriceDisplay({ list: 101333.33, cash: 76000 });
  assert.equal(plain(display.list), '$ 101.334');
  assert.equal(plain(display.cash), '$ 76.000');
  assert.equal(plain(display.savings), '$ 25.334');
  assert.equal(plain(getProductPriceDisplay({ list: 98666.67, cash: 74000.5 }).savings), '$ 24.666');
});

test('whole prices keep their exact saving', () => {
  assert.equal(plain(getProductPriceDisplay({ list: 120000, cash: 90000 }).savings), '$ 30.000');
});

test('a discount under one peso still shows exact amounts so the saving is never zero', () => {
  const display = getProductPriceDisplay({ list: 100.6, cash: 100.2 });
  assert.equal(plain(display.list), '$ 100,60');
  assert.equal(plain(display.cash), '$ 100,20');
  assert.equal(plain(display.savings), '$ 0,40');
});
