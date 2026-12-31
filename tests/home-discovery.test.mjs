import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { rotationStub } from './fixtures/carousel-rotation-stub.mjs';
import { renderToStaticMarkup, renderToPipeableStream } from 'react-dom/server';
import { PassThrough } from 'node:stream';
import { analyticsRenderStubs } from './fixtures/analytics-render-stubs.mjs';
import { imageRenderStubs, pageMetadataStubs } from './fixtures/page-render-stubs.mjs';
import { DEFAULT_HOME_SLIDES } from '../lib/catalog/home-banners.ts';
import * as visibility from '../lib/catalog/public-product-visibility.ts';
import * as ordering from '../lib/catalog/availability-order.ts';
import * as prices from '../lib/web-transfer-pricing.ts';
import * as savings from '../lib/pricing.ts';
import * as availability from '../lib/products/public-families.ts';
import * as recommendations from '../lib/catalog/perfume-recommendation.ts';
import * as attributes from '../lib/catalog/attribute-config.ts';

const require = createRequire(import.meta.url);
const carouselModule = () => load('app/home-featured-carousel.tsx');

function load(file, modules = {}) {
  const out = {};
  const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  new Function('require', 'exports', js)(id => modules[id] ?? (id === './home-featured-carousel' ? carouselModule() : id.endsWith('use-carousel-rotation') ? rotationStub : id.endsWith('.module.css') ? { default: new Proxy({}, { get: (_, key) => key }) } : require(id)), out);
  return out;
}
const selection = load('lib/catalog/home-selection.ts', { '../products/public-families': availability, '../web-transfer-pricing': prices, './perfume-recommendation': recommendations, './attribute-config': attributes });
const cardPresentation = load('lib/catalog/home-card-presentation.ts', { '../pricing': savings });
const product = (id, extra = {}) => ({ id, name: id, slug: id, category: 'perfumes', stock: 1, price: 100, transferPrice: 75, featured: true, shortDescription: 'Prueba', primaryImageUrl: '/test.webp', ...extra });

test('home requires featured, availability, valid price and a configured photograph, without mutation', () => {
  const input = [product('empty', {stock:0}), product('missing', {primaryImageUrl:null}), product('blank', {primaryImageUrl:'  '}), product('zero', {price:0}), product('null', {price:null}), product('nan', {price:NaN}), product('negative', {price:-10}), product('infinite', {price:Infinity}), product('photo'), product('not-featured', {featured:false})];
  const before = structuredClone(input);
  assert.deepEqual(selection.getHomeFeaturedProducts(input).map(p => p.id), ['photo']);
  assert.deepEqual(input, before);
});

test('Ritual uses photo/stock/price eligibility without requiring the featured flag',async()=>{
 const input=[product('mate-visible',{category:'mates',categorySlug:'mates',featured:false}),product('mate-no-photo',{category:'mates',categorySlug:'mates',primaryImageUrl:null}),product('mate-empty',{category:'mates',categorySlug:'mates',stock:0})];
 const html=await renderHome(input);
 const ritual=html.match(/<section id="ritual-matero"[\s\S]*?<\/section>/)[0];
 assert.match(ritual,/mate-visible/);assert.doesNotMatch(ritual,/mate-no-photo|mate-empty|Imagen no disponible/);
 assert.match(ritual,/Agregar al carrito/);
 // Owner request 01/12: Ritual Matero uses the «Los más elegidos» price box.
 assert.doesNotMatch(ritual,/Precio de lista\./);assert.match(ritual,/Precio de contado\.<strong>Ahorrás/);assert.doesNotMatch(ritual,/25% OFF · Efectivo/);
 // Only Mates has publications: no tablist, no empty Termos/Bombillas/Yerbas panels.
 assert.doesNotMatch(ritual,/role="tablist"|role="tabpanel"|Termos|Yerbas/);
});

test('Ritual tabs list only matero groups that have publications',async()=>{
 const html=await renderHome([product('mate-a',{category:'mates',categorySlug:'mates',featured:false}),product('termo-a',{category:'mates',categorySlug:'termos',featured:false})]);
 const ritual=html.match(/<section id="ritual-matero"[\s\S]*?<\/section>/)[0];
 assert.deepEqual([...ritual.matchAll(/role="tab"[^>]*>([^<]+)</g)].map(match=>match[1]),['Mates','Termos']);
});

