// A real charger combo sold below its suggested price, on the whole schema (owner 25/12/2026).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { fullSchemaDatabase } from './fixtures/full-schema-pglite.mjs';

const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;

test('combo below the suggestion: exact total, both pieces leave stock, costs kept, catalogue untouched', { skip: !runtimePath }, async () => {
  const db = await fullSchemaDatabase(runtimePath);
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  try {
    const [offer] = await q(`select r.presentation_product id, o.connector, o.combo_transfer_price::float price, r.head_product head,
      case o.connector when 'cc' then r.cable_cc_product else r.cable_lightning_product end cable
      from component_offer_publications o join component_recipes r on r.id = o.recipe_id order by 1, 2 limit 1`);
    const pieces = () => q('select id, price::float price, stock from products where id = any($1::uuid[]) order by id', [[offer.head, offer.cable]]);
    const before = await pieces(), agreed = offer.price - 5000;
    const sell = async (price, amount = price, key = randomUUID()) => {
      await db.exec('set role service_role');
      try {
        return (await q('select create_store_sale_dated_atomic($1,$2,null,null,$3::jsonb,$4::jsonb,(now() at time zone \'America/Argentina/Buenos_Aires\')::date) r', [key, randomUUID(),
          JSON.stringify([{ product_id: offer.id, quantity: 1, unit_price: offer.price, combo_connector: offer.connector, sale_unit_price: price }]),
          JSON.stringify([{ method: 'transfer', amount }])]))[0].r;
      } finally { await db.exec('reset role'); }
    };
    const sale = await sell(agreed);
    assert.equal(sale.total, agreed);
    assert.equal(sale.payment_status, 'paid');
    const items = await q('select product_id, unit_price::float price, combo_price_snapshot snapshot from order_items where order_id = $1', [sale.order_id]);
    assert.equal(items.length, 2);
    assert.equal(items.reduce((sum, item) => sum + item.price, 0), agreed);
    assert.ok(items.every(item => item.price > 0 && item.snapshot.finalPrice === agreed));
    assert.deepEqual(await pieces(), before.map(piece => ({ ...piece, stock: piece.stock - 1 })));
    await assert.rejects(sell(agreed, offer.price), /STORE_SALE_PAYMENT_TOTAL_MISMATCH/);
    await assert.rejects(sell(0), /STORE_SALE_(CUSTOM_PRICE|PAYMENT)_INVALID/);
    assert.deepEqual(await pieces(), before.map(piece => ({ ...piece, stock: piece.stock - 1 })));
  } finally { await db.close(); }
});
