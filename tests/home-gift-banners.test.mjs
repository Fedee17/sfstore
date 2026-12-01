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

test('one banner per slide, all banners stacked with reduced motion; the photo strip keeps a 2:1 frame',()=>{
 const css=source('app/home-featured.module.css');
 assert.match(css,/\.carousel\[data-layout="banner"\] \.track \{ --columns: 1; \}/);
 assert.match(css,/\.dots \{/);
 const sections=source('app/home-sections.module.css');
 assert.match(sections,/\.giftPhotos \{[^}]*aspect-ratio: 2 \/ 1;/);
 assert.doesNotMatch(sections,/\.giftGrid|\.giftCard|\.giftLabel/);
 // A single prepared banner photo fills the frame edge to edge.
 assert.match(sections,/\.giftPhotos > img:only-child \{[^}]*inline-size: 100%;[^}]*object-fit: cover;/);
});
