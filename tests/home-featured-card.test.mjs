import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Owner decision 01/12 («Los más elegidos», final design): image, brand and title, the perfume note chips that fit on one
// line (same component as the perfume page), the cash price with a short «Agregar» beside it, and one quiet line
// «Lista … · Ahorrás …» that names the installments only while the store can take them. Three cards per desktop view.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');

test('the perfume page and the home card share one note-chip component',()=>{
 const chips=source('components/perfume-note-chips.tsx');
 assert.match(chips,/export function PerfumeNoteChips/);
 assert.match(chips,/aria-label="Notas olfativas destacadas"/);
 assert.match(source('components/product-detail-layout.tsx'),/<PerfumeNoteChips notes=\{highlights\.notes\} \/>/);
 assert.doesNotMatch(source('components/product-detail-layout.tsx'),/aria-label="Notas olfativas destacadas"/);
 assert.match(source('components/product-grid.tsx'),/<PerfumeNoteChips notes=\{notes\} \/>/);
});

test('notes are worked out on the server, so the client card never loads the perfume research data',()=>{
 const page=source('app/page.tsx');
 assert.match(page,/homeNotes: product\.category === "perfumes" \? getPerfumeHighlights\(getProductCommercialInformation\(product\)\)\.notes : \[\]/);
 assert.doesNotMatch(source('app/home-product-card.tsx'),/product-information|commercial-information/);
});

test('featured cards: cash price with «Agregar», one list/savings line, installments only when enabled',()=>{
 const card=source('components/product-grid.tsx');
 assert.match(card,/const featuredHome = homeLayout === "featured";/);
 assert.match(card,/Lista <s>\{formatWebPrice\(pricing\.list\)\}<\/s>\{installments \? ` o hasta \$\{installments\} cuotas` : ""\}/);
 assert.match(card,/· Ahorrás \$\{formatWebPrice\(displayedWebPrice\(pricing\.list\) - displayedWebPrice\(pricing\.special\)\)\}/);
 assert.match(card,/label=\{featuredHome \? "Agregar" : undefined\}/);
 const home=source('app/home-product-card.tsx');
 assert.match(home,/installments=\{getPublicInstallments\(\)\}/);
 assert.match(home,/pricePanel=\{layout === "ritual" && pricing \?/);
});

test('three featured cards per desktop view',()=>{
 assert.match(source('app/home-featured-carousel.tsx'),/return window\.matchMedia\(desktopQuery\)\.matches \? 3 : 2;/);
 assert.match(source('app/home-featured.module.css'),/\.track \{ --columns:3; --gap:20px; \}/);
});
