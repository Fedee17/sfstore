// Owner decision 19/12/2026: list prices are rounded up to the hundred; the cash price the buyer pays does not move.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { calculateListFromSpecial } from '../lib/products/admin-price-calculation.ts';
import { isHistoricalDataOnly } from './fixtures/historical-data-migrations.mjs';

const root = resolve(import.meta.dirname, '..');
const read = file => readFileSync(join(root, file), 'utf8');
const migration = read('supabase/migrations/202612190001_list_prices_hundreds.sql');
const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;

test('the list the admin calculates is the one the migration leaves: up to the hundred', () => {
  for (const [special, list] of [['89000', 118700], ['70000', 93400], ['85000', 113400], ['57000', 76000], ['96000', 128000]]) {
    assert.equal(calculateListFromSpecial(special).list, list);
    assert.equal(Math.ceil(Math.round(Number(special) / 0.75 * 100) / 100 / 100) * 100, list);
  }
});

describe('list prices to the hundred / isolated PostgreSQL WASM', { skip: !runtimePath, concurrency: false }, () => {
  let db;
  const category = '11111111-1111-4111-8111-111111111111';
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  before(async () => {
    const runtime = createRequire(join(runtimePath, 'package.json'));
    const { PGlite } = runtime('@electric-sql/pglite');
    const { pgcrypto } = runtime('@electric-sql/pglite/contrib/pgcrypto');
    db = new PGlite({ extensions: { pgcrypto } });
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    await db.exec(read('tests/fixtures/storage-permissions.sql'));
    for (const entry of JSON.parse(read('staging/migration-manifest.json')).applicationOrder) {
      // From 202612090001 on, migrations require the real charger rows; none of them changes what this one reads.
      if (entry.source.startsWith('supabase/migrations/202612090001')) break;
      if (isHistoricalDataOnly(entry)) continue;
      try { await db.exec(read(entry.stagingFile)); } catch (error) { throw new Error(entry.source + ': ' + error.message); }
    }
    await db.exec(read('staging/supabase/seed.sql'));
  });
  after(async () => { await db?.close(); });
  async function product({ price, cash = null, approved = false, compare = null }) {
    const id = randomUUID();
    await q(`insert into products(id,category_id,name,slug,short_description,price,transfer_price,compare_at_price,cash_price_approved_at,stock,status)
      values($1::uuid,$2,'SYNTHETIC',$1::text,'Synthetic only',$3,$4,$5,case when $6 then now() end,5,'active')`, [id, category, price, cash, compare, approved]);
    return id;
  }
  const state = async id => {
    const row = (await q('select price, commercial_cash_unit_price(price,transfer_price,cash_price_approved_at) cash from products where id=$1', [id]))[0];
    return [Number(row.price), Number(row.cash)];
  };
  test('list goes up to the hundred, cash stays, approved or not; round ones are untouched; the second run does nothing', async () => {
    const approved = await product({ price: 118666.67, cash: 89000, approved: true });
    const unapproved = await product({ price: 118666.67, cash: 1 });
    const round = await product({ price: 128000, cash: 96000, approved: true });
    await db.exec(migration);
    assert.deepEqual(await state(approved), [118700, 89000]);
    assert.deepEqual(await state(unapproved), [118700, 89000]);
    assert.deepEqual(await state(round), [128000, 96000]);
    const events = async () => Number((await q('select count(*) n from product_change_events'))[0].n);
    const n = await events(); await db.exec(migration); assert.equal(await events(), n);
    await db.exec(read('reports/list-prices-hundreds-rollback.sql'));
    assert.deepEqual(await state(approved), [118666.67, 89000]);
    assert.deepEqual(await state(round), [128000, 96000]);
    await db.exec(migration);
  });
  test('family variants follow the rounded base price and keep their own cash price', async () => {
    const family = randomUUID(), option = randomUUID(), values = [randomUUID(), randomUUID()], ids = [randomUUID(), randomUUID()];
    await q("insert into product_families(id,name,slug,category_id,base_price) values($1::uuid,'SYNTHETIC FAMILY',$1::text,$2,93333.33)", [family, category]);
    await q("insert into product_family_options(id,family_id,name) values($1,$2,'Color')", [option, family]);
    for (const i of [0, 1]) {
      await q('insert into product_family_option_values(id,option_id,label) values($1,$2,$3)', [values[i], option, 'V' + i]);
      const override = i ? 101333.33 : null;
      await q(`insert into products(id,category_id,family_id,variant_choices,name,slug,sku,short_description,price,list_price_override,transfer_price,cash_price_approved_at,stock,status)
        values($1::uuid,$2,$3,$4,'SYNTHETIC',$1::text,$5,'Synthetic only',$6,$7,$8,now(),5,'active')`,
      [ids[i], category, family, JSON.stringify({ [option]: values[i] }), 'SYN-' + i, override ?? 93333.33, override, i ? 76000 : 69000]);
    }
    await db.exec(migration);
    assert.deepEqual(await state(ids[0]), [93400, 69000]);
    assert.deepEqual(await state(ids[1]), [101400, 76000]);
    assert.equal(Number((await q('select base_price from product_families where id=$1', [family]))[0].base_price), 93400);
  });
  test('a struck-through price that would no longer be higher stops everything', async () => {
    const id = await product({ price: 118666.67, cash: 89000, approved: true, compare: 118690 });
    await assert.rejects(db.exec(migration), /LIST_HUNDREDS_COMPARE_AT/);
    await db.exec('rollback');
    assert.deepEqual(await state(id), [118666.67, 89000]);
  });
});
