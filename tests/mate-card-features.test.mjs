import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {mateCardFeatures, CARD_FEATURE_ATTRIBUTE} from '../lib/catalog/mate-card-features.ts';

// Owner decision 10/12/2026: the cards of the Mates section (mates, termos, vasos térmicos, bombillas, accesorios)
// are the perfume card, with characteristic chips where the perfume card has its note chips.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');
const attr=(name,value)=>({name,value});

test('loaded characteristics win, in their order, without repeats',()=>{
 const product={category:'termos',attributes:[attr('Marca','STANLEY'),attr(CARD_FEATURE_ATTRIBUTE,'1 L'),attr('Caracteristica','Acero inoxidable'),attr(CARD_FEATURE_ATTRIBUTE,'1 l'),attr('mate_type','imperial')]};
 assert.deepEqual(mateCardFeatures(product),['1 L','Acero inoxidable']);
});

test('mates without loaded characteristics show their type, materials and color, once each',()=>{
 const product={category:'mates',attributes:[attr('mate_type','algarrobo'),attr('material','algarrobo'),attr('color','natural'),attr('use_case','uso-diario')]};
 assert.deepEqual(mateCardFeatures(product),['Algarrobo','Natural']);
 assert.deepEqual(mateCardFeatures({category:'mates',attributes:[attr('mate_type','camionero'),attr('material','calabaza'),attr('material','cuero')]}),['Camionero','Calabaza','Cuero']);
});

test('accessories show their subcategory; other sections and empty products show nothing',()=>{
 assert.deepEqual(mateCardFeatures({category:'accesorios-materos',attributes:[attr('matero_accessory_type','porta-mate')]}),['Porta mate']);
 assert.deepEqual(mateCardFeatures({category:'perfumes',attributes:[attr(CARD_FEATURE_ATTRIBUTE,'Dulce')]}),[]);
 assert.deepEqual(mateCardFeatures({category:'vasos-termicos',categorySlug:'vasos-termicos'}),[]);
});

test('every Mates-section card is the perfume card, with characteristic chips instead of the description',()=>{
 const grid=source('components/product-grid.tsx');
 assert.match(grid,/const boutiqueCard = !homeLayout && \(product\.category === "perfumes" \|\| isMateroSubcategory\(product\.categorySlug \?\? product\.category\)\);/);
 assert.match(grid,/data-boutique-card=\{boutiqueCard \|\| undefined\}/);
 assert.match(grid,/<MateFeatureChips features=\{features\} \/>/);
 assert.doesNotMatch(grid,/perfumeCard|data-perfume-card/);
 assert.doesNotMatch(source('components/product-card.module.css'),/data-perfume-card/);
 const chips=source('components/mate-feature-chips.tsx');
 assert.match(chips,/aria-label="Características"/);
});

test('characteristics are public catalog data, outside the admin-managed attributes',()=>{
 const migration=source('supabase/migrations/202612110001_card_feature_attribute.sql');
 const listsOf=text=>[...text.matchAll(/any\(array\[([\s\S]*?)\]::text\[\]\)/g)].map(m=>[...m[1].matchAll(/'([^']+)'/g)].map(x=>x[1]));
 const previous=listsOf(source('supabase/migrations/202612010001_matero_accessory_subcategory.sql'));
 const lists=listsOf(migration);
 // Policy and view: the previous public list plus this name, nothing else.
 assert.equal(lists.length,2);
 for(const [index,list] of lists.entries())assert.deepEqual(list,[...previous[index],'caracteristica']);
 assert.match(migration,/security_barrier=true,security_invoker=true/);
 assert.doesNotMatch(source('supabase/migrations/202610060001_atomic_product_save.sql'),/caracteristica/);
 assert.doesNotMatch(migration,/\b(?:insert into|update public|delete from|grant )\b/i);
});

// Owner, 31/12/2026: the engraved camioneros are plain wood, not gourd covered in leather.
test('a wooden mate says «Madera»',()=>{
 assert.deepEqual(mateCardFeatures({category:'mates',attributes:[attr('mate_type','camionero'),attr('material','madera'),attr('color','natural')]}),['Camionero','Madera','Natural']);
});
