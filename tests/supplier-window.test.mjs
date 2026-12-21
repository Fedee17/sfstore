import assert from "node:assert/strict";
import { test } from "node:test";

const links = await import("../lib/suppliers/contact-links.ts");
const summary = await import("../lib/suppliers/summary.ts");

test("WhatsApp opens only with a number that can be written in international format", () => {
  const withArea = links.supplierContact({ contact_name: "Nadia", whatsapp: "11 5550-0142", phone: null, email: null });
  assert.equal(withArea.number, "11 5550-0142");
  assert.deepEqual(withArea.actions[0], { label: "Escribir por WhatsApp", href: "https://wa.me/5491155500142", external: true });
  assert.equal(withArea.quick?.label, "WhatsApp");
  assert.equal(withArea.warning, null);

  const local = links.supplierContact({ contact_name: null, whatsapp: "5550-0142", phone: null, email: null });
  assert.equal(local.actions.some(action => action.label === "Escribir por WhatsApp"), false);
  assert.match(local.warning ?? "", /código de área/);
  assert.equal(local.quick?.label, "Llamar");
});

test("calls and emails only get a link from a clean value", () => {
  assert.equal(links.telHref("3442 55-0187"), "tel:3442550187");
  assert.equal(links.telHref("+54 (11) 5550.0142"), "tel:+541155500142");
  assert.equal(links.telHref("11 5550-0142 / 11 4444-1111"), null);
  assert.equal(links.telHref("javascript:alert(1)"), null);
  assert.equal(links.mailtoHref("ventas@aromas.example"), "mailto:ventas@aromas.example");
  assert.equal(links.mailtoHref("ventas@aromas"), null);
  assert.equal(links.mailtoHref("a?cc=x@b.com"), "mailto:a%3Fcc%3Dx@b.com");
  assert.equal(links.websiteHref("https://aromas.example/catalogo"), "https://aromas.example/catalogo");
  assert.equal(links.websiteHref("javascript:alert(1)"), null);
  assert.equal(links.websiteHref("aromas.example"), null);
});

test("the quickest way first: WhatsApp, then call, then email; nothing saved asks for a phone", () => {
  const phone = links.supplierContact({ contact_name: "Julián", whatsapp: null, phone: "3442 55-0187", email: "a@b.com" });
  assert.equal(phone.number, "3442 55-0187");
  assert.deepEqual(phone.actions.map(action => action.label), ["Llamar", "Email"]);
  assert.equal(phone.quick?.label, "Llamar");

  const both = links.supplierContact({ contact_name: null, whatsapp: "11 5550-0142", phone: "3442 55-0187", email: null });
  assert.equal(both.actions.find(action => action.label === "Llamar")?.href, "tel:3442550187");

  const none = links.supplierContact({ contact_name: null, whatsapp: null, phone: null, email: null });
  assert.equal(none.number, null);
  assert.deepEqual(none.actions, []);
  assert.equal(none.quick, null);
});

test("supplier summary counts drafts apart from confirmed purchases", () => {
  const result = summary.summarizeSupplierPurchases([
    { status: "draft", total_cost: "900", total_units: 2, purchase_date: "2026-09-12", created_at: "2026-09-12T10:00:00Z" },
    { status: "draft", total_cost: "100", total_units: 1, purchase_date: "2026-09-11", created_at: "2026-09-11T10:00:00Z" },
    { status: "cancelled", total_cost: "50", total_units: 1, purchase_date: "2026-09-10", created_at: "2026-09-10T10:00:00Z" },
  ]);
  assert.equal(result.draftCount, 2);
  assert.equal(result.confirmedPurchaseCount, 0);
});

test("last price paid per product comes from the newest confirmed purchase, with the previous one when it changed", () => {
  const item = (product_id, name, quantity, unit) => ({ product_id, product_name_snapshot: name, quantity, unit_purchase_cost: unit });
  const prices = summary.lastPricesPaid([
    { status: "confirmed", purchase_date: "2026-10-16", created_at: "2026-10-16T10:00:00Z", items: [item("h", "Rasasi Hawas", 4, "44500"), item("a", "Lattafa Asad", 6, 33000), item("k", "Khamrah", 3, 41000)] },
    { status: "draft", purchase_date: "2026-12-16", created_at: "2026-12-16T10:00:00Z", items: [item("y", "Lattafa Yara", 6, 31500)] },
    { status: "confirmed", purchase_date: "2026-12-04", created_at: "2026-12-04T10:00:00Z", items: [item("h", "Rasasi Hawas 100 ml", 6, 48000), item("a", "Lattafa Asad", 8, 33000)] },
    { status: "cancelled", purchase_date: "2026-12-10", created_at: "2026-12-10T10:00:00Z", items: [item("h", "Rasasi Hawas", 1, 1)] },
  ]);
  assert.deepEqual(prices, [
    { productId: "h", name: "Rasasi Hawas 100 ml", unitCost: 48000, date: "2026-12-04", units: 10, previousCost: 44500 },
    { productId: "a", name: "Lattafa Asad", unitCost: 33000, date: "2026-12-04", units: 14, previousCost: null },
    { productId: "k", name: "Khamrah", unitCost: 41000, date: "2026-10-16", units: 3, previousCost: null },
  ]);
});
