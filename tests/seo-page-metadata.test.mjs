import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createRequire} from 'node:module';
import ts from 'typescript';

// SEO 01/12: canonical per public page, an Open Graph card with its own og:url that keeps site name, locale and type,
// /buscar out of the index, and a Product + Offer JSON-LD with the amount the store advertises.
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
const {pageMetadata,openGraphBase}=load('lib/seo/metadata.ts');
const {shareImage}=load('lib/seo/share-image.ts');

test('a public page gets its canonical and a full Open Graph card with its own URL',()=>{
 const meta=pageMetadata({path:'/ayuda',title:'Preguntas frecuentes',description:'Respuestas.'});
 assert.deepEqual(meta.alternates,{canonical:'/ayuda'});
 assert.equal(meta.robots,undefined);
 assert.deepEqual(meta.openGraph,{siteName:'SFSTORE Importados',locale:'es_AR',type:'website',title:'Preguntas frecuentes',description:'Respuestas.',url:'/ayuda',images:[shareImage]});
 assert.deepEqual(meta.twitter,{card:'summary',title:'Preguntas frecuentes',description:'Respuestas.',images:[shareImage.url]});
 assert.deepEqual(openGraphBase,{siteName:'SFSTORE Importados',locale:'es_AR',type:'website'});
});

test('own images, an absolute title and a separate social title are kept',()=>{
 const image={url:'https://images.test/p.webp',alt:'Foto'};
 const meta=pageMetadata({path:'/',title:{absolute:'Marca · Inicio'},socialTitle:'Inicio',description:'D',images:[image]});
 assert.deepEqual(meta.title,{absolute:'Marca · Inicio'});
 assert.equal(meta.openGraph.title,'Inicio');assert.deepEqual(meta.openGraph.images,[image]);
 assert.deepEqual(meta.twitter.images,['https://images.test/p.webp']);
});

test('a page kept out of the index has noindex, follow and no canonical',()=>{
 const meta=pageMetadata({path:'/buscar',title:'Buscar productos',description:'D',indexable:false});
 assert.deepEqual(meta.robots,{index:false,follow:true});
 assert.equal(meta.alternates,undefined);
 assert.equal(meta.openGraph.url,'/buscar');
});

