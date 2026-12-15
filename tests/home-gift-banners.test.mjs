import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Owner decision 10/12: «Elegí un regalo a tu manera» is the boutique mockup's three cards (perfume, mate, detail), each
// with its themed photo and the lowest cash price of what it leads to; it replaces the sliding banners of 01/12.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');

test('the gift section is three cards with their photo, link and «desde» price, not a carousel',()=>{
 const page=source('app/page.tsx');
 assert.doesNotMatch(page,/giftBanners|GiftBanner|layout="banner"/);
 for (const [href,image] of [['/perfumes','regalo-perfumes'],['/mates','regalo-mates'],['/mates?categoria=bombillas','regalo-complementos']]) {
  assert.match(page,new RegExp(`href: "${href.replace(/[?]/g,'\\?')}",[^}]*image: "${image}"`));
  for (const width of [960,1600]) assert.ok(readFileSync(resolve(root,`public/home/${image}-${width}.webp`)).length>0);
 }
 for (const title of ['Un perfume','Un mate','Un detalle']) assert.match(page,new RegExp(`title: "${title}"`));
 assert.match(page,/desde <strong/);
 const sections=source('app/home-sections.module.css');
 assert.match(sections,/\.giftPhoto \{[^}]*aspect-ratio: 4 \/ 3;/);
 assert.match(sections,/prefers-reduced-motion: reduce\) \{ \.giftPhoto img \{ transition: none; \} \}/);
});

test('the banner carousel layout and its dots are gone with the banners',()=>{
 const carousel=source('app/home-featured-carousel.tsx');
 assert.doesNotMatch(carousel,/"banner"|dots/);
 assert.doesNotMatch(source('app/home-featured.module.css'),/data-layout="banner"|\.dots/);
 assert.doesNotMatch(source('app/home-sections.module.css'),/\.giftBanner|\.giftMore/);
});

// Owner feedback 14/12: the photos sat off to one side. Each scene is framed on its products, not on the image's middle.
test('each gift photo and category photo is framed on its products',()=>{
 const page=source('app/page.tsx');
 for (const [image,focus] of [['regalo-perfumes','92% center'],['regalo-mates','92% center'],['regalo-complementos','right center']]) assert.match(page,new RegExp(`image: "${image}", focus: "${focus}"`));
 assert.match(page,/style=\{\{ objectPosition: focus \}\}/);
 for (const [image,x,y,zoom] of [['category-perfumes','100%','50%','1.2'],['category-mates','100%','bottom','1.3'],['category-termos','92%','20%','1'],['category-accesorios','100%','80%','1.3']]) assert.match(page,new RegExp(`imageSrc="/home/${image}\\.webp" focus=\\{\\{ x: "${x}", y: "${y}", zoom: ${zoom.replace('.','\\.')} \\}\\}`));
 const css=source('app/home-category.module.css');
 assert.match(css,/\.photo \{[^}]*object-position: center var\(--photo-y, center\);\s*transform: scale\(var\(--photo-zoom, 1\)\);\s*transform-origin: right center;/);
 assert.match(css,/\.photo \{ width: 100%; object-position: var\(--photo-x, 78%\) center; transform: none; \}/);
});
