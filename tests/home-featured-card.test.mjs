import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Owner decisions 01/12 for «LOS MÁS ELEGIDOS DE SF STORE»: perfumes only (a standing rule), three cards per desktop view,
// note chips under the title (same component as the perfume page), the price box of the approved capture (list price
// with its installments line, then a box with the cash price and the saving) and «Agregar al carrito»
// below as always. Featured mates and termos lead Ritual Matero instead.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');
test('featured mates and termos are no longer excluded from Ritual Matero',()=>{
 const page=source('app/page.tsx');
 assert.match(page,/getHomeEligibleProducts\(catalog\.filter\(\(product\) => product\.category === "mates"\)\)/);
 assert.doesNotMatch(page,/featuredIds/);
 assert.match(page,/>LOS MÁS ELEGIDOS DE SF STORE<\/h2>/);
});

test('the perfume page and every perfume card share one note-chip component, computed on the server',()=>{
 assert.match(source('components/perfume-note-chips.tsx'),/export function PerfumeNoteChips/);
 assert.match(source('components/product-detail-layout.tsx'),/<PerfumeNoteChips notes=\{highlights\.notes\} \/>/);
 assert.match(source('components/product-grid.tsx'),/<PerfumeNoteChips notes=\{notes\} \/>/);
 const notes=source('lib/catalog/perfume-card-notes.ts');
 assert.match(notes,/product\.category === "perfumes" \? getPerfumeHighlights\(getProductCommercialInformation\(product\)\)\.notes : \[\]/);
 assert.match(notes,/\{ \.\.\.product, cardNotes: perfumeCardNotes\(product\) \}/);
 assert.match(source('app/page.tsx'),/<HomeProductCarousel products=\{withPerfumeCardNotes\(featuredProducts\)\} hideLabel \/>/);
 // Owner decision 03/12: catalog, search and related perfume cards get the same notes.
 for (const page of ['app/perfumes/page.tsx', 'app/buscar/page.tsx', 'app/producto/[slug]/page.tsx']) assert.match(source(page), /withPerfumeCardNotes\(/);
 assert.doesNotMatch(source('app/home-product-card.tsx'),/product-information|commercial-information/);
});

test('the featured price box follows the capture; installments are named only while the store can take them',()=>{
 const panel=source('components/product-price-panel.tsx');
 assert.match(panel,/Mismo precio en \{installments\} cuotas de <strong>/);
 // Owner request 03/12: without installments the list price stands alone.
 assert.doesNotMatch(panel,/Precio de lista\./);
 assert.doesNotMatch(panel,/Otra opción de compra/);
 assert.match(panel,/Precio de contado\.<strong>Ahorrás \{display\.savings\}\.<\/strong>/);
 const home=source('app/home-product-card.tsx');
 // Owner request 01/12: Ritual Matero uses the same price box.
 assert.match(home,/variant="options" installments=\{getPublicInstallments\(\)\}/);
 // «Agregar al carrito» stays below the price, full width, as always.
 assert.doesNotMatch(source('components/add-to-cart-button.tsx'),/label = /);
 assert.doesNotMatch(source('components/product-card.module.css'),/homePriceRow|homeCash|homeSub/);
});

test('three featured cards per desktop view',()=>{
 // Owner request 01/12: tablets too, so the cards are not wide and half empty.
 assert.match(source('app/home-featured-carousel.tsx'),/return window\.matchMedia\(tabletQuery\)\.matches \? 3 : 2;/);
 assert.match(source('app/home-featured.module.css'),/@media \(768px <= width < 1024px\) \{\n  \.carousel\[data-layout="featured"\] \.track \{ --columns:3; \}/);
 assert.match(source('app/home-featured.module.css'),/\.track \{ --columns:3; --gap:20px; \}/);
});

// Owner request 01/12: the list price gets struck and the cash box lights up once, when the featured cards are seen.
test('featured price reveal strikes the list price and highlights the cash box, still under reduced motion',()=>{
 const panel=source('components/product-price-panel.tsx');
 assert.match(panel,/display\.discounted \? <span className=\{styles\.optionsStrike\}>\{display\.list\}<\/span> : display\.list/);
 const carousel=source('app/home-featured-carousel.tsx');
 assert.match(carousel,/useState<"waiting" \| "go">\("waiting"\)/);
 assert.match(carousel,/setPriceReveal\("go"\);\s*observer\.disconnect\(\);\s*cancelAnimationFrame\(frame\);/);
 // Already on screen at load: a one-time measure reveals it even without the observer's first report.
 assert.match(carousel,/if \(box\.height > 0 && shown \/ box\.height >= 0\.4\) reveal\(\);/);
 assert.match(carousel,/data-price-reveal=\{priceReveal\}/);
 const css=source('components/product-price-panel.module.css');
 const motion=css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'));
 assert.match(motion,/\[data-price-reveal="waiting"\]\) \.optionsStrike::after \{ transform: scaleX\(0\); \}/);
 assert.match(motion,/\[data-price-reveal="go"\]\) \.optionsStrike::after \{ animation: optionsStrike/);
 assert.match(motion,/\[data-price-reveal="go"\]\) \.optionsCash \{ animation: optionsCashGlow/);
 // Outside the motion query the struck line and the highlighted box are the resting state.
 assert.match(css,/\.optionsStrike::after \{ content: ""; position: absolute;/);
});

// Owner report 01/12: tablets keep the short featured card, but the product shot is fitted whole instead of cropped.
test("featured card photos on tablets keep their height and show the whole product",()=>{
 const css=source("components/product-card.module.css");
 assert.ok(css.includes('@media (640px <= width < 1024px) {\n  .card[data-home-layout="featured"] .photo { max-block-size: 13rem; }\n  .card[data-home-layout="featured"] .photo:not([data-background="scene"]) img { object-fit: contain; }'));
});

// Owner request 01/12: a sheen crosses the cash box once, only as part of the motion reveal.
test('the cash box sheen plays once, inside the reduced-motion guard',()=>{
 const css=source('components/product-price-panel.module.css');
 const motion=css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'),css.indexOf('@keyframes optionsStrike'));
 assert.match(motion,/\[data-price-reveal="go"\]\) \.optionsCash::after \{ animation: optionsCashShine [^;]* both; \}/);
 assert.match(css,/\.cashShine::after \{[^}]*pointer-events: none;[^}]*transform: translateX\(-110%\); \}/);
 assert.ok(css.includes('.optionsCash { composes: cashShine; }'));
});