// Owner decision 20/11: Ritual shows only Mates, Termos and Yerbas; other matero categories get no tab.
test('Ritual shows only the Mates, Termos and Yerbas tabs',async()=>{
 const matero=(slug,categorySlug)=>product(slug,{category:'mates',categorySlug,featured:false});
 const html=await renderHome([matero('mate-a','mates'),matero('termo-a','termos'),matero('quencher-a','vasos-termicos'),matero('bombilla-a','bombillas'),matero('yerba-a','yerbas'),matero('matera-a','materas')]);
 const ritual=html.match(/<section id="ritual-matero"[\s\S]*?<\/section>/)[0];
 assert.deepEqual([...ritual.matchAll(/role="tab"[^>]*>([^<]+)</g)].map(match=>match[1]),['Mates','Termos','Yerbas']);
 assert.doesNotMatch(ritual,/quencher-a|bombilla-a|matera-a/);
 // Owner request 20/11: Ritual cards show the title only, without the description.
 assert.doesNotMatch(ritual,/>Prueba</);
});

test('Ritual starts the first four photos early without preloading the other cards', async () => {
  const mates = Array.from({ length: 5 }, (_, index) => product(`mate-${index}`, {
    category: 'mates', categorySlug: 'mates', featured: false, primaryImageUrl: `/mate-${index}.webp`,
  }));
  const html = await renderHome([product('perfume'), ...mates]);
  const ritual = html.match(/<section id="ritual-matero"[\s\S]*?<\/section>/)[0];
  const photos = [...ritual.matchAll(/<img[^>]*>/g)].map(([image]) => image);
  assert.equal(photos.length, 5);
  for (const photo of photos.slice(0, 4)) {
    assert.match(photo, /loading="eager"/);
    assert.match(photo, /fetchPriority="low"/i);
  }
  assert.match(photos[4], /loading="lazy"/);
  assert.match(html, /<img[^>]*src="\/test\.webp"[^>]*loading="lazy"/);
  assert.doesNotMatch(html, /<link[^>]*rel="preload"[^>]*href="\/mate-\d\.webp"/);
});

test('featured family requires choosing an option; photographed single SKU has one add action',async()=>{
 const family=product('family',{kind:'family',variants:[product('sku')],stock:0});
 const html=await renderHome([family,product('single')]);
 const section=html.match(/<section id="productos"[\s\S]*?<\/section>/)[0];
 assert.match(section,/Elegir opción/);
 assert.equal((section.match(/>Agregar al carrito<\/button>/g)||[]).length,1);
 assert.doesNotMatch(section,/class="discount"|25% de ahorro|Efectivo o transferencia/);
});

// Owner rule 01/12: «Los más elegidos» holds perfumes only, also in the admin order; featured mates go to Ritual Matero.
test('home featured selection keeps perfumes only', () => {
  const catalog = [product('perfume'), product('mate', { category: 'mates' }), product('termo', { category: 'mates' })];
  assert.deepEqual(selection.getHomeFeaturedProducts(catalog).map(p => p.id), ['perfume']);
  assert.deepEqual(selection.getHomeFeaturedSequence(catalog, [], () => 0).map(p => p.id), ['perfume']);
});

test('home excludes decants using the existing type and legacy-name identification', () => {
  const input = [product('typed', {attributes:[{name:'Tipo',value:'Decant'}]}), product('named', {name:'Decant Hawas'}), product('legacy', {name:'Decant Elixir',attributes:[{name:'Tipo',value:'Accesorios'}]}), product('bottle')];
  assert.deepEqual(selection.getHomeFeaturedProducts(input).map(p=>p.id), ['bottle']);
});

test('home never fills from non-featured publications, caps at six and keeps deterministic name/id order', () => {
  assert.deepEqual(selection.getHomeFeaturedProducts([product('ordinary',{featured:false})]), []);
  assert.deepEqual(selection.getHomeFeaturedProducts([]), []);
  assert.equal(selection.getHomeFeaturedProducts(Array.from({length:9},(_,i)=>product(String(i)))).length,6);
  assert.deepEqual(selection.getHomeFeaturedProducts([product('b',{name:'Igual'}),product('a',{name:'Igual'})]).map(p=>p.id),['a','b']);
  assert.equal(selection.getHomeFeaturedProducts([product('one'),product('other',{featured:false})]).length,1);
});

test('family projection uses available valid variants and a configured photo without mutating catalog prices or SKU', () => {
  const family=product('family',{kind:'family',stock:0,price:0,primaryImageUrl:null,variants:[product('sold',{stock:0,price:10}),product('invalid',{price:0}),product('cheap',{price:100}),product('expensive',{price:200})]});
  const before=structuredClone(family);
  const [shown]=selection.getHomeFeaturedProducts([family]);
  assert.equal(shown.id,'family');assert.equal(shown.slug,'family');
  assert.equal(shown.price,100);assert.equal(shown.transferPrice,75);assert.equal(shown.homePriceFrom,true);
  assert.equal(shown.primaryImageUrl,'/test.webp');assert.deepEqual(family,before);
  assert.equal(shown.variants,family.variants);
});

