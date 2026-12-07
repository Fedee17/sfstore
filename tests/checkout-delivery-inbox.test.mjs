import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkoutAge, checkoutDeliveryNotice, checkoutLabelText, checkoutPaymentMode, shortOrderNumber } from '../lib/admin/checkout-presentation.ts';
import { buildHomeInbox } from '../lib/admin/home-inbox.ts';

// Owner request 04/12/2026 (approved mockup): «Por entregar» inbox, card with address, payment mode, label and WhatsApp.
const source = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const text = url => decodeURIComponent(new URL(url).searchParams.get('text'));
const order = (patch = {}) => ({ order_id: 'o', state: 'confirmed', payment_status: 'paid', expires_at: '2026-12-02T18:00:00Z', created_at: '2026-12-02T15:00:00Z', buyer_id: 'b', operation_key: 'k', history: [],
  customer: { name: 'María Pérez', phone: '351 555-0101' }, shipping_method: 'shipping', shipping_carrier: 'Andreani',
  delivery: { address: 'Av. Siempreviva 742', city: 'Villa María', province: 'Córdoba', postal_code: '5900', cost: 9400 },
  mercadopago: { price_mode: 'contado', installments: 1 }, shipment: null,
  result: { orderNumber: 'SF-32fe1716-ca06-41c4-8892-99ac1776522d', total: 87400, paymentMethod: 'mercadopago' }, ...patch });
const dispatched = (patch = {}) => ({ tracking_code: null, dispatched_at: '2026-12-04T21:10:00Z', delivered_at: null, ...patch });

test('short order number keeps the SF prefix the buyer sees', () => {
  assert.equal(shortOrderNumber(order()), 'SF-32fe1716');
  assert.equal(shortOrderNumber(order({ result: { orderNumber: 'SF-OTHER', total: 1 } })), 'SF-OTHER');
});

test('no WhatsApp notice before dispatch, after delivery or for unpaid orders', () => {
  assert.equal(checkoutDeliveryNotice(order()), null);
  assert.equal(checkoutDeliveryNotice(order({ shipment: dispatched({ delivered_at: '2026-12-05T12:00:00Z' }) })), null);
  assert.equal(checkoutDeliveryNotice(order({ payment_status: 'pending', shipment: dispatched() })), null);
});

test('pickup ready: message with the store address and hours from the brand', () => {
  const notice = checkoutDeliveryNotice(order({ shipping_method: 'pickup', shipping_carrier: null, customer: { name: 'Juan Gómez', phone: '3564 55-0202' }, shipment: dispatched() }));
  assert.equal(notice.message, 'Hola Juan, te escribimos de SFSTORE. Tu pedido SF-32fe1716 ya está listo para retirar en Juan de Garay 2090, San Francisco. Horario: lunes a sábado, de 17:30 a 20:30 hs.');
  assert.ok(notice.whatsappUrl.startsWith('https://wa.me/549'));
  assert.equal(text(notice.whatsappUrl), notice.message);
});

test('shipping dispatched: carrier, tracking code and the page that opens it', () => {
  const notice = checkoutDeliveryNotice(order({ shipment: dispatched({ tracking_code: 'AB1234' }) }));
  assert.equal(notice.message, 'Hola María, te escribimos de SFSTORE. Despachamos tu pedido SF-32fe1716 por Andreani. Código de seguimiento: AB1234. Podés seguirlo en https://www.andreani.com/envio/AB1234');
  const noPhone = checkoutDeliveryNotice(order({ customer: { name: null, phone: '123' }, shipment: dispatched() }));
  assert.equal(noPhone.whatsappUrl, null);
  assert.match(noPhone.phoneIssue, /Teléfono incompleto: 123/);
  assert.match(noPhone.message, /^Hola, te escribimos/);
});

test('label text: recipient, phone and full address; nothing for pickup or without address', () => {
  assert.equal(checkoutLabelText(order()), 'María Pérez\nTel. 351 555-0101\nAv. Siempreviva 742\nVilla María, Córdoba · CP 5900');
  assert.equal(checkoutLabelText(order({ shipping_method: 'pickup' })), null);
  assert.equal(checkoutLabelText(order({ delivery: { address: null, city: null, province: null, postal_code: null, cost: null } })), null);
});

test('payment mode: cash in one payment or the instalments Mercado Pago charged', () => {
  assert.equal(checkoutPaymentMode(order()), 'Contado · 1 pago');
  assert.equal(checkoutPaymentMode(order({ mercadopago: { price_mode: 'financiado', installments: 3 } })), '3 cuotas');
  assert.equal(checkoutPaymentMode(order({ mercadopago: { price_mode: 'financiado', installments: 1 } })), '1 cuota');
  assert.equal(checkoutPaymentMode(order({ mercadopago: null })), null);
});

