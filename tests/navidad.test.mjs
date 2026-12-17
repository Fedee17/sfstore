import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync, existsSync} from 'node:fs';
import {resolve} from 'node:path';
import ts from 'typescript';

// Owner decisions 14/12: Christmas look until the 26th (New Year and Reyes get their own), Andreani orders until
// Thursday 18/12 arrive before Christmas, and draped garlands instead of loose branches.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');
const compiled=ts.transpileModule(source('lib/seasonal/christmas.ts'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {christmasPhase,orderDeadlineLabel,christmasSeasonScript}=await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const at=iso=>new Date(iso);

test('the theme runs until the 26th and the order deadline is Thursday 18/12, Argentina time',()=>{
 assert.equal(christmasPhase(at('2026-11-30T23:59:00-03:00')),null);
 assert.equal(christmasPhase(at('2026-12-01T00:00:00-03:00')),'pedidos');
 assert.equal(christmasPhase(at('2026-12-14T20:00:00-03:00')),'pedidos');
 assert.equal(christmasPhase(at('2026-12-18T23:59:00-03:00')),'pedidos');
 assert.equal(christmasPhase(at('2026-12-19T00:00:00-03:00')),'fiestas');
 assert.equal(christmasPhase(at('2026-12-26T23:59:00-03:00')),'fiestas');
 assert.equal(christmasPhase(at('2026-12-27T00:00:00-03:00')),null);
});

test('the ribbon counts the days left to order',()=>{
 assert.equal(orderDeadlineLabel(at('2026-12-14T20:00:00-03:00')),'Quedan 5 días');
 assert.equal(orderDeadlineLabel(at('2026-12-17T10:00:00-03:00')),'Quedan 2 días');
 assert.equal(orderDeadlineLabel(at('2026-12-18T10:00:00-03:00')),'Último día');
 assert.equal(orderDeadlineLabel(at('2026-12-19T10:00:00-03:00')),null);
});

test('the head script marks the page exactly when christmasPhase does',()=>{
 for (const iso of ['2026-11-30T23:59:00-03:00','2026-12-14T20:00:00-03:00','2026-12-18T23:59:00-03:00','2026-12-19T00:00:00-03:00','2026-12-26T23:59:00-03:00','2026-12-27T00:00:00-03:00']) {
  const dataset={};
  new Function('document','Date',christmasSeasonScript())({documentElement:{dataset}},{now:()=>at(iso).getTime()});
  const phase=christmasPhase(at(iso));
  assert.equal(dataset.season,phase?'navidad':undefined,iso);
  assert.equal(dataset.xmasPhase,phase??undefined,iso);
 }
});

test('the layout runs the script before paint and loads the theme styles',()=>{
 const layout=source('app/layout.tsx');
 assert.match(layout,/<html[^>]*suppressHydrationWarning/);
 assert.match(layout,/<head>\s*<script dangerouslySetInnerHTML=\{\{ __html: christmasSeasonScript\(\) \}\} \/>\s*<script dangerouslySetInnerHTML=\{\{ __html: newYearSeasonScript\(\) \}\} \/>\s*<\/head>/);
 assert.match(layout,/import "\.\/navidad\.css";/);
});

test('every decoration stays hidden unless the page is marked, and moves only without reduced motion',()=>{
 const css=source('app/navidad.css');
 assert.match(css,/\.xmas-only \{ display: none; \}/);
 assert.match(css,/html\[data-season="navidad"\] \.xmas-only \{ display: revert; \}/);
 assert.match(css,/html\[data-xmas-phase="fiestas"\] \.xmas-pedidos, html\[data-xmas-phase="pedidos"\] \.xmas-fiestas \{ display: none; \}/);
 const [, still]=css.split('@media (prefers-reduced-motion: no-preference)');
 assert.ok(still, 'motion is grouped under prefers-reduced-motion');
 assert.doesNotMatch(css.split('@media (prefers-reduced-motion: no-preference)')[0],/animation:/);
});

test('header ribbon and garland, footer band and WhatsApp hat are on every storefront page',()=>{
 const header=source('components/site-header.tsx');
 assert.match(header,/className="xmas-only xmas-ribbon"/);
 assert.match(header,/Comprá hasta el <b>jueves 18\/12<\/b> y te llega antes de Navidad/);
 assert.match(header,/<SeasonCountdown label=\{orderDeadlineLabel\} className="xmas-count" \/>/);
 assert.match(header,/className="xmas-only xmas-garland" aria-hidden="true"/);
 assert.match(source('components/site-footer.tsx'),/className="xmas-only xmas-footer"/);
 assert.match(source('components/whatsapp-floating-button.tsx'),/className="xmas-only xmas-hat"/);
 // Every season (Christmas, New Year) hides the header foliage and the loose branches.
 assert.match(source('components/site-header.module.css'),/:global\(html\[data-season\]\) \.headerBar::before \{ display: none; \}/);
 assert.match(source('app/home-sections.module.css'),/:global\(html\[data-season\]\) \.leaves::before, :global\(html\[data-season\]\) \.leaves::after \{ display: none; \}/);
});

test('the garland tiles exist in a moving and a still version',()=>{
 for (const name of ['guirnalda','guirnalda-esferas']) {
  assert.match(source(`public/navidad/${name}.svg`),/@keyframes/);
  assert.doesNotMatch(source(`public/navidad/${name}-quieta.svg`),/@keyframes|animation/);
 }
 const css=source('app/navidad.css');
 assert.match(css,/url\("\/navidad\/guirnalda-quieta\.svg"\)/);
 assert.match(css,/url\("\/navidad\/guirnalda\.svg"\)/);
 assert.ok(!existsSync(resolve(root,'public/navidad/rama-pino.svg')));
});

test('in season the home brings the gifts up, under the benefits, with the Christmas title',()=>{
 const page=source('app/page.tsx');
 assert.match(page,/await connection\(\);\s*const christmas = christmasPhase\(new Date\(\)\);/);
 assert.match(page,/const season = christmas \? "navidad" : newYear \? "anio-nuevo" : null;/);
 assert.match(page,/\{season \? giftsSection : null\}\s*\n\s*<div data-storefront-theme="boutique"/);
 assert.match(page,/\{season \? null : giftsSection\}/);
 assert.match(page,/christmas \? "Regalos para esta Navidad" : newYear/);
 assert.match(page,/Pedí hasta el jueves 18\/12 y llegan antes de Navidad\./);
 assert.match(page,/className="xmas-only xmas-tag"/);
});
