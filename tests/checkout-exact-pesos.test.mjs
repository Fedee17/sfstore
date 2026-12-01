import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import * as pricing from '../lib/web-transfer-pricing.ts';

// Audit M1 (owner request 01/12): the checkout total showed «$ 72.000,00» while the rest of the store shows «$ 72.000».
// Exact amounts keep their cents only when they have them, so a transfer amount is never rounded away.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');
const nbsp=s=>s.replace(/ /g,' ');

test('exact amounts drop ",00" but keep real cents',()=>{
 assert.equal(nbsp(pricing.formatExactPesos(72000)),'$ 72.000');
 assert.equal(nbsp(pricing.formatExactPesos(72000.5)),'$ 72.000,50');
 assert.equal(nbsp(pricing.formatExactPesos(1234.56)),'$ 1.234,56');
});

test('checkout, receipt and price panel share the exact-amount formatter',()=>{
 for(const file of ['app/checkout/page.tsx','app/checkout/exito/page.tsx','components/product-price-panel.tsx']){
  const code=source(file);
  assert.match(code,/formatExactPesos/,file);
  assert.doesNotMatch(code,/new Intl\.NumberFormat\(/,file);
 }
});
