// Web sales count for the profit (owner 22/12/2026): new checkouts store the cost policy, existing web orders get the
// product's current cost where they had none, guarded, backed up and reversible.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { fullSchemaDatabase, readRepo } from './fixtures/full-schema-pglite.mjs';

const FUNCTION = 'supabase/migrations/202612220001_web_sale_costs.sql';
const BACKFILL = 'supabase/migrations/202612220002_web_sale_costs_backfill.sql';
const ROLLBACK = 'reports/web-sale-costs-rollback.sql';
const PREVIEW = 'reports/web-sale-costs-read-only.sql';
const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;
const code = file => readRepo(file).replace(/^--.*$/gm, '');

test('the checkout writes the store-sale cost policy and never a cost of 0, fail-closed', () => {
  const sql = code(FUNCTION);
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  assert.match(sql, /set local lock_timeout = '3s';/);
  assert.match(sql, /raise exception 'WEB_SALE_COSTS_BASE_CONTRACT_CHANGED: already applied'/);
  assert.match(sql, /'reservation_seconds',86400,'cost_snapshot_policy','current_product_cost_at_sale_v1'\)\);/);
  assert.match(sql, /\(line->>'listPrice'\)::numeric,nullif\(product\.cost,0\),nullif\(line->'comboSnapshot'/);
  assert.match(sql, /revoke all on function public\.create_checkout_atomic\(uuid,uuid,jsonb\) from public, anon, authenticated;/);
  assert.match(sql, /raise exception 'WEB_SALE_COSTS_NOT_APPLIED'/);
  // The same policy and the same cost source (the line's own product, combo included) as the store sale.
  const store = readRepo('supabase/migrations/202610200001_component_combo_pricing.sql');
  assert.ok(store.includes("'cost_snapshot_policy','current_product_cost_at_sale_v1')"));
  assert.ok(store.includes('unit_cost_snapshot=product.cost\n    FROM public.products product WHERE item.order_id=v_order_id AND item.product_id=product.id;'));
  // Informes accepts that policy.
  assert.match(readRepo('lib/commercial-reporting/model.ts'), /order\.cost_snapshot_policy === "current_product_cost_at_sale_v1"/);
});

