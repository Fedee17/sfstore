import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';

// Owner request 02/12/2026: a refund made in Mercado Pago on a paid web order is detected and registered.
// Isolated PostgreSQL (WASM), synthetic data only, no network.
const root = resolve(import.meta.dirname, '..');
const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;
const read = file => readFileSync(join(root, file), 'utf8');
const historicalDataOnly = new Set(['202611290005', '202611290006', '202611290007']);

describe('Mercado Pago refund detection / isolated PostgreSQL WASM', { skip: !runtimePath, concurrency: false }, () => {
  let db;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const category = '11111111-1111-4111-8111-111111111111';
  const admin = randomUUID();
  before(async () => {
    const runtime = createRequire(join(runtimePath, 'package.json'));
    const { PGlite } = runtime('@electric-sql/pglite');
    const { pgcrypto } = runtime('@electric-sql/pglite/contrib/pgcrypto');
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    await db.exec(read('tests/fixtures/storage-permissions.sql'));
    for (const entry of JSON.parse(read('staging/migration-manifest.json')).applicationOrder) {
      if (historicalDataOnly.has(entry.source.split('/').at(-1).split('_')[0])) continue;
      try { await db.exec(read(entry.stagingFile)); } catch (error) { throw new Error(entry.source + ': ' + error.message); }
    }
    await db.exec(read('staging/supabase/seed.sql'));
    await q('update checkout_payment_settings set mercadopago_enabled=true, mercadopago_installments_enabled=false');
  });
  after(async () => { await db?.close(); });

  async function product(stock = 5) {
    const id = randomUUID();
    await q(`insert into products(id,category_id,name,slug,short_description,price,transfer_price,cash_price_approved_at,stock,status)
      values($1::uuid,$2,'SYNTHETIC',$1::text,'Synthetic only',17700,15300,clock_timestamp(),$3,'active')`, [id, category, stock]);
    return id;
  }
  // A paid Mercado Pago order (pickup) for one unit of a new product.
  async function paidOrder(paymentId, stock = 5) {
    const item = await product(stock);
    const order = await one('select create_checkout_atomic($1,$2,$3) result', [randomUUID(), randomUUID(),
      JSON.stringify({ customer: { fullName: 'Synthetic Buyer', phone: 'synthetic-only' }, shipping: { method: 'pickup' }, paymentMethod: 'mercadopago',
        items: [{ productId: item, quantity: 1 }] })]).then(r => r.result);
    const paid = await one('select confirm_checkout_mercadopago_payment($1,$2,15300,1,$3,$4) r', [paymentId, order.orderNumber, 'debit_card', 'ARS']);
    assert.equal(paid.r.status, 'approved');
    return { item, order };
  }
  const refund = (paymentId, reference, amount) => one('select register_checkout_mercadopago_refund($1,$2,$3) r', [paymentId, reference, amount]).then(row => row.r);
  const stock = item => one('select stock from products where id=$1', [item]).then(row => row.stock);
  const orderState = id => one(`select o.status, o.payment_status, op.state from orders o join checkout_operations op on op.order_id=o.id where o.id=$1`, [id]);

  test('full refund before dispatch: payment refunded, order cancelled, stock back once', async () => {
    const { item, order } = await paidOrder('70001');
    assert.equal(await stock(item), 4);
    const result = await refund('70001', order.orderNumber, 15300);
    assert.deepEqual([result.status, result.stockReturned, result.orderId], ['refunded', true, order.id]);
    assert.deepEqual(await orderState(order.id), { status: 'cancelled', payment_status: 'refunded', state: 'cancelled' });
    assert.equal(await stock(item), 5);
    assert.equal((await one("select status from order_payments where order_id=$1 and reference='mercadopago:70001'", [order.id])).status, 'refunded');
    const movement = await one("select movement_type, quantity, previous_stock, new_stock from inventory_movements where order_id=$1 and movement_type='return'", [order.id]);
    assert.deepEqual(movement, { movement_type: 'return', quantity: 1, previous_stock: 4, new_stock: 5 });
    const row = await one("select refunded_amount, full_refund, stock_returned from checkout_mercadopago_refunds where provider_payment_id='70001'");
    assert.deepEqual([Number(row.refunded_amount), row.full_refund, row.stock_returned], [15300, true, true]);
    assert.ok(await one("select 1 ok from checkout_audit where order_id=$1 and event='mercadopago_refund_detected'", [order.id]));
    // Mercado Pago repeats notifications: the replay changes nothing.
    assert.equal((await refund('70001', order.orderNumber, 15300)).status, 'replayed');
    assert.equal(await stock(item), 5);
    assert.equal((await one("select count(*)::int n from inventory_movements where order_id=$1 and movement_type='return'", [order.id])).n, 1);
    // A refunded order can no longer be dispatched.
    await assert.rejects(one("select record_checkout_shipment($1,$2,'dispatched',null)", [order.id, admin]), /CHECKOUT_SHIPMENT_NOT_PAID/);
  });

  test('full refund after dispatch: payment refunded, order and stock untouched (the product is with the buyer)', async () => {
    const { item, order } = await paidOrder('70002');
    await one("select record_checkout_shipment($1,$2,'dispatched',null)", [order.id, admin]);
    const result = await refund('70002', order.orderNumber, 15300);
    assert.deepEqual([result.status, result.stockReturned], ['refunded', false]);
    assert.deepEqual(await orderState(order.id), { status: 'confirmed', payment_status: 'refunded', state: 'confirmed' });
    assert.equal(await stock(item), 4);
  });

  test('partial refund is recorded without touching the order; a later full refund completes it', async () => {
    const { item, order } = await paidOrder('70003');
    const partial = await refund('70003', order.orderNumber, 5000);
    assert.deepEqual([partial.status, partial.stockReturned], ['partial', false]);
    assert.deepEqual(await orderState(order.id), { status: 'confirmed', payment_status: 'paid', state: 'confirmed' });
    assert.equal(Number((await one("select refunded_amount from checkout_mercadopago_refunds where provider_payment_id='70003'")).refunded_amount), 5000);
    assert.equal((await refund('70003', order.orderNumber, 5000)).status, 'replayed');
    assert.equal((await refund('70003', order.orderNumber, 15300)).status, 'refunded');
    assert.deepEqual(await orderState(order.id), { status: 'cancelled', payment_status: 'refunded', state: 'cancelled' });
    assert.equal(await stock(item), 5);
    // A smaller amount read later (out-of-order notification) never lowers what was refunded.
    assert.equal((await refund('70003', order.orderNumber, 5000)).status, 'replayed');
    assert.equal(Number((await one("select refunded_amount from checkout_mercadopago_refunds where provider_payment_id='70003'")).refunded_amount), 15300);
  });

  test('fails closed: wrong reference or amount above the charge raise; charges the store never approved are ignored', async () => {
    const { order } = await paidOrder('70004');
    await assert.rejects(refund('70004', 'SF-OTHER', 15300), /MERCADOPAGO_REFUND_REFERENCE_MISMATCH/);
    await assert.rejects(refund('70004', order.orderNumber, 15300.01), /MERCADOPAGO_REFUND_AMOUNT_INVALID/);
    await assert.rejects(refund('70004', order.orderNumber, 0), /MERCADOPAGO_REFUND_AMOUNT_INVALID/);
    await assert.rejects(refund('bad id', order.orderNumber, 100), /MERCADOPAGO_PAYMENT_INVALID/);
    assert.equal((await refund('79999', order.orderNumber, 15300)).status, 'ignored');
    // A duplicate charge sits in the review tray: its refund keeps going through the administrator.
    const duplicate = await one('select confirm_checkout_mercadopago_payment($1,$2,15300,1,$3,$4) r', ['70005', order.orderNumber, 'debit_card', 'ARS']);
    assert.equal(duplicate.r.kind, 'refund');
    assert.equal((await refund('70005', order.orderNumber, 15300)).status, 'ignored');
    assert.deepEqual(await orderState(order.id), { status: 'confirmed', payment_status: 'paid', state: 'confirmed' });
  });

  test('only the server reaches the refund registry', async () => {
    for (const role of ['anon', 'authenticated']) {
      assert.equal((await one(`select has_function_privilege('${role}','register_checkout_mercadopago_refund(text,text,numeric)','execute') allowed`)).allowed, false);
      assert.equal((await one(`select has_table_privilege('${role}','checkout_mercadopago_refunds','select') allowed`)).allowed, false);
    }
    // Payment rows of checkout orders stay immutable outside the verified refund.
    const { order } = await paidOrder('70006');
    await assert.rejects(q("update order_payments set status='refunded' where order_id=$1", [order.id]), /CHECKOUT_MANUAL_PAYMENT_IMMUTABLE/);
    await assert.rejects(q("update orders set payment_status='refunded' where id=$1", [order.id]), /CHECKOUT_MANUAL_PAYMENT_REQUIRED/);
  });
});
