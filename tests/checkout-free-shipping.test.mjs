import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const MIGRATION = "supabase/migrations/202612100002_checkout_free_shipping.sql";

// Owner decision 10/12/2026: Andreani shipping is free from $ 175.000 at the cash price.
test("the store and the database use the same free shipping amount", () => {
  const brand = source("lib/brand.ts").match(/freeShippingFrom: (\d+),/);
  assert.ok(brand, "brand.delivery.freeShippingFrom is a whole number of pesos");
  assert.equal(Number(brand[1]), 175000);
  const sql = source(MIGRATION);
  assert.match(sql, new RegExp(`select ${brand[1]}::numeric`));
  assert.match(sql, new RegExp(`checkout_free_shipping_threshold\\(\\) <> ${brand[1]}`));
});

test("the free shipping key is 64 zeros in the store and in the database, a valid checkout quote key", () => {
  assert.match(source("lib/checkout/free-shipping.ts"), /export const FREE_SHIPPING_QUOTE_KEY = "0"\.repeat\(64\);/);
  assert.match(source(MIGRATION), /p_request#>>'\{shipping,quoteKey\}'=repeat\('0',64\)/);
  assert.match(source("lib/checkout/contract.ts"), /\/\^\[a-f0-9\]\{64\}\$\//);
});

test("the database gives free shipping only to an eligible Andreani cart, fail-closed", () => {
  const sql = source(MIGRATION);
  assert.match(sql, /^begin;/m);
  assert.match(sql, /^commit;/m);
  assert.match(sql, /pg_get_functiondef\('public\.create_checkout_atomic\(uuid,uuid,jsonb\)'::regprocedure\)/);
  assert.match(sql, /p_request#>>'\{shipping,carrier\}' is distinct from 'Andreani' or not public\.checkout_free_shipping_eligible\(normalized->'items'\)\n    then raise exception 'CHECKOUT_SHIPPING_QUOTE_CHANGED'/);
  assert.match(sql, /'carrier','Andreani','fee',0,/);
  // Eligibility at the cash price (discounted lines), without follow-up offers.
  assert.match(sql, /resolve_commercial_lines\(\n      \(select jsonb_agg\(value - 'offerId' order by ordinality\) from jsonb_array_elements\(p_items\) with ordinality\), true, 'web'\)/);
  assert.match(sql, /raise exception 'CHECKOUT_FREE_SHIPPING_BASE_CONTRACT_CHANGED/);
  // Production stores the body with CRLF; the two-line anchor is compared with LF only.
  assert.match(sql, /source := replace\(source, E'\\r\\n', E'\\n'\);\n  anchor := replace\(anchor, E'\\r\\n', E'\\n'\);/);
  assert.match(sql, /raise exception 'CHECKOUT_FREE_SHIPPING_NOT_APPLIED'/);
  assert.match(sql, /revoke all on function public\.checkout_free_shipping_threshold\(\), public\.checkout_free_shipping_eligible\(jsonb\) from public, anon, authenticated;/);
  // The anchor is the current approved-quote branch of the checkout, exactly once.
  const base = source("supabase/migrations/202610200001_component_combo_pricing.sql");
  const anchor = "    null; -- The private approved quote defines this exact cart's shipping cost.\n  elsif p_request#>>'{shipping,method}'='shipping' then";
  assert.equal(base.split(anchor).length, 2);
});

test("checkout: an eligible cart skips the rate and sends the free key with Andreani", () => {
  const page = source("app/checkout/page.tsx");
  assert.match(page, /const freeShipping = shippingRequired && freeShippingMissing\(getWebTransferSubtotal\(items\)\) === 0;/);
  assert.match(page, /const selectedQuoteKey = freeShipping \? FREE_SHIPPING_QUOTE_KEY : chosenRateKey;/);
  assert.match(page, /carrier: freeShipping \? SHIPPING_CARRIER : /);
  assert.match(page, /\{freeShipping \? null : <>\n\s+<p className=\{styles\.muted\}>El costo del envío depende del destino/);
  assert.match(page, /<FreeShippingProgress cashSubtotal=\{getWebTransferSubtotal\(items\)\} \/>/);
});

test("cart shows how much is missing for the free shipping, at the cash price", () => {
  const cart = source("components/cart-content.tsx");
  assert.match(cart, /\{transferSubtotal === null \? null : <FreeShippingProgress cashSubtotal=\{transferSubtotal\} \/>\}/);
  const progress = source("components/free-shipping-progress.tsx");
  assert.match(progress, /Te faltan <strong>\{formatWebPrice\(missing\)\}<\/strong> para el envío gratis\./);
  assert.match(progress, /<strong>Tenés envío gratis<\/strong> con Andreani\./);
  assert.match(progress, /<meter aria-hidden="true" min=\{0\} max=\{FREE_SHIPPING_FROM\}/);
  const helper = source("lib/checkout/free-shipping.ts");
  assert.match(helper, /return Math\.max\(0, FREE_SHIPPING_FROM - cashSubtotal\);/);
});

test("Ayuda, the product sheet and the WhatsApp order mention the free shipping", () => {
  assert.match(source("lib/checkout/free-shipping.ts"), /`Envío gratis con Andreani en compras desde \$\{formatWebPrice\(FREE_SHIPPING_FROM\)\} a precio de contado\.`/);
  assert.match(source("app/ayuda/page.tsx"), /antes de pagar\. \$\{freeShippingText\} \$\{brand\.delivery\.branch\}/);
  assert.match(source("components/product-purchase-summary.tsx"), /el costo depende del destino\. \{freeShippingText\} \{brand\.delivery\.dispatch\}/);
  assert.match(source("lib/whatsapp.ts"), /`Envío: \$\{shippingFee === 0 \? "gratis" : formatWebPrice\(shippingFee\)\}`/);
});

test("delivery step says Andreani shipping is free for an eligible cart, and how much is missing otherwise", () => {
  const page = source("app/checkout/entrega/page.tsx");
  assert.match(page, /const freeShipping = freeShippingMissing\(cashSubtotal\) === 0;/);
  assert.match(page, /\{freeShipping \? <><span data-free="">Gratis con Andreani<\/span><span>Completá tu dirección para recibirlo\.<\/span><\/> : shippingFee !== null \?/);
  assert.match(page, /<FreeShippingProgress cashSubtotal=\{cashSubtotal\} \/>\n\s+\{freeShipping \|\| shippingFee !== null \? null : <p className=\{styles\.muted\}>Con envío a domicilio, el costo del envío se calcula en el paso siguiente\.<\/p>\}/);
});

test("checkout summary shows «Envío: Gratis» above the total for an eligible cart", () => {
  const page = source("app/checkout/page.tsx");
  assert.match(page, /\{shippingRequired \? <div><span>Envío por \{SHIPPING_CARRIER\}<\/span><span>\{freeShipping \? "Gratis" : selectedQuoteKey \? formatExactPesos\(shippingFee\) : "A calcular"\}<\/span><\/div> : null\}\n\s+<div className=\{styles\.totalRow\}>/);
});
