import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {stockFixture} from './fixtures/stock-health-data.mjs';
import {coverageDaysLabel,stockCoverageById,STOCK_RISK_DAYS} from '../lib/admin/stock-health.ts';

const source=(path)=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('stock health exposes every SKU coverage, not only the top risk list',()=>{
  const f=stockFixture();
  f.product('fast',{available:2});f.sale('fast',{quantity:30});
  f.product('slow',{available:30});f.sale('slow',{quantity:3});
  f.product('still',{available:4});
  const coverage=stockCoverageById(f.run());
  assert.equal(coverage.get('fast').coverageDays,2);
  assert.equal(coverage.get('slow').coverageDays,300);
  assert.equal(coverage.get('still').coverageDays,null);
  assert.equal(coverage.get('still').soldUnits,0);
  assert.equal(coverage.get('fast').risk,true);
  assert.equal(coverage.get('slow').risk,false);
});

test('coverage label floors days and keeps tiny values readable',()=>{
  assert.equal(coverageDaysLabel(2.97),'2,9 días');
  assert.equal(coverageDaysLabel(1),'1 día');
  assert.equal(coverageDaysLabel(0.05),'menos de 0,1 días');
});

test('the risk filter keeps the 10-day rule (fastest first, fail closed) in tests/stock-replenish.test.mjs',()=>{
  assert.equal(STOCK_RISK_DAYS,10);
  const lib=source('lib/admin/stock-replenish.ts');
  assert.match(lib,/risk: `Alcanza menos de \$\{STOCK_RISK_DAYS\} días`/);
});

test('availability screen shows coverage per SKU and fails closed when sales cannot be read',()=>{
  assert.match(source('components/admin/inventory-availability.tsx'),/getStockHealth\(\)\.catch\(\(\) => null\)/);
  const ui=source('components/admin/inventory/stock-replenish.tsx'),lib=source('lib/admin/stock-replenish.ts');
  assert.match(lib,/alcanza" : "Alcanza"\} para \$\{days\}|Alcanza para \$\{days\}/);
  assert.match(lib,/days = item\.coverageDays === null \? "" : coverageDaysLabel\(item\.coverageDays\)/);
  assert.match(lib,/Sin ventas en 30 días/);
  assert.match(ui,/No pudimos calcular cuántos días alcanza el stock/);
});
