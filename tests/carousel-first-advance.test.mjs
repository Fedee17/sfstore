import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {cardStop,centerLap,lapsAhead} from '../lib/carousel-loop.ts';

// Owner report 01/12: the first move may come sooner than the next ones. Owner request 31/12: the product carousels slide
// slowly without stopping, in an endless loop; the banner keeps its timed changes.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');

test('the shared rotation hook waits firstDelay for the first move and interval afterwards',()=>{
 const hook=source('components/use-carousel-rotation.ts');
 assert.match(hook,/export function useCarouselRotation\(active: boolean, advance: \(\) => void, interval = 4000, firstDelay = interval\)/);
 assert.match(hook,/timer = window\.setTimeout\(\(\) => \{\s*first = false;\s*latestAdvance\.current\(\);\s*schedule\(\);\s*\}, first \? firstDelay : interval\);/);
 assert.match(hook,/let first = true;/);
 assert.match(hook,/\}, \[running, interval, firstDelay\]\);/);
});

test('the hero banner keeps its interval',()=>{
 assert.match(source('components/home-hero-slider.tsx'),/useCarouselRotation\(slides\.length > 1 && !hovering && !stopped, \(\) => setActiveIndex\(\(index\) => \(index \+ 1\) % slides\.length\), bannerRotationInterval\);/);
});

test('every carousel with more products than fit slides without stopping, and never with reduced motion',()=>{
 assert.match(source('app/home-featured-carousel.tsx'),/const enabled = columns > 0 && cards\.length > columns;/);
 assert.match(source('app/home-reels.tsx'),/useCarouselDrift\(\{ scroller: track, track, enabled: moves, active: visible && !hovering && !stopped \}\)/);
 assert.match(source('components/use-carousel-rotation.ts'),/const running = enabled && active && !reducedMotion;/);
 for(const css of ['app/home-featured.module.css','app/home-reels.module.css'])assert.doesNotMatch(source(css),/\.(track|products)[^{]*\{[^}]*scroll-snap/);
});

test('no gap ever shows in the endless loop: at any point the view is full and each card appears once',()=>{
 const width=184,gap=12,stride=width+gap;
 for(const [cards,columns] of [[3,2],[6,2],[4,3],[2,1]]){
  const lap=cards*stride,view=columns*stride-gap;
  for(let position=lap;position<2*lap;position+=1){
   const lefts=Array.from({length:cards},(_,i)=>i*stride+lapsAhead(position,i*stride,width,lap)*lap-position).sort((a,b)=>a-b);
   assert.ok(lefts[0]>=-width&&lefts[0]<=gap,`${cards}/${columns} at ${position}`);
   for(let i=1;i<cards;i++)assert.equal(lefts[i]-lefts[i-1],stride);
   assert.ok(lefts.at(-1)+width>=view-gap,`${cards}/${columns} at ${position}`);
  }
 }
});

test('the loop recentres on the same view, and the arrows stop on whole cards',()=>{
 assert.equal(centerLap(0,600),600);assert.equal(centerLap(1250,600),650);assert.equal(centerLap(-50,600),1150);assert.equal(centerLap(5,0),5);
 assert.equal(cardStop(600,100,1),700);assert.equal(cardStop(640,100,1),700);assert.equal(cardStop(640,100,-1),600);assert.equal(cardStop(600.4,100,-1),500);assert.equal(cardStop(640,100,2),800);
});
