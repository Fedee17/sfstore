// Prices from the cost (owner 21/12/2026): each product has its own %; cash = cost × (1 + %) up to the hundred and
// list = cash + the Mercado Pago collection cost. The database keeps both in step on every path that moves the cost.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { cashPriceFromCost, listPriceFactors, listPriceFromCash } from '../lib/products/commercial-pricing.ts';
import { fullSchemaDatabase, readRepo, SYNTHETIC_CATEGORY } from './fixtures/full-schema-pglite.mjs';

const MIGRATION = 'supabase/migrations/202612210001_price_from_cost.sql';
const DATA = 'supabase/migrations/202612210002_price_from_cost_data.sql';
const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;

test('the cash price is cost × (1 + %) rounded up to the hundred, in exact integer math', () => {
  assert.equal(cashPriceFromCost(1000, 40), 1400);
  assert.equal(cashPriceFromCost(1000.01, 40), 1500);
  assert.equal(cashPriceFromCost(999.99, 0), 1000);
  assert.equal(cashPriceFromCost(0.01, 0), 100);
  assert.equal(cashPriceFromCost(66700, 40), 93400); // 93.380 → 93.400.
  assert.equal(cashPriceFromCost(1000, 33.33), 1400);
  assert.equal(cashPriceFromCost(1500, 0.01), 1600);
  assert.equal(cashPriceFromCost(1, 10000), 200);
  for (const [cost, markup] of [[0, 40], [-1, 40], [1000, -1], [1000, 10000.01], [Number.NaN, 1], [1e13, 1]]) {
    assert.throws(() => cashPriceFromCost(cost, markup), String([cost, markup]));
  }
});

test('the database repeats the Mercado Pago factors of the list price', () => {
  const sql = readRepo(MIGRATION);
  const { keepCashPpm, keepFinancedPpm, stepCents } = listPriceFactors();
  assert.equal(keepCashPpm, BigInt(981124));
  assert.equal(keepFinancedPpm, BigInt(850000));
  assert.equal(stepCents, BigInt(30000));
  const denominator = keepFinancedPpm * stepCents;
  assert.ok(sql.includes(`round(p_cash * 100) * ${keepCashPpm} + ${denominator - BigInt(1)}, ${denominator})`));
  assert.ok(sql.includes(`div(round(p_cash * 100) + ${stepCents - BigInt(1)}, ${stepCents})) * ${stepCents / BigInt(100)}`));
  for (const file of [MIGRATION, DATA]) assert.equal(readRepo(file).includes('\r'), false, file);
});

