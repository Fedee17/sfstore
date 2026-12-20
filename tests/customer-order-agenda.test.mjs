import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { agendaSummary, buildAgenda, keepsMoney, matchesAgenda, missingStock, orderItemsText, promisedText } from '../lib/admin/customer-order-agenda.ts';

const today = '2026-12-19', all = { search: '', status: '', paymentStatus: '', date: '' };
const order = (id, patch = {}) => ({ id, order_number: `SF-P-${id}`, status: 'pending', payment_status: 'pending', customer_name: 'Ana Pérez', customer_phone: '351 555-0000', estimated_date: null, created_at: '2026-12-10T12:00:00Z', total: 1000, totalPaid: 0, remainingAmount: 1000, order_items: [{ product_id: 'p1', product_name: 'Mate', quantity: 2 }], ...patch });

test('open orders are grouped by the promised date; delivered and cancelled go apart', () => {
  const orders = [order('1'), order('2', { estimated_date: '2026-12-27' }), order('3', { estimated_date: '2026-12-26' }), order('4', { estimated_date: today }), order('5', { estimated_date: '2026-12-18' }), order('6', { status: 'delivered', remainingAmount: 0 }), order('7', { status: 'cancelled', created_at: '2026-12-11T12:00:00Z' })];
  const agenda = buildAgenda(orders, all, today);
  assert.deepEqual(agenda.groups.map(group => [group.title, group.orders.map(item => item.id).join()]), [['Atrasados', '5'], ['Para hoy', '4'], ['Próximos 7 días', '3'], ['Más adelante', '2'], ['Sin fecha prometida', '1']]);
  assert.deepEqual(agenda.closed.map(item => item.id), ['7', '6']);
  assert.deepEqual([agenda.openCount, agenda.owed], [5, 5000], 'a cancelled order is never owed');
  assert.match(agendaSummary(5, 5000), /^5 por entregar, \$\s?5\.000 por cobrar$/);
  assert.equal(agendaSummary(0, 0), 'Nada por entregar');
});

test('filters combine, and the day loaded is the day in Argentina', () => {
  const item = order('1', { status: 'ready', payment_status: 'partial', created_at: '2026-12-11T01:00:00Z' });
  for (const patch of [{ status: 'ready' }, { paymentStatus: 'owed' }, { paymentStatus: 'partial' }, { date: '2026-12-10' }, { search: 'mate perez' }, { search: '5550000' }]) assert.equal(matchesAgenda(item, { ...all, ...patch }), true, JSON.stringify(patch));
  for (const patch of [{ status: 'pending' }, { paymentStatus: 'paid' }, { date: '2026-12-11' }, { search: 'termo' }]) assert.equal(matchesAgenda(item, { ...all, ...patch }), false, JSON.stringify(patch));
  assert.equal(matchesAgenda({ ...item, status: 'cancelled' }, { ...all, paymentStatus: 'owed' }), false);
});

test('money left on a cancelled order is pointed out', () => {
  assert.equal(keepsMoney(order('1', { status: 'cancelled', totalPaid: 10, payment_status: 'partial' })), true);
  assert.equal(keepsMoney(order('1', { status: 'cancelled', totalPaid: 10, payment_status: 'refunded' })), false);
  assert.equal(keepsMoney(order('1', { totalPaid: 10 })), false);
});

test('stock is short only when it was read and does not cover the quantity', () => {
  const items = order('1').order_items;
  assert.equal(missingStock(items, { p1: 1 }).length, 1);
  assert.equal(missingStock(items, { p1: 2 }).length, 0);
  assert.equal(missingStock(items, {}).length, 0, 'unknown stock is not reported as missing');
});

test('the promise and the products read in plain words', () => {
  assert.equal(promisedText('2026-12-18', today), '18/12, 1 día de atraso');
  assert.equal(promisedText(today, today), '19/12, es hoy');
  assert.equal(promisedText('2026-12-22', today), '22/12, faltan 3 días');
  assert.equal(promisedText('2026-12-18', today, false), '18/12');
  assert.equal(promisedText(null, today), 'Sin fecha prometida');
  assert.equal(orderItemsText(order('1').order_items), '2 × Mate');
});

test('the list reads every state on its own and a failed stock reading is said, not hidden', () => {
  const page = readFileSync(new URL('../app/admin/pedidos/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /CUSTOMER_ORDER_STATUSES\.map\(state => listCustomerOrders\(\{ status: state \}\)\)/);
  assert.match(page, /No se pudo leer el stock/);
  const actions = readFileSync(new URL('../components/admin/orders/customer-order-actions.tsx', import.meta.url), 'utf8');
  for (const field of ['orderId', 'paymentKey', 'paymentMethod', 'paymentAmount', 'paymentNotes', 'nextStatus']) assert.ok(actions.includes(`name="${field}"`), field);
});
