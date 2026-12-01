import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Owner decisions 01/12 for «LOS MÁS ELEGIDOS DE SF STORE»: perfumes only (a standing rule), three cards per desktop view,
// note chips under the title (same component as the perfume page), the price box of the approved capture (list price
// with its installments line, then «Otra opción de compra» with the cash price and the saving) and «Agregar al carrito»
// below as always. Featured mates and termos lead Ritual Matero instead.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');
test('featured mates and termos are no longer excluded from Ritual Matero',()=>{
 const page=source('app/page.tsx');
 assert.match(page,/getHomeEligibleProducts\(catalog\.filter\(\(product\) => product\.category === "mates"\)\)/);
 assert.doesNotMatch(page,/featuredIds/);
 assert.match(page,/>LOS MÁS ELEGIDOS DE SF STORE<\/h2>/);
});

test('the perfume page and the home card share one note-chip component, computed on the server',()=>{
 assert.match(source('components/perfume-note-chips.tsx'),/export function PerfumeNoteChips/);
 assert.match(source('components/product-detail-layout.tsx'),/<PerfumeNoteChips notes=\{highlights\.notes\} \/>/);
 assert.match(source('components/product-grid.tsx'),/<PerfumeNoteChips notes=\{notes\} \/>/);
 assert.match(source('app/page.tsx'),/homeNotes: product\.category === "perfumes" \? getPerfumeHighlights\(getProductCommercialInformation\(product\)\)\.notes : \[\]/);
 assert.doesNotMatch(source('app/home-product-card.tsx'),/product-information|commercial-information/);
});

test('the featured price box follows the capture; installments are named only while the store can take them',()=>{
 const panel=source('components/product-price-panel.tsx');
 assert.match(panel,/Mismo precio en \{installments\} cuotas de <strong>/);
 assert.match(panel,/: "Precio de lista\."\}/);
 assert.match(panel,/Otra opción de compra/);
 assert.match(panel,/Precio de contado\.<strong>Ahorrás \{display\.savings\}\.<\/strong>/);
 const home=source('app/home-product-card.tsx');
 assert.match(home,/variant=\{layout === "featured" \? "options" : "compact"\} installments=\{layout === "featured" \? getPublicInstallments\(\) : null\}/);
 // «Agregar al carrito» stays below the price, full width, as always.
 assert.doesNotMatch(source('components/add-to-cart-button.tsx'),/label = /);
 assert.doesNotMatch(source('components/product-card.module.css'),/homePriceRow|homeCash|homeSub/);
});

test('three featured cards per desktop view',()=>{
 assert.match(source('app/home-featured-carousel.tsx'),/return window\.matchMedia\(desktopQuery\)\.matches \? 3 : 2;/);
 assert.match(source('app/home-featured.module.css'),/\.track \{ --columns:3; --gap:20px; \}/);
});