test('families with equal eligible prices do not say Desde and invalid/unavailable families stay hidden', () => {
  const equal=product('equal',{kind:'family',variants:[product('a',{price:100}),product('b',{price:100}),product('sold',{price:50,stock:0})]});
  assert.equal(selection.getHomeFeaturedProducts([equal])[0].homePriceFrom,false);
  for(const variants of [[],[product('sold',{stock:0})],[product('bad',{price:0})]])assert.deepEqual(selection.getHomeFeaturedProducts([product('empty',{kind:'family',variants})]),[]);
  assert.deepEqual(selection.getHomeFeaturedProducts([product('no-photo',{kind:'family',primaryImageUrl:null,variants:[product('a',{primaryImageUrl:null})]})]),[]);
  assert.equal(selection.getHomeFeaturedProducts([product('family-photo',{kind:'family',variants:[product('a',{primaryImageUrl:null})]})]).length,1);
});

test('home uses derived combo availability and approved prices without changing component data', () => {
  const combo=product('combo',{kind:'combo',price:30666.67});
  assert.equal(selection.getHomeFeaturedProducts([combo])[0],combo);
  assert.equal(prices.getWebTransferPrice(combo.price),23000);
  assert.deepEqual(selection.getHomeFeaturedProducts([{...combo,stock:0}]),[]);
});

async function renderHome(products = [], featuredSelection = selection, hero, isolatedPhotos = products.filter(item => item.primaryImageUrl).map(item => ({ source: item.primaryImageUrl, asset: item.primaryImageUrl }))) {
  const modules = {
    react: React, 'react/jsx-runtime': jsx,
    'next/link': { default: ({ children, ...props }) => React.createElement('a', props, children) },
    'next/server': { connection: async () => {} },
    '@/components/site-header': { SiteHeader: () => React.createElement('header', null, 'Existing header') },
    '@/components/home-hero-slider': { HomeHeroSlider: ({ slides }) => React.createElement('div', { id: 'hero' }, ...slides.map(slide => slide.title + slide.subtitle)) },
    '@/lib/web-transfer-pricing': prices, '@/lib/products/public-families': availability,
    '@/lib/catalog/home-selection': {...selection,...featuredSelection},
    '@/lib/catalog/home-card-presentation': cardPresentation,
    // Owner decision 01/12: featured perfume cards show note chips, worked out on the server from the commercial information.
    '@/lib/products/commercial-information': { getProductCommercialInformation: product => ({ slug: product.slug }) },
    '@/components/product-information': { getPerfumeHighlights: () => ({ notes: [{ label: 'Vainilla', asset: 'chip-vainilla' }] }) },
    '@/lib/whatsapp': { buildWhatsAppUrl: message => 'https://wa.me/000?text=' + encodeURIComponent(message) },
    '@/services/cached-public-catalog': { getPublicCatalog: async () => products },
    // The seeded banners equal the built-in ones, so the home renders the same slides either way.
    '@/services/home-banners': { getHomeSlides: async () => DEFAULT_HOME_SLIDES },
    '@/services/home-featured-order': { getHomeFeaturedOrder: async () => [] },
    '@/services/product-views': { getMostViewedProductIds: async () => [] },
  };
  const panel = load('components/product-price-panel.tsx', { ...modules, '@/lib/pricing': savings, '@/lib/products/payment-prices': load('lib/products/payment-prices.ts', modules) });
  const installments = { getPublicInstallments: () => null };
  const grid = load('components/product-grid.tsx', {
    ...analyticsRenderStubs, ...imageRenderStubs, ...modules, '@/lib/pricing': savings,
    '@/components/product-price-panel': panel, '@/lib/payments/installments': installments,
    '@/components/add-to-cart-button': { AddToCartButton: () => React.createElement('button', null, 'Agregar al carrito') },
    '@/lib/whatsapp': { getProductWhatsAppLink: () => 'https://wa.me/000' },
  });
  const cards = load('app/home-product-card.tsx', { ...modules, '@/lib/payments/installments': installments,
    '@/components/product-grid': grid,
    '@/components/product-price-panel': panel,
    '@/lib/catalog/home-isolated-photos.json': { default: isolatedPhotos }, '@/lib/catalog/public-product-visibility': visibility });
  modules['./home-product-card'] = cards;
  modules['@/lib/catalog/perfume-card-notes'] = load('lib/catalog/perfume-card-notes.ts', modules);
  modules['./ritual-matero'] = load('app/ritual-matero.tsx', modules);
  modules['./home-set-builder'] = { HomeSetBuilder: () => null };
  modules['./home-reels'] = { HomeReels: () => null };
  modules['./home-visits'] = { HomeVisits: () => null };
  modules['@/services/showroom'] = { getFreeShowroomDays: async () => [] };
  modules['@/services/instagram'] = { getHomeReels: async () => [] };
  modules['@/lib/catalog/availability-order'] = ordering;
  modules['@/lib/seo/local-business'] = { buildLocalBusinessJsonLd: () => ({}), serializeJsonLd: JSON.stringify };
  // Out of season, so the render does not depend on today's date (the Christmas look is covered by navidad.test.mjs).
  modules['@/lib/seasonal/christmas'] = { christmasPhase: () => null };
  modules['@/lib/seasonal/new-year'] = { newYearPhase: () => null };
  modules['@/lib/checkout/free-shipping'] = load('lib/checkout/free-shipping.ts', { '@/lib/brand': load('lib/brand.ts', {}), '@/lib/web-transfer-pricing': prices });
  Object.assign(modules, pageMetadataStubs);
  if (hero) modules['@/components/home-hero-slider'] = { HomeHeroSlider: hero };
  return new Promise((resolve, reject) => {
    const output = new PassThrough();
    let html = '';
    output.on('data', chunk => { html += chunk; });
    output.on('end', () => resolve(html.replace(/<!--[\s\S]*?-->/g, '')));
    output.on('error', reject);
    const stream = renderToPipeableStream(React.createElement(load('app/page.tsx', modules).default), {
      onAllReady() { stream.pipe(output); }, onError: reject,
    });
  });
}

