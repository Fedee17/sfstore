import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {countDraftMatches} from '../lib/catalog/mobile-filter-state.ts';
import {validateWithdrawalRequest} from '../lib/legal/consumer.ts';

// Mobile review 31/12/2026: Ayuda, Arrepentimiento, header, footer and Mates filters.
const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const groups=[{label:'Tipo',param:'tipo',options:[]},{label:'Color',param:'color',options:[]}];
const products=[{categoria:['mates'],tipo:['imperial'],color:['negro','rojo']},{categoria:['mates'],tipo:['camionero'],color:['negro']},{categoria:['termos']}];

test('the filter sheet counts the products of a combination before applying it',()=>{
 assert.equal(countDraftMatches(products,groups,{}),3);
 assert.equal(countDraftMatches(products,groups,{},'mates'),2);
 assert.equal(countDraftMatches(products,groups,{color:'negro',tipo:''},'mates'),2);
 assert.equal(countDraftMatches(products,groups,{tipo:'camionero',color:'rojo'},'mates'),0);
 const sheet=source('components/catalog/mobile-catalog-filters.tsx');
 assert.match(sheet,/disabled=\{matches === 0\}/);
 assert.match(sheet,/categoryChips && !groups\.length \? <span \/>/);
 assert.match(source('app/perfumes/page.tsx'),/\.map\(perfumeFilterValues\)/);
});

test('the withdrawal form says which field is wrong and clears it on correction',()=>{
 const base={name:'Ana',order:'',product:'',comment:''};
 for(const [field,value] of [['name','A'],['order','x'.repeat(41)],['product','x'.repeat(201)],['comment','x'.repeat(501)]])
  assert.equal(validateWithdrawalRequest({...base,[field]:value}).field,field);
 const form=source('components/withdrawal-form.tsx');
 assert.match(form,/if \(error\?\.field === key\) setError\(null\);/);
 for(const field of ['name','order','product','comment'])assert.match(form,new RegExp('name="'+field+'"[^\\n]*problem\\("'+field+'"\\)'));
 assert.match(source('components/whatsapp-floating-button.tsx'),/purchaseFlow \|\| pathname === "\/arrepentimiento"/);
});

test('the whole question row opens it, the footer links the catalog and a missing product keeps the season look',()=>{
 assert.match(source('components/help-questions.tsx'),/<details key=\{id\} id=\{id\} className=\{`\$\{catalogStyles\.panel\} scroll-mt-4 rounded-2xl`\}/);
 const footer=source('components/site-footer.tsx');
 for(const path of ['/perfumes','/mates','/accesorios'])assert.ok(footer.includes('href="'+path+'"'));
 assert.match(source('app/layout.tsx'),/<SeasonMark \/>/);
});
