// The product sheet prices from the cost (owner decision 21/12/2026): with a cost and its %, contado and lista are
// derived on screen exactly as the database derives them; without a %, the list follows the typed contado.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pricingFormHarness } from './fixtures/component-gallery-render.mjs';
import { cashPriceFromCost, listPriceFromCash } from '../lib/products/commercial-pricing.ts';

const prices = h => [h.input('transferPrice').props.value, h.input('price').props.value];
const derived = (cost, markup) => { const cash = cashPriceFromCost(cost, markup); return [String(cash), String(listPriceFromCash(cash))]; };

test('without a %, the sheet opens with the prices charged today and the list follows a typed contado', () => {
  // The cash field opens with the price the store charges: 75% of list in whole pesos while the stored value is not approved.
  const h = pricingFormHarness();
  assert.deepEqual(prices(h), ['16500', '21999']);
  assert.deepEqual(prices(pricingFormHarness({ approved: true })), ['16500', '21999']);
  h.change('cost', '20000');
  assert.deepEqual(prices(h), ['16500', '21999'], 'a cost alone never moves hand-set prices');
  h.change('transferPrice', '13500');
  assert.deepEqual(prices(h), ['13500', String(listPriceFromCash(13500))]);
  h.change('price', '19999');
  assert.deepEqual(prices(h), ['13500', '19999'], 'a list typed by hand is kept');
  assert.equal(h.input('transferPrice').props.readOnly, false);
  assert.equal(h.input('markupPercent').props.value, '');
});

test('with a cost and a %, both prices are derived, read-only and follow every cost change', () => {
  const h = pricingFormHarness({ markup: 40 });
  assert.deepEqual(prices(h), derived(10000, 40));
  assert.equal(h.input('transferPrice').props.readOnly, true);
  assert.equal(h.input('price').props.readOnly, true);
  h.change('cost', '66700');
  assert.deepEqual(prices(h), ['93400', String(listPriceFromCash(93400))]);
  h.change('markupPercent', '33.3');
  assert.deepEqual(prices(h), derived(66700, 33.3));
  assert.doesNotMatch(h.render(), /Usar estos precios/, 'no calculator suggestions over a %');
});

test('typing a % prices at once; clearing it keeps the last prices, now by hand', () => {
  const h = pricingFormHarness();
  h.change('markupPercent', '50');
  assert.deepEqual(prices(h), derived(10000, 50));
  h.change('markupPercent', '');
  assert.deepEqual(prices(h), derived(10000, 50));
  assert.equal(h.input('transferPrice').props.readOnly, false);
});

test('a % without a valid cost leaves the prices by hand and says what is missing', () => {
  const h = pricingFormHarness({ markup: 40 });
  for (const value of ['', '0', '-1']) {
    h.change('cost', value);
    assert.deepEqual(prices(h), ['16500', '21999']);
    assert.equal(h.input('transferPrice').props.readOnly, false);
    assert.match(h.render(), /Cargá un costo mayor a cero/);
  }
});

test('a family SKU keeps its family list without a % and gets its own list with one', () => {
  const plain = pricingFormHarness({ family: true });
  assert.equal(plain.input('price').props.readOnly, true);
  plain.change('transferPrice', '15000');
  assert.equal(plain.input('price').props.value, '21999');
  const priced = pricingFormHarness({ family: true, markup: 40 });
  assert.deepEqual(prices(priced), derived(10000, 40));
});

test('a dollar product shows its cost and % read-only and never sends the %', () => {
  const h = pricingFormHarness({ usd: true, markup: 50 });
  assert.equal(h.input('cost').props.readOnly, true);
  assert.equal(h.input('markupPercent'), undefined);
  assert.deepEqual(prices(h), derived(10000, 50));
  assert.match(h.render(), /se cambia en Dólar/);
});

test('the old perfume shortcut and the hand-applied list are gone', () => {
  const html = pricingFormHarness().render();
  assert.doesNotMatch(html, /Usar costo \+ 40 %|Aplicar precio de lista|perfumePricePolicy|listPriceCalculation/);
});
