import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { isHistoricalDataOnly } from './fixtures/historical-data-migrations.mjs';

// Owner decision 04/12/2026: only Andreani. The migration is applied last, over synthetic data of the other carriers,
// on an isolated PostgreSQL (WASM). Synthetic data only, no network.
const root = resolve(import.meta.dirname, '..');
const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;
const read = file => readFileSync(join(root, file), 'utf8');
const MIGRATION = 'supabase/migrations/202612040003_checkout_solo_andreani.sql';

describe('only Andreani / isolated PostgreSQL WASM', { skip: !runtimePath, concurrency: false }, () => {
  let db;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const category = '11111111-1111-4111-8111-111111111111';
  const admin = randomUUID();
  const rate = { province: 'Córdoba', city: 'Synthetic City', postalCode: '5000', fee: 9000, enabled: true };
  const option = carrier => ({ method: 'shipping', country: 'AR', enabled: true, carrier, destinationRates: [{ ...rate }] });
  const destination = { province: 'Córdoba', city: 'Synthetic City', postalCode: '5000' };
  let productId;
  const quoteRequest = carrier => ({ customer: { fullName: 'Synthetic Buyer', phone: 'synthetic-only' },
    shipping: { method: 'shipping', carrier, ...destination, address: 'Synthetic 1' }, paymentMethod: 'mercadopago', priceMode: 'contado',
    items: [{ productId, quantity: 1 }] });
  const insertQuote = (carrier, status = 'requested') => one(`insert into checkout_shipping_quote_requests(buyer_id,operation_key,request_hash,request,status)
    values($1,$2,'synthetic',$3,$4) returning id`, [randomUUID(), randomUUID(), JSON.stringify(quoteRequest(carrier)), status]).then(r => r.id);

  before(async () => {
    const runtime = createRequire(join(runtimePath, 'package.json'));
    const { PGlite } = runtime('@electric-sql/pglite');
    const { pgcrypto } = runtime('@electric-sql/pglite/contrib/pgcrypto');
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    await db.exec(read('tests/fixtures/storage-permissions.sql'));
    const entries = JSON.parse(read('staging/migration-manifest.json')).applicationOrder;
    assert.equal(entries.at(-1).source, MIGRATION, 'the migration under test is the latest one');
    for (const entry of entries.slice(0, -1)) {
      if (isHistoricalDataOnly(entry)) continue;
      try { await db.exec(read(entry.stagingFile)); } catch (error) { throw new Error(entry.source + ': ' + error.message); }
    }
    await db.exec(read('staging/supabase/seed.sql'));
    await q('update checkout_payment_settings set mercadopago_enabled=true');
    productId = randomUUID();
    await q(`insert into products(id,category_id,name,slug,short_description,price,transfer_price,cash_price_approved_at,stock,status)
      values($1::uuid,$2,'SYNTHETIC',$1::text,'Synthetic only',20000,15000,clock_timestamp(),5,'active')`, [productId, category]);
    // State before the owner's decision: three carriers configured.
    await q(`update checkout_configuration set delivery_options=$1 where enabled`,
      [JSON.stringify([{ method: 'pickup', fee: 0 }, option('Correo Argentino'), option('Andreani'), option('Via Cargo')])]);
  });
  after(async () => { await db?.close(); });

  test('an open quotation with another carrier stops the migration and nothing changes', async () => {
    const quote = await insertQuote('Via Cargo');
    await assert.rejects(db.exec(read(MIGRATION)), /CHECKOUT_SOLO_ANDREANI_OPEN_QUOTES: 1 /);
    await db.exec('rollback');
    const { delivery_options: options } = await one('select delivery_options from checkout_configuration where enabled');
    assert.deepEqual(options.filter(o => o.method === 'shipping').map(o => o.carrier), ['Correo Argentino', 'Andreani', 'Via Cargo']);
    await q(`update checkout_shipping_quote_requests set status='cancelled' where id=$1`, [quote]);
  });

  test('the other carriers leave the shipping costs, recorded whole in the audit', async () => {
    await db.exec(read(MIGRATION));
    const { delivery_options: options } = await one('select delivery_options from checkout_configuration where enabled');
    assert.deepEqual(options, [{ method: 'pickup', fee: 0 }, option('Andreani')]);
    const audit = await one(`select actor_id, details from checkout_audit where event='shipping_carriers_removed'`);
    assert.equal(audit.actor_id, null);
    assert.deepEqual(audit.details.before.filter(o => o.method === 'shipping').map(o => o.carrier), ['Correo Argentino', 'Andreani', 'Via Cargo']);
    assert.deepEqual(audit.details.after, options);
  });

  test('a rate of another carrier is never quoted, even if it reaches the configuration', async () => {
    await q(`update checkout_configuration set delivery_options=delivery_options||$1::jsonb where enabled`, [JSON.stringify([option('Via Cargo')])]);
    const quote = await one('select get_checkout_shipping_quote($1,$2) result', [randomUUID(), JSON.stringify(destination)]).then(r => r.result);
    assert.deepEqual(quote.rates.map(r => r.carrier), ['Andreani']);
    await q(`update checkout_configuration set delivery_options=$1 where enabled`, [JSON.stringify([{ method: 'pickup', fee: 0 }, option('Andreani')])]);
  });

  test('the shipping costs screen saves only Andreani', async () => {
    const save = async options => {
      const { result } = await one('select get_checkout_shipping_rates_admin() result');
      return one('select update_checkout_shipping_rates($1,$2,$3,$4) result', [admin, result.version, JSON.stringify(options), 'Synthetic change']);
    };
    await assert.rejects(save([option('Via Cargo')]), /CHECKOUT_SHIPPING_RATES_INVALID/);
    await assert.rejects(save([option('Andreani'), option('Correo Argentino')]), /CHECKOUT_SHIPPING_RATES_INVALID/);
    await save([{ ...option('Andreani'), destinationRates: [{ ...rate, fee: 9500 }] }]);
    const { delivery_options: options } = await one('select delivery_options from checkout_configuration where enabled');
    assert.equal(options.find(o => o.carrier === 'Andreani').destinationRates[0].fee, 9500);
  });

  test('a manual quotation is requested and approved only for Andreani', async () => {
    const request = carrier => one('select request_checkout_shipping_quote($1,$2,$3) result', [randomUUID(), randomUUID(), JSON.stringify(quoteRequest(carrier))]);
    for (const carrier of ['Via Cargo', 'Correo Argentino']) await assert.rejects(request(carrier), /CHECKOUT_INVALID_REQUEST/, carrier);
    assert.ok((await request('Andreani')).result);
    const old = await insertQuote('Correo Argentino');
    await assert.rejects(one('select approve_checkout_shipping_quote($1,$2,$3)', [old, admin, 9000]), /CHECKOUT_INVALID_QUOTATION/);
    const andreani = await insertQuote('Andreani');
    const approved = await one('select approve_checkout_shipping_quote($1,$2,$3) result', [andreani, admin, 9000]).then(r => r.result);
    assert.equal(approved.shippingFee, 9000);
  });

  test('the rollback refuses changed shipping costs, otherwise restores the three carriers', async () => {
    const rollback = read('reports/checkout-solo-andreani-rollback.sql');
    await assert.rejects(db.exec(rollback), /CHECKOUT_SOLO_ANDREANI_ROLLBACK_RATES_CHANGED/, 'the Andreani fee was edited after the migration');
    await db.exec('rollback');
    const { details } = await one(`select details from checkout_audit where event='shipping_carriers_removed'`);
    await q('update checkout_configuration set delivery_options=$1 where enabled', [JSON.stringify(details.after)]);
    await db.exec(rollback);
    const { delivery_options: options } = await one('select delivery_options from checkout_configuration where enabled');
    assert.deepEqual(options, details.before);
    const quote = await one('select get_checkout_shipping_quote($1,$2) result', [randomUUID(), JSON.stringify(destination)]).then(r => r.result);
    assert.deepEqual(quote.rates.map(r => r.carrier), ['Correo Argentino', 'Andreani', 'Via Cargo']);
    assert.ok(await one('select request_checkout_shipping_quote($1,$2,$3) result', [randomUUID(), randomUUID(), JSON.stringify(quoteRequest('Via Cargo'))]));
  });
});
