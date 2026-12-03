import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';

// Owner decision 02/12/2026 (option A): the cash price is charged in whole pesos, rounded up, the same amount the
// cart and the product cards show. Isolated PostgreSQL (WASM), synthetic data only.
const root = resolve(import.meta.dirname, '..');
const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;
const read = file => readFileSync(join(root, file), 'utf8');
const historicalDataOnly = new Set(['202611290005', '202611290006', '202611290007']);

describe('whole-peso cash prices / isolated PostgreSQL WASM', { skip: !runtimePath, concurrency: false }, () => {
  let db;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const category = '11111111-1111-4111-8111-111111111111';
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
  });
  after(async () => { await db?.close(); });

  async function product({ price = 8550, cash = null, approved = false } = {}) {
    const id = randomUUID();
    await q(`insert into products(id,category_id,name,slug,short_description,price,transfer_price,cash_price_approved_at,stock,status)
      values($1::uuid,$2,'SYNTHETIC',$1::text,'Synthetic only',$3,$4,case when $5 then clock_timestamp() end,5,'active')`, [id, category, price, cash, approved]);
    return id;
  }
  const checkout = (id, quantity = 1) => one('select create_checkout_atomic($1,$2,$3) result', [randomUUID(), randomUUID(),
    JSON.stringify({ customer: { fullName: 'Synthetic Buyer', phone: 'synthetic-only' }, shipping: { method: 'pickup' }, paymentMethod: 'transfer',
      items: [{ productId: id, quantity }] })]).then(r => Number(r.result.total));

  test('75% of list with cents is charged and published rounded up to the peso', async () => {
    const id = await product();
    assert.equal(Number((await one('select catalog_cash_price($1) v', [id])).v), 6413);
    assert.equal(Number((await one('select cash_price from public_catalog_cash_prices where id=$1', [id])).cash_price), 6413);
    assert.equal(await checkout(id), 6413);
    assert.equal(await checkout(id, 2), 12826);
  });

  test('an approved cash price with cents is rounded up; a whole one is kept', async () => {
    assert.equal(await checkout(await product({ price: 20000, cash: 15300.4, approved: true })), 15301);
    assert.equal(await checkout(await product({ price: 20000, cash: 15300, approved: true })), 15300);
  });

  test('store sales and the 5% combo offer use whole pesos too', async () => {
    const id = await product();
    const lines = (await one("select resolve_commercial_lines($1::jsonb,true,'store') r", [JSON.stringify([{ productId: id, quantity: 1 }])])).r;
    assert.equal(Number(lines[0].unitPrice), 6413);
    const def = (await one("select pg_get_functiondef('public.price_checkout_combo_offers(uuid,jsonb,jsonb,text)'::regprocedure) d")).d;
    assert.match(def, /ceil\(\(result->pos->>'unitPrice'\)::numeric \* \(100 - offer\.discount_percent\) \/ 100\)/);
    const combo = (await one("select pg_get_functiondef('public.resolve_commercial_lines(jsonb,boolean,text)'::regprocedure) d")).d;
    assert.match(combo, /final:=case when p_discounted then ceil\(rule\.list_price\*0\.75\) else rule\.list_price end;/);
    assert.match(combo, /head_final:=round\(final\*head\.price\/\(head\.price\+cable\.price\)\);/);
  });

  test('every product has a whole cash price', async () => {
    assert.equal(Number((await one('select count(*) n from products where commercial_cash_unit_price(price,transfer_price,cash_price_approved_at) <> ceil(commercial_cash_unit_price(price,transfer_price,cash_price_approved_at))')).n), 0);
  });
});
