// Web sales and encargos count for the profit (owner 22/12/2026): new web checkouts and encargos store the cost and the
// policy; existing encargos get the product's current cost where they had none, guarded, backed up and reversible.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { fullSchemaDatabase, readRepo } from './fixtures/full-schema-pglite.mjs';

const WEB = 'supabase/migrations/202612220001_web_sale_costs.sql';
const ORDERS = 'supabase/migrations/202612220002_customer_order_costs.sql';
const ROLLBACK = 'reports/sale-costs-rollback.sql';
const PREVIEW = 'reports/customer-order-costs-read-only.sql';
const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;
const code = file => readRepo(file).replace(/^--.*$/gm, '');

test('the checkout writes the store-sale cost policy and never a cost of 0, fail-closed', () => {
  const sql = code(WEB);
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  assert.match(sql, /raise exception 'WEB_SALE_COSTS_BASE_CONTRACT_CHANGED: already applied'/);
  assert.match(sql, /'reservation_seconds',86400,'cost_snapshot_policy','current_product_cost_at_sale_v1'\)\);/);
  assert.match(sql, /\(line->>'listPrice'\)::numeric,nullif\(product\.cost,0\),nullif\(line->'comboSnapshot'/);
  assert.match(sql, /revoke all on function public\.create_checkout_atomic\(uuid,uuid,jsonb\) from public, anon, authenticated;/);
  assert.match(sql, /raise exception 'WEB_SALE_COSTS_NOT_APPLIED'/);
  // The same policy and the same cost source (the line's own product, combo included) as the store sale.
  const store = readRepo('supabase/migrations/202610200001_component_combo_pricing.sql');
  assert.ok(store.includes("'cost_snapshot_policy','current_product_cost_at_sale_v1')"));
  assert.ok(store.includes('unit_cost_snapshot=product.cost\n    FROM public.products product WHERE item.order_id=v_order_id AND item.product_id=product.id;'));
  assert.match(readRepo('lib/commercial-reporting/model.ts'), /order\.cost_snapshot_policy === "current_product_cost_at_sale_v1"/);
});

test('encargos: the function stores cost and policy on create and edit; the backfill touches only encargos without a policy', () => {
  const sql = code(ORDERS);
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  for (const guard of ['CUSTOMER_ORDER_COSTS_BASE_MISSING', 'CUSTOMER_ORDER_COSTS_ALREADY_APPLIED', 'CUSTOMER_ORDER_COSTS_BASE_CONTRACT_CHANGED',
    'CUSTOMER_ORDER_COSTS_COUNT_MISMATCH', 'CUSTOMER_ORDER_COSTS_POSTCHECK_FAILED']) assert.match(sql, new RegExp(guard));
  assert.match(sql, /round\(item\.unit_price \* item\.quantity, 2\), nullif\(product\.cost, 0\)/);
  assert.match(sql, /'created_by', p_created_by,\n        'cost_snapshot_policy', 'current_product_cost_at_sale_v1'\),/);
  assert.match(sql, /revoke all on function public\.save_customer_order\(uuid,uuid,uuid,text,text,date,text,jsonb\) from public, anon, authenticated;/);
  assert.ok(sql.indexOf('create table public.customer_order_costs_backup_20261222') < sql.indexOf('update public.order_items'));
  assert.match(sql, /where o\.channel = 'order' and not o\.historical_import and o\.metadata->>'cost_snapshot_policy' is null;/);
  assert.match(sql, /case when i\.unit_cost_snapshot is null and p\.cost > 0 then p\.cost end as new_unit_cost/);
  assert.match(sql, /and b\.new_unit_cost is not null and i\.unit_cost_snapshot is null;/);
  assert.match(sql, /'cost_source', 'owner_current_cost_20261222',\n      'cost_policy_before_owner_fix', coalesce\(o\.metadata->>'cost_snapshot_policy', 'none'\)/);
  assert.match(sql, /revoke all on public\.customer_order_costs_backup_20261222 from public, anon, authenticated, service_role;/);
  assert.deepEqual([...sql.matchAll(/^\s*update public\.(\w+) \w+ set (\w+)/gm)].map(m => `${m[1]}.${m[2]}`), ['order_items.unit_cost_snapshot', 'orders.metadata']);
  // The data part writes only costs and cost metadata.
  assert.doesNotMatch(sql.slice(sql.indexOf('lock table')), /\b(insert into public|delete from)\b|paid_at|\bstock\b|total =/);
  // save_customer_order has a single definition (202609210001): every anchor is in it once.
  const base = readRepo('supabase/migrations/202609210001_orders_workflow.sql');
  for (const anchor of ["jsonb_build_object('source', 'sfstore_admin_order', 'created_by', p_created_by),",
    '      payment_status = v_payment_status where id = p_order_id;', '    round(item.unit_price * item.quantity, 2)\n  from jsonb_to_recordset(p_items)']) {
    assert.equal(base.split(anchor).length, 2, anchor);
  }
});

