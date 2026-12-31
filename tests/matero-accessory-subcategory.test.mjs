import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import ts from 'typescript';
import {selectRelatedProducts} from '../lib/catalog/related-products.ts';

// Owner decision 01/12: one «Accesorios materos» menu entry; inside it a «Subcategoría» filter fed by a product attribute.
const root=resolve(import.meta.dirname,'..'),require=createRequire(import.meta.url);
function load(file,cache=new Map()){
 if(cache.has(file))return cache.get(file);const out={};cache.set(file,out);
 new Function('require','exports',ts.transpileModule(readFileSync(resolve(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>{
  const candidate=name.startsWith('@/')?name.slice(2):name.startsWith('.')?resolve(root,dirname(file),name):null;
  if(candidate)for(const ext of ['','.ts','.tsx'])if(existsSync(resolve(root,candidate+ext))&&statSync(resolve(root,candidate+ext)).isFile())return load(resolve(root,candidate+ext).slice(root.length+1).replaceAll('\\','/'),cache);
  return require(name);
 },out);return out;
}
const source=file=>readFileSync(resolve(root,file),'utf8');
const config=load('lib/catalog/attribute-config.ts');
const KEY='matero_accessory_type';
const APPROVED=[['bombillones','Bombillones'],['materas','Materas'],['yerbas','Yerbas'],['latas-de-yerba','Latas de yerba'],['dispenser-de-yerba','Dispenser de yerba'],['despolvilladores','Despolvilladores'],['porta-mate','Porta mate'],['combos-materos','Combos materos']];

test('the admin form shows one «Subcategoría» select only for Accesorios Materos, with the approved options in order',()=>{
 assert.equal(config.CATALOG_ATTRIBUTE_KEYS.materoAccessoryType,KEY);
 const fields=config.getAttributeFieldsForCategory('accesorios-materos');
 assert.equal(fields.length,1);
 const [field]=fields;
 assert.equal(field.key,KEY);assert.equal(field.label,'Subcategoría');assert.equal(field.input,'select');assert.equal(field.multiple,false);
 assert.deepEqual(field.options.map(option=>[option.value,option.label]),APPROVED);
 for(const slug of ['mates','perfumes','termos','bombillas','accesorios','regalos'])assert.ok(!config.getAttributeFieldsForCategory(slug).some(item=>item.key===KEY),slug);
 assert.ok(config.MANAGED_CATALOG_ATTRIBUTE_KEYS.includes(KEY));
 assert.equal(config.getCatalogAttributeOptionLabel(KEY,'porta-mate'),'Porta mate');
 const form=source('components/admin/products/product-form.tsx');
 assert.match(form,/Características del accesorio/);
});

const sku=(slug,categorySlug,type,extra={})=>({id:'id-'+slug,slug,name:slug,category:'mates',categorySlug,price:100,stock:1,featured:false,primaryImageUrl:'/'+slug+'.webp',attributes:type?[{name:KEY,value:type}]:[],...extra});

test('the «Subcategoría» filter lists only subcategories present among the Accesorios materos, in the approved order',()=>{
 const filters=load('lib/catalog/mate-filters.ts');
 const lata={...sku('lata-matera','accesorios-materos',undefined),id:'family-lata',kind:'family',variants:[sku('lata-a','accesorios-materos','latas-de-yerba'),sku('lata-b','accesorios-materos',undefined)]};
 const products=[sku('porta','accesorios-materos','porta-mate'),lata,sku('matera','accesorios-materos','materas'),sku('sin-sub','accesorios-materos',undefined),
  // A value stored on a product outside the category never adds an option.
  sku('mate','mates','yerbas')];
 const groups=filters.mateFiltersByCategory(products);
 assert.deepEqual(groups['accesorios-materos'],[{label:'Subcategoría',param:'subcategoria',options:[{value:'materas',label:'Materas'},{value:'latas-de-yerba',label:'Latas de yerba'},{value:'porta-mate',label:'Porta mate'}]}]);
 // The only mate has no filter data: no filters for Mates.
 assert.equal(groups.mates,undefined);
 // No product with a subcategory: no empty filter group.
 assert.equal(filters.mateFiltersByCategory([sku('sin-sub','accesorios-materos',undefined)])['accesorios-materos'],undefined);
 // A family matches through any of its variants.
 const perfumeFilters=load('lib/catalog/perfume-filters.ts');
 assert.equal(perfumeFilters.publicationHasCatalogAttribute(lata,KEY,'latas-de-yerba'),true);
 assert.equal(perfumeFilters.publicationHasCatalogAttribute(lata,KEY,'materas'),false);
});

test('the /mates page filters Accesorios materos by ?subcategoria and builds the filters from the loaded catalog',()=>{
 const page=source('app/mates/page.tsx');
 assert.match(page,/CATALOG_ATTRIBUTE_KEYS\.materoAccessoryType, params\.subcategoria/);
 assert.match(page,/const filtersByCategory = mateFiltersByCategory\(products\);/);
 assert.equal((page.match(/filtersByCategory=\{filtersByCategory\}/g)??[]).length,2);
 assert.match(page,/publicationHasCatalogAttribute\(product, key, value\)/);
});

// Mobile review 31/12, point 11: «Suela» and «Marrón» returned no products.
test('the Mates filters offer only options with products, and no empty group',()=>{
 const {mateFiltersByCategory}=load('lib/catalog/mate-filters.ts'),{CATALOG_ATTRIBUTE_KEYS:K}=config;
 const mate=(slug,attributes,extra={})=>({...sku(slug,'mates',undefined),attributes,...extra});
 const groups=mateFiltersByCategory([
  mate('a',[{name:K.color,value:'negro'},{name:K.mateType,value:'imperial'}]),
  mate('b',[],{kind:'family',variants:[mate('b1',[{name:K.color,value:'natural'}])]}),
  // A color loaded on another category does not count.
  {...sku('termo','termos',undefined),attributes:[{name:K.color,value:'marron'}]},
 ]);
 assert.deepEqual(groups.mates.map(group=>[group.param,group.options.map(option=>option.value)]),[['tipo',['imperial']],['color',['negro','natural']]]);
});

test('cross-sell reads the kind of an accessory from its subcategory; without one it is a generic matero accessory',()=>{
 const current=sku('mate','mates',undefined);
 const catalog=[current,sku('matera','accesorios-materos','materas'),sku('bombillon','accesorios-materos','bombillones'),sku('bombilla','bombillas',undefined),
  sku('termo','termos',undefined),sku('lata','accesorios-materos','latas-de-yerba'),sku('porta','accesorios-materos','porta-mate'),sku('generico','accesorios-materos',undefined)];
 // One per kind in MATERO_KIND_ORDER: bombillas (bombilla before bombillón), termos, materas, yerba.
 assert.deepEqual(selectRelatedProducts(current,catalog).map(item=>item.slug),['bombilla','termo','matera','lata']);
 assert.deepEqual(selectRelatedProducts(current,catalog,8).map(item=>item.slug),['bombilla','termo','matera','lata','porta','bombillon','generico']);
});

const MIGRATION='supabase/migrations/202612010001_matero_accessory_subcategory.sql';
test('a pending migration exposes the new attribute publicly and lets the atomic save accept it, with the same values as the form',()=>{
 assert.ok(existsSync(resolve(root,MIGRATION)),MIGRATION);
 const sql=source(MIGRATION);
 const lists=[...sql.matchAll(/any\(array\[([\s\S]*?)\]::text\[\]\)/g)].map(m=>[...m[1].matchAll(/'([^']+)'/g)].map(x=>x[1]));
 const previous=[...source('supabase/migrations/202610300001_public_attribute_boundary.sql').matchAll(/any\(array\[([\s\S]*?)\]::text\[\]\)/g)].map(m=>[...m[1].matchAll(/'([^']+)'/g)].map(x=>x[1]))[0];
 assert.equal(lists.length,2);assert.deepEqual(lists[0],lists[1]);assert.deepEqual(lists[0],[...previous,KEY]);
 const allowed=JSON.parse(/when 'accesorios-materos' then '(\{[^']+\})'::jsonb/.exec(sql)[1]);
 assert.deepEqual(allowed,{[KEY]:APPROVED.map(([value])=>value)});
 assert.match(sql,/'mate_type', 'material', 'color', 'use_case', 'matero_accessory_type'\]/);
 assert.match(sql,/as restrictive for select to anon,authenticated|alter policy catalog_public_attribute_names on public\.product_attributes/);
 assert.match(sql,/security_barrier=true,security_invoker=true/);
 assert.doesNotMatch(sql,/\b(?:insert into|update public|delete from|grant |drop policy|disable row level)\b/i);
 const entry=JSON.parse(source('staging/migration-manifest.json')).applicationOrder.find(e=>e.source===MIGRATION);
 assert.ok(entry,'staging manifest entry');
 assert.equal(entry.sourceSha256,createHash('sha256').update(sql.replace(/\r\n/g,'\n')).digest('hex'));
});

test('Accesorios materos has its own lead; the rest of /mates keeps the general one',()=>{
 const page=source('app/mates/page.tsx');
 assert.match(page,/selectedCategory === MATERO_ACCESSORIES_CATEGORY\s*\?\s*"Bombillones, latas, porta mates y todo lo que acompaña tu mate, para usar o para regalar\."\s*:\s*"Mates, termos, bombillas, yerbas y accesorios para todos los días o para regalar\."/);
});

test('Accesorios materos shows the subcategories as chips instead of the sidebar and the mobile filter sheet',()=>{
 const page=source('app/mates/page.tsx');
 assert.match(page,/const subcategoryGroup = selectedCategory === MATERO_ACCESSORIES_CATEGORY \? filtersByCategory\[MATERO_ACCESSORIES_CATEGORY\]\?\.\[0\] : undefined;/);
 assert.match(page,/const showSidebar = !subcategoryGroup && /);
 assert.match(page,/subcategoryGroup \? <CatalogFilterChips /);
 assert.match(page,/label: "Todos", href: subcategoryHref\(""\), active: !params\.subcategoria/);
 // Mobile review 31/12: on phones the other categories are chips, so the back link stays only here and on desktop.
 assert.match(page,/const categoryChips = subcategoryGroup \? null : <CatalogFilterChips label="Categorías"/);
 assert.match(page,/<div className=\{subcategoryGroup \? "" : "hidden lg:block"\}><CatalogBackLink href="\/mates" label="Todo matero" \/><\/div>/);
 assert.match(source('app/perfumes/page.tsx'),/<CatalogBackLink href="\/perfumes" label="Todos los perfumes" mobileOnly \/>/);
});

// Owner decision 01/12: /perfumes without a category does not repeat «Todos los perfumes» under the page title.
test('the perfumes catalog only shows a subtitle for a chosen category',()=>{
 const page=source('app/perfumes/page.tsx');
 assert.doesNotMatch(page,/"Todos los perfumes"\}/);
 assert.match(page,/const showSubtitle = !isArabicCatalog && Boolean\(selectedCategoryItem\);/);
 assert.match(page,/\{showSubtitle && selectedCategoryItem \? <div className=\{`\$\{catalogStyles\.divider\} min-w-0 pb-2`\}>/);
 assert.match(page,/titleAs=\{showSubtitle \? "h3" : "h2"\}/);
});
