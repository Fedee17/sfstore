// Banners window: named destinations from the real store menu, dates in Argentina time and the front on any date.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bannerChangeDates, bannerDay, bannerDestinations, bannerEditingEffect, bannerNotice, bannerStatusTag, bannerWhen, destinationLabel, destinationMode, frontGap, productSlug,
} from "../lib/admin/home-banner-view.ts";

const now = new Date("2026-12-19T15:00:00Z"); // 12:00 in Argentina
const row = (over = {}) => ({ id: "a", title: "T", subtitle: "", cta_label: "Ver", cta_href: "/", image_desktop_url: "/home/x.webp", image_mobile_url: null, image_alt: "Alt", desktop_position: "right", sort_order: 1, active: true, starts_at: null, ends_at: null, ...over });
const groups = bannerDestinations({
  perfumeCategories: [{ label: "Árabe", hrefValue: "arabe" }, { label: "Inspirado", hrefValue: "inspirado" }],
  mateCategories: [{ label: "Mates", hrefValue: "mates" }, { label: "Termos", hrefValue: "termos" }],
});
const products = [{ name: "Asad de Lattafa 100 ml", slug: "asad-lattafa-100-ml" }];

test("destinations come from the store menu, with names and the real filters", () => {
  assert.deepEqual(groups.map(group => group.label), ["Perfumes", "Matero", "Más páginas"]);
  const perfumes = Object.fromEntries(groups[0].options.map(option => [option.href, option.label]));
  assert.equal(perfumes["/perfumes"], "Todos los perfumes");
  assert.equal(perfumes["/perfumes?categoria=arabe"], "Perfumes árabes");
  assert.equal(perfumes["/perfumes?categoria=arabe&genero=femenino"], "Perfumes árabes para mujer");
  assert.equal(perfumes["/perfumes?categoria=arabe&genero=masculino"], "Perfumes árabes para hombre");
  assert.equal(perfumes["/perfumes?categoria=inspirado"], "Perfumes inspirados");
  assert.equal(perfumes["/perfumes?genero=unisex"], "Perfumes unisex");
  assert.deepEqual(groups[1].options, [{ href: "/mates", label: "Todo matero" }, { href: "/mates?categoria=mates", label: "Mates" }, { href: "/mates?categoria=termos", label: "Termos" }]);
  assert.ok(groups[2].options.some(option => option.href === "/#regalos"));
});

test("a link is named by the list or by the published product; anything else stays as written", () => {
  assert.equal(destinationLabel("/perfumes?categoria=arabe&genero=femenino", groups, products), "Perfumes árabes para mujer");
  assert.equal(destinationLabel("/producto/asad-lattafa-100-ml", groups, products), "Asad de Lattafa 100 ml");
  assert.equal(destinationLabel("/producto/ya-no-esta", groups, products), null);
  assert.equal(destinationLabel("/mates?categoria=yerbas", groups, products), null);
  assert.equal(destinationMode("", groups, products), "");
  assert.equal(destinationMode("/mates", groups, products), "/mates");
  assert.equal(destinationMode("/producto/asad-lattafa-100-ml", groups, products), "producto");
  assert.equal(destinationMode("/mates?categoria=yerbas", groups, products), "libre");
  assert.equal(destinationMode("/producto/ya-no-esta", groups, products), "libre", "an unpublished product keeps its address as written");
  assert.equal(productSlug("/producto/asad-lattafa-100-ml"), "asad-lattafa-100-ml");
  assert.equal(productSlug("/perfumes"), null);
});

test("dates read in Argentina time: weekday, day/month, the time only when it is not midnight, the year only when it changes", () => {
  assert.equal(bannerDay("2026-12-25T03:00:00.000Z", now), "vie 25/12");
  assert.equal(bannerDay("2026-12-24T23:00:00.000Z", now), "jue 24/12 20:00");
  assert.equal(bannerDay("2027-01-02T03:00:00.000Z", now), "sáb 2/1/27");
  assert.equal(bannerWhen(row(), now), "Siempre");
  assert.equal(bannerWhen(row({ starts_at: "2026-12-26T03:00:00.000Z" }), now), "Desde sáb 26/12");
  assert.equal(bannerWhen(row({ ends_at: "2026-12-24T23:00:00.000Z" }), now), "Hasta jue 24/12 20:00");
  assert.equal(bannerWhen(row({ starts_at: "2026-12-26T03:00:00.000Z", ends_at: "2026-12-31T03:00:00.000Z" }), now), "Desde sáb 26/12 hasta jue 31/12");
});