test('rollback and preview: the rollback restores from the backup and both previous bodies; the preview only reads', () => {
  const rollback = code(ROLLBACK);
  assert.match(rollback, /raise exception 'SALE_COSTS_ROLLBACK_BACKUP_MISSING'/);
  assert.match(rollback, /set unit_cost_snapshot = b\.previous_unit_cost/);
  assert.match(rollback, /cost_policy_before_owner_fix/);
  assert.match(rollback, /drop table public\.customer_order_costs_backup_20261222;/);
  assert.match(rollback, /raise exception 'SALE_COSTS_ROLLBACK_FUNCTION_NOT_RESTORED'/);
  const preview = code(PREVIEW);
  assert.doesNotMatch(preview, /\b(insert|update|delete|alter|create|drop|truncate|begin|commit)\b/i);
  assert.match(preview, /where o\.channel = 'order' and not o\.historical_import and o\.metadata->>'cost_snapshot_policy' is null/);
  for (const file of [WEB, ORDERS, ROLLBACK, PREVIEW]) assert.equal(readRepo(file).includes('\r'), false, file);
});

describe('sale costs / isolated PostgreSQL (WASM)', { skip: !runtimePath, concurrency: false }, () => {
  let db;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const definitions = async () => (await one(`select pg_get_functiondef('public.create_checkout_atomic(uuid,uuid,jsonb)'::regprocedure) w,
    pg_get_functiondef('public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb)'::regprocedure) o`));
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
  const encargo = async (items, orderId = null) => (await one('select save_customer_order($1,$2,$3,$4,$5,$6,$7,$8) r', [orderId,
    orderId ? null : randomUUID(), randomUUID(), 'Synthetic Buyer', null, null, null,
    JSON.stringify(items.map(id => ({ product_id: id, quantity: 1, unit_price: 15300 })))])).r.order_id;
  const lineCost = async (order, item) => money((await one('select unit_cost_snapshot c from order_items where order_id=$1 and product_id=$2', [order, item])).c);
  const meta = async order => (await one('select metadata m from orders where id=$1', [order])).m;
  const state = async () => ({
    lines: await q('select id, unit_cost_snapshot from order_items order by id'),
    orders: await q('select id, metadata from orders order by id'),
  });

  let withCost, noCost, zeroCost, laterCost, oldEncargo, laterEncargo, oldWeb, storeOrder, original;
  before(async () => {
    db = await fullSchemaDatabase(runtimePath, '202612220001');
    [withCost, noCost, zeroCost, laterCost] = [await product(1000), await product(null), await product(0), await product(2000)];
    // Today's encargos store no cost and no policy.
    oldEncargo = await encargo([withCost, noCost, zeroCost]);
    laterEncargo = await encargo([laterCost]);
    // A web order without a policy (cancelled or a test in production) and a store sale without cost are out of scope.
    oldWeb = await checkout([withCost]);
    storeOrder = randomUUID();
    await q(`insert into orders(id,order_number,channel,status,payment_status,subtotal,discount,shipping_cost,total,metadata)
      values($1,'SF-L-SYNTHETIC','store','pending','pending',15300,0,0,15300,'{}')`, [storeOrder]);
    await q(`insert into order_items(order_id,product_id,product_name,product_slug,category_name,unit_price,quantity,subtotal)
      values($1,$2::uuid,'SYNTHETIC',$2::text,'SYNTHETIC',15300,1,15300)`, [storeOrder, laterCost]);
    original = await definitions();
  });
  after(async () => { await db?.close(); });

  test('before the fix, an encargo stores no cost and no policy', async () => {
    assert.equal(await lineCost(oldEncargo, withCost), null);
    assert.equal((await meta(oldEncargo)).cost_snapshot_policy, undefined);
  });

  test('a new web checkout saves the current cost and the policy; no cost or 0 stays unknown', async () => {
    await db.exec(readRepo(WEB));
    const sale = await checkout([withCost, noCost, zeroCost]);
    assert.equal((await meta(sale)).cost_snapshot_policy, 'current_product_cost_at_sale_v1');
    assert.deepEqual([await lineCost(sale, withCost), await lineCost(sale, noCost), await lineCost(sale, zeroCost)], [1000, null, null]);
    await assert.rejects(db.exec(readRepo(WEB)), /already applied/);
    await db.exec('rollback');
  });

  let beforeBackfill;
  test('the backfill fills only encargo lines without cost, with today\'s cost above 0, and tags those encargos', async () => {
    await q('update products set cost=2500 where id=$1', [laterCost]);
    beforeBackfill = await state();
    await db.exec(readRepo(ORDERS));
    assert.deepEqual([await lineCost(oldEncargo, withCost), await lineCost(oldEncargo, noCost), await lineCost(oldEncargo, zeroCost)], [1000, null, null]);
    assert.equal(await lineCost(laterEncargo, laterCost), 2500);
    for (const order of [oldEncargo, laterEncargo]) {
      const m = await meta(order);
      assert.deepEqual([m.cost_snapshot_policy, m.cost_source, m.cost_policy_before_owner_fix, m.source],
        ['current_product_cost_at_sale_v1', 'owner_current_cost_20261222', 'none', 'sfstore_admin_order']);
    }
    assert.equal(await lineCost(oldWeb, withCost), 1000);
    assert.equal((await meta(oldWeb)).cost_snapshot_policy, undefined, 'web orders without a policy are out of scope');
    assert.equal(await lineCost(storeOrder, laterCost), null, 'store sales are out of scope');
    assert.deepEqual(await meta(storeOrder), {});
    assert.equal((await one('select count(*)::int n from customer_order_costs_backup_20261222')).n, 4);
    assert.equal((await one("select has_table_privilege('anon','public.customer_order_costs_backup_20261222','select') x")).x, false);
    assert.equal((await one("select has_function_privilege('anon','public.save_customer_order(uuid,uuid,uuid,text,text,date,text,jsonb)','execute') x")).x, false);
    await assert.rejects(db.exec(readRepo(ORDERS)), /CUSTOMER_ORDER_COSTS_ALREADY_APPLIED/);
    await db.exec('rollback');
  });

  test('the preview lists the encargo lines and the rollback leaves everything exactly as it was', async () => {
    await db.exec(readRepo(ROLLBACK));
    assert.deepEqual(await state(), beforeBackfill);
    assert.deepEqual(await definitions(), original);
    assert.equal((await one("select to_regclass('public.customer_order_costs_backup_20261222') t")).t, null);
    const preview = await q(readRepo(PREVIEW).replace(/;\s*$/, ''));
    assert.equal(preview.length, 4);
    assert.ok(preview.every(r => r.pedido.startsWith('SF-P-')), 'only encargos');
    assert.equal(preview[0].que_pasa, 'sigue sin costo: el producto no tiene costo');
    const later = preview.find(r => money(r.costo_actual_del_producto) === 2500);
    assert.deepEqual([money(later.costo_que_se_carga), later.que_pasa], [2500, 'se carga el costo de hoy']);
  });

  test('a new encargo saves cost and policy; editing it takes the cost again and keeps the policy', async () => {
    await db.exec(readRepo(WEB));
    await db.exec(readRepo(ORDERS));
    const created = await encargo([withCost, noCost, zeroCost]);
    assert.deepEqual([await lineCost(created, withCost), await lineCost(created, noCost), await lineCost(created, zeroCost)], [1000, null, null]);
    assert.equal((await meta(created)).cost_snapshot_policy, 'current_product_cost_at_sale_v1');
    assert.equal((await meta(created)).cost_source, undefined);
    await q('update products set cost=1200 where id=$1', [withCost]);
    await encargo([withCost, laterCost], created);
    assert.deepEqual([await lineCost(created, withCost), await lineCost(created, laterCost)], [1200, 2500]);
    assert.equal((await meta(created)).cost_snapshot_policy, 'current_product_cost_at_sale_v1');
    // A backfilled encargo, once edited, owns its costs: the backfill tag goes away and the policy stays.
    await encargo([withCost], oldEncargo);
    const m = await meta(oldEncargo);
    assert.deepEqual([m.cost_snapshot_policy, m.cost_source, m.cost_policy_before_owner_fix, m.source],
      ['current_product_cost_at_sale_v1', undefined, undefined, 'sfstore_admin_order']);
    assert.equal(await lineCost(oldEncargo, withCost), 1200);
  });
});
