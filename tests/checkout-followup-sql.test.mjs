import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';

// «Pago confirmado» follow-up (02/12/2026): shipment tracking and the 5% «Combinalo con» offer on an isolated
// PostgreSQL (WASM). Synthetic data only, no network.
const root = resolve(import.meta.dirname, '..');
const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;
const read = file => readFileSync(join(root, file), 'utf8');
const historicalDataOnly = new Set(['202611290005', '202611290006', '202611290007']);

describe('checkout follow-up and combo offer / isolated PostgreSQL WASM', { skip: !runtimePath, concurrency: false }, () => {
  let db;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const category = '11111111-1111-4111-8111-111111111111';
  const admin = randomUUID();
  let paymentId = 7000;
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
    await q('update checkout_payment_settings set mercadopago_enabled=true, mercadopago_installments_enabled=true');
    // One synthetic buyer places several orders in a row; the anti-abuse limits are covered by their own tests.
    await q('update checkout_reservation_policy set max_pending=20, max_units=100, max_per_minute=20, max_per_hour=100, cooldown_seconds=0');
  });
  after(async () => { await db?.close(); });

  async function product({ price = 20000, cash = 15000, stock = 5 } = {}) {
    const id = randomUUID();
    await q(`insert into products(id,category_id,name,slug,short_description,price,transfer_price,cash_price_approved_at,stock,status)
      values($1::uuid,$2,'SYNTHETIC',$1::text,'Synthetic only',$3,$4,clock_timestamp(),$5,'active')`, [id, category, price, cash, stock]);
    return id;
  }
  const checkout = (buyer, items, extra = {}) => one('select create_checkout_atomic($1,$2,$3) result', [buyer, randomUUID(),
    JSON.stringify({ customer: { fullName: 'Synthetic Buyer', phone: 'synthetic-only' }, shipping: { method: 'pickup' }, paymentMethod: 'mercadopago',
      items, ...extra })]).then(r => r.result);
  async function paidOrder(buyer, productId) {
    const order = await checkout(buyer, [{ productId, quantity: 1 }]);
    const result = await one('select confirm_checkout_mercadopago_payment($1,$2,$3,$4,$5,$6) result',
      [String(paymentId++), order.orderNumber, order.total, 1, 'debit_card', 'ARS']).then(r => r.result);
    assert.equal(result.status, 'approved');
    return order;
  }
  // Owner decision 03/12/2026: up to two products per paid order, each with its own offer.
  const offers = (order, buyer, productIds) => one('select ensure_checkout_combo_offers($1,$2,$3::uuid[]) offers', [order, buyer, productIds]).then(r => r.offers);
  const ensure = (order, buyer, productId) => offers(order, buyer, [productId]).then(list => list[0] ?? null);

  test('the offer belongs to the paid order, expires 24 h after the payment and is created once', async () => {
    const buyer = randomUUID(), bought = await product(), suggested = await product({ cash: 10000 });
    const order = await paidOrder(buyer, bought);
    const offer = await ensure(order.id, buyer, suggested);
    assert.equal(offer.productId, suggested);
    assert.equal(Number(offer.discountPercent), 5);
    assert.equal(offer.used, false);
    const paid = await one("select min(coalesce(paid_at,created_at)) at from order_payments where order_id=$1 and status='approved'", [order.id]);
    assert.equal(Date.parse(offer.expiresAt) - paid.at.getTime(), 24 * 3600 * 1000);
    // Idempotent: a later render with another suggestion keeps the stored offer.
    assert.equal((await ensure(order.id, buyer, await product())).id, offer.id);
    // Never for another buyer, a product already in the order, an out-of-stock product or an unpaid order.
    await assert.rejects(ensure(order.id, randomUUID(), suggested), /CHECKOUT_OFFER_INVALID/);
    const other = await paidOrder(buyer, bought);
    await assert.rejects(ensure(other.id, buyer, bought), /CHECKOUT_OFFER_PRODUCT_INVALID/);
    await assert.rejects(ensure(other.id, buyer, await product({ stock: 0 })), /CHECKOUT_OFFER_PRODUCT_INVALID/);
    const unpaid = await checkout(buyer, [{ productId: bought, quantity: 1 }]);
    await assert.rejects(ensure(unpaid.id, buyer, suggested), /CHECKOUT_OFFER_INVALID/);
    // Past the 24 h no new offer is created.
    // Payment rows are immutable; only this synthetic backdating bypasses the guard trigger.
    await q('set session_replication_role = replica');
    await q("update order_payments set paid_at=clock_timestamp()-interval '25 hours' where order_id=$1", [other.id]);
    await q('set session_replication_role = origin');
    assert.equal(await ensure(other.id, buyer, suggested), null);
  });

  test('checkout applies 5% over the stored cash price once, only to the buyer and product of the offer', async () => {
    const buyer = randomUUID(), bought = await product(), suggested = await product({ price: 20000, cash: 15300 });
    const order = await paidOrder(buyer, bought);
    const offer = await ensure(order.id, buyer, suggested);
    // Another buyer, another product, more than one unit or a combo selection are refused.
    await assert.rejects(checkout(randomUUID(), [{ productId: suggested, quantity: 1, offerId: offer.id }]), /CHECKOUT_OFFER_UNAVAILABLE/);
    const another = await product();
    await assert.rejects(checkout(buyer, [{ productId: another, quantity: 1, offerId: offer.id }]), /CHECKOUT_OFFER_UNAVAILABLE/);
    await assert.rejects(checkout(buyer, [{ productId: suggested, quantity: 2, offerId: offer.id }]), /CHECKOUT_INVALID_ITEMS/);
    await assert.rejects(checkout(buyer, [{ productId: suggested, quantity: 1, offerId: 'not-a-uuid' }]), /CHECKOUT_INVALID_ITEMS/);
    // Installments keep the list price and leave the offer unused.
    const financiado = await checkout(buyer, [{ productId: suggested, quantity: 1, offerId: offer.id }], { priceMode: 'financiado' });
    assert.equal(Number(financiado.total), 20000);
    assert.equal((await one('select used_order_id from checkout_combo_offers where id=$1', [offer.id])).used_order_id, null);
    // Contado: 15300 * 0.95 for the offered unit, other lines unchanged.
    const discounted = await checkout(buyer, [{ productId: suggested, quantity: 1, offerId: offer.id }, { productId: another, quantity: 1 }]);
    assert.equal(Number(discounted.total), 14535 + 15000);
    assert.equal(Number((await one('select unit_price from order_items where order_id=$1 and product_id=$2', [discounted.id, suggested])).unit_price), 14535);
    assert.equal((await one('select used_order_id from checkout_combo_offers where id=$1', [offer.id])).used_order_id, discounted.id);
    // Already used.
    await assert.rejects(checkout(buyer, [{ productId: suggested, quantity: 1, offerId: offer.id }]), /CHECKOUT_OFFER_UNAVAILABLE/);
    assert.equal((await ensure(order.id, buyer, suggested)).used, true);
    // An expired reservation frees the offer while it is still valid.
    await q("update checkout_operations set expires_at=clock_timestamp()-interval '1 second' where order_id=$1", [discounted.id]);
    await q("select transition_checkout_atomic($1,'expired')", [discounted.id]);
    assert.equal((await ensure(order.id, buyer, suggested)).used, false);
    const again = await checkout(buyer, [{ productId: suggested, quantity: 1, offerId: offer.id }]);
    assert.equal(Number(again.total), 14535);
  });

  test('a manually quoted shipping keeps the 5% offer: quote, approval and accepted order agree', async () => {
    const buyer = randomUUID(), bought = await product(), suggested = await product({ price: 20000, cash: 15300 });
    const offer = await ensure((await paidOrder(buyer, bought)).id, buyer, suggested);
    const request = { customer: { fullName: 'Synthetic Buyer', phone: '3515550000' }, paymentMethod: 'transfer',
      shipping: { method: 'shipping', province: 'Buenos Aires', city: 'SYNTHETIC', postalCode: '1406', address: 'SYNTHETIC ADDRESS', carrier: 'Andreani' },
      items: [{ productId: suggested, quantity: 1, offerId: offer.id }] };
    const quoted = await one('select request_checkout_shipping_quote($1,$2,$3) r', [buyer, randomUUID(), JSON.stringify(request)]).then(r => r.r);
    // The quote shows the discounted unit and does not consume the offer.
    const approved = await one('select approve_checkout_shipping_quote($1,$2,1500) r', [quoted.id, admin]).then(r => r.r);
    assert.equal(Number(approved.total), 14535 + 1500);
    assert.equal((await one('select used_order_id from checkout_combo_offers where id=$1', [offer.id])).used_order_id, null);
    const key = (await one('select quote_key from checkout_shipping_quote_requests where id=$1', [quoted.id])).quote_key;
    const order = await one('select create_checkout_atomic($1,$2,$3) r', [buyer, randomUUID(), JSON.stringify({ ...request, shipping: { ...request.shipping, quoteKey: key } })]).then(r => r.r);
    assert.equal(Number(order.total), 14535 + 1500);
    assert.equal((await one('select used_order_id from checkout_combo_offers where id=$1', [offer.id])).used_order_id, order.id);
    // Another buyer cannot quote with someone else's offer.
    await assert.rejects(one('select request_checkout_shipping_quote($1,$2,$3) r', [randomUUID(), randomUUID(), JSON.stringify(request)]), /CHECKOUT_OFFER_UNAVAILABLE/);
  });

  test('two products: one offer each, same deadline, usable together or apart, never twice in one order', async () => {
    const buyer = randomUUID(), bought = await product();
    const first = await product({ price: 20000, cash: 15300 }), second = await product({ price: 10000, cash: 6413 });
    const order = await paidOrder(buyer, bought);
    const pair = await offers(order.id, buyer, [first, second]);
    assert.deepEqual(pair.map(offer => offer.productId), [first, second]);
    assert.notEqual(pair[0].id, pair[1].id);
    assert.equal(pair[0].expiresAt, pair[1].expiresAt);
    // Idempotent: the stored pair comes back, whatever is suggested later.
    assert.deepEqual((await offers(order.id, buyer, [await product()])).map(offer => offer.id), pair.map(offer => offer.id));
    // Never more than two, never the same product twice, never empty.
    const other = await paidOrder(buyer, bought);
    await assert.rejects(offers(other.id, buyer, [first, second, await product()]), /CHECKOUT_OFFER_INVALID/);
    await assert.rejects(offers(other.id, buyer, [first, first]), /CHECKOUT_OFFER_INVALID/);
    await assert.rejects(offers(other.id, buyer, []), /CHECKOUT_OFFER_INVALID/);
    // A product that cannot be offered is skipped while the other one is offered.
    const partial = await offers(other.id, buyer, [await product({ stock: 0 }), second]);
    assert.deepEqual(partial.map(offer => offer.productId), [second]);
    // The same offer cannot discount two lines: checkout refuses the repeated product.
    await assert.rejects(checkout(buyer, [{ productId: first, quantity: 1, offerId: pair[0].id }, { productId: first, quantity: 1, offerId: pair[0].id }]),
      /CHECKOUT_DUPLICATE_PRODUCT/);
    // Both in one order: 15300 * .95 and 6413 * .95, whole pesos rounded up.
    const both = await checkout(buyer, [{ productId: first, quantity: 1, offerId: pair[0].id }, { productId: second, quantity: 1, offerId: pair[1].id }]);
    assert.equal(Number(both.total), 14535 + 6093);
    assert.deepEqual((await q('select used_order_id from checkout_combo_offers where source_order_id=$1 order by offer_rank', [order.id])).map(r => r.used_order_id), [both.id, both.id]);
    // Apart: after that reservation expires, one offer is used now and the other stays available.
    await q("update checkout_operations set expires_at=clock_timestamp()-interval '1 second' where order_id=$1", [both.id]);
    await q("select transition_checkout_atomic($1,'expired')", [both.id]);
    const firstOnly = await checkout(buyer, [{ productId: first, quantity: 1, offerId: pair[0].id }]);
    assert.equal(Number(firstOnly.total), 14535);
    assert.deepEqual((await offers(order.id, buyer, [first])).map(offer => offer.used), [true, false]);
  });

  test('an expired offer is refused', async () => {
    const buyer = randomUUID(), bought = await product(), suggested = await product();
    const order = await paidOrder(buyer, bought);
    const offer = await ensure(order.id, buyer, suggested);
    await q("update checkout_combo_offers set expires_at=clock_timestamp()-interval '1 second' where id=$1", [offer.id]);
    await assert.rejects(checkout(buyer, [{ productId: suggested, quantity: 1, offerId: offer.id }]), /CHECKOUT_OFFER_UNAVAILABLE/);
  });

  test('shipments: only paid orders, tracking code for shipping, delivered after dispatched', async () => {
    const buyer = randomUUID(), bought = await product();
    const order = await paidOrder(buyer, bought);
    const record = (event, code = null, id = order.id) => one('select record_checkout_shipment($1,$2,$3,$4) r', [id, admin, event, code]).then(r => r.r);
    await assert.rejects(record('delivered'), /CHECKOUT_SHIPMENT_NOT_DISPATCHED/);
    const unpaid = await checkout(buyer, [{ productId: bought, quantity: 1 }]);
    await assert.rejects(record('dispatched', null, unpaid.id), /CHECKOUT_SHIPMENT_NOT_PAID/);
    // Pickup: «listo para retirar», no code stored.
    const ready = await record('dispatched', 'IGNORED1');
    assert.equal(ready.trackingCode, null);
    assert.ok(ready.dispatchedAt);
    const delivered = await record('delivered');
    assert.ok(delivered.deliveredAt);
    await assert.rejects(record('delivered'), /CHECKOUT_SHIPMENT_ALREADY_DELIVERED/);
    const events = await q("select event from checkout_audit where order_id=$1 and event like 'shipment_%' order by id", [order.id]);
    assert.deepEqual(events.map(e => e.event), ['shipment_dispatched', 'shipment_delivered']);
  });

  test('shipping orders need a valid tracking code to be dispatched; it is stored normalized and can be corrected', async () => {
    const buyer = randomUUID(), order = await paidOrder(buyer, await product());
    // Synthetic shortcut: the same paid order, sent by carrier instead of picked up.
    // Triggers off only for this setup line (they route real changes through the atomic lifecycle).
    await q("set session_replication_role = replica");
    try { await q("update orders set shipping_method='shipping' where id=$1", [order.id]); } finally { await q("set session_replication_role = origin"); }
    const record = code => one("select record_checkout_shipment($1,$2,'dispatched',$3) r", [order.id, admin, code]).then(r => r.r);
    for (const bad of [null, '', '   ', 'ab', 'AB 1234', 'AB_1234', 'A'.repeat(41)])
      await assert.rejects(record(bad), /CHECKOUT_SHIPMENT_TRACKING_REQUIRED/, String(bad));
    assert.equal((await q('select 1 from checkout_order_shipments where order_id=$1', [order.id])).length, 0);
    const sent = await record(' ab-1234 ');
    assert.equal(sent.trackingCode, 'AB-1234');
    const fixed = await record('CD5678');
    assert.equal(fixed.trackingCode, 'CD5678');
    assert.equal(fixed.dispatchedAt, sent.dispatchedAt);
    const audit = await q("select details->>'trackingCode' code from checkout_audit where order_id=$1 and event='shipment_dispatched' order by id", [order.id]);
    assert.deepEqual(audit.map(a => a.code), ['AB-1234', 'CD5678']);
  });

  test('buyers and anon never reach the new tables or functions', async () => {
    for (const role of ['anon', 'authenticated']) {
      await q(`set role ${role}`);
      await assert.rejects(q('select * from checkout_combo_offers'), /permission denied/);
      await assert.rejects(q('select * from checkout_order_shipments'), /permission denied/);
      await assert.rejects(q('select ensure_checkout_combo_offers(gen_random_uuid(),gen_random_uuid(),array[gen_random_uuid()])'), /permission denied/);
      await assert.rejects(q("select price_checkout_combo_offers(gen_random_uuid(),'[]','[]','contado')"), /permission denied/);
      await assert.rejects(q("select record_checkout_shipment(gen_random_uuid(),gen_random_uuid(),'dispatched',null)"), /permission denied/);
      await q('reset role');
    }
  });
});
