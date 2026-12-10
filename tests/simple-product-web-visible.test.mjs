import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const MIGRATION = "supabase/migrations/202612100001_simple_product_web_visible.sql";

// Owner decision 10/12/2026: a simple product is shown or hidden on the web from «Editar producto»;
// a family SKU keeps that switch on its family page.
test("simple product editor renders the web visibility switch under Estado", () => {
  const form = source("components/admin/products/product-form.tsx");
  assert.match(form, /\{!familySku \? <WebVisibleControl initialVisible=\{product\?\.web_visible \?\? true\} \/> : null\}/);
  assert.match(form, /<input type="hidden" name="webVisibleManaged" value="true" \/>/);
  assert.match(form, /name="webVisible"/);
  assert.match(form, /Visible en la web/);
  const status = form.indexOf("<ProductStatusControl");
  const visible = form.indexOf("<WebVisibleControl initialVisible");
  assert.ok(status > 0 && visible > status, "the switch follows Estado");
});

test("server sends web_visible only when the editor declared it, never for a family SKU", () => {
  const actions = source("app/admin/productos/actions.ts");
  assert.match(actions, /const webVisibleManaged = formData\.get\("webVisibleManaged"\) === "true";/);
  assert.match(actions, /if \(webVisibleManaged && existing\?\.family_id\) throw new Error\("La visibilidad de este SKU se administra desde su familia\."\);/);
  assert.match(actions, /\.\.\.\(webVisibleManaged \? \{ web_visible: formData\.get\("webVisible"\) === "on" \} : \{\}\)/);
});

test("migration lets the atomic save persist an optional boolean web_visible, fail-closed", () => {
  const sql = source(MIGRATION);
  assert.match(sql, /pg_get_functiondef\('public\.save_product_atomic_internal\(uuid,text,uuid,text,jsonb\)'::regprocedure\)/);
  assert.match(sql, /'cash_price_approved', 'volume_managed', 'web_visible'\)\)/);
  assert.match(sql, /jsonb_typeof\(p_payload->'product'->'web_visible'\) is distinct from 'boolean'/);
  assert.match(sql, /v_old\.family_id is not null/);
  assert.match(sql, /web_visible = case when p_payload->'product' \? 'web_visible' then v_product\.web_visible else web_visible end/);
  assert.match(sql, /coalesce\(\(p_payload->'product'->>'web_visible'\)::boolean, true\)/);
  assert.match(sql, /raise exception 'WEB_VISIBLE_BASE_CONTRACT_CHANGED/);
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  const rollback = source("reports/simple-product-web-visible-rollback.sql");
  assert.match(rollback, /'cash_price_approved', 'volume_managed'\)\)/);
});
