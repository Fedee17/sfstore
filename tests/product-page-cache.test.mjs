import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createRequire} from 'node:module';
import ts from 'typescript';

// TTFB 01/12: the product page reads its product once per request and, like the cart/suggestion routes, reuses the
// public catalog through the tagged cache that admin writes expire. A database error is an error, never a 404.
const root=resolve(import.meta.dirname,'..'),require=createRequire(import.meta.url);
function load(file,stubs={},cache=new Map()){
 if(cache.has(file))return cache.get(file);const out={};cache.set(file,out);
 new Function('require','exports',ts.transpileModule(readFileSync(resolve(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(name=>{
  if(Object.hasOwn(stubs,name))return stubs[name];
  const candidate=name.startsWith('@/')?name.slice(2):name.startsWith('.')?resolve(root,dirname(file),name):null;
  if(candidate)for(const ext of ['','.ts','.tsx'])if(existsSync(resolve(root,candidate+ext))&&statSync(resolve(root,candidate+ext)).isFile())return load(resolve(root,candidate+ext).slice(root.length+1).replaceAll('\\','/'),stubs,cache);
  return require(name);
 },out);return out;
}
const source=file=>readFileSync(resolve(root,file),'utf8');

function cachedModule(products){
 const caches=[],deduped=[];
 const mod=load('services/cached-public-catalog.ts',{
  'next/cache':{unstable_cache:(fn,keys,options)=>{caches.push({fn,keys,options});return fn;},revalidatePath(){},revalidateTag(){}},
  'react':{cache:fn=>{deduped.push(fn);return fn;}},
  '@/services/products':products,
  '@/lib/catalog/related-products':{selectRelatedProducts:(product,catalog)=>catalog.filter(item=>item.id!==product.id)},
 });
 return {mod,caches,deduped};
}

test('product and catalog reads share the public catalog tag and the 60 s fallback of the API routes',()=>{
 const getProductBySlug=async()=>null,getCatalogPublicationsOrThrow=async()=>[];
 const {caches,deduped}=cachedModule({getProductBySlug,getCatalogPublicationsOrThrow});
 assert.equal(caches.length,2);
 for(const {options} of caches)assert.deepEqual(options,{tags:['public-catalog'],revalidate:60});
 assert.deepEqual(caches.map(({fn})=>fn),[getCatalogPublicationsOrThrow,getProductBySlug]);
 assert.equal(new Set(caches.map(({keys})=>keys.join())).size,2,'distinct cache keys');
 assert.equal(deduped.length,5,'product, related, Mates menu, catalog and section reads are deduplicated per request');
});

test('the Mates menu lists the subcategories with products from the cached catalog; a failed read keeps the full menu',async()=>{
 const catalog=[{category:'mates',categorySlug:'termos'},{category:'mates',categorySlug:'mates'},{category:'perfumes',categorySlug:'yerbas'}];
 const ok=cachedModule({getProductBySlug:async()=>null,getCatalogPublicationsOrThrow:async()=>catalog}).mod;
 assert.deepEqual((await ok.getMateMenuCategories()).map(entry=>entry.hrefValue),['mates','termos']);
 const failing=cachedModule({getProductBySlug:async()=>null,getCatalogPublicationsOrThrow:async()=>{throw new Error('PUBLIC_CATALOG_READ_FAILED');}}).mod;
 assert.equal((await failing.getMateMenuCategories()).length,5);
});

test('related products come from the cached catalog; a failed catalog read only hides the section',async()=>{
 const catalog=[{id:'a'},{id:'b'},{id:'c'}];
 const ok=cachedModule({getProductBySlug:async()=>null,getCatalogPublicationsOrThrow:async()=>catalog}).mod;
 assert.deepEqual(await ok.getRelatedProducts({id:'a'}),[{id:'b'},{id:'c'}]);
 const failing=cachedModule({getProductBySlug:async()=>null,getCatalogPublicationsOrThrow:async()=>{throw new Error('PUBLIC_CATALOG_READ_FAILED');}}).mod;
 assert.deepEqual(await failing.getRelatedProducts({id:'a'}),[]);
});

test('a product read error propagates instead of becoming «not found»',async()=>{
 const {mod}=cachedModule({getProductBySlug:async()=>{throw new Error('PUBLIC_CATALOG_READ_FAILED');},getCatalogPublicationsOrThrow:async()=>[]});
 await assert.rejects(mod.getPublicProductBySlug('perfume'),/PUBLIC_CATALOG_READ_FAILED/);
});

// Real public read layer with an in-memory view that can fail.
const db={rows:[],error:null};
const query=table=>{const filters=[];const builder={select:()=>builder,order:()=>builder,limit:()=>builder,or:()=>builder,
 gt:(c,v)=>{filters.push(r=>r[c]>v);return builder;},eq:(c,v)=>{filters.push(r=>r[c]===v);return builder;},in:(c,v)=>{filters.push(r=>v.includes(r[c]));return builder;},
 then:(ok,bad)=>{const rows=table==='public_catalog_skus'?db.rows:table==='public_catalog_cash_prices'?db.rows.map(r=>({id:r.id,cash_price:75})):[];
  return Promise.resolve(db.error?{data:null,error:db.error}:{data:rows.filter(r=>filters.every(f=>f(r))),error:null}).then(ok,bad);}};
 return builder;};
const service=load('services/products.ts',{'@/lib/supabase/client':{getSupabaseClient:()=>({from:query})},'@/data/products':{products:[]}});
const category={id:'c',name:'Perfumes',slug:'perfumes',is_active:true};
const row={id:'00000000-0000-4000-8000-000000000001',name:'Perfume real',slug:'perfume-real',short_description:'S',description:null,price:100,stock:1,featured:false,status:'active',historical_identity:false,category_id:'c',categories:category,category_slug:'perfumes',product_images:[],product_attributes:[]};

test('getProductBySlug: found, not found (null → 404) and database error (throws → 5xx) in production',async()=>{
 const old=process.env.NODE_ENV;
 try{
  process.env.NODE_ENV='production';
  db.rows=[row];db.error=null;
  assert.equal((await service.getProductBySlug('perfume-real')).slug,'perfume-real');
  assert.equal(await service.getProductBySlug('no-existe'),null);
  db.error={message:'synthetic outage'};
  await assert.rejects(service.getProductBySlug('perfume-real'),/PUBLIC_CATALOG_READ_FAILED/);
 }finally{db.error=null;if(old===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=old;}
});

test('the product page reads through the deduplicated cached layer only',()=>{
 const page=source('app/producto/[slug]/page.tsx');
 assert.match(page,/from "@\/services\/cached-public-catalog"/);
 assert.doesNotMatch(page,/@\/services\/products"/);
 assert.equal(page.match(/getPublicProductBySlug\(slug\)/g)?.length,2,'generateMetadata and the page share one per-request read');
 assert.doesNotMatch(source('services/products.ts'),/export async function getRelatedProducts/,'the uncached related read is gone');
});

// Mobile review 07/12: /perfumes and /mates took 6-12 s because they read the database on every visit.
test('home, sections and search read the cached catalog; a failed cache read keeps the uncached read and its fallback',async()=>{
 const catalog=[{id:'p',category:'perfumes'},{id:'m',category:'mates'}];
 const uncached={getProductBySlug:async()=>null,getCatalogPublications:async()=>['uncached'],getProductsByCategorySlug:async c=>['uncached '+c]};
 const ok=cachedModule({...uncached,getCatalogPublicationsOrThrow:async()=>catalog}).mod;
 assert.deepEqual(await ok.getPublicCatalog(),catalog);
 assert.deepEqual(await ok.getPublicProductsByCategory('mates'),[{id:'m',category:'mates'}]);
 const failing=cachedModule({...uncached,getCatalogPublicationsOrThrow:async()=>{throw new Error('PUBLIC_CATALOG_READ_FAILED');}}).mod;
 assert.deepEqual(await failing.getPublicCatalog(),['uncached']);
 assert.deepEqual(await failing.getPublicProductsByCategory('perfumes'),['uncached perfumes']);
});

test('public catalog pages read through the cached layer only',()=>{
 for(const file of ['app/page.tsx','app/perfumes/page.tsx','app/mates/page.tsx','app/accesorios/page.tsx','app/buscar/page.tsx']){
  const page=source(file);
  assert.match(page,/from "@\/services\/cached-public-catalog"/,file);
  assert.doesNotMatch(page,/@\/services\/products"/,file);
 }
});
