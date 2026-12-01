// Owner request 01/12: photos in hand or with a scene behind fill the short featured frames; backdrop shots stay whole.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {hasPlainBorder} from '../lib/images/photo-background.ts';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

function square(size,paint){
 const pixels=new Uint8ClampedArray(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const [r,g,b]=paint(x,y);pixels.set([r,g,b,255],(y*size+x)*4);}
 return pixels;
}
const centre=(x,y,size)=>x>size/4&&x<size*3/4&&y>size/4&&y<size*3/4;

test('an even backdrop around the product reads as plain, white or coloured',()=>{
 assert.equal(hasPlainBorder(square(24,(x,y)=>centre(x,y,24)?[20,20,20]:[250,248,244]),24),true);
 assert.equal(hasPlainBorder(square(24,(x,y)=>centre(x,y,24)?[20,20,20]:[236,170,60]),24),true);
 // A little noise in a studio backdrop is still plain.
 assert.equal(hasPlainBorder(square(24,(x,y)=>[245-(x+y)%10,245,240]),24),true);
});

test('a varied border (a hand, a room) reads as a scene',()=>{
 assert.equal(hasPlainBorder(square(24,x=>x<12?[60,45,30]:[220,200,180]),24),false);
 assert.equal(hasPlainBorder(square(24,(x,y)=>[(x*37)%255,(y*53)%255,((x+y)*29)%255]),24),false);
});

test('only scene photos are zoomed in the short featured frames, and the card reads the photo once loaded',()=>{
 const card=read('components/product-grid.tsx');
 assert.match(card,/const kind = readPhotoBackground\(image\);\s*if \(kind\) setBackground\(\{ url, kind \}\);/);
 assert.match(card,/if \(compact \|\| isolated \|\| !url \|\| background\?\.url === url\) return;/);
 assert.match(card,/data-background=\{background\?\.url === url \? background\.kind : undefined\}/);
 // Unreadable pixels (cross-origin) fall back to the whole-photo fit.
 assert.match(read('lib/images/photo-background.ts'),/\} catch \{[\s\S]*return null;/);
});

test('a backdrop shot whose box touches part of the edge is still plain',()=>{
 // About a fifth of the ring covered by the product (Odyssey Limoni measured 0.84).
 assert.equal(hasPlainBorder(square(24,(x,y)=>y>=20&&x>4&&x<16?[240,200,40]:[252,252,252]),24),true);
});