test('age counts Argentine calendar days, not 24-hour blocks', () => {
  assert.deepEqual(checkoutAge('2026-12-04T13:00:00Z', '2026-12-04T22:00:00Z'), { days: 0, label: 'Hoy' });
  // 23:30 in Argentina on the 3rd is already «Ayer» at 00:30 on the 4th.
  assert.deepEqual(checkoutAge('2026-12-04T02:30:00Z', '2026-12-04T03:30:00Z'), { days: 1, label: 'Ayer' });
  assert.deepEqual(checkoutAge('2026-12-02T15:00:00Z', '2026-12-04T15:00:00Z'), { days: 2, label: 'Hace 2 días' });
  assert.equal(checkoutAge(null, '2026-12-04T15:00:00Z'), null);
});

test('home to-do list counts web orders to deliver and pending quotes; a failed count is reported', () => {
  const base = { today: '2026-12-04', now: '2026-12-04T15:00:00Z', orders: [], coverage: new Map(), products: [], reservations: [] };
  const inbox = buildHomeInbox({ ...base, checkout: { deliver: 2, quotes: 1 } });
  assert.deepEqual(inbox.items.map(i => [i.key, i.title, i.href]), [
    ['web-deliveries', '2 pedidos web por entregar', '/admin/checkout'],
    ['shipping-quotes', '1 cotización de envío pendiente', '/admin/checkout?view=quotes'],
  ]);
  assert.deepEqual(buildHomeInbox({ ...base, checkout: { deliver: 0, quotes: 0 } }).items, []);
  assert.deepEqual(buildHomeInbox({ ...base, checkout: null }).unavailable, ['pedidos web']);
});

test('service: paid web orders not delivered, oldest first, fail-closed over the limit', () => {
  const service = source('services/checkout-manual-admin.ts');
  const ids = service.slice(service.indexOf('async function checkoutDeliveryIds'), service.indexOf('export async function listCheckoutOrdersToDeliver'));
  assert.match(ids, /from\("orders"\)[^;]*\.eq\("payment_status","paid"\)\.eq\("checkout_operations\.state","confirmed"\)\.is\("checkout_order_shipments",null\)/);
  assert.match(ids, /from\("checkout_order_shipments"\)[^;]*\.is\("delivered_at",null\)\.eq\("orders\.payment_status","paid"\)/);
  assert.match(ids, /count!==waiting\.data\.length\|\|onTheWay\.count!==onTheWay\.data\.length\)throw/);
  const list = service.slice(service.indexOf('export async function listCheckoutOrdersToDeliver'), service.indexOf('export async function countCheckoutInboxes'));
  assert.match(list, /order\("created_at",\{ascending:true\}\)/);
  assert.match(list, /data\?\.length!==ids\.length\)throw/);
  assert.doesNotMatch(service.slice(service.indexOf('async function hydrateCheckoutRows'), service.indexOf('export async function countCheckoutInboxes')), /\.(insert|update|upsert|delete|rpc)\(/);
  assert.match(service, /shipping_address,shipping_city,shipping_province,shipping_postal_code,shipping_cost/);
  assert.match(service, /from\("checkout_mercadopago_payments"\)\.select\("order_id,price_mode,installments"\)\.eq\("status","approved"\)/);
});

test('page: «Por entregar» opens by default and the transfer tab shows only with pending notices', () => {
  const page = source('app/admin/checkout/page.tsx');
  assert.match(page, /params\.view as Inbox : "entregas"/);
  assert.match(page, /key !== "payments" \|\| view === "payments" \|\| counts\?\.reports !== 0/);
  assert.match(page, /getCheckoutOrder\(single\)/);
  assert.match(source('lib/admin/home-inbox.ts'), /key: "web-deliveries", tone: "warning", count: deliver, href: "\/admin\/checkout"/);
});

test('page: a clicked inbox tab shows it is loading while the next inbox is read', () => {
  const page = source('app/admin/checkout/page.tsx');
  const hint = source('components/admin/link-pending.tsx');
  const css = source('components/admin/checkout/checkout-admin.module.css');
  assert.match(page, /className=\{styles\.tab\}>\{value\.label\}[^<]*<LinkPending\/>/);
  assert.match(hint, /^"use client";/);
  assert.match(hint, /useLinkStatus\(\)/);
  assert.match(css, /\.tab:has\(\[data-link-pending\]\)/);
});
