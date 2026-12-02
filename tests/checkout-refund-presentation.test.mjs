import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkoutMoney, checkoutRefundView } from '../lib/admin/checkout-presentation.ts';

// Owner request 02/12/2026 (approved mockup): the web order card shows the refund Mercado Pago reported.
const base = { order_id: 'o', state: 'confirmed', payment_status: 'paid', expires_at: '2026-12-02T18:00:00Z', buyer_id: 'b', operation_key: 'k', history: [],
  customer: { name: 'Ana Pérez', phone: '351 555-0000' }, result: { orderNumber: 'SF-32fe1716-ca06-41c4-8892-99ac1776522d', total: 100, paymentMethod: 'mercadopago' } };
const refund = (patch = {}) => ({ provider_payment_id: '191822898557', refunded_amount: 100, full_refund: true, stock_returned: true, detected_at: '2026-12-02T19:40:00Z', ...patch });
const text = url => decodeURIComponent(new URL(url).searchParams.get('text'));

test('no refund, no refund view', () => {
  assert.equal(checkoutRefundView(base), null);
  assert.equal(checkoutRefundView({ ...base, refund: null }), null);
});

test('full refund before dispatch: cancelled, stock back, WhatsApp message ready', () => {
  const view = checkoutRefundView({ ...base, state: 'cancelled', payment_status: 'refunded', refund: refund() });
  assert.deepEqual(view.badges, [{ label: 'Pago reintegrado', tone: 'refund' }, { label: 'Cancelado', tone: 'neutral' }]);
  assert.deepEqual([view.tone, view.title, view.body], ['refund', 'Mercado Pago informó el reembolso total.', 'El pedido se canceló y el producto volvió al stock.']);
  assert.equal(view.fact, `Total · ${checkoutMoney(100)}`);
  assert.ok(view.whatsappUrl.startsWith('https://wa.me/5493515550000?text='));
  assert.equal(text(view.whatsappUrl), `Hola Ana, te escribimos de SFSTORE. Te devolvimos ${checkoutMoney(100)} del pedido SF-32fe1716 a tu medio de pago de Mercado Pago. Según tu banco, puede tardar unos días hábiles en verse. Cualquier consulta, escribinos por acá.`);
});

test('full refund after dispatch: the stock is not touched', () => {
  const view = checkoutRefundView({ ...base, payment_status: 'refunded', shipment: { tracking_code: null, dispatched_at: '2026-12-01T12:00:00Z', delivered_at: '2026-12-02T12:00:00Z' }, refund: refund({ stock_returned: false }) });
  assert.deepEqual(view.badges, [{ label: 'Pago reintegrado', tone: 'refund' }, { label: 'Entregado', tone: 'neutral' }]);
  assert.deepEqual([view.title, view.body], ['Reembolso total de un pedido ya despachado.', 'El stock no se toca: el producto está con el cliente.']);
});

test('partial refund: warning only, the order stays active', () => {
  const view = checkoutRefundView({ ...base, result: { ...base.result, total: 48900 }, refund: refund({ refunded_amount: 5000, full_refund: false, stock_returned: false }) });
  assert.deepEqual(view.badges, [{ label: 'Reintegro parcial', tone: 'warning' }, { label: 'Pago acreditado', tone: 'success' }]);
  assert.deepEqual([view.tone, view.title, view.body], ['warning', `Mercado Pago devolvió ${checkoutMoney(5000)} de ${checkoutMoney(48900)}.`, 'El pedido sigue activo; no se cambia nada solo.']);
  assert.equal(view.fact, `Parcial · ${checkoutMoney(5000)}`);
  assert.match(text(view.whatsappUrl), /Te devolvimos .*5\.000,00 del pedido/);
});

test('without a phone there is no WhatsApp button; without a name the greeting is generic', () => {
  const view = checkoutRefundView({ ...base, payment_status: 'refunded', state: 'cancelled', customer: { name: null, phone: null }, refund: refund() });
  assert.equal(view.whatsappUrl, null);
  const unnamed = checkoutRefundView({ ...base, payment_status: 'refunded', state: 'cancelled', customer: { name: '  ', phone: '3515550000' }, refund: refund() });
  assert.match(text(unnamed.whatsappUrl), /^Hola, te escribimos de SFSTORE\./);
  assert.equal(view.phoneIssue, null);
});

test('an incomplete phone shows the problem instead of a WhatsApp link to nobody', () => {
  const view = checkoutRefundView({ ...base, payment_status: 'refunded', state: 'cancelled', customer: { name: 'pepito', phone: '356' }, refund: refund() });
  assert.equal(view.whatsappUrl, null);
  assert.equal(view.phoneIssue, 'Teléfono incompleto: 356. No se puede avisar por WhatsApp.');
  assert.equal(checkoutRefundView({ ...base, refund: refund() }).phoneIssue, null);
});

test('the admin loads the refund registry and the card renders it', () => {
  const service = readFileSync(new URL('../services/checkout-manual-admin.ts', import.meta.url), 'utf8');
  assert.match(service, /from\("checkout_mercadopago_refunds"\)/);
  const card = readFileSync(new URL('../components/admin/checkout/order-card.tsx', import.meta.url), 'utf8');
  assert.match(card, /checkoutRefundView\(order\)/);
  assert.match(card, /Avisar al cliente por WhatsApp/);
  assert.match(card, /refund\.phoneIssue/);
});
