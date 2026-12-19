import assert from "node:assert/strict";
import { test } from "node:test";
import { capacityMl, chargerFacts, findProducts, optionsText, priceText, productDetails, productTraits, similarProducts } from "../lib/admin/customer-reply.ts";
import { answeredSteps, EMPTY_GUIDE, nextGuideStep, questionsText, recommendProducts, replyText, suggestedIds } from "../lib/admin/product-guide.ts";

let next = 0;
const product = (name, category, stock, cash, attributes = [], extra = {}) => ({
  id: `p${++next}`, name, slug: name.toLowerCase().replaceAll(" ", "-"), sku: `SF-${next}`, status: "active", stock,
  price: cash === null ? 0 : cash * 1.2, transfer_price: cash, category: { id: `c-${category}`, name: category, slug: category },
  attributes: attributes.map(([key, value]) => ({ name: key, value })), images: [], ...extra,
});
const asad = product("Asad", "perfumes", 6, 50_000, [["gender", "masculino"], ["olfactory_family", "dulce"], ["olfactory_family", "especiado"], ["occasion", "noche"], ["intensity", "intensa"]]);
const malibu = product("Hawas Malibu", "perfumes", 3, 90_000, [["gender", "masculino"], ["olfactory_family", "fresco"]]);
const yara = product("Yara", "perfumes", 4, 45_000, [["gender", "femenino"], ["olfactory_family", "dulce"], ["occasion", "regalo"]]);
const khamrah = product("Khamrah", "perfumes", 2, 70_000, [["gender", "unisex"], ["olfactory_family", "dulce"]]);
const elixir = product("Asad Elixir", "perfumes", 0, 60_000, [["gender", "masculino"], ["olfactory_family", "dulce"]]);
const decant = product("Decant Asad 5 ml", "perfumes", 3, 8_000, [["gender", "masculino"], ["olfactory_family", "dulce"]]);
const draft = product("Fakhar", "perfumes", 5, 40_000, [["gender", "masculino"]], { status: "draft" });
const unpriced = product("Sin precio", "perfumes", 5, null, [["gender", "masculino"]]);
const mate = product("Mate imperial", "mates", 1, 30_000, [["mate_type", "imperial"], ["material", "cuero"], ["use_case", "para-regalar"]]);
const termo = product("Termo Stanley 1 L", "termos", 2, 90_000);
const vaso = product("Vaso cervecero", "vasos-termicos", 2, 25_000, [["caracteristica", "473 ml"]]);
const cc = product("Cable USB-C a USB-C", "electronica", 4, 15_000), light = product("Cable USB-C a Lightning", "electronica", 4, 15_000);
const head = product("Cabezal iPhone", "electronica", 4, 22_000), combo = product("Cargador completo USB-C a Lightning", "electronica", 2, 30_000);
const all = [asad, malibu, yara, khamrah, elixir, decant, draft, unpriced, mate, termo, vaso, cc, light, head, combo];
const guide = (kind, answers = {}, budget = null) => ({ kind, budget, answers });
const names = matches => matches.map(match => match.product.name);

test("the copied price names both prices and says when there is nothing to sell", () => {
  assert.equal(priceText(asad).replace(/\u00a0/g, " ").replace(/\$ /g, "$"), "Asad\nContado: $50.000\nLista: $60.000");
  assert.match(priceText(elixir), /\nSin stock disponible$/);
  assert.match(priceText(draft), /\nSin stock disponible$/);
});

test("prices for the customer are whole pesos, as the store shows them", () => {
  const bourbon = product("Asad Bourbon", "perfumes", 2, 89_000, [], { price: 118_666.67 });
  assert.match(priceText(bourbon), /Lista: \$\s118\.667$/);
  assert.match(optionsText([bourbon], "¡Hola!"), /Lista \$\s118\.667\n/);
});

test("the charger guide leaves out the rest of the electronics", () => {
  const plain = product("Cargador iPhone pata común", "electronica", 2, 14_000), headphones = product("Auriculares JBL", "electronica", 2, 14_000);
  assert.deepEqual(names(recommendProducts([plain, headphones, cc], guide("cargador"), true).exact), [plain.name, cc.name]);
});