// Owner decision 20/11: without a verified cutout the Home card shows the normal product photo instead of a placeholder.
test('a Home card keeps its product action and falls back to the normal photo without a verified cutout', async () => {
  const item = product('sin-recorte', { primaryImageUrl: '/foto-ambientada.webp' });
  const html = await renderHome([item], selection, undefined, []);
  assert.match(html, /src="\/foto-ambientada\.webp"/);
  assert.doesNotMatch(html, /Imagen no disponible de sin-recorte/);
  assert.match(html, /href="\/producto\/sin-recorte"/);
  assert.match(html, /Agregar al carrito/);
});

test('discovery precedes featured and gifts/advice remain after featured without the paused decant promotion', async () => {
  // Owner request 10/12: «¿Cómo querés oler?» never repeats «Los más elegidos», so it needs a perfume that is not featured.
  const html = await renderHome([product('valid'), product('otro', { featured: false })]);
  assert.ok(html.indexOf('id="explorar"') < html.indexOf('id="productos"'));
  assert.match(html, /Perfumes para hacer sentir presencia/);
  assert.doesNotMatch(html, /id="decants-title"|Decants de perfumes árabes|Probá, conocé, elegí con confianza|Ver decants|href="\/buscar\?buscar=decant"/);
  for (const href of ['/perfumes', '/mates', '/mates?categoria=bombillas']) assert.ok(html.includes(`href="${href}"`));
  for (const id of ['gifts-title', 'advice-title']) assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) ?? []).length, 1);
  const sections = [...html.matchAll(/<section\b[^>]*>/g)].map(match => match[0]);
  const featured = sections.findIndex(section => section.includes('id="productos"'));
  assert.ok(featured >= 0);
  // Without matero publications Ritual Matero is omitted instead of rendering empty tabs.
  assert.doesNotMatch(html, /id="ritual-matero"/);
  // Owner request 10/12: «¿Cómo querés oler?» sits right below «Los más elegidos».
  assert.match(sections[featured + 1], /id="como-queres-oler"/);
  assert.match(sections[featured + 2], /id="regalos"/);
  assert.match(sections[featured + 3], /aria-labelledby="advice-title"/);
  // Owner request 04/12: the site no longer offers bank transfer (#126); cash price is one Mercado Pago payment with any card.
  assert.match(html, /Pagá con Mercado Pago/);
  assert.match(html, /Precio de contado en 1 pago con cualquier tarjeta/);
  assert.doesNotMatch(html, /transferencia/i);
  assert.doesNotMatch(html, /25% de descuento/);
  // Owner decision 10/12: free Andreani shipping from $ 175.000 is announced in the benefits.
  assert.match(html, /Envío gratis desde \$\s175\.000/);
  assert.match(html, /Con Andreani a todo el país/);
  assert.doesNotMatch(html, /diseñador|perfumes importados|cuotas/i);
});