describe('prices from the cost / isolated PostgreSQL (WASM)', { skip: !runtimePath, concurrency: false }, () => {
  let db;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const actor = randomUUID();
  const money = value => (value === null ? null : Number(value));
  async function product({ price = 15600, transfer = 13500, cost = null, markup = null, stock = 0, compare = null } = {}) {
    const id = randomUUID();
    await q(`insert into products(id,category_id,name,slug,short_description,price,transfer_price,cash_price_approved_at,cost,markup_percent,stock,status,compare_at_price)
      values($1::uuid,$2,'SYNTHETIC',$1::text,'Synthetic only',$3,$4,now(),$5,$6,$7,'active',$8)`, [id, SYNTHETIC_CATEGORY, price, transfer, cost, markup, stock, compare]);
    return id;
  }
  const prices = async id => {
    const row = await one('select price,transfer_price,cash_price_approved_at,cost,markup_percent,compare_at_price,list_price_override from products where id=$1', [id]);
    return { list: money(row.price), cash: money(row.transfer_price), approved: row.cash_price_approved_at !== null, cost: money(row.cost),
      markup: money(row.markup_percent), compare: money(row.compare_at_price), override: money(row.list_price_override) };
  };
  const expected = (cost, markup) => { const cash = cashPriceFromCost(cost, markup); return { cash, list: listPriceFromCash(cash) }; };

  before(async () => { db = await fullSchemaDatabase(runtimePath); });
  after(async () => { await db?.close(); });

  test('the SQL formulas give exactly the TypeScript figures', async () => {
    const cashes = [100, 300, 999, 1000, 13500, 14000, 31200, 38200, 93400, 150000, 1234567, 9876500];
    const rows = await q('select c, public.list_price_from_cash(c) l from unnest($1::numeric[]) c', [cashes]);
    for (const row of rows) assert.equal(Number(row.l), listPriceFromCash(Number(row.c)), row.c);
    const pairs = [[1000, 40], [1000.01, 40], [999.99, 0], [0.01, 0], [66700, 40], [1000, 33.33], [1500, 0.01], [12345.67, 87.65], [8000, 250]];
    for (const [cost, markup] of pairs) {
      assert.equal(Number((await one('select public.cash_price_from_cost($1,$2) c', [cost, markup])).c), cashPriceFromCost(cost, markup), String([cost, markup]));
    }
    assert.equal((await one('select public.cash_price_from_cost(0, 40) c')).c, null);
  });

  test('setting a % prices the product, approves the cash price and records the % in the history', async () => {
    const id = await product({ cost: 66700, compare: 150000 });
    await q('update products set markup_percent=40 where id=$1', [id]);
    assert.deepEqual(await prices(id), { ...expected(66700, 40), approved: true, cost: 66700, markup: 40, compare: 150000, override: null });
    assert.equal((await prices(id)).cash, 93400);
    const fields = (await q('select field from product_change_events where product_id=$1 order by field', [id])).map(r => r.field);
    assert.deepEqual(fields, ['markup_percent', 'price', 'transfer_price']);
  });

  test('a struck-through price at or below the new list is erased', async () => {
    const id = await product({ cost: 1000, compare: 1800 });
    await q('update products set markup_percent=40 where id=$1', [id]); // list 1.800.
    assert.equal((await prices(id)).compare, null);
  });

  test('a price typed by hand on a product with a % is put back; without a % or a cost nothing moves', async () => {
    const priced = await product({ cost: 1000, markup: 40 });
    await q('update products set price=99900, transfer_price=50000, cash_price_approved_at=now() where id=$1', [priced]);
    assert.deepEqual([(await prices(priced)).cash, (await prices(priced)).list], [1400, listPriceFromCash(1400)]);
    const manual = await product({ cost: 1000 });
    await q('update products set price=20000 where id=$1', [manual]);
    assert.deepEqual([(await prices(manual)).list, (await prices(manual)).cash], [20000, 13500]);
    const noCost = await product({ markup: 40 });
    assert.deepEqual([(await prices(noCost)).list, (await prices(noCost)).cash], [15600, 13500]);
  });

  test('a confirmed purchase moves the cost and, with it, both prices', async () => {
    const supplier = randomUUID();
    await q("insert into suppliers(id,name,normalized_name) values($1::uuid,'SYNTHETIC',$1::text)", [supplier]);
    const id = await product({ cost: 1000, markup: 40, stock: 1 });
    const draft = (await one("select save_purchase_draft(null,$1,'2026-12-21',0,'SYNTHETIC',$2,$3) id",
      [supplier, actor, JSON.stringify([{ product_id: id, quantity: 2, unit_purchase_cost: 2000 }])])).id;
    await q('select confirm_purchase($1,$2)', [draft, actor]);
    assert.deepEqual(await prices(id), { ...expected(2000, 40), approved: true, cost: 2000, markup: 40, compare: null, override: null });
  });

  test('the charger conversion averages the cost and reprices; its reversal puts the prices back', async () => {
    const supplier = randomUUID();
    await q("insert into suppliers(id,name,normalized_name) values($1::uuid,'SYNTHETIC',$1::text)", [supplier]);
    const piece = async (stock = 0, cost = 0) => product({ stock, cost });
    const source = await piece(), head = await piece(1, 3650), cc = await piece(), lightning = await piece(), presentation = await piece(), legacy = await piece();
    await q('update products set markup_percent=40 where id=$1', [head]);
    const before = await prices(head);
    assert.deepEqual([before.cash, before.list], [expected(3650, 40).cash, expected(3650, 40).list]);
    const po = (await one("select save_purchase_draft(null,$1,'2026-12-21',17000,'SYNTHETIC',$2,$3) id",
      [supplier, actor, JSON.stringify([{ product_id: source, quantity: 20, unit_purchase_cost: 5957 }])])).id;
    await q('select confirm_purchase($1,$2)', [po, actor]);
    const recipe = (await one("select register_component_recipe('SYNTHETIC CHARGER',$1,$2,$3,$4,$5,$6) id", [source, head, cc, lightning, presentation, legacy])).id;
    const plan = (await one('select get_component_conversion_plan($1,$2,10,10) p', [po, recipe])).p;
    const key = randomUUID();
    await q('select apply_component_conversion($1,$2,$3,$4,10,10,$5)', [key, actor, po, recipe, plan.fingerprint]);
    const averaged = await prices(head);
    assert.notEqual(averaged.cost, 3650);
    assert.deepEqual([averaged.cash, averaged.list, averaged.approved], [expected(averaged.cost, 40).cash, expected(averaged.cost, 40).list, true]);
    await q("select reverse_component_conversion($1,$2,$3,'SYNTHETIC REVERSAL')", [randomUUID(), key, actor]);
    const reversed = await prices(head);
    assert.deepEqual([reversed.cost, reversed.cash, reversed.list], [3650, before.cash, before.list]);
  });

  test('the MEP job writes the cost and the % prices it; a held rate changes nothing; «Volver a pesos» keeps the %', async () => {
    await q("delete from usd_rates");
    await q("insert into usd_rates(rate,quoted_at,products_changed) values(1500, now(), 0)");
    const id = await product();
    await q('select set_product_usd_pricing($1, 10, 50)', [id]);
    assert.deepEqual(await prices(id), { ...expected(15000, 50), approved: true, cost: 15000, markup: 50, compare: null, override: null });
    assert.equal((await one('select apply_usd_pricing(1550, now()) r')).r.status, 'applied');
    assert.deepEqual(await prices(id), { ...expected(15500, 50), approved: true, cost: 15500, markup: 50, compare: null, override: null });
    const kept = await prices(id);
    assert.equal((await one('select apply_usd_pricing(2000, now()) r')).r.status, 'held');
    assert.deepEqual(await prices(id), kept);
    assert.equal((await one('select set_product_usd_pricing($1, null, null) r', [id])).r.status, 'cleared');
    assert.deepEqual(await prices(id), kept);
    assert.equal((await one('select cost_usd from products where id=$1', [id])).cost_usd, null);
    await q('update products set cost=20000 where id=$1', [id]);
    assert.equal((await prices(id)).cash, expected(20000, 50).cash);
  });

  test('a family SKU with a % carries its own list as an override and stays valid', async () => {
    const family = randomUUID();
    await q('select save_product_family($1,0,$2,$3,$4,15600)', [family, 'SYNTHETIC FAMILY', `synthetic-family-${family}`, SYNTHETIC_CATEGORY]);
    const option = (await one("select add_product_family_option($1,'Color',array['Negro','Verde']) id", [family])).id;
    const values = await q('select id,label from product_family_option_values where option_id=$1 order by label', [option]);
    const sku = randomUUID(), other = randomUUID();
    for (const [id, value] of [[sku, values[0].id], [other, values[1].id]]) {
      await q('select configure_product_variant($1,$2,null,$3,null,false,false,$4)', [id, family, JSON.stringify({ [option]: value }),
        JSON.stringify({ name: `SYNTHETIC ${id}`, slug: `synthetic-${id}`, sku: `TEST-${id}` })]);
    }
    await q('update products set cost=2000, markup_percent=40 where id=$1', [sku]);
    const priced = await prices(sku);
    assert.deepEqual([priced.cash, priced.list, priced.override], [expected(2000, 40).cash, expected(2000, 40).list, expected(2000, 40).list]);
    const revision = (await one('select revision from product_families where id=$1', [family])).revision;
    await q('select save_product_family($1,$2,$3,$4,$5,18000)', [family, revision, 'SYNTHETIC FAMILY', `synthetic-family-${family}`, SYNTHETIC_CATEGORY]);
    assert.equal((await prices(sku)).list, expected(2000, 40).list);
    assert.equal((await prices(other)).list, 18000);
  });

  test('a charger piece with a % refreshes its combos with the same list rule', async () => {
    const head = (await one("select id from products where slug='cabezal-iphone'")).id;
    await q('update products set cost=10000, markup_percent=40 where id=$1', [head]);
    const combos = await q('select combo_list_price l, combo_transfer_price c from component_offer_publications where head_product=$1', [head]);
    assert.ok(combos.length > 0);
    for (const combo of combos) assert.equal(Number(combo.l), listPriceFromCash(Number(combo.c)));
  });

  test('the product editor saves the % and the trigger prices it', async () => {
    const id = await product({ cost: 1000 });
    const version = (await one('select get_product_save_version($1) v', [id])).v;
    const payload = { category_id: SYNTHETIC_CATEGORY, name: 'SYNTHETIC', slug: id, short_description: 'Synthetic only', description: null,
      price: 15600, transfer_price: 13500, compare_at_price: null, cost: 1000, markup_percent: 40, sku: null, featured: false, status: 'active' };
    await q('select update_product_atomic($1,$2,$3,$4)', [randomUUID(), id, version, JSON.stringify({ product: payload, attributes: [], images: [] })]);
    assert.deepEqual([(await prices(id)).markup, (await prices(id)).cash], [40, 1400]);
    const next = (await one('select get_product_save_version($1) v', [id])).v;
    const withoutMarkup = { ...payload }; delete withoutMarkup.markup_percent;
    await q('select update_product_atomic($1,$2,$3,$4)', [randomUUID(), id, next, JSON.stringify({ product: { ...withoutMarkup, cost: 2000 }, attributes: [], images: [] })]);
    assert.deepEqual([(await prices(id)).markup, (await prices(id)).cash], [40, 2800]);
    await assert.rejects(q('select update_product_atomic($1,$2,$3,$4)', [randomUUID(), id, (await one('select get_product_save_version($1) v', [id])).v,
      JSON.stringify({ product: { ...payload, markup_percent: 1.234 }, attributes: [], images: [] })]), /PRODUCT_INVALID_MONEY/);
  });

  test('bulk price adjustments refuse a product with a %', async () => {
    const id = await product({ cost: 1000, markup: 40 });
    const row = await one('select price,transfer_price,cash_price_approved_at from products where id=$1', [id]);
    await assert.rejects(q('select bulk_adjust_product_prices($1)', [JSON.stringify([{ id, expected_price: Number(row.price),
      expected_transfer_price: Number(row.transfer_price), expected_approved_at: row.cash_price_approved_at, new_price: 5000, new_transfer_price: null }])]),
    /BULK_PRICE_CHANGED/);
  });

  test('public roles cannot run the new functions', async () => {
    await q('set role anon');
    try {
      await assert.rejects(q('select public.cash_price_from_cost(1, 1)'), /permission denied/);
      await assert.rejects(q('select public.list_price_from_cash(1)'), /permission denied/);
    } finally { await q('reset role'); }
  });
});

