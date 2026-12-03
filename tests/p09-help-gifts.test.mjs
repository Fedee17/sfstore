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
  react: React,
  './home-product-card': { HomeProductCarousel: () => null },
  './home-featured-carousel': { HomeFeaturedCarousel: ({ cards }) => React.createElement('div', null, cards) },
  './ritual-matero': { RitualMatero: () => null },
  '@/lib/catalog/availability-order': ordering,
  '@/lib/seo/local-business': { buildLocalBusinessJsonLd: () => ({}), serializeJsonLd: JSON.stringify },
  ...pageMetadataStubs,
  'react/jsx-runtime': jsx,
  'next/link': { default: ({ children, ...props }) => React.createElement('a', props, children) },
  'next/server': { connection: async () => {} },
  '@/components/site-header': { SiteHeader: () => null },
  '@/components/home-hero-slider': { HomeHeroSlider: () => null },
  '@/components/use-carousel-rotation': rotationStub,
  ...catalogFrameStubs,
  '@/lib/whatsapp': { buildWhatsAppUrl: message => `https://wa.me/5490000000000?text=${encodeURIComponent(message)}` },
  '@/lib/web-transfer-pricing': { getWebTransferPrice: () => { throw Error('No prices needed for this content test'); } },
  '@/services/products': { getCatalogPublications: async () => [] },
  '@/services/home-banners': { getHomeSlides: async () => [] },
  '@/services/home-featured-order': { getHomeFeaturedOrder: async () => [] },
  '@/lib/catalog/perfume-card-notes': { withPerfumeCardNotes: products => products },
  '@/lib/catalog/home-selection': { getHomeFeaturedProducts: () => [], getHomeEligibleProducts: () => [], sortFeaturedForDisplay: products => products },
  '@/lib/catalog/home-card-presentation': { getHomeCardPricing: () => null, getHomeCardRecommendation: () => null },
  '@/lib/products/commercial-information': { getProductCommercialInformation: () => ({}) },
  '@/components/product-information': { getPerfumeHighlights: () => ({ notes: [] }) },
  '@/lib/products/public-families': { publicationAvailable: () => false },
};
function load(file) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  new Function('require', 'exports', code)(name => Object.hasOwn(modules, name) ? modules[name] : name.endsWith('.module.css') ? { default: new Proxy({}, { get: (_, key) => key }) } : require(name), exports);
  return exports.default;
}
const help = () => renderToStaticMarkup(React.createElement(load('app/ayuda/page.tsx')));
function faq(html, title) {
  const sections = html.match(/<details\b[\s\S]*?<\/details>/g) ?? [];
  return sections.find(section => section.includes(title)) ?? '';
}

test('help separates payment reporting, bank verification and pickup authorization', () => {
  const html = help();
  assert.match(faq(html, '¿Cómo pago mi compra?'), /precio de contado.*de lista.*total definitivo/);
  assert.match(faq(html, '¿Dónde adjunto el comprobante?'), /pantalla del pedido.*Informar pago y adjuntar comprobante/);
  assert.match(faq(html, '¿Dónde adjunto el comprobante?'), /PDF, PNG o JPEG de hasta 3 MiB/);
  assert.match(faq(html, '¿Dónde adjunto el comprobante?'), /WhatsApp no reemplaza este paso/);
  assert.match(faq(html, '¿El comprobante confirma el pago?'), /pendiente de verificación.*local revisa la acreditación/);
  const pickup = faq(html, '¿Cuándo puedo retirar mi compra?');
  assert.match(pickup, /lunes a sábado, de 17:30 a 20:30 hs/);
  assert.match(pickup, /pago confirmado no es una autorización para retirarlo/);
  assert.match(pickup, /Esperá que el local.*lista.*No se garantiza disponibilidad inmediata/);
  assert.doesNotMatch(html, /confirmación automática|pago se confirma automáticamente|enviá el comprobante por WhatsApp/i);
});

test('shipping help respects carrier choice, approved rates and unknown-total stop', () => {
  const shipping = faq(help(), '¿Hacen envíos a todo el país?');
  assert.match(shipping, /Sí.*checkout.*datos de entrega.*empresa de transporte preferida/);
  assert.match(shipping, /tarifa aprobada.*no contrata el transporte/);
  assert.match(shipping, /cotización.*total definitivo antes de preparar el pedido o transferir/);
  assert.doesNotMatch(shipping, /\$|gratis|24 horas|48 horas|envío inmediato/i);
});

test('gift help keeps browsing internal and explicitly identifies the external WhatsApp action', () => {
  const html = help();
  assert.match(html, /href="\/perfumes"[^>]*>Explorar Perfumes/);
  assert.match(html, /href="\/mates"[^>]*>Explorar Mates/);
  assert.match(html, /href="https:\/\/wa\.me\/[^\"]+" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /Consultar regalos.*WhatsApp, abre una pestaña nueva/);
  assert.doesNotMatch(html, /«Consultar regalos» abre WhatsApp/);
  assert.equal((html.match(/<summary /g) ?? []).length, 8);
});

// Owner decision 01/12: one sliding banner per category, without a white panel and without its own WhatsApp action
// (the «¿No sabés qué elegir?» block right below is the single WhatsApp help).
test('home gifts are three category banners; WhatsApp help lives only in the advice block below', async () => {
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
  for (const [href, title] of [['/perfumes', 'Perfumes para regalar'], ['/mates', 'Mates para regalar'], ['/mates?categoria=bombillas', 'Complementos materos']])
    assert.match(gift, new RegExp(`<a href="${href.replace(/[?]/g, '\\?')}" class="giftBanner">[\\s\\S]*?<span class="giftTitle">${title}</span>[\\s\\S]*?Ver opciones`));
  assert.match(gift, /Explorá opciones según sus gustos y tu presupuesto\./);
  const advice = sections.find(section => section.includes('id="advice-title"'));
  assert.match(advice, /href="https:\/\/wa\.me\/[^"]+" target="_blank" rel="noopener noreferrer"/);
});
