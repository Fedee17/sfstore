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
