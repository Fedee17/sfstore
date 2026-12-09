// Owner decision 09/12/2026: every price that floats with the dollar is rounded up to the hundred (pieces and combos).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

const sql = readFileSync(resolve(import.meta.dirname, '..', 'supabase/migrations/202612090003_round_prices_hundreds.sql'), 'utf8');
const up100 = n => Math.ceil(Math.round(n * 100) / 100 / 100) * 100;

test('pieces and combos round up to the hundred, never below the computed price', () => {
  const head = up100(14013), cable = up100(12601);
  assert.deepEqual([head, up100(head / 0.75), cable, up100(cable / 0.75)], [14100, 18800, 12700, 17000]);
  const combo = up100((head + cable) * 0.9);
  assert.deepEqual([combo, up100(combo / 0.75)], [24200, 32300]);
  assert.ok(combo < head + cable, 'the combo stays cheaper than both pieces');
});

test('the MEP job, the admin and the combos use the hundred', () => {
  assert.match(sql, /'v_cash := ceil\(round\(v_row\.cost_usd \* p_rate \* \(1 \+ v_row\.markup_percent \/ 100\), 2\) \/ 100\) \* 100;'/);
  assert.match(sql, /'v_cash := ceil\(round\(p_cost_usd \* v_rate \* \(1 \+ p_markup \/ 100\), 2\) \/ 100\) \* 100;'/);
  assert.equal(sql.split("'v_list := ceil(round(v_cash / 0.75, 2) / 100) * 100;'").length - 1, 2);
  assert.match(sql, /\* \(100 - p_percent\) \/ 100, 2\) \/ 100\) \* 100/);
  assert.ok(sql.includes("'ceil(x.cash / 0.75 / 100) * 100, x.cash,'"));
  assert.match(sql, /check \(combo_list_price = ceil\(combo_list_price \/ 100\) \* 100 and combo_transfer_price = ceil\(combo_transfer_price \/ 100\) \* 100\s+and combo_transfer_price <= combo_list_price\)/);
});

test('checkout charges the stored combo cash price, and the migration fails closed', () => {
  assert.ok(sql.includes("'final:=case when p_discounted then rule.transfer_target else rule.list_price end;'"));
  assert.match(sql, /raise exception 'ROUND_HUNDREDS_BASE_CONTRACT_CHANGED: %'/);
  assert.match(sql, /raise exception 'ROUND_HUNDREDS_ALREADY_APPLIED_OR_BASE_MISSING/);
  assert.match(sql, /raise exception 'USD_RATE_MISSING'/);
});