test('every public page builds its metadata with the shared helper, its own path and a description',()=>{
 for(const [file,path] of [['app/page.tsx','/'],['app/perfumes/page.tsx','/perfumes'],['app/mates/page.tsx','/mates'],['app/accesorios/page.tsx','/accesorios'],['app/ayuda/page.tsx','/ayuda'],['app/arrepentimiento/page.tsx','/arrepentimiento'],['app/buscar/page.tsx','/buscar']]){
  const code=source(file);
  assert.match(code,new RegExp(`export const metadata(: Metadata)? = pageMetadata\\(\\{\\s*path: "${path.replace('/','\\/')}"`),file);
  assert.match(code,/description: ["`]/,file);
 }
 assert.match(source('app/buscar/page.tsx'),/indexable: false/);
 assert.match(source('app/arrepentimiento/page.tsx'),/\$\{WITHDRAWAL_DAYS\} días/,'the withdrawal term comes from the same constant as the page');
});

test('the root layout no longer claims every inheriting page is the home page',()=>{
 const layout=source('app/layout.tsx');
 assert.doesNotMatch(layout,/url: "\/"/);
 assert.doesNotMatch(layout,/alternates/,'a layout canonical would be inherited by every child page');
 assert.match(layout,/openGraph: \{\s*\.\.\.openGraphBase/);
 assert.match(layout,/metadataBase: new URL\(getSiteUrl\(\)\)/);
});

test('the product page metadata uses the helper with the product path',()=>{
 const page=source('app/producto/[slug]/page.tsx');
 assert.match(page,/pageMetadata\(\{\s*path: `\/producto\/\$\{product\.slug\}`/);
});

const prices=load('lib/web-transfer-pricing.ts');
const {buildProductJsonLd}=load('lib/seo/product-json-ld.ts');
const siteUrl='https://tienda.test';
const base={id:'p1',kind:'simple',name:'Perfume </script><b>',slug:'perfume-prueba',category:'perfumes',price:20000.01,transferPrice:15000.01,stock:2,featured:false,shortDescription:'S',imagePlaceholder:'P',sku:'SKU-1',
 primaryImageUrl:'https://img.test/1.webp',images:[{url:'https://img.test/1.webp',alt:null,sort_order:0,is_primary:true},{url:'https://img.test/2.webp',alt:null,sort_order:1,is_primary:false}],attributes:[{name:'Marca',value:' Lattafa ',sort_order:0}]};

test('a simple product publishes Product + Offer with the advertised cash amount in ARS',()=>{
 const data=buildProductJsonLd(base,{siteUrl,description:'Descripción'});
 assert.equal(data['@context'],'https://schema.org');assert.equal(data['@type'],'Product');
 assert.equal(data.name,base.name);assert.equal(data.description,'Descripción');assert.equal(data.sku,'SKU-1');
 assert.deepEqual(data.image,['https://img.test/1.webp','https://img.test/2.webp']);
 assert.deepEqual(data.brand,{'@type':'Brand',name:'Lattafa'});
 assert.equal(data.url,'https://tienda.test/producto/perfume-prueba');
 // The page shows the cash price rounded up to whole pesos (formatWebPrice): the JSON-LD advertises the same amount.
 assert.equal(prices.displayedWebPrice(15000.01),15001);
 assert.equal(prices.formatWebPrice(15000.01).replace(/\D/g,''),'15001');
 assert.deepEqual(data.offers,{'@type':'Offer',url:'https://tienda.test/producto/perfume-prueba',priceCurrency:'ARS',price:15001,availability:'https://schema.org/InStock'});
});

test('availability follows stock and a product without valid prices publishes no JSON-LD',()=>{
 assert.equal(buildProductJsonLd({...base,stock:0},{siteUrl,description:'D'}).offers.availability,'https://schema.org/OutOfStock');
 for(const broken of [{transferPrice:null},{price:0},{transferPrice:30000}])assert.equal(buildProductJsonLd({...base,...broken},{siteUrl,description:'D'}),null);
 const bare=buildProductJsonLd({...base,images:[],primaryImageUrl:null,attributes:[],sku:null},{siteUrl,description:'D'});
 assert.equal(bare.image,undefined);assert.equal(bare.brand,undefined);assert.equal(bare.sku,undefined);
});

test('a family publishes an AggregateOffer over its priced variants',()=>{
 const variant=(id,cash,stock)=>({...base,id,kind:'variant',price:20000,transferPrice:cash,stock});
 const family={...base,kind:'family',sku:null,stock:0,variants:[variant('a',15000,0),variant('b',12000.5,3),variant('c',null,5)]};
 assert.deepEqual(buildProductJsonLd(family,{siteUrl,description:'D'}).offers,{'@type':'AggregateOffer',url:'https://tienda.test/producto/perfume-prueba',priceCurrency:'ARS',lowPrice:12001,highPrice:15000,offerCount:2,availability:'https://schema.org/InStock'});
 assert.equal(buildProductJsonLd({...family,variants:[variant('c',null,5)]},{siteUrl,description:'D'}),null);
});

test('the product page renders the JSON-LD escaped with the shared serializer',()=>{
 const page=source('app/producto/[slug]/page.tsx');
 assert.match(page,/type="application\/ld\+json" dangerouslySetInnerHTML=\{\{ __html: serializeJsonLd\(productJsonLd\) \}\}/);
 assert.match(page,/buildProductJsonLd\(product, \{ siteUrl: getSiteUrl\(\), description: createMetadataDescription\(product\) \}\)/);
 const {serializeJsonLd}=load('lib/seo/local-business.ts');
 assert.doesNotMatch(serializeJsonLd(buildProductJsonLd(base,{siteUrl,description:'D'})),/</);
});

test('site URL comes from one helper shared by layout, robots, sitemap and the Store JSON-LD',()=>{
 const {getSiteUrl}=load('lib/seo/site-url.ts');
 const old=process.env.NEXT_PUBLIC_SITE_URL;
 try{delete process.env.NEXT_PUBLIC_SITE_URL;assert.equal(getSiteUrl(),'http://localhost:3000');process.env.NEXT_PUBLIC_SITE_URL='https://tienda.test';assert.equal(getSiteUrl(),'https://tienda.test');}
 finally{if(old===undefined)delete process.env.NEXT_PUBLIC_SITE_URL;else process.env.NEXT_PUBLIC_SITE_URL=old;}
 for(const file of ['app/layout.tsx','app/robots.ts','app/sitemap.ts','lib/seo/local-business.ts'])assert.doesNotMatch(source(file),/process\.env\.NEXT_PUBLIC_SITE_URL/,file);
});
