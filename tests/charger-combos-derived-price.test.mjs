// Charger combos (owner 09/12/2026): pata argentina / pata común × cable USB-C a USB-C / USB-C a Lightning.
// Stock = the lower of the two pieces; price = 90 % of both cash prices, whole pesos rounded up, floating with the dollar.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { displayedWebPrice, getWebTransferPrice } from '../lib/web-transfer-pricing.ts';

const root = resolve(import.meta.dirname, '..');
const sql = readFileSync(resolve(root, 'supabase/migrations/202612090002_charger_combos_derived_price.sql'), 'utf8');

// Same arithmetic as component_combo_cash_price and the publication refresh.
const comboCash = (head, cable, percent = 10) => Math.ceil(Math.round((head + cable) * (100 - percent)) / 100);
// Whole pesos only (owner 09/12): list rounded down, so ceil(list × 0,75) gives back the exact cash price.
const comboList = cash => Math.trunc(cash / 0.75);

test('combo cash is 90 % of both pieces, rounded up; checkout charges exactly that cash price', () => {
  assert.equal(comboCash(14013, 12601), 23953);
  for (const [head, cable] of [[14013, 12601], [13900, 12500], [99999, 88888], [14014, 12602]]) {
    const cash = comboCash(head, cable), list = comboList(cash);
    assert.ok(cash < head + cable, 'cheaper than buying the pieces separately');
    assert.ok(Number.isInteger(list) && Number.isInteger(cash), 'whole pesos');
    assert.equal(Math.ceil(list * 0.75), cash, 'table check ceil(list × 0,75) = cash, the checkout rule');
    assert.equal(displayedWebPrice(getWebTransferPrice(list)), cash, 'store and cart show the cash price checkout charges');
  }
});

test('the database derives the price from the pieces instead of a fixed approved price', () => {
  assert.match(sql, /select ceil\(round\(\(public\.commercial_cash_unit_price\(h\.price, h\.transfer_price, h\.cash_price_approved_at\)\s+\+ public\.commercial_cash_unit_price\(c\.price, c\.transfer_price, c\.cash_price_approved_at\)\) \* \(100 - p_percent\) \/ 100, 2\)\)/);
  assert.match(sql, /trunc\(x\.cash \/ 0\.75\), x\.cash,/);
  assert.match(sql, /check \(combo_list_price = trunc\(combo_list_price\) and combo_transfer_price = ceil\(combo_list_price \* 0\.75\)\)/);
  assert.ok(sql.includes("'head_list:=round(rule.list_price*head.price/(head.price+cable.price));'"), 'checkout splits the list price in whole pesos');
  assert.match(sql, /percent numeric\(5,2\) not null check \(percent > 0 and percent < 50\)/);
  assert.match(sql, /values \(v_recipe\.id, 10\)/);
  // Every price move of a piece (the MEP job, a manual edit) refreshes its combos in the same transaction.
  assert.match(sql, /after update of price, transfer_price, cash_price_approved_at on public\.products/);
  for (const dead of ['approve_component_prices', 'configure_component_combo_price', 'component_price_changed()']) {
    assert.match(sql, new RegExp(`drop function public\\.${dead.replace(/[()]/g, '\\$&')}`));
  }
});

test('checkout prices a combo from its publication and fails closed without one', () => {
  assert.match(sql, /into rule from public\.component_offer_publications o where o\.recipe_id=r\.id and o\.connector=item->>''comboConnector'';/);
  assert.match(sql, /'if not found then raise exception ''COMBO_NOT_AVAILABLE''; end if;'/);
  assert.match(sql, /raise exception 'CHARGER_COMBO_BASE_CONTRACT_CHANGED: %'/);
});

test('the four combos use the real pieces by slug and a mismatch aborts the migration', () => {
  for (const slug of ['cabezal-iphone', 'cabezal-iphone-pata-comun', 'sfstore-cable-usbc-usbc-cargador', 'sfstore-cable-usbc-lightning-cargador']) {
    assert.ok(sql.includes(`'${slug}'`), slug);
  }
  assert.match(sql, /raise exception 'CHARGER_COMBO_RECIPE_MISMATCH: %'/);
  assert.match(sql, /raise exception 'CHARGER_COMBO_HEADS_NOT_FOUND'/);
  // The hidden presentation product never sells, floats or shows.
  assert.match(sql, /'stock', 0,\s+'commercial_blocked', true, 'web_visible', false/);
  assert.match(sql, /'cost_usd', null, 'markup_percent', null/);
  assert.match(sql, /revoke all on public\.component_combo_discounts from public, anon, authenticated;/);
});

test('a second run stops before changing anything', () => {
  assert.match(sql, /^begin;[\s\S]{0,120}if to_regclass\('public\.component_combo_discounts'\) is not null then\s+raise exception 'CHARGER_COMBOS_ALREADY_APPLIED/m);
});
