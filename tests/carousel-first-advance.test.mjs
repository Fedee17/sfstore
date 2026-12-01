import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Owner report 01/12: the Home featured carousel took too long to make its first move (4 s after being in view).
// It now makes the first move 1.5 s after entering the view and then keeps the 4 s rhythm; the banner keeps its own.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');

test('the shared rotation hook waits firstDelay for the first move and interval afterwards',()=>{
 const hook=source('components/use-carousel-rotation.ts');
 assert.match(hook,/export function useCarouselRotation\(active: boolean, advance: \(\) => void, interval = 4000, firstDelay = interval\)/);
 assert.match(hook,/timer = window\.setTimeout\(\(\) => \{\s*first = false;\s*latestAdvance\.current\(\);\s*schedule\(\);\s*\}, first \? firstDelay : interval\);/);
 assert.match(hook,/let first = true;/);
 assert.match(hook,/\}, \[running, interval, firstDelay\]\);/);
});

test('the featured carousel makes its first move after 1.5 s; the hero banner keeps its interval',()=>{
 assert.match(source('app/home-featured-carousel.tsx'),/useCarouselRotation\(rotates && visible && !hovering && !stopped, \(\) => \{[\s\S]*?setSlide\(previous => nextSlide\(previous\.index, 1, last, loop\)\);\s*\}, 4000, 1500\);/);
 assert.match(source('components/home-hero-slider.tsx'),/useCarouselRotation\(slides\.length > 1 && !hovering && !stopped, \(\) => setActiveIndex\(\(index\) => \(index \+ 1\) % slides\.length\), bannerRotationInterval\);/);
});