describe('prices from the cost, data migration / isolated PostgreSQL (WASM)', { skip: !runtimePath, concurrency: false }, () => {
  let db;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const one = async (sql, args = []) => (await q(sql, args))[0];
  const rows = {};
  async function product(name, { price, transfer = null, approved = true, cost = null, compare = null }) {
    const id = randomUUID();
    await q(`insert into products(id,category_id,name,slug,short_description,price,transfer_price,cash_price_approved_at,cost,stock,status,compare_at_price)
      values($1::uuid,$2,$3,$1::text,'Synthetic only',$4,$5,case when $6 then now() end,$7,0,'active',$8)`,
    [id, SYNTHETIC_CATEGORY, name, price, transfer, approved, cost, compare]);
    rows[name] = id;
  }
  const state = async name => one('select price,transfer_price,markup_percent,compare_at_price,list_price_override,cash_price_approved_at from products where id=$1', [rows[name]]);

  before(async () => {
    db = await fullSchemaDatabase(runtimePath, '202612210001');
    await product('exact', { price: 124500, transfer: 93400, cost: 66700 });       // 93.400 = 66.700 × 1,40 up to the hundred.
    await product('cents', { price: 18000, transfer: 13450, cost: 9000 });         // goes up to 13.500.
    await product('decimal', { price: 50000, transfer: 40000, cost: 30000 });      // no whole % lands on 40.000: 33,3 %.
    await product('unapproved', { price: 18000, approved: false, cost: 9000 });    // cash today = list × 0,75.
    await product('no-cost', { price: 18000, transfer: 13500 });
    await product('below-cost', { price: 18000, transfer: 13500, cost: 14000 });
    await product('compare-low', { price: 18000, transfer: 13500, compare: 15600 });
    await product('compare-high', { price: 18000, transfer: 13500, compare: 30000 });
    await q("insert into usd_rates(rate,quoted_at,products_changed) values(1500, now(), 0)");
    const usd = randomUUID();
    await q(`insert into products(id,category_id,name,slug,short_description,price,stock,status) values($1::uuid,$2,'usd',$1::text,'Synthetic only',1000,0,'active')`, [usd, SYNTHETIC_CATEGORY]);
    await q('select set_product_usd_pricing($1, 10, 50)', [usd]);
    rows.usd = usd;
    await db.exec(readRepo(MIGRATION));
    await db.exec(readRepo(DATA));
  });
  after(async () => { await db?.close(); });

  test('the shortest % that lands on today\'s cash price rounded up to the hundred', async () => {
    assert.deepEqual([Number((await state('exact')).markup_percent), Number((await state('exact')).transfer_price)], [40, 93400]);
    assert.deepEqual([Number((await state('cents')).markup_percent), Number((await state('cents')).transfer_price)], [50, 13500]);
    const decimal = await state('decimal');
    assert.deepEqual([Number(decimal.markup_percent), Number(decimal.transfer_price)], [33.3, 40000]);
    assert.equal(Number((await state('unapproved')).transfer_price), 13500);
    for (const name of ['exact', 'cents', 'decimal', 'unapproved']) {
      const row = await state(name);
      assert.equal(Number(row.price), listPriceFromCash(Number(row.transfer_price)), name);
      assert.ok(row.cash_price_approved_at, name);
    }
  });

  test('without a cost or at/below cost the cash price stays and only the list follows the rule', async () => {
    for (const name of ['no-cost', 'below-cost', 'compare-low', 'compare-high']) {
      const row = await state(name);
      assert.equal(row.markup_percent, null, name);
      assert.deepEqual([Number(row.transfer_price), Number(row.price)], [13500, listPriceFromCash(13500)], name);
    }
    assert.equal((await state('compare-low')).compare_at_price, null);
    assert.equal(Number((await state('compare-high')).compare_at_price), 30000);
  });

  test('dollar products and charger combos follow the same list rule', async () => {
    const usd = await state('usd');
    assert.deepEqual([Number(usd.transfer_price), Number(usd.price)], [cashPriceFromCost(15000, 50), listPriceFromCash(cashPriceFromCost(15000, 50))]);
    const combos = await q('select combo_list_price l, combo_transfer_price c from component_offer_publications');
    assert.ok(combos.length > 0);
    for (const combo of combos) assert.equal(Number(combo.l), listPriceFromCash(Number(combo.c)));
  });

  test('the previous values are kept for the rollback, out of reach of the app', async () => {
    const saved = await one('select price,transfer_price from price_from_cost_backup_products where id=$1', [rows.cents]);
    assert.deepEqual([Number(saved.price), Number(saved.transfer_price)], [18000, 13450]);
    await q('set role service_role');
    try { await assert.rejects(q('select * from price_from_cost_backup_products'), /permission denied/); } finally { await q('reset role'); }
  });

  test('the rollback puts every price back and removes the new functions', async () => {
    await db.exec(readRepo('reports/precio-por-porcentaje-rollback.sql'));
    const cents = await state('cents');
    assert.deepEqual([Number(cents.price), Number(cents.transfer_price), cents.markup_percent], [18000, 13450, null]);
    assert.equal(Number((await state('compare-low')).compare_at_price), 15600);
    assert.equal((await one("select to_regprocedure('public.cash_price_from_cost(numeric,numeric)') f")).f, null);
    assert.equal((await one("select count(*)::int n from pg_trigger where tgname='products_derive_prices_from_cost'")).n, 0);
    const combos = await q('select combo_list_price l, combo_transfer_price c from component_offer_publications');
    for (const combo of combos) assert.equal(Number(combo.l), Math.ceil(Number(combo.c) / 0.75 / 100) * 100);
    assert.equal((await one('select set_product_usd_pricing($1, null, null) r', [rows.usd])).r.status, 'cleared');
    assert.equal((await one('select markup_percent from products where id=$1', [rows.usd])).markup_percent, null);
  });
});