test("the front can be seen on every future date where it changes, and warns when it would be empty", () => {
  const rows = [
    row({ id: "a", ends_at: "2026-12-24T23:00:00.000Z" }),
    row({ id: "b", starts_at: "2026-12-26T03:00:00.000Z" }),
    row({ id: "p", active: false, starts_at: "2027-01-05T03:00:00.000Z" }),
    row({ id: "v", ends_at: "2026-11-27T03:00:00.000Z" }),
  ];
  assert.deepEqual(bannerChangeDates(rows, now), ["2026-12-24T23:00:00.000Z", "2026-12-26T03:00:00.000Z"], "paused banners and past dates do not count");
  assert.deepEqual(frontGap(rows, now), { kind: "from", at: "2026-12-24T23:00:00.000Z" });
  assert.deepEqual(frontGap([row({ active: false })], now), { kind: "now" });
  assert.equal(frontGap([row()], now), null);
  assert.equal(frontGap([], now), null, "without banners the empty state says it");
});

test("after saving or pausing, and while editing, the window says what happens in the store", () => {
  assert.equal(bannerNotice("saved", row(), now), "Banner guardado. Ya se ve en la tienda.");
  assert.equal(bannerNotice("saved", row({ starts_at: "2026-12-26T03:00:00.000Z" }), now), "Banner guardado. Se va a ver desde sáb 26/12.");
  assert.equal(bannerNotice("saved", row({ active: false }), now), "Banner guardado. Está pausado.");
  assert.equal(bannerNotice("saved", row({ ends_at: "2026-12-01T03:00:00.000Z" }), now), "Banner guardado. Sus fechas ya pasaron.");
  assert.equal(bannerNotice("toggled", row({ active: false }), now), "Pausado: ya no se ve en la tienda.");
  assert.equal(bannerNotice("toggled", row(), now), "Activado: ya se ve en la tienda.");
  assert.equal(bannerNotice("toggled", row({ starts_at: "2026-12-26T03:00:00.000Z" }), now), "Activado: se va a ver desde sáb 26/12.");
  assert.equal(bannerNotice("toggled", row({ ends_at: "2026-12-01T03:00:00.000Z" }), now), "Activado, pero sus fechas ya pasaron.");
  assert.equal(bannerEditingEffect(row(), now), "Se ve en la tienda apenas lo guardes");
  assert.equal(bannerEditingEffect(row({ starts_at: "2026-12-26T03:00:00.000Z" }), now), "Se va a ver desde sáb 26/12");
  assert.equal(bannerEditingEffect(row({ active: false }), now), "Queda pausado: no se ve en la tienda");
  assert.equal(bannerEditingEffect(row({ ends_at: "2026-12-01T03:00:00.000Z" }), now), "No se va a ver: la fecha de fin ya pasó");
});

test("only a banner out of the ordinary carries a tag; a scheduled one says from when", () => {
  assert.equal(bannerStatusTag(row(), now), null);
  assert.deepEqual(bannerStatusTag(row({ starts_at: "2026-12-26T03:00:00.000Z" }), now), { text: "Desde sáb 26/12", tone: "olive" });
  assert.deepEqual(bannerStatusTag(row({ active: false }), now), { text: "Pausado", tone: "warning" });
  assert.deepEqual(bannerStatusTag(row({ ends_at: "2026-12-01T03:00:00.000Z" }), now), { text: "Vencido", tone: "danger" });
});

test("the button text of the editor is wide enough to write on, and still grows with its text", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../components/admin/banners/banner-scene.module.css", import.meta.url), "utf8");
  assert.match(css, /\.cta \.editable \{ width: auto; min-width: 14ch; text-align: center; \}/);
  assert.match(css, /\.editable \{[^}]*field-sizing: content;/);
});
