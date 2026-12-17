import assert from 'node:assert/strict';
import {test} from 'node:test';
import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import ts from 'typescript';

// New Year look (mockup approved 17/12): from the 27th, right after Christmas, until 1/1 inclusive; Reyes gets its own.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');
const load=file=>import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(source(file),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64')}`);
const {newYearPhase,newYearCountdownLabel,newYearSeasonScript}=await load('lib/seasonal/new-year.ts');
const {christmasPhase}=await load('lib/seasonal/christmas.ts');
const at=iso=>new Date(iso);

test('the look runs from the 27th until 1/1, Argentina time, right after Christmas and never with it',()=>{
 assert.equal(newYearPhase(at('2026-12-26T23:59:00-03:00')),null);
 assert.equal(newYearPhase(at('2026-12-27T00:00:00-03:00')),'despedida');
 assert.equal(newYearPhase(at('2026-12-31T23:59:00-03:00')),'despedida');
 assert.equal(newYearPhase(at('2027-01-01T00:00:00-03:00')),'feliz');
 assert.equal(newYearPhase(at('2027-01-01T23:59:00-03:00')),'feliz');
 assert.equal(newYearPhase(at('2027-01-02T00:00:00-03:00')),null);
 for (let hour=0; hour<24*40; hour+=1) {
  const now=new Date(Date.parse('2026-11-30T00:00:00-03:00')+hour*3_600_000);
  assert.ok(!(christmasPhase(now) && newYearPhase(now)), now.toISOString());
 }
 assert.ok(christmasPhase(at('2026-12-26T23:59:00-03:00')) && newYearPhase(at('2026-12-27T00:00:00-03:00')),'no gap between the two looks');
});

test('the ribbon counts the days to 2027',()=>{
 assert.equal(newYearCountdownLabel(at('2026-12-27T09:00:00-03:00')),'Faltan 5 días para el 2027');
 assert.equal(newYearCountdownLabel(at('2026-12-28T09:00:00-03:00')),'Faltan 4 días para el 2027');
 assert.equal(newYearCountdownLabel(at('2026-12-31T09:00:00-03:00')),'Último día del 2026');
 assert.equal(newYearCountdownLabel(at('2027-01-01T09:00:00-03:00')),null);
});

test('the head script marks the page exactly when newYearPhase does',()=>{
 for (const iso of ['2026-12-26T23:59:00-03:00','2026-12-27T00:00:00-03:00','2026-12-31T23:59:00-03:00','2027-01-01T00:00:00-03:00','2027-01-02T00:00:00-03:00']) {
  const dataset={};
  new Function('document','Date',newYearSeasonScript())({documentElement:{dataset}},{now:()=>at(iso).getTime()});
  const phase=newYearPhase(at(iso));
  assert.equal(dataset.season,phase?'anio-nuevo':undefined,iso);
  assert.equal(dataset.nyPhase,phase??undefined,iso);
 }
});

test('the layout loads the shared, Christmas and New Year styles',()=>{
 const layout=source('app/layout.tsx');
 assert.match(layout,/import "\.\/temporadas\.css";\nimport "\.\/navidad\.css";\nimport "\.\/anio-nuevo\.css";/);
});

test('every decoration stays hidden unless the page is marked, and moves only without reduced motion',()=>{
 for (const file of ['app/anio-nuevo.css','app/temporadas.css']) {
  const css=source(file);
  const [still, moving]=css.split('@media (prefers-reduced-motion: no-preference)');
  assert.ok(moving, `${file}: motion is grouped under prefers-reduced-motion`);
  assert.doesNotMatch(still,/animation:/, file);
 }
 const css=source('app/anio-nuevo.css');
 assert.match(css,/\.ny-only \{ display: none; \}/);
 assert.match(css,/html\[data-season="anio-nuevo"\] \.ny-only \{ display: revert; \}/);
 assert.match(css,/html\[data-ny-phase="feliz"\] \.ny-despedida, html\[data-ny-phase="despedida"\] \.ny-feliz \{ display: none; \}/);
 assert.doesNotMatch(source('app/navidad.css'),/xmas-spark|twinkle/);
});

test('the tinsel tiles exist in a moving and a still version',()=>{
 for (const name of ['espumillon','espumillon-estrellas']) {
  assert.match(source(`public/anio-nuevo/${name}.svg`),/@keyframes/);
  assert.doesNotMatch(source(`public/anio-nuevo/${name}-quieta.svg`),/@keyframes|animation/);
 }
});

test('ribbon, garland, footer band and party hat are on every storefront page',()=>{
 const header=source('components/site-header.tsx');
 assert.match(header,/className="ny-only ny-ribbon"/);
 assert.match(header,/Cerrá el año con un regalo: <b>envío gratis desde \{formatWebPrice\(FREE_SHIPPING_FROM\)\}<\/b>/);
 assert.match(header,/<SeasonCountdown label=\{newYearCountdownLabel\} className="ny-count" \/>/);
 assert.match(header,/className="ny-only ny-garland" aria-hidden="true"/);
 const footer=source('components/site-footer.tsx');
 assert.match(footer,/className="ny-only ny-footer"/);
 assert.match(footer,/<strong>¡Feliz 2027!<\/strong>/);
 assert.match(source('components/whatsapp-floating-button.tsx'),/className="ny-only ny-hat"/);
});

test('in season the home brings the gifts up with the New Year title, tag and badges',()=>{
 const page=source('app/page.tsx');
 assert.match(page,/const newYear = newYearPhase\(new Date\(\)\);/);
 assert.match(page,/newYear \? "Regalos para empezar el 2027"/);
 assert.match(page,/className="ny-only ny-tag"><span>Brindá con estilo<small>Regalos para empezar el año<\/small>/);
 assert.match(page,/season === "anio-nuevo" \? <span className=\{sections\.giftYear\}>2027<\/span>/);
 assert.match(page,/newYear \? sections\.giftsFrameNewYear/);
});

test('in season the whole store, never the admin, swaps olive for midnight blue and gold',()=>{
  const css=source('app/anio-nuevo.css');
  const palette=css.match(/html\[data-season="anio-nuevo"\] body:not\(:has\(\[data-admin-theme\]\)\) \{([^}]*)\}/);
  assert.ok(palette,'the palette is scoped to the season and skips the admin');
  for(const [token,value] of [['olive','#1c2a4d'],['olive-strong','#131d36'],['deep','#131d36'],['heading','#131d36'],['highlight','#f3e2b8']])
    assert.match(palette[1],new RegExp(`--color-sf-${token}: ${value};`));
  const boutique=css.match(/html\[data-season="anio-nuevo"\] :is\(\[data-storefront-theme="boutique"\], \[data-storefront-chrome\]\) \{([\s\S]*?)\n\}/);
  assert.ok(boutique,'the boutique literals follow the season too');
  for(const token of ['buy-background','header-olive','header-background','nav-background','title-line','highlight','focus'])
    assert.match(boutique[1],new RegExp(`--boutique-${token}:`));
  assert.doesNotMatch(boutique[1],/#(444f25|59682c|45541c|7a8a48|637134)/i);
  assert.match(source('app/admin/layout.tsx'),/data-admin-theme=/);
});

test('in season every storefront canvas gets confetti, the corner gets gold stars and catalog titles a spark',()=>{
  const css=source('app/anio-nuevo.css');
  assert.match(css,/html\[data-season="anio-nuevo"\] \[data-storefront-theme="boutique"\] \{\s*--boutique-page-background:\s*url\("\/anio-nuevo\/confeti\.svg"\)/);
  assert.match(css,/--sf-botanical-corner: url\("\/anio-nuevo\/rincon-estrellas\.svg"\);/);
  assert.match(css,/html\[data-season="anio-nuevo"\] \.catalog-title::before \{[^}]*destello\.svg/);
  assert.ok(existsSync(resolve(root,'public/anio-nuevo/rincon-estrellas.svg')));
  assert.doesNotMatch(css,/main\[data-storefront-theme="boutique"\] \{\s*background-image/,'the home no longer adds its own confetti layer');
});

test('in season home section titles get gold streamers and every product card gets confetti',()=>{
  const home=source('app/home-featured.module.css');
  const card=source('components/product-card.module.css');
  assert.match(home,/:global\(html\[data-season="anio-nuevo"\]\) \.discovery \.sectionTitle::before \{[^}]*destello\.svg/);
  assert.match(home,/:global\(html\[data-season="anio-nuevo"\]\) \.discovery \.sectionTitle::after \{[^}]*destello\.svg/);
  assert.match(card,/:global\(html\[data-season="anio-nuevo"\]\) \.photo::after \{[^}]*confeti-regalo\.svg/);
  assert.match(card,/:global\(html\[data-season="anio-nuevo"\]\) \.card \{ border-color: #e4d3a8; \}/);
});