test('the backfill touches only web orders without a policy, keeps existing costs, backs up first and checks the counts', () => {
  const sql = code(BACKFILL);
  assert.match(sql, /raise exception 'WEB_SALE_COSTS_BACKFILL_BASE_MISSING/);
  assert.match(sql, /raise exception 'WEB_SALE_COSTS_BACKFILL_ALREADY_APPLIED'/);
  assert.ok(sql.indexOf('create table public.web_sale_costs_backup_20261222') < sql.indexOf('update public.order_items'));
  assert.match(sql, /where o\.channel = 'web' and not o\.historical_import and o\.metadata->>'cost_snapshot_policy' is null;/);
  assert.match(sql, /case when i\.unit_cost_snapshot is null and p\.cost > 0 then p\.cost end as new_unit_cost/);
  assert.match(sql, /and b\.new_unit_cost is not null and i\.unit_cost_snapshot is null;/);
  assert.match(sql, /'cost_source', 'owner_current_cost_20261222',\n      'cost_policy_before_owner_fix', coalesce\(o\.metadata->>'cost_snapshot_policy', 'none'\)/);
  assert.match(sql, /revoke all on public\.web_sale_costs_backup_20261222 from public, anon, authenticated, service_role;/);
  for (const guard of ['WEB_SALE_COSTS_BACKFILL_COUNT_MISMATCH', 'WEB_SALE_COSTS_BACKFILL_POSTCHECK_FAILED']) assert.match(sql, new RegExp(guard));
  assert.deepEqual([...sql.matchAll(/^\s*update public\.(\w+) \w+ set (\w+)/gm)].map(m => `${m[1]}.${m[2]}`), ['order_items.unit_cost_snapshot', 'orders.metadata']);
  assert.doesNotMatch(sql, /\b(insert into public|delete from)\b|paid_at|\bstock\b|total =/);
  // The checkout guard is off only around the cost update.
  assert.match(sql, /disable trigger guard_checkout_item;\n  update public\.order_items[\s\S]*?get diagnostics v_lines = row_count;\n  alter table public\.order_items enable trigger guard_checkout_item;/);
});

test('rollback and preview: the rollback restores from the backup and the old checkout; the preview only reads', () => {
  const rollback = code(ROLLBACK);
  assert.match(rollback, /raise exception 'WEB_SALE_COSTS_ROLLBACK_BACKUP_MISSING'/);
  assert.match(rollback, /set unit_cost_snapshot = b\.previous_unit_cost/);
  assert.match(rollback, /cost_policy_before_owner_fix/);
  assert.match(rollback, /drop table public\.web_sale_costs_backup_20261222;/);
  assert.match(rollback, /raise exception 'WEB_SALE_COSTS_ROLLBACK_FUNCTION_NOT_RESTORED'/);
  const preview = code(PREVIEW);
  assert.doesNotMatch(preview, /\b(insert|update|delete|alter|create|drop|truncate|begin|commit)\b/i);
  assert.match(preview, /where o\.channel = 'web' and not o\.historical_import and o\.metadata->>'cost_snapshot_policy' is null/);
  for (const file of [FUNCTION, BACKFILL, ROLLBACK, PREVIEW]) assert.equal(readRepo(file).includes('\r'), false, file);
});

describe('web sale costs / isolated PostgreSQL (WASM)', { skip: !runtimePath, concurrency: false }, () => {
  let db;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const definition = async () => (await one("select pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure) d")).d;
  const money = value => (value === null ? null : Number(value));
  async function product(cost) {
    const id = randomUUID();
    await q(`insert into products(id,category_id,name,slug,short_description,price,transfer_price,cash_price_approved_at,cost,stock,status)
      values($1::uuid,'11111111-1111-4111-8111-111111111111','SYNTHETIC',$1::text,'Synthetic only',17700,15300,now(),$2,10,'active')`, [id, cost]);
    return id;
  }
  const checkout = async items => (await one('select create_checkout_atomic($1,$2,$3) r', [randomUUID(), randomUUID(), JSON.stringify({
    customer: { fullName: 'Synthetic Buyer', phone: 'synthetic-only' }, shipping: { method: 'pickup' }, paymentMethod: 'transfer',
    items: items.map(productId => ({ productId, quantity: 1 })) })])).r.id;
  const lineCost = async (order, item) => money((await one('select unit_cost_snapshot c from order_items where order_id=$1 and product_id=$2', [order, item])).c);
  const meta = async order => (await one('select metadata m from orders where id=$1', [order])).m;
  const state = async () => ({
    lines: await q('select id, unit_cost_snapshot from order_items order by id'),
    orders: await q('select id, metadata from orders order by id'),
  });

  let withCost, noCost, zeroCost, laterCost, oldWeb, beforeSale, zeroSale, storeOrder, beforeFunction;
  before(async () => {
    db = await fullSchemaDatabase(runtimePath, '202612220001');
    [withCost, noCost, zeroCost, laterCost] = [await product(1000), await product(null), await product(0), await product(2000)];
    // Created by today's checkout: the cost is copied (0 included) but the order has no policy.
    beforeSale = await checkout([withCost, noCost]);
    zeroSale = await checkout([zeroCost]);
    // A web order from before 20/10/2026: no cost on its line.
    oldWeb = await checkout([laterCost]);
    await db.exec('alter table order_items disable trigger guard_checkout_item');
    await q('update order_items set unit_cost_snapshot=null where order_id=$1', [oldWeb]);
    await db.exec('alter table order_items enable trigger guard_checkout_item');
    // A store sale without cost is out of scope.
    storeOrder = randomUUID();
    await q(`insert into orders(id,order_number,channel,status,payment_status,subtotal,discount,shipping_cost,total,metadata)
      values($1,'SF-L-SYNTHETIC','store','pending','pending',15300,0,0,15300,'{}')`, [storeOrder]);
    await q(`insert into order_items(order_id,product_id,product_name,product_slug,category_name,unit_price,quantity,subtotal)
      values($1,$2::uuid,'SYNTHETIC',$2::text,'SYNTHETIC',15300,1,15300)`, [storeOrder, laterCost]);
    beforeFunction = await definition();
  });
  after(async () => { await db?.close(); });

  test('before the fix, the checkout stores the cost but no policy', async () => {
    assert.equal(await lineCost(beforeSale, withCost), 1000);
    assert.equal((await meta(beforeSale)).cost_snapshot_policy, undefined);
  });

  let afterFunction, newSale;
  test('a new web checkout saves the current cost and the policy; no cost or 0 stays unknown', async () => {
    await db.exec(readRepo(FUNCTION));
    newSale = await checkout([withCost, noCost, zeroCost]);
    assert.equal((await meta(newSale)).cost_snapshot_policy, 'current_product_cost_at_sale_v1');
    assert.equal((await meta(newSale)).checkout_version, 1);
    assert.deepEqual([await lineCost(newSale, withCost), await lineCost(newSale, noCost), await lineCost(newSale, zeroCost)], [1000, null, null]);
    assert.equal((await one("select has_function_privilege('anon','public.create_checkout_atomic(uuid,uuid,jsonb)','execute') x")).x, false);
    await assert.rejects(db.exec(readRepo(FUNCTION)), /already applied/);
    await db.exec('rollback');
    afterFunction = await state();
  });

  test('the backfill fills only web lines without cost, with today\'s cost above 0, and tags those orders', async () => {
    await q('update products set cost=2500 where id=$1', [laterCost]);
    await q('update products set cost=1100 where id=$1', [withCost]);
    await db.exec(readRepo(BACKFILL));
    assert.equal(await lineCost(oldWeb, laterCost), 2500);
    assert.equal(await lineCost(beforeSale, withCost), 1000, 'the cost of the day of the sale is kept');
    assert.equal(await lineCost(beforeSale, noCost), null, 'a product without cost stays unknown');
    assert.equal(await lineCost(zeroSale, zeroCost), 0, 'a line that already has a value is not touched');
    assert.equal(await lineCost(storeOrder, laterCost), null, 'store sales are out of scope');
    for (const order of [oldWeb, beforeSale, zeroSale]) {
      const m = await meta(order);
      assert.deepEqual([m.cost_snapshot_policy, m.cost_source, m.cost_policy_before_owner_fix], ['current_product_cost_at_sale_v1', 'owner_current_cost_20261222', 'none']);
    }
    assert.equal((await meta(newSale)).cost_source, undefined, 'orders born with the policy are not tagged');
    assert.deepEqual(await meta(storeOrder), {});
    assert.equal((await one("select count(*)::int n from web_sale_costs_backup_20261222")).n, 4);
    assert.equal((await one("select has_table_privilege('anon','public.web_sale_costs_backup_20261222','select') x")).x, false);
    assert.equal((await one("select tgenabled t from pg_trigger where tgname='guard_checkout_item'")).t, 'O');
    // The checkout lines are frozen again.
    await assert.rejects(q('update order_items set unit_cost_snapshot=1 where order_id=$1', [oldWeb]), /CHECKOUT_IMMUTABLE_ITEMS/);
    await assert.rejects(db.exec(readRepo(BACKFILL)), /WEB_SALE_COSTS_BACKFILL_ALREADY_APPLIED/);
    await db.exec('rollback');
  });

  test('the preview reads the same lines and the rollback leaves everything as it was', async () => {
    await db.exec(readRepo(ROLLBACK));
    assert.deepEqual(await state(), afterFunction);
    assert.equal(await definition(), beforeFunction);
    assert.equal((await one("select to_regclass('public.web_sale_costs_backup_20261222') t")).t, null);
    const preview = await q(readRepo(PREVIEW).replace(/;\s*$/, ''));
    const oldNumber = (await one('select order_number n from orders where id=$1', [oldWeb])).n;
    const old = preview.find(r => r.pedido === oldNumber);
    assert.deepEqual([money(old?.costo_que_se_carga), old?.que_pasa], [2500, 'se carga el costo de hoy']);
    assert.equal(preview[0].que_pasa, 'sigue sin costo: el producto no tiene costo');
    assert.equal(preview.length, 4);
    assert.equal(preview.some(r => r.pedido === 'SF-L-SYNTHETIC'), false);
  });
});
