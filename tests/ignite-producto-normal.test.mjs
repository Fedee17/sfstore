import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { fullSchemaDatabase, readRepo, SYNTHETIC_CATEGORY } from './fixtures/full-schema-pglite.mjs';

const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;
const RELEASE = readRepo('reports/ignite-producto-normal.sql');

test('the Ignite internal card becomes a normal product hidden from the web, with its stock and prices', { skip: !runtimePath }, async () => {
  const db = await fullSchemaDatabase(runtimePath);
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const refused = async () => { await assert.rejects(db.exec(RELEASE), /IGNITE_ESTADO_INESPERADO/); await db.exec('rollback'); };
  const sell = id => one('select public.create_store_sale_atomic($1,$2,null,null,$3::jsonb,$4::jsonb)', [randomUUID(), randomUUID(),
    JSON.stringify([{ product_id: id, quantity: 1, unit_price: 36400 }]), JSON.stringify([{ method: 'cash', amount: 36400 }])]);
  try {
    await refused(); // the card does not exist
    const { id } = await one(`insert into products(category_id,name,slug,status,historical_identity,web_visible,commercial_blocked,stock,price,cost,markup_percent,short_description)
      values($1,'Vaper Ignite V150','inventario-interno-ignite-v150','draft',false,false,true,2,0,17850,103.9,'') returning id`, [SYNTHETIC_CATEGORY]);
    const facts = () => one('select stock,slug,cost,markup_percent,transfer_price,price from products where id=$1', [id]);
    const before = await facts();
    assert.deepEqual([before.stock, Number(before.transfer_price), Number(before.price)], [2, 36400, 42300]);
    await assert.rejects(sell(id), /VARIANT_COMMERCIALLY_BLOCKED/);

    await db.exec(RELEASE);
    assert.deepEqual(await facts(), before);
    assert.deepEqual(await one(`select status,commercial_blocked,web_visible,
      (select count(*)::int from public_catalog_skus s where s.id=p.id) public_rows from products p where id=$1`, [id]),
    { status: 'active', commercial_blocked: false, web_visible: false, public_rows: 0 });
    await sell(id);
    assert.equal((await facts()).stock, 1);
    await refused(); // a second run changes nothing
  } finally {
    await db.close();
  }
});
