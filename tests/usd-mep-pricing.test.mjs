// Prices in dollars (owner 09/12/2026): USD cost × MEP seller × (1 + %) = cash price in whole pesos rounded up,
// list = cash / 0,75 rounded up; refreshed every 30 minutes; a move over 10% is held.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { parseMepQuote, parseUsdDecimal } from '../lib/usd-pricing.ts';

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const sql = read('supabase/migrations/202612090001_usd_mep_pricing.sql');
const quote = { moneda: 'USD', casa: 'bolsa', nombre: 'Bolsa', compra: 1657.8, venta: 1661, fechaActualizacion: '2026-12-09T19:05:00.000Z' };

test('only the MEP («bolsa») seller rate with a date is accepted', () => {
  assert.deepEqual(parseMepQuote(quote), { rate: 1661, quotedAt: '2026-12-09T19:05:00.000Z' });
  for (const bad of [{ ...quote, casa: 'blue' }, { ...quote, venta: '1661' }, { ...quote, venta: 50 }, { ...quote, venta: Number.NaN },
    { ...quote, fechaActualizacion: 'ayer' }, null, [], 'x']) assert.equal(parseMepQuote(bad), null);
});



test('admin decimals take a comma or a dot and up to two decimals', () => {
  assert.equal(parseUsdDecimal('2,25', 0.01, 100), 2.25);
  assert.equal(parseUsdDecimal('341.5', 0, 10000), 341.5);
  for (const bad of ['', '2,255', '-1', 'abc', '0', undefined]) assert.equal(parseUsdDecimal(bad, 0.01, 100), null, String(bad));
});

test('the database applies the same formula, holds big moves and stays service-role only', () => {
  assert.match(sql, /v_cash := ceil\(round\(v_row\.cost_usd \* p_rate \* \(1 \+ v_row\.markup_percent \/ 100\), 2\)\);/);
  assert.match(sql, /v_list := ceil\(round\(v_cash \/ 0\.75, 2\)\);/);
  assert.match(sql, /abs\(p_rate \/ v_previous - 1\) > 0\.10 then\s+return jsonb_build_object\('status', 'held'/);
  assert.match(sql, /cash_price_approved_at = clock_timestamp\(\)/);
  assert.match(sql, /check \(\(cost_usd is null\) = \(markup_percent is null\)\)/);
  for (const fn of ['apply_usd_pricing(numeric, timestamptz)', 'set_product_usd_pricing(uuid, numeric, numeric)']) {
    assert.ok(sql.includes(`revoke all on function public.${fn} from public, anon, authenticated;`), fn);
    assert.ok(sql.includes(`grant execute on function public.${fn} to service_role;`), fn);
  }
  assert.match(sql, /revoke all on public\.usd_rates from public, anon, authenticated;/);
  assert.equal(sql.includes('\r'), false);
});

test('a schedule refreshes it every 30 minutes behind CRON_SECRET, and the admin has a page for it', () => {
  const schedule = JSON.parse(read('vercel.json')).schedules['dolar-mep'];
  assert.deepEqual(schedule, { schedule: '*/30 * * * *', path: '/api/cron/dolar-mep', requestMethod: 'GET', jitter: 15 });
  const route = read('app/api/cron/dolar-mep/route.ts');
  assert.match(route, /if \(!isCronRequest\(request\)\) return [^\n]*401/);
  assert.match(read('lib/cron-auth.ts'), /process\.env\.CRON_SECRET/);
  assert.match(read('lib/cron-auth.ts'), /timingSafeEqual/);
  assert.match(route, /rpc\("apply_usd_pricing"/);
  assert.match(read('components/admin/admin-nav.tsx'), /"\/admin\/productos\/dolar":"\/admin\/productos\/precios"/);
  assert.match(read('components/admin/prices/price-parts.tsx'), /\["usd", "\/admin\/productos\/dolar", "En dólares"\]/);
  assert.match(read('app/admin/productos/dolar/actions.ts'), /requireAdminActionSession\(\)/);
});
