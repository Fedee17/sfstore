import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// Owner decision 09/12/2026: a family SKU keeps its list price from the family, but its cash price can be approved
// from the SKU editor (Stanley 650 ml: every color at the same cash price).
test("family SKU editor approves its own cash price while the list stays with the family", () => {
  const form = source("components/admin/products/product-form.tsx");
  assert.match(form, /const familySku = Boolean\(product\?\.family_id\)/);
  assert.match(form, /calculatePriceEnabled \|\| familySku\) \? String\(getEffectiveCashPrice/);
  assert.match(form, /\{calculatePriceEnabled \|\| familySku \? <input type="hidden" name="cashPriceApproval" value="calculator" \/> : null\}/);
  // Owner decision 21/12/2026: with a cost and a %, the database derives the prices, so both fields are read-only too.
  assert.match(form, /readOnly=\{familySku \|\| Boolean\(fromCost\)\}/);
});

test("server accepts a family SKU cash approval only with the family list price unchanged", () => {
  const actions = source("app/admin/productos/actions.ts");
  assert.match(actions, /"id, slug, status, category_id, cost, cost_source_purchase_item_id, historical_identity, family_id, price, transfer_price, cost_usd, markup_percent"/);
  const block = actions.slice(actions.indexOf('const cashApproved = !priced && formData.get("cashPriceApproval") === "calculator";'));
  assert.ok(block.length < actions.length);
  const approval = block.slice(0, block.indexOf("const volumeManaged"));
  assert.match(approval, /existing\?\.family_id && Number\(described\.price\) !== Number\(existing\.price\)/);
  assert.match(approval, /El precio de lista de este SKU se administra desde su familia\./);
  assert.doesNotMatch(approval, /if \(existing\?\.family_id\) throw/);
});