test("a message with several products names each one and asks to reserve", () => {
  const text = optionsText([asad, mate], "¡Hola!");
  assert.match(text, /^¡Hola!\n\n\*Asad\*\nContado .*50\.000 · Lista .*60\.000\nMasculino, Dulce, Especiado\n\n\*Mate imperial\*/);
  assert.match(text, /Imperial, Cuero \(queda 1\)\n\n¿Te reservo alguno\?$/);
  assert.match(optionsText([asad], "¡Hola!"), /¿Te lo reservo\?$/);
});

test("the charger connector and piece come only from the name", () => {
  assert.deepEqual(chargerFacts(cc), { piece: "cable", connector: "cc" });
  assert.deepEqual(chargerFacts(light), { piece: "cable", connector: "lightning" });
  assert.deepEqual(chargerFacts(head), { piece: "cabezal", connector: null });
  assert.deepEqual(chargerFacts(combo), { piece: "completo", connector: "lightning" });
  assert.equal(chargerFacts(product("Batería externa", "electronica", 1, 1)).piece, "bateria");
  assert.deepEqual(chargerFacts(product("Battery pack MagSafe", "electronica", 1, 1)), { piece: "bateria", connector: null });
  assert.deepEqual(chargerFacts(asad), { piece: null, connector: null });
});

test("capacity is read from the characteristics or the name", () => {
  assert.equal(capacityMl(termo), 1000);
  assert.equal(capacityMl(vaso), 473);
  assert.equal(capacityMl(product("Termo 1,2 litros", "termos", 1, 1)), 1200);
  assert.equal(capacityMl(product("Termo media manija", "termos", 1, 1)), null);
});

test("traits and details never lose a loaded field", () => {
  assert.deepEqual(productTraits(termo), ["termos"]);
  assert.deepEqual(productTraits(vaso), ["473 ml"]);
  assert.deepEqual(productDetails(product("X", "perfumes", 1, 1, [["gender", "unisex"], ["Marca", "Lattafa"], ["caracteristica", "A"], ["caracteristica", "B"]])), [["Género", "Unisex"], ["Marca", "Lattafa"], ["Características", "A, B"]]);
});

test("search covers names, SKU, category and attributes, with sellable products first", () => {
  assert.deepEqual(findProducts(all, "ASAD").products.map(item => item.name), ["Asad", "Decant Asad 5 ml", "Asad Elixir"]);
  assert.deepEqual(findProducts(all, asad.sku).products.map(item => item.id).includes(asad.id), true);
  assert.deepEqual(findProducts(all, "perfume femenino").products, [yara]);
  assert.deepEqual(findProducts(all, "imperial").products, [mate]);
  assert.equal(findProducts(all, "").products.length, all.length);
});

test("search says when the results are only similar to what was typed", () => {
  assert.equal(findProducts(all, "asad").recovered, false);
  const typo = findProducts(all, "khamrha");
  assert.equal(typo.recovered, true);
  assert.deepEqual(typo.products, [khamrah]);
  assert.deepEqual(findProducts(all, "heladera"), { recovered: false, products: [] });
});

test("similar products are in stock, priced, active and keep the connector", () => {
  const similar = similarProducts(elixir, all).map(item => item.name);
  assert.equal(similar[0], "Asad");
  for (const name of ["Fakhar", "Sin precio", "Asad Elixir", "Mate imperial"]) assert.ok(!similar.includes(name), name);
  assert.deepEqual(similarProducts({ ...light, stock: 0 }, all).map(item => item.name), ["Cargador completo USB-C a Lightning"]);
});

test("perfumes that fit go first; the other gender is never offered next to them", () => {
  const result = recommendProducts(all, guide("perfume", { gender: ["masculino"], olfactory_family: ["dulce"] }, 80_000));
  assert.deepEqual(names(result.exact), ["Asad", "Khamrah"]);
  assert.deepEqual(names(result.unavailable), ["Asad Elixir"]);
  assert.deepEqual(names(result.decants), ["Decant Asad 5 ml"]);
  assert.ok(!names([...result.exact, ...result.partial]).includes("Yara"));
  assert.deepEqual(result.closest, []);
  assert.deepEqual(result.exact[0].fits, ["Masculino", "Dulce"]);
});

