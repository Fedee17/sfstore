import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import ts from 'typescript';

// Owner decision 01/12: product names are «Marca + Perfume»; where the brand is already shown on its own, the title
// does not repeat it (catalog card like the product page). The stored name stays complete (search, cart, orders, SEO).
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');
const presentation={};
new Function('exports',ts.transpileModule(source('lib/catalog/product-presentation.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(presentation);

test('the brand prefix leaves the title only when it is a whole leading word',()=>{
 const {nameWithoutBrand}=presentation;
 assert.equal(nameWithoutBrand('Lattafa Asad','Lattafa'),'Asad');
 assert.equal(nameWithoutBrand('Armaf Club de Nuit Intense Man','armaf'),'Club de Nuit Intense Man');
 assert.equal(nameWithoutBrand('Maison Alhambra La Voie','Maison Alhambra'),'La Voie');
 assert.equal(nameWithoutBrand('Stallion 53 Uomo Intense','STALLION 53'),'Uomo Intense');
 // No brand, a brand that is not a prefix, or a name that is only the brand: the name as is.
 assert.equal(nameWithoutBrand('Lattafa Asad',undefined),'Lattafa Asad');
 assert.equal(nameWithoutBrand('Yara Tous','Lattafa'),'Yara Tous');
 assert.equal(nameWithoutBrand('Lattafana Rosa','Lattafa'),'Lattafana Rosa');
 assert.equal(nameWithoutBrand('Lattafa','Lattafa'),'Lattafa');
});

test('the catalog card and the product page share the helper; the card keeps the full name for its accessible label',()=>{
 const card=source('components/product-grid.tsx');
 assert.match(card,/const title = brand \? nameWithoutBrand\(product\.name, brand\) : product\.name;/);
 assert.match(card,/<a href=\{href\} className=\{styles\.nameLink\}>\{title\}<\/a> : title/);
 assert.match(card,/aria-label=\{`Ver producto \$\{product\.name\}`\}/);
 const detail=source('components/product-detail-layout.tsx');
 assert.match(detail,/const displayName = nameWithoutBrand\(product\.name, highlights\?\.brand\);/);
 assert.doesNotMatch(detail,/brandPrefix/);
});
