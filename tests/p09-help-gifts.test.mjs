import { freeShippingStubs } from './fixtures/free-shipping-stubs.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import { rotationStub } from './fixtures/carousel-rotation-stub.mjs';
import { catalogFrameStubs } from './fixtures/catalog-frame-stubs.mjs';
import { pageMetadataStubs } from './fixtures/page-render-stubs.mjs';
import * as ordering from '../lib/catalog/availability-order.ts';
import * as brandConfig from '../lib/brand.ts';

const require = createRequire(import.meta.url);
const modules = {
  '@/lib/brand': brandConfig,
  ...freeShippingStubs,
  react: React,
  './home-product-card': { HomeProductCarousel: () => null },
  './home-featured-carousel': { HomeFeaturedCarousel: ({ cards }) => React.createElement('div', null, cards) },
  './ritual-matero': { RitualMatero: () => null },
  './home-set-builder': { HomeSetBuilder: () => null },
  './home-reels': { HomeReels: () => null },
  './home-visits': { HomeVisits: () => null },
  '@/services/showroom': { getFreeShowroomDays: async () => [] },
  '@/services/instagram': { getHomeReels: async () => [] },
  '@/lib/catalog/availability-order': ordering,
  '@/lib/seo/local-business': { buildLocalBusinessJsonLd: () => ({}), serializeJsonLd: JSON.stringify },
  // Out of season, so the render does not depend on today's date (the Christmas look is covered by navidad.test.mjs).
  '@/lib/seasonal/christmas': { christmasPhase: () => null },
  '@/lib/seasonal/new-year': { newYearPhase: () => null },
  ...pageMetadataStubs,
  'react/jsx-runtime': jsx,
  'next/link': { default: ({ children, ...props }) => React.createElement('a', props, children) },
  'next/server': { connection: async () => {} },
  '@/components/site-header': { SiteHeader: () => null },
  '@/components/home-hero-slider': { HomeHeroSlider: () => null },
  '@/components/use-carousel-rotation': rotationStub,
  ...catalogFrameStubs,
  '@/lib/whatsapp': { buildWhatsAppUrl: message => `https://wa.me/5490000000000?text=${encodeURIComponent(message)}` },
  '@/lib/web-transfer-pricing': { getWebTransferPrice: () => { throw Error('No prices needed for this content test'); }, formatWebPrice: value => '$ ' + value.toLocaleString('es-AR') },
  ...freeShippingStubs,
  '@/services/cached-public-catalog': { getPublicCatalog: async () => [] },
  '@/services/home-banners': { getHomeSlides: async () => [] },
  '@/services/home-featured-order': { getHomeFeaturedOrder: async () => [] },
  '@/services/product-views': { getMostViewedProductIds: async () => [] },
  '@/lib/catalog/perfume-card-notes': { withPerfumeCardNotes: products => products },
  '@/lib/catalog/home-selection': { getHomeFeaturedProducts: () => [], getHomeEligibleProducts: () => [], sortFeaturedForDisplay: products => products },
  '@/lib/catalog/home-card-presentation': { getHomeCardPricing: () => null },
  '@/lib/products/commercial-information': { getProductCommercialInformation: () => ({}) },
  '@/components/product-information': { getPerfumeHighlights: () => ({ notes: [] }) },
  '@/lib/products/public-families': { publicationAvailable: () => false },
};
function load(file, name = 'default') {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  new Function('require', 'exports', code)(name => Object.hasOwn(modules, name) ? modules[name] : name.endsWith('.module.css') ? { default: new Proxy({}, { get: (_, key) => key }) } : require(name), exports);
  return exports[name];
}
modules['@/components/help-questions'] = { HelpQuestions: load('components/help-questions.tsx', 'HelpQuestions') };
const help = () => renderToStaticMarkup(React.createElement(load('app/ayuda/page.tsx')));
function faq(html, title) {
  const sections = html.match(/<details\b[\s\S]*?<\/details>/g) ?? [];
  return sections.find(section => section.includes(title)) ?? '';
}