// Owner request 03/12: on the product page the same sheen crosses the cash box again and again, never with reduced motion.
test('the product page cash box repeats the shared sheen, inside the reduced-motion guard',()=>{
 const css=source('components/product-price-panel.module.css');
 assert.ok(css.includes('.cashShineLoop { composes: cashShine; }'));
 assert.ok(css.includes('@media (prefers-reduced-motion: no-preference) {\n  .cashShineLoop::after { animation: cashShineLoop 4.5s ease-in-out .6s infinite; }\n}'));
 assert.equal(css.split('.cashShineLoop::after { animation').length,2);
 assert.match(source('components/product-price-options.tsx'),/panelStyles\.cashShineLoop\} [^"]*bg-\[var\(--boutique-soft\)\]/);
});

// Owner report 01/12: on desktop screens under 900px tall the section overflowed; the photo gives up height to fit.
test('featured section fits short desktop screens by shortening the photo',()=>{
 const css=source('components/product-card.module.css');
 assert.ok(css.includes('@media (width >= 1024px) and (height < 900px) {\n  .card[data-home-layout="featured"] .photo { max-block-size: max(12rem, calc(100dvh - 32rem)); }\n  .card[data-home-layout="featured"] .photo:not([data-background="scene"]) img { object-fit: contain; }'));
});

// Owner request 01/12: Ritual Matero goes through its tabs: after the last mate, the termos; after them, the mates again.
test('Ritual Matero hands over to the next tab until the visitor picks one',()=>{
 const carousel=source('app/home-featured-carousel.tsx');
 assert.match(carousel,/useCarouselDrift\(\{ scroller: viewport, track, enabled, active: moving, onEnd: onRotationEnd \}\)/);
 assert.match(carousel,/useCarouselRotation\(handsOver && !enabled && moving, \(\) => onRotationEnd\?\.\(\), 4000\);/);
 // Cards that fit without rotating still wait on screen and then hand over.
 assert.match(carousel,/const handsOver = Boolean\(onRotationEnd\) && columns > 0;\s*const rotates = enabled \|\| handsOver;/);
 const ritual=source('app/ritual-matero.tsx');
 assert.match(ritual,/const nextTab = \(\) => setActive\(current => \(current \+ 1\) % groups\.length\);/);
 assert.match(ritual,/onRotationEnd=\{chosen \? undefined : nextTab\}/);
 assert.match(ritual,/onClick=\{\(\) => \{ setChosen\(true\); setActive\(index\); \}\}/);
 assert.match(ritual,/event\.preventDefault\(\);\s*setChosen\(true\);/);
});

// Owner decision 03/12: narrower perfume cards keep the cash value beside its note with smaller type; only phone columns stack.
test('the cash box stays side by side in catalog cards and stacks only where both cannot fit',()=>{
 const css=source('components/product-price-panel.module.css');
 assert.ok(css.includes('@container (14rem <= width < 18.5rem) {\n  .optionsRow { flex-wrap: nowrap; gap: .5rem; }'));
 assert.match(css,/\.optionsSavings \{ padding-inline-start: \.5rem; font-size: clamp\(\.6875rem, 4\.1cqi, \.75rem\); white-space: nowrap; \}/);
 assert.ok(css.includes('@container (width < 14rem) {\n  .optionsRow { flex-direction: column; align-items: start; gap: .25rem; }\n  .optionsSavings { padding-inline-start: 0; border-inline-start: 0; }\n}'));
});
