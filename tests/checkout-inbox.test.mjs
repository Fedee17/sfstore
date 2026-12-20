import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCheckoutInbox, checkoutNextStep, checkoutSituation, mercadoPagoReviewOpen, mercadoPagoReviewVerb } from '../lib/admin/checkout-inbox.ts';
import { checkoutQuoteNotice } from '../lib/admin/checkout-presentation.ts';
import { matchesOrderSearch } from '../lib/admin/order-search.ts';

const now = '2026-12-19T15:00:00Z';
const order = (patch = {}) => ({ order_id: 'o1', state: 'confirmed', payment_status: 'paid', created_at: '2026-12-19T12:00:00Z', expires_at: now, history: [], shipping_method: 'shipping',
  items: [{ product_name: 'Mate', quantity: 2 }], customer: { name: 'Ana Pérez', phone: '3515550000' }, delivery: { city: 'Salta', province: 'Salta' }, result: { orderNumber: 'SF-1', total: 1000, paymentMethod: 'mercadopago' }, ...patch });
const health = { due: 0, heartbeatOverdue: false, backlogOverdue: false, lastRunStatus: 'completed' };
const inbox = patch => buildCheckoutInbox({ orders: [], reviews: [], quotes: [], health, now, ...patch });

test('each order shows its one next step', () => {
  const sent = { dispatched_at: '2026-12-18T12:00:00Z', delivered_at: null };
  assert.equal(checkoutNextStep(order(), now).verb, 'Despachar');
  assert.equal(checkoutNextStep(order({ shipping_method: 'pickup' }), now).verb, 'Preparar retiro');
  assert.equal(checkoutNextStep(order({ shipment: sent }), now).verb, 'Confirmar entrega');
  assert.equal(checkoutNextStep(order({ shipment: { ...sent, delivered_at: now } }), now), null);
  assert.equal(checkoutNextStep(order({ state: 'pending', payment_status: 'pending' }), now), null, 'waiting for the payment needs nothing');
  assert.equal(checkoutNextStep(order({ state: 'pending', payment_status: 'pending', report: { status: 'pending', reported_at: now } }), now).verb, 'Verificar transferencia');
});

test('a state that contradicts its payment is never hidden', () => {
  for (const patch of [{ state: 'cancelled' }, { state: 'expired' }, { state: 'confirmed', payment_status: 'pending' }, { state: 'cancelled', payment_status: 'pending', report: { status: 'pending' } }])
    assert.equal(checkoutNextStep(order(patch), now)?.verb, 'Revisar estado', JSON.stringify(patch));
  assert.equal(checkoutSituation(order({ state: 'cancelled' })), 'Revisar estado');
});

test('a full refund stays a week in the inbox', () => {
  const refunded = detected_at => order({ state: 'cancelled', payment_status: 'refunded', refund: { full_refund: true, stock_returned: true, refunded_amount: 1000, detected_at } });
  assert.equal(checkoutNextStep(refunded('2026-12-12T15:00:00Z'), now).verb, 'Avisar reembolso');
  assert.equal(checkoutNextStep(refunded('2026-12-11T15:00:00Z'), now), null);
});

test('a refund to verify stays open even after it was recorded', () => {
  const review = { review_kind: 'refund', resolved_at: now, refund_verified_at: null };
  assert.equal(mercadoPagoReviewOpen(review), true);
  assert.equal(mercadoPagoReviewVerb(review), 'Verificar reembolso');
  assert.equal(mercadoPagoReviewOpen({ ...review, refund_verified_at: now }), false);
});

test('the inbox puts problems first, lists each order once and never hides late reservations', () => {
  const late = order({ order_id: 'o2', created_at: '2026-12-16T12:00:00Z' });
  const groups = inbox({ orders: [order(), late, late], health: { ...health, due: 3, backlogOverdue: true }, reviews: [{ provider_payment_id: '77', review_kind: 'mismatch', resolved_at: null, reason: 'x', amount: 5, created_at: now, orders: null }] });
  assert.deepEqual(groups.map(group => [group.title, group.rows.map(row => row.verb)]), [['Resolver primero', ['Liberar reservas', 'Decidir qué hacer']], ['Preparar y despachar', ['Despachar', 'Despachar']]]);
  assert.deepEqual(groups[1].rows.map(row => [row.detail, row.tag]), [['Hoy', false], ['Hace 3 días', true]]);
  assert.deepEqual(inbox({}), []);
});

test('a priced quotation offers the WhatsApp only while it can be accepted', () => {
  const quote = { status: 'quoted', accepted_order_id: null, shipping_fee: 9000, quoted_total: 50000, valid_until: '2026-12-21T15:00:00Z', request: { customer: { fullName: 'Ana Pérez', phone: '3515550000' }, shipping: { city: 'Salta' } } };
  assert.match(decodeURIComponent(checkoutQuoteNotice(quote, now).whatsappUrl), /Hola Ana.*Salta.*9\.000.*50\.000/);
  for (const patch of [{ status: 'requested' }, { accepted_order_id: 'x' }, { valid_until: now }, { quoted_total: null }]) assert.equal(checkoutQuoteNotice({ ...quote, ...patch }, now), null);
});

test('search ignores accents and finds phones without their separators', () => {
  const values = ['Ana Pérez', '351 555-0000', 'SF-32fe1716', null];
  for (const query of ['', 'perez ana', '5550000', '555-0000', 'sf-32fe']) assert.equal(matchesOrderSearch(query, values), true, query);
  for (const query of ['perez luis', '9999']) assert.equal(matchesOrderSearch(query, values), false, query);
});
