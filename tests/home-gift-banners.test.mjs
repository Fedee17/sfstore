import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Owner decision 01/12: «Elegí un regalo a tu manera» shows one full-width banner per category at a time, sliding on
// its own with the shared Home carousel (same pauses and reduced-motion rules), with dots to jump between them.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');

test('the gift banners use the shared carousel with the one-banner layout',()=>{
 const page=source('app/page.tsx');
 assert.match(page,/<HomeFeaturedCarousel layout="banner" cards=\{giftBanners\.map\(/);
 assert.doesNotMatch(page,/giftWhatsAppLink|giftGrid|giftCard|GiftPhotos|consulta:/);
 const carousel=source('app/home-featured-carousel.tsx');
 assert.match(carousel,/layout\?: "featured" \| "ritual" \| "banner"/);
 assert.match(carousel,/if \(layout === "banner"\) return 1;/);
 // Dots only for the banner layout; a dot jumps and stops the rotation like any other touch.
 assert.match(carousel,/const dots = enabled && layout === "banner";/);
 assert.match(carousel,/aria-current=\{position === index \|\| undefined\}/);
 assert.match(carousel,/onClick=\{\(\) => \{ setStopped\(true\); setSlide\(\{ index: position, animate: true \}\); \}\}/);
 // A finger swipe updates the active dot.
 assert.match(carousel,/onScrollEnd=\{swipe \? syncSwipedSlide : undefined\}/);
});


test('one banner per slide, all banners stacked with reduced motion; the photo keeps a 2:1 frame',()=>{
 const css=source('app/home-featured.module.css');
 assert.match(css,/\.carousel\[data-layout="banner"\] \.track \{ --columns: 1; \}/);
 assert.match(css,/\.dots \{/);
 const sections=source('app/home-sections.module.css');
 assert.match(sections,/\.giftPhoto \{[^}]*aspect-ratio: 2 \/ 1;/);
 assert.match(sections,/\.giftPhoto img \{[^}]*inline-size: 100%;[^}]*object-fit: cover;/);
 assert.doesNotMatch(sections,/\.giftGrid|\.giftCard|\.giftLabel|\.giftPhotos|mix-blend-mode/);
});

// Owner request 01/12: each banner is a full themed scene generated from the real product photos (the old product
// cutouts are gone); the text sits over the clear left side on tablet and desktop, and under the photo on phones.
test('each gift banner shows its full scene in two sizes with the text over the left side',()=>{
 const page=source('app/page.tsx');
 for (const [href,image] of [['/perfumes','regalo-perfumes'],['/mates','regalo-mates'],['/mates?categoria=bombillas','regalo-complementos']]) {
  assert.match(page.slice(page.indexOf(`href: "${href}",`)),new RegExp(`^href: [^}]*image: "${image}" \\}`));
  for (const width of [960,1600]) assert.ok(readFileSync(resolve(root,`public/home/${image}-${width}.webp`)).length>0);
 }
 assert.match(page,/srcSet=\{`\/home\/\$\{image\}-960\.webp 960w, \/home\/\$\{image\}-1600\.webp 1600w`\}/);
 assert.doesNotMatch(page,/recortes|photos[,:}=]|data-scene/);
 const sections=source('app/home-sections.module.css');
 assert.match(sections,/\.giftBanner > \* \{ grid-area: 1 \/ 1; \}/);
 assert.match(sections,/\.giftPhoto::after \{[^}]*linear-gradient\(to right/);
 assert.match(sections,/\.giftText \{[^}]*max-inline-size: 34%;/);
});
