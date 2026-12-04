import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Owner request 03/12: one Design System to follow always. docs/DESIGN_SYSTEM.md catalogs the tokens of
// app/storefront-theme.css; both must name the same tokens, so the document cannot drift from the code.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');
const tokens=text=>new Set(text.match(/--boutique-[a-z0-9-]+/g));
const defined=text=>new Set([...text.matchAll(/(--boutique-[a-z0-9-]+):/g)].map(match=>match[1]));

test('the Design System lists exactly the tokens the theme defines',()=>{
 const theme=defined(source('app/storefront-theme.css'));
 const doc=tokens(source('docs/DESIGN_SYSTEM.md'));
 assert.deepEqual([...theme].filter(token=>!doc.has(token)),[],'tokens del tema sin documentar');
 assert.deepEqual([...doc].filter(token=>!theme.has(token)),[],'tokens documentados que el tema no define');
});

test('the Design System is wired to the project rules and replaces the old blue palette',()=>{
 const doc=source('docs/DESIGN_SYSTEM.md');
 assert.doesNotMatch(doc,/#0072CE/i);
 assert.match(doc,/SFSTORE-ESTANDARES-DISENO-DESARROLLO\.md/);
 assert.match(source('AGENTS.md'),/\[Design System\]\(docs\/DESIGN_SYSTEM\.md\)/);
 for (const file of ['docs/brand-pendientes.md','docs/home-banners-pendientes.md']) assert.doesNotMatch(source(file),/azul\/rojo|identidad azul/);
});

// The combo offer lives on the receipt, outside the themed container, so each token keeps its value as fallback.
test('the combo offer takes its colors from tokens, never bare literals',()=>{
 const css=source('app/checkout/checkout.module.css');
 const offer=css.split('\n').filter(line=>/^\.offer|^@media \(prefers-reduced-motion: reduce\) \{ \.offerButton/.test(line)).join('\n');
 const bare=offer.replace(/var\(--boutique-[a-z0-9-]+, [^)]+\)/g,'');
 assert.doesNotMatch(bare,/#[0-9a-f]{3,8}\b|rgb\(/i);
});
