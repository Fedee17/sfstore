import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { brand } from '../lib/brand.ts';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Owner, 10/12: buyers did not understand how delivery works; the store states the real promises.
test('brand holds the delivery promises once', () => {
  assert.match(brand.delivery.pickup, /mismo día.*horario del local/);
  assert.match(brand.delivery.dispatch, /13 hs.*día hábil.*ese día.*día hábil siguiente/);
  assert.match(brand.delivery.transit, /Andreani.*2 a 5 días hábiles/);
  assert.match(brand.delivery.tracking, /seguimiento.*WhatsApp/);
  assert.match(brand.delivery.branch, /sucursal de Andreani.*WhatsApp/);
});

test('product, checkout, receipt and help read the promises from brand', () => {
  for (const path of ['components/product-purchase-summary.tsx', 'app/checkout/entrega/page.tsx', 'app/checkout/page.tsx', 'app/checkout/exito/page.tsx', 'app/ayuda/page.tsx']) {
    const source = read(path);
    assert.match(source, /brand\.delivery\.pickup/, path);
    assert.doesNotMatch(source, /Esperá la confirmación del local|Esperá el aviso|no contrata el transporte|plazos de entrega se consultan|No se garantiza disponibilidad inmediata/, path);
  }
  for (const path of ['components/product-purchase-summary.tsx', 'app/checkout/page.tsx', 'app/ayuda/page.tsx']) {
    const source = read(path);
    assert.match(source, /brand\.delivery\.dispatch/, path);
    assert.match(source, /brand\.delivery\.transit/, path);
  }
  assert.match(read('app/ayuda/page.tsx'), /¿Cómo sigo mi envío\?[\s\S]*brand\.delivery\.tracking/);
  assert.match(read('app/ayuda/page.tsx'), /brand\.delivery\.branch/);
});