test("a partial match says what is missing", () => {
  const { partial } = recommendProducts(all, guide("perfume", { gender: ["masculino"], olfactory_family: ["fresco"] }, 85_000));
  const match = partial.find(item => item.product === malibu);
  assert.equal(Math.round(match.percentage), 83);
  assert.match(match.misses.join(), /^se pasa .*5\.000$/);
});

test("without answers every active, priced product of the kind is an option", () => {
  const result = recommendProducts(all, guide("perfume"));
  assert.deepEqual(names(result.exact), ["Yara", "Asad", "Khamrah", "Hawas Malibu"]);
});

test("a product of another connector is never shown, and a head fits any phone", () => {
  const result = recommendProducts(all, guide("cargador", { connector: ["cc"] }));
  const shown = names([...result.exact, ...result.partial, ...result.closest, ...result.unavailable]);
  assert.deepEqual(shown.sort(), ["Cabezal iPhone", "Cable USB-C a USB-C"]);
  assert.deepEqual(names(recommendProducts(all, guide("cargador", { connector: ["usb"], piece: ["cable"] })).exact), ["Cable USB-C a USB-C"]);
});

test("a cable that does not say its connector is offered only with that warning", () => {
  const unknown = product("Cable reforzado", "electronica", 2, 9_000);
  const result = recommendProducts([unknown], guide("cargador", { connector: ["lightning"], piece: ["cable"] }));
  assert.deepEqual(result.exact, []);
  assert.deepEqual(result.partial[0].misses, ["sin conector cargado"]);
});

test("when nothing fits, the closest in stock is shown apart and the message says so", () => {
  const result = recommendProducts([vaso], guide("termo", { category: ["termos"] }));
  assert.deepEqual(names(result.closest), ["Vaso cervecero"]);
  assert.deepEqual(suggestedIds(result), []);
  assert.equal(replyText(result, []), "");
  assert.match(replyText(result, [vaso.id]), /^¡Hola! Justo eso no tengo ahora/);
});

test("gifts alternate categories and respect whether the person drinks mate", () => {
  const gifts = recommendProducts(all, guide("regalo"));
  assert.deepEqual(names(gifts.exact), ["Mate imperial", "Yara"]);
  const noMate = recommendProducts(all, guide("regalo", { drinksMate: ["no"], gender: ["femenino"] }));
  assert.deepEqual(names(noMate.exact), ["Yara"]);
  assert.ok(!names(noMate.partial).includes("Mate imperial"));
});

test("more options than fit are counted and can be shown", () => {
  const many = Array.from({ length: 9 }, (_, index) => product(`Mate ${index}`, "mates", 2, 10_000 + index));
  assert.equal(recommendProducts(many, guide("mate")).hidden, 4);
  assert.equal(recommendProducts(many, guide("mate"), true).exact.length, 9);
});

test("the guide asks one thing at a time and skips what does not apply", () => {
  assert.equal(nextGuideStep({ ...EMPTY_GUIDE, kind: "regalo" }, "kind"), "budget");
  assert.equal(nextGuideStep(guide("regalo"), "budget"), "drinksMate");
  assert.equal(nextGuideStep(guide("regalo", { drinksMate: ["si"] }), "drinksMate"), null);
  assert.equal(nextGuideStep(guide("regalo", { drinksMate: [] }), "drinksMate"), "gender");
  assert.deepEqual(answeredSteps(guide("perfume", { gender: [], olfactory_family: ["dulce", "fresco"] })).map(({ text }) => text), ["Perfume", "Sin tope", "Da lo mismo: género", "Dulce, Fresco"]);
});

test("the questions for the customer are only the ones still open", () => {
  assert.match(questionsText(EMPTY_GUIDE, "kind"), /¿Qué estás buscando: .*\n- ¿Hasta cuánto/);
  assert.equal(questionsText(guide("perfume", { gender: ["femenino"] }), "olfactory_family"), "¡Hola! Para recomendarte bien:\n- ¿Te gustan más dulces, frescos o amaderados?");
});