// Owner, 10/12: Mercado Pago online, transfer agreed by WhatsApp (#188); pickup the same day the payment is credited.
test('help explains the payment, its confirmation and same-day pickup', () => {
  const html = help();
  assert.match(faq(html, '¿Cómo pago mi compra?'), /Mercado Pago.*un pago.*precio de contado.*2 o 3 cuotas.*precio de lista.*total final, con el envío/);
  assert.match(faq(html, '¿Cómo sé que mi pago se acreditó?'), /Mercado Pago acredita.*Pago confirmado.*número de pedido.*No hace falta enviar comprobante/);
  assert.match(faq(html, '¿Cómo pago mi compra?'), /transferencia, al precio de contado.*WhatsApp/);
  assert.doesNotMatch(html, /comprobante de pago|Informar pago/i);
  const pickup = faq(html, '¿Cuándo puedo retirar mi compra?');
  assert.match(pickup, /lunes a viernes de 17:30 a 20:30 hs, con turno; sábados de 10:30 a 13/);
  assert.match(pickup, /mismo día que se acredita el pago/);
  assert.match(pickup, /Juan de Garay 2090, San Francisco/);
  assert.doesNotMatch(html, /confirmación automática|pago se confirma automáticamente|enviá el comprobante por WhatsApp/i);
});

test('shipping help names Andreani, branch pickup, dispatch, transit and tracking', () => {
  const html = help();
  const shipping = faq(html, '¿Hacen envíos a todo el país?');
  assert.match(shipping, /Sí, por Andreani.*código postal.*total con envío antes de pagar.*sucursal de Andreani.*WhatsApp/);
  // Free shipping from $ 175.000 (owner, 10/12/2026); no other amount or promise.
  assert.match(shipping, /Envío gratis con Andreani en compras desde \$ 175\.000\./);
  assert.equal(shipping.match(/\$|gratis/gi).length, 2);
  assert.match(faq(html, '¿Cuándo sale y cuándo llega mi envío?'), /13 hs.*día hábil.*2 a 5 días hábiles/);
  assert.match(faq(html, '¿Cómo sigo mi envío?'), /código de seguimiento por WhatsApp.*página de tu pedido/);
});

test('gift help keeps browsing internal and explicitly identifies the external WhatsApp action', () => {
  const html = help();
  assert.match(html, /href="\/perfumes"[^>]*>Explorar Perfumes/);
  assert.match(html, /href="\/mates"[^>]*>Explorar Mates/);
  assert.match(html, /href="https:\/\/wa\.me\/[^\"]+" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /Consultar por WhatsApp<span class="sr-only"> \(se abre en una pestaña nueva\)/);
  // Mobile review 31/12: one help block with three actions, and every question has its own link.
  assert.equal((html.match(/wa\.me/g) ?? []).length, 1);
  assert.deepEqual([...html.matchAll(/<details id="([^"]+)"/g)].map(match => match[1]), ['pago', 'acreditacion', 'retiro', 'envios', 'plazos', 'seguimiento', 'buscar', 'carrito', 'agotados']);
  assert.equal((html.match(/<summary /g) ?? []).length, 9);
});

// Owner decision 10/12: the boutique mockup's three gift cards, without a panel and without their own WhatsApp action
// (the «¿No sabés qué elegir?» block right below is the single WhatsApp help).
test('home gifts are three gift cards; WhatsApp help lives only in the advice block below', async () => {
  const page = await load('app/page.tsx')();
  const html = renderToStaticMarkup(page);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.match(html, /<h1 class="sr-only">Perfumes árabes, mates y regalos<\/h1>/);
  const sections = html.match(/<section\b[\s\S]*?<\/section>/g) ?? [];
  const gift = sections.find(section => section.includes('id="gifts-title"'));
  assert.ok(gift);
  assert.doesNotMatch(gift, /class="panel/);
  assert.equal((gift.match(/<a /g) ?? []).length, 3);
  assert.doesNotMatch(gift, /wa\.me|WhatsApp/);
  assert.doesNotMatch(gift, /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<a\b/);
  for (const [href, title] of [['/perfumes', 'Un perfume'], ['/mates', 'Un mate'], ['/mates?categoria=bombillas', 'Un detalle']])
    assert.match(gift, new RegExp(`<a href="${href.replace(/[?]/g, '\\?')}" class="giftCard">[\\s\\S]*?<span class="giftTitle">${title}</span>`));
  assert.match(gift, /Explorá opciones según sus gustos y tu presupuesto\./);
  const advice = sections.find(section => section.includes('id="advice-title"'));
  assert.match(advice, /href="https:\/\/wa\.me\/[^"]+" target="_blank" rel="noopener noreferrer"/);
});
