import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createRequire} from 'node:module';
import ts from 'typescript';

// Owner decision 01/12: Mates subcategories with no published product are hidden from the header menu and the sidebar.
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

test('only subcategories with products stay in the menu, in the taxonomy order',()=>{
 const {mateCategoriesWithProducts}=load('lib/catalog/mate-filters.ts');
 const products=[{category:'mates',categorySlug:'termos'},{category:'mates',categorySlug:'mates'},{category:'mates',categorySlug:'accesorios-materos'},{category:'mates',categorySlug:'mates'}];
 assert.deepEqual(mateCategoriesWithProducts(products).map(entry=>entry.hrefValue),['mates','termos','accesorios-materos']);
 assert.deepEqual(mateCategoriesWithProducts([]),[]);
});

test('the header menu comes from the shared taxonomy filtered on the server, never a hand-written list',()=>{
 const header=source('components/site-header.tsx');
 assert.doesNotMatch(header,/\/mates\?categoria=latas-yerba/);
 assert.match(header,/useMateMenuCategories\(\)/);
 const layout=source('app/layout.tsx');
 assert.match(layout,/<MateMenuProvider categories=\{await getMateMenuCategories\(\)\}>/);
 const service=source('services/cached-public-catalog.ts');
 assert.match(service,/export const getMateMenuCategories/);
 assert.match(service,/catch \{\s*return MATE_CATALOG_CATEGORIES;/);
});

test('without a provider (or if the catalog cannot be read) the full menu is shown',()=>{
 const {MATE_CATALOG_CATEGORIES}=load('lib/catalog/mate-filters.ts');
 assert.match(source('components/mate-menu-context.tsx'),/createContext<readonly CatalogCategoryOption\[\]>\(MATE_CATALOG_CATEGORIES\)/);
 assert.equal(MATE_CATALOG_CATEGORIES.length,5);
});

test('the Mates sidebar and mobile filters list only subcategories with products',()=>{
 const page=source('app/mates/page.tsx');
 assert.match(page,/const categories = mateCategoriesWithProducts\(products\);/);
 assert.equal((page.match(/categories=\{categories\}/g)??[]).length,2);
 assert.doesNotMatch(page,/categories=\{MATE_CATALOG_CATEGORIES\}/);
});

// Owner decision 10/12/2026: «Vasos térmicos» has its own entry in the Mates menu, after «Termos».
test('vasos térmicos get their own menu entry when they have products',()=>{
 const {mateCategoriesWithProducts}=load('lib/catalog/mate-filters.ts');
 const products=[{category:'mates',categorySlug:'vasos-termicos'},{category:'mates',categorySlug:'termos'}];
 assert.deepEqual(mateCategoriesWithProducts(products).map(entry=>[entry.label,entry.hrefValue]),[['Termos','termos'],['Vasos térmicos','vasos-termicos']]);
});
