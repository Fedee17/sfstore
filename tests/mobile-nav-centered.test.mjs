import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Owner request 01/12: on phones the section links (Perfumes, Mates, Accesorios, Ayuda) sit centered under the search.
// «safe» centering: if they ever overflow, the row starts at the left edge and still scrolls instead of clipping.
test('the phone section links are centered with safe centering',()=>{
 const header=readFileSync(resolve(import.meta.dirname,'../components/site-header.tsx'),'utf8');
 assert.match(header,/className=\{`\$\{styles\.mobileNav\} flex min-h-11 items-center \[justify-content:safe_center\] gap-2 overflow-x-auto/);
});
