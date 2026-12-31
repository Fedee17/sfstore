// Informes speaks the owner's language: one vocabulary, no technical jargon, periods kept apart. Owner request
// 22/12/2026: «¿cómo me fue?» first, sections from most to least useful, plain labels, whole pesos, one chart accent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const page = read('app/admin/analytics/page.tsx');
const summary = read('components/admin/analytics/month-summary.tsx');
const rotation = read('app/admin/analytics/rotacion/page.tsx');
const strip = text => text.replace(/^\s*\/\/.*$/gm, '').replace(/className="[^"]*"/g, '');
const visible = strip(page + summary);

test('a sale is a sale only once paid: no «ventas confirmadas», «por cobrar» or money-in-the-month mixing', () => {
  for (const label of ['Vendiste', 'ganaste', 'Compras del mes', 'Cómo te pagaron', 'De dónde sale la ganancia', 'Notas sobre los datos', 'Pedidos sin pagar', 'No cuentan como venta hasta que se paguen']) {
    assert.ok(visible.includes(label), label);
  }
  for (const gone of ['Ventas confirmadas', 'Por cobrar', 'Cobrado en el mes', 'de ventas de otros meses', 'cashIn', 'Margen bruto']) assert.ok(!visible.includes(gone), gone);
});

test('«¿cómo me fue?» comes first, then the six months, what sold, payments and the profit detail', () => {
  const order = ['<MonthSummary', '<TrendChart', '<SalesBreakdownChart', 'Cómo te pagaron', 'De dónde sale la ganancia', 'Notas sobre los datos'].map(mark => page.indexOf(mark));
  assert.ok(order.every(index => index > 0), String(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(summary, /changeText\(c\.sales, previous\)/, 'the comparison with the previous month is in the first card');
  assert.doesNotMatch(page, /<Rotation|<Heatmap|Últimos días/, 'rotation and hours live in their own tab');
});

test('every amount is in whole pesos', () => {
  for (const [name, text] of [['page', page], ['summary', summary], ['rotation', rotation], ['breakdown', read('components/admin/analytics/sales-breakdown-chart.tsx')], ['heatmap', read('components/admin/analytics/sales-heatmap-view.tsx')]]) {
    assert.doesNotMatch(text, /adminMoneyFromCents|adminMoney\(/, name);
    assert.match(text, /adminWholeMoneyFromCents/, name);
  }
});

test('charts say their conclusion in the title, only with enough data, and keep their values as text', () => {
  assert.match(page, /bestMonthTitle\(a\.trend, today\.slice\(0, 7\)\) \?\? "Ventas de los últimos seis meses"/);
  assert.match(page, /topSellerTitle\(a\.products, counts\.confirmed\) \?\? `Qué se vendió en \$\{name\}`/);
  assert.match(page, /Ver como tabla, con compras y ganancia/);
  const trend = read('components/admin/analytics/trend-chart.tsx');
  assert.match(trend, /<Link href=\{`\?month=\$\{point\.month\}`\}/, 'each bar opens its month');
  assert.doesNotMatch(trend, /"use client"|<a /);
  const breakdown = read('components/admin/analytics/sales-breakdown-chart.tsx');
  for (const label of ['Productos', 'Categorías', 'Canales', 'Facturación']) assert.ok(page.includes(label) || breakdown.includes(label), label);
});

test('rotation is plain groups with advice only when there is enough data', () => {
  for (const label of ['Los que más venden', 'Venden poco', 'Con stock y sin ventas', 'Lo que se vendió', 'Stock hoy', 'mercadería parada']) assert.ok(strip(rotation).includes(label), label);
  assert.match(rotation, /view\.enough \?/);
  // Every group starts open, not only «Los que más venden» (owner request 22/12/2026).
  assert.match(rotation, /<details className=\{fold\} open>/);
  assert.doesNotMatch(rotation, /open\?: boolean|open=\{open\}/);
  assert.match(rotation, /todavía no se separan los que más venden: hacen falta \$\{ROTATION_MIN_PRODUCTS\}/);
  assert.doesNotMatch(strip(rotation), /concentran la facturación|% acumulado|baja rotación|"Clase"/);
});

test('no technical jargon or English reaches the screen', () => {
  for (const text of [visible, strip(rotation)]) for (const jargon of [/snapshot/i, /Analytics</, /America\/Argentina/, /registros/, /[^e]conciliad|conciliar/i, /imputad/i, /ensayos/i, /instantánea/i, /procedencia/i, /Facturación comercial/]) {
    assert.doesNotMatch(text, jargon, String(jargon));
  }
});

test('an open month says so and is compared with the same days', () => {
  assert.match(summary, /Mes en curso · hasta el/);
  assert.match(summary, /const sameDays = sameDaysText\(c\.throughDay, c\.previousMonth\)/);
});
