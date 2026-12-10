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
  assert.match(form, /\{familySku \? <input type="hidden" name="cashPriceApproval" value="calculator" \/> : null\}/);
  assert.match(form, /readOnly=\{familySku\}/);
});

test("server accepts a family SKU cash approval only with the family list price unchanged", () => {
  const actions = source("app/admin/productos/actions.ts");
  assert.match(actions, /"id, slug, status, category_id, cost, cost_source_purchase_item_id, historical_identity, family_id, price"/);
  const block = actions.slice(actions.indexOf('const cashApproved = formData.get("cashPriceApproval") === "calculator";'));
  const approval = block.slice(0, block.indexOf("const volumeManaged"));
  assert.match(approval, /existing\?\.family_id && Number\(described\.price\) !== Number\(existing\.price\)/);
  assert.match(approval, /El precio de lista de este SKU se administra desde su familia\./);
  assert.doesNotMatch(approval, /if \(existing\?\.family_id\) throw/);
});