test('missing photographs and prices never create fictional images or free offers', async () => {
  const html = await renderHome([product('zero', { price: 0 }), product('null', { price: null }), product('valid')]);
  assert.doesNotMatch(html, /Precio a confirmar/);
  assert.doesNotMatch(html, /\$\s*0|<img[^>]+src=""/);
  assert.match(html, /75/);
});

test('Arabic category reuses its link with the supplied image, HTML copy and decorative arrow only', async () => {
  const html = await renderHome();
  const category = html.match(/<a href="\/perfumes" class="photoCard[\s\S]*?<\/a>/)?.[0];
  assert.ok(category);
  assert.match(category, /src="\/home\/category-perfumes.webp"/);
  assert.match(category, /<h3>Perfumes árabes<\/h3>/);
  assert.match(category, /<p>Encontrá tu próxima fragancia\.<\/p>/);
  assert.match(category, /<svg aria-hidden="true"/);
  assert.match(category, /alt=""/);
  assert.doesNotMatch(category, /tallMobileCard/);
  assert.equal((html.match(/class="photoCard/g) ?? []).length, 4);
  const categories = html.match(/<section id="explorar"[\s\S]*?<\/section>/)?.[0];
  assert.ok(categories);
  assert.doesNotMatch(categories, /Decants|Mates y termos|href="\/buscar/);
  assert.equal((categories.match(/href="\/mates"/g) ?? []).length, 2);
  assert.doesNotMatch(html, /id="decants-title"/);
  assert.doesNotMatch(html, /href="\/buscar\?buscar=decant"/);
});

test('Termos uses the existing filtered catalog and preserves the approved original', async () => {
  const html = await renderHome();
  const card = html.match(/<a href="\/mates\?categoria=termos" class="photoCard[\s\S]*?<\/a>/)?.[0];
  assert.ok(card);
  assert.match(card, /<h3>Termos<\/h3>/);
  assert.match(card, /<p>Compañeros en cada aventura<\/p>/);
  assert.match(card, /class="photo"/);
  assert.match(card, /src="\/home\/category-termos.webp"/);
  assert.match(card, /<svg aria-hidden="true"/);
  const original = readFileSync(new URL('../public/home/outdoor_sunset_landscape_product_photo_a_warm_gol.png', import.meta.url));
  assert.equal(original.readUInt32BE(16), 1672);
  assert.equal(original.readUInt32BE(20), 941);
  assert.equal(createHash('sha256').update(original).digest('hex'), '847e437b2e52395dc41d7d9b085263b02f15d47edcaf93a467a48a633d689f2b');
});

test('Mates reuses the same photo card with its approved copy, original image and existing destination', async () => {
  const html = await renderHome();
  const card = html.match(/<a href="\/mates" class="photoCard[\s\S]*?<\/a>/)?.[0];
  assert.ok(card);
  assert.match(card, /<h3>Mates<\/h3>/);
  assert.match(card, /<p>Tradición en cada cebada<\/p>/);
  assert.match(card, /class="photoCard"/);
  assert.match(card, /class="photo"/);
  assert.match(card, /src="\/home\/category-mates.webp"/);
  assert.match(card, /<svg aria-hidden="true"/);
  const original = readFileSync(new URL('../public/home/a_wide_cinematic_photorealistic_still_life_scene.png', import.meta.url));
  assert.equal(original.readUInt32BE(16), 1669);
  assert.equal(original.readUInt32BE(20), 942);
  assert.equal(createHash('sha256').update(original).digest('hex'), 'effac8f425684ab20be4e0c6868756e80acd60d545d7c959d8a00bb8ebd6b328');
  const previousImage = readFileSync(new URL('../public/home/a_wide_cinematic_photorealistic_outdoor_rustic_s.png', import.meta.url));
  assert.equal(createHash('sha256').update(previousImage).digest('hex'), 'f432f6ca99e3e356490b58de8ea3858e8163d4d2d418965faace40b8835cb026');
});

test('Arabic category preserves the supplied original bytes and dimensions', () => {
  const original = readFileSync(new URL('../public/home/a_wide_cinematic_high_resolution_tropical_sunset.png', import.meta.url));
  assert.equal(original.readUInt32BE(16), 1670);
  assert.equal(original.readUInt32BE(20), 942);
  assert.equal(createHash('sha256').update(original).digest('hex'), '93a7c348156b625416bbd9b431559a1cb8556d56adb007163f5639b2c9d2c56b');
});

test('banner rotates with the shared hook: pauses on hover, stops on focus and stays silent while rotating', () => {
  const hero = readFileSync(new URL('../components/home-hero-slider.tsx', import.meta.url), 'utf8');
  const hook = readFileSync(new URL('../components/use-carousel-rotation.ts', import.meta.url), 'utf8');
  const featured = readFileSync(new URL('../app/home-featured-carousel.tsx', import.meta.url), 'utf8');
  for (const wiring of ['useCarouselRotation(slides.length > 1 && !hovering && !stopped,', 'onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)} onFocusCapture={stop} onPointerDown={stop}', 'aria-live={rotating ? "off" : "polite"}']) assert.ok(hero.includes(wiring), wiring);
  // Owner 23/11: no visible pause button; a tap or focus stops the rotation for good.
  assert.doesNotMatch(hero + featured, /CarouselRotationToggle/);
  // Owner request 10/12: a tap pauses the product carousels (3 s since 31/12) instead of stopping them for good.
  assert.ok(featured.includes('onPointerDown={pause}'));
  assert.ok(featured.includes('useCarouselPause(3000)'));
  assert.ok(hook.includes('(prefers-reduced-motion: reduce)'));
  assert.ok(hook.includes('if (document.hidden) return;'));
  assert.ok(featured.includes('from "@/components/use-carousel-rotation"'));
  assert.doesNotMatch(featured, /setTimeout|visibilitychange/);
});

test('existing hero renders only explicitly supplied photographs with alternative text', () => {
  const Hero = load('components/home-hero-slider.tsx', { react: { ...React, useState: v => [v, () => {}] }, 'react/jsx-runtime': jsx }).HomeHeroSlider;
  const slide = { title: 'Perfumes', subtitle: 'Árabes', primaryCtaLabel: 'Ver perfumes', primaryCtaHref: '/perfumes' };
  const render = slides => renderToStaticMarkup(React.createElement(Hero, { slides }));
  assert.doesNotMatch(render([slide]), /<img/);
  assert.doesNotMatch(render([{ ...slide, imageSrc: '/unapproved.webp' }]), /<img/);
  const html = render([{ ...slide, imageSrc: '/approved-real-photo.webp', imageAlt: 'Fotografía real aprobada' }]);
  assert.match(html, /<img[^>]+alt="Fotografía real aprobada"/);
  assert.match(html, /object-contain/);
  assert.equal(render([]), '');
});


test('approved banners keep HTML copy, gender destinations and a single responsive picture', async () => {
  const hooks = index => ({ ...React, useState: () => [index, () => {}] });
  const pageSource = readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8');
  const slides = [];
  await renderHome([], selection, props => { slides.push(...props.slides); return null; });
  assert.equal(slides.length, 2);
  assert.equal(slides[0].composition, 'continuous');
  assert.equal(slides[1].composition, 'continuous');
  assert.equal(slides[0].desktopImagePosition, undefined);
  assert.equal(slides[1].desktopImagePosition, '85% center');
  assert.equal(slides[0].title, 'Un perfume que habla de vos.');
  assert.equal(slides[1].title, 'Perfumes para hacer sentir presencia.');
  for (const [i, gender] of ['femenino', 'masculino'].entries()) {
    assert.equal(slides[i].primaryCtaHref, '/perfumes?categoria=arabe&genero=' + gender);
    const Hero = load('components/home-hero-slider.tsx', { react: hooks(i), 'react/jsx-runtime': jsx }).HomeHeroSlider;
    const html = renderToStaticMarkup(React.createElement(Hero, { slides }));
    assert.match(html, new RegExp('<h2[^>]*>' + slides[i].title.replace('.', '\\.') + '</h2>'));
    assert.equal((html.match(/<picture/g) ?? []).length, 1);
    assert.equal((html.match(/<img /g) ?? []).length, 1);
    assert.match(html, /media="\(min-width: 640px\)"/);
    assert.ok(html.includes('/home/' + gender + '-mobile-768.webp'));
    assert.ok(html.includes('/home/' + gender + '-desktop-1600.webp'));
    assert.doesNotMatch(html, new RegExp('/home/' + (i ? 'femenino' : 'masculino') + '-'));
    assert.match(html, /aria-live="polite"/);
    if (i === 1) assert.match(html, /--hero-desktop-position:85% center/);
    else assert.doesNotMatch(html, /--hero-desktop-position/);
    assert.match(html, /<a[^>]+href="\/perfumes\?categoria=arabe&amp;genero=/);
  }
  assert.doesNotMatch(pageSource, /home-banner-perfumes\.png|home-banner-mates\.png/);
});


test('all four approved compositions have small responsive WebP derivatives with preserved proportions', async () => {
  const sharp = require('sharp');
  const assets = [
    ['femenino-mobile', [480, 768], 1024 / 1536],
    ['masculino-mobile', [480, 768], 1024 / 1536],
    ['femenino-desktop', [960, 1600], 2021 / 778],
    ['masculino-desktop', [960, 1600], 2021 / 778],
  ];
  for (const [name, widths, ratio] of assets) for (const width of widths) {
    const bytes = readFileSync(new URL(`../public/home/${name}-${width}.webp`, import.meta.url));
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.format, 'webp');
    assert.equal(metadata.width, width);
    assert.ok(Math.abs(metadata.width / metadata.height - ratio) < 0.005);
    assert.ok(bytes.length < 300000);
  }
});


test('continuous composition is reusable while preserving legacy slides', () => {
  const Hero = load('components/home-hero-slider.tsx', { react: { ...React, useState: v => [v, () => {}] }, 'react/jsx-runtime': jsx }).HomeHeroSlider;
  const base = { title: 'Un perfume que habla de vos.', subtitle: 'Descubrí nuestra selección de perfumes árabes para mujer.', primaryCtaLabel: 'Ver perfumes árabes', primaryCtaHref: '/perfumes?categoria=arabe&genero=femenino', imageSrc: '/female.webp', imageAlt: 'Perfumes árabes para mujer' };
  const render = slide => renderToStaticMarkup(React.createElement(Hero, { slides: [slide] }));
  const overlay = render({ ...base, composition: 'continuous' });
  assert.match(overlay, /class="scene"/);
  assert.match(overlay, /class="photo"/);
  assert.match(overlay, /class="copy"/);
  assert.doesNotMatch(overlay, /grid-cols|object-contain/);
  assert.match(render(base), /object-contain/);
  assert.doesNotMatch(render(base), /class="scene"/);
  const css = readFileSync(new URL('../components/home-hero-slider.module.css', import.meta.url), 'utf8');
  assert.match(css, /object-fit: cover/);
  assert.doesNotMatch(css, /url\(|transform:|filter:/);
});


test('Accesorios materos reuses the existing matero catalog without inventing a filter or changing the approved image', async () => {
  const html = await renderHome();
  const categories = html.match(/<section id="explorar"[\s\S]*?<\/section>/)?.[0];
  const card = categories.match(/<a href="\/mates" class="photoCard[\s\S]*?<\/a>/g).find(card => card.includes('<h3>Accesorios materos</h3>'));
  assert.ok(card);
  assert.match(card, /<p>Todo para acompañar tu ritual<\/p>/);
  assert.match(card, /class="photo"/);
  assert.match(card, /src="\/home\/category-accesorios.webp"/);
  assert.match(card, /<svg aria-hidden="true"/);
  const original = readFileSync(new URL('../public/home/wide_cozy_warm_toned_photorealistic_product_sti.png', import.meta.url));
  assert.equal(createHash('sha256').update(original).digest('hex'), '9e39f3d942cad4fdd6784262518bb3397659869c5942a7da9cfd71b297cc622a');
});


test('home keeps an empty hidden featured anchor when none are eligible, and omits an empty Ritual Matero before gifts', async () => {
  for (const products of [[],[product('no',{featured:false})],[product('sold',{stock:0})]]) {
    const html=await renderHome(products);
    assert.doesNotMatch(html,/LOS MÁS ELEGIDOS|La vidriera está lista/);
    assert.match(html, /<section id="productos"[^>]*>(?:<!--[^>]*-->)*<\/section>/);
    assert.match(readFileSync(new URL('../app/home-featured.module.css', import.meta.url), 'utf8'), /\.section:empty[\s\S]*?display:\s*none/);
    const sections=[...html.matchAll(/<section\b[^>]*>/g)].map(m=>m[0]);
    const categories=sections.findIndex(s=>s.includes('id="explorar"'));
    assert.match(sections[categories+1],/id="productos"/);
    assert.doesNotMatch(html,/id="ritual-matero"/);
    // The scent finder lists every available perfume, featured or not; it is omitted only when none is available.
    const next=sections.slice(categories+2).filter(s=>!s.includes('id="como-queres-oler"'));
    assert.match(next[0],/id="regalos"/);
  }
});

test('family card shows the actual minimum transfer price and family destination with Desde only when needed', async () => {
  const family=product('f',{name:'Familia',slug:'familia-real',kind:'family',price:0,variants:[product('a',{price:100}),product('b',{price:200})]});
  const html=(await renderHome([family])).match(/<section id="productos"[\s\S]*?<\/section>/)[0];
  assert.match(html,/Desde .*75/);assert.equal((html.match(/href="\/producto\/familia-real"/g)??[]).length,2);
  assert.doesNotMatch(await renderHome([product('simple')]),/Desde /);
  assert.doesNotMatch(await renderHome([{...family,variants:[product('a'),product('b')]}]),/Desde /);
});


test('home card uses the supplied special price, derives savings and never defaults to 25 percent', () => {
  for (const [special, percent] of [[90,10],[75,25],[50,50],[100,null],[110,null]]) {
    const input={price:100,transferPrice:special};
    assert.deepEqual(cardPresentation.getHomeCardPricing(input), {list:100,special,savings:percent,reduced:special<100});
    assert.deepEqual(input,{price:100,transferPrice:special});
  }
  for(const special of [undefined,null,NaN,0,-1]) assert.deepEqual(cardPresentation.getHomeCardPricing({price:100,transferPrice:special}),{list:100,special:100,savings:null,reduced:false});
  for(const price of [0,-1,NaN,Infinity]) assert.equal(cardPresentation.getHomeCardPricing({price}),null);
});

test('home recommendations require current catalog evidence and never reuse unsupported mockup claims', () => {
  const input={slug:'homme-black-100ml',name:'HOMME BLACK',shortDescription:'Una propuesta cálida y dulce para perfumes envolventes.'};
  assert.equal(cardPresentation.getHomeCardRecommendation(input),'Para gustos dulces y cálidos.');
  assert.notEqual(cardPresentation.getHomeCardRecommendation({...input,shortDescription:'Un perfume fresco.'}),'Para gustos dulces y cálidos.');
  assert.equal(cardPresentation.getHomeCardRecommendation({...input,slug:'other',shortDescription:'x'.repeat(120)}),null);
  assert.equal(cardPresentation.getHomeCardRecommendation({...input,slug:'other',shortDescription:'Descripción completa. Texto restante.'}),'Descripción completa.');
});

test('featured render preserves exhausted state and links and only strikes a genuinely reduced list price', async () => {
  const input=product('sold',{stock:0,price:100,transferPrice:90});
  const html=await renderHome([input],{getHomeFeaturedProducts:()=>[input]});
  const section=html.match(/<section id="productos"[\s\S]*?<\/section>/)[0];
  // Owner decisions 01/12 and 03/12: the list price alone while installments are disabled, then the cash option box.
  assert.match(section,/data-available="false">Agotado/);
  // A discounted list price is wrapped for the struck-line reveal (owner request 01/12).
  assert.match(section,/data-testid="variant-list-price"[^>]*><span class="optionsStrike">\$\s100</);
  assert.doesNotMatch(section,/Precio de lista\./);
  assert.doesNotMatch(section,/Otra opción de compra/);
  assert.match(section,/data-testid="variant-transfer-price"[^>]*>\$\s90</);
  assert.match(section,/Precio de contado\.<strong>Ahorrás \$\s10\.<\/strong>/);
  assert.doesNotMatch(section,/cuotas|% OFF/);
  assert.match(section,/Sin stock: consultar/);
  assert.doesNotMatch(section,/Agregar al carrito/);
  assert.equal((section.match(/href="\/producto\/sold"/g)||[]).length,1);
  const equal=await renderHome([product('equal',{transferPrice:100})]);
  assert.doesNotMatch(equal.match(/<section id="productos"[\s\S]*?<\/section>/)[0],/Precio de contado.|% OFF|Ahorrás/);
});

test('home featured carousel displays the selected products by descending displayed price', async () => {
  const html = await renderHome([
    product('a', { price: 200, transferPrice: 90 }),
    product('b', { price: 150, transferPrice: 120 }),
    product('c', { price: 100, transferPrice: 100 }),
  ]);
  // Owner decision 01/12: the title stays in capitals.
  assert.ok(html.includes(">LOS MÁS ELEGIDOS DE SF STORE</h2>"));
  const featured = html.match(/<section id="productos"[\s\S]*?<\/section>/)[0];
  assert.deepEqual([...featured.matchAll(/data-product-slug="([^"]+)"/g)].map(match => match[1]), ['b', 'c', 'a']);
});
