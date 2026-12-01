import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Owner decision 01/12: the section has one name, «Mates, termos y accesorios», everywhere but the short menu label «Mates».
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');

test('the shared label is the single section name',()=>{
 assert.match(source('lib/catalog/public-product-visibility.ts'),/mates: "Mates, termos y accesorios"/);
});

test('the Mates page title and heading read the shared label',()=>{
 const page=source('app/mates/page.tsx');
 assert.match(page,/title: publicCategoryLabels\.mates,/);
 assert.match(page,/\{selectedCategoryItem\?\.label \?\? publicCategoryLabels\.mates\}/);
 assert.doesNotMatch(page,/"Mates y accesorios"|"Mates, termos y accesorios"/);
});
