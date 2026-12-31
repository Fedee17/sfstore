import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';

// Images 01/12: catalog photos (900×1200 / 1536×2048 originals) go through next/image with a srcset sized to where they
// are shown. Only the public Supabase Storage path of the project is optimized; any other URL is served as is.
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
const SUPABASE='https://synthetic-ref.supabase.co';
const storage=path=>`${SUPABASE}/storage/v1/object/public/product-images/${path}`;
function withSupabaseUrl(value,fn){
 const old=process.env.NEXT_PUBLIC_SUPABASE_URL;
 if(value===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=value;
 try{return fn();}finally{if(old===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=old;}
}
const images=load('lib/images/remote-images.ts');

test('the only remote pattern is the public Storage path of the configured Supabase project',()=>{
 assert.deepEqual(images.supabaseStorageImagePattern(SUPABASE),{protocol:'https',hostname:'synthetic-ref.supabase.co',port:'',pathname:'/storage/v1/object/public/**',search:''});
 for(const value of [undefined,'','not a url','http://127.0.0.1:54321'])assert.equal(images.supabaseStorageImagePattern(value),null,String(value));
});

test('only public Storage photos of that project are optimized',()=>{
 assert.equal(images.canOptimizeImage(storage('products/a/1.webp'),SUPABASE),true);
 for(const url of [storage('products/a/1.webp?v=1'),`${SUPABASE}/storage/v1/object/sign/product-images/a.webp`,'https://other.supabase.co/storage/v1/object/public/product-images/a.webp','/local.webp','http://synthetic-ref.supabase.co/storage/v1/object/public/a.webp','not a url'])
  assert.equal(images.canOptimizeImage(url,SUPABASE),false,url);
 assert.equal(images.canOptimizeImage(storage('products/a/1.webp'),undefined),false);
});

const loadConfig=value=>withSupabaseUrl(value,()=>load('next.config.ts',{'next':{}}).default);

test('next.config allows the Storage host from the environment, one quality and a long cache for immutable uploads',()=>{
 const config=loadConfig(SUPABASE);
 assert.deepEqual(config.images.remotePatterns,[images.supabaseStorageImagePattern(SUPABASE)]);
 assert.deepEqual(config.images.qualities,[75]);
 assert.equal(config.images.minimumCacheTTL,2678400);
 assert.deepEqual(loadConfig(undefined).images.remotePatterns,[]);
});

test('Permissions-Policy turns off camera, microphone and geolocation for every page',async()=>{
 const [{headers}]=await loadConfig(SUPABASE).headers();
 assert.deepEqual(headers.find(({key})=>key==='Permissions-Policy'),{key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'});
});

// next/image stand-in that records the props it receives.
function imageStub(){const calls=[];return {calls,module:{default:props=>{calls.push(props);const {fill,unoptimized,preload,...rest}=props;return React.createElement('img',{...rest,'data-fill':fill?'':undefined,'data-unoptimized':unoptimized?'':undefined});}}};}

test('catalog cards and cart photos request a size near the one shown',()=>withSupabaseUrl(SUPABASE,()=>{
 const image=imageStub();
 const {ProductImage}=load('components/product-grid.tsx',{'react':React,'react/jsx-runtime':jsx,'next/image':image.module,'@/lib/products/public-families':{},'@/lib/pricing':{},'@/lib/web-transfer-pricing':{},'@/lib/whatsapp':{},'@/components/add-to-cart-button':{},'@/components/analytics-view':{},'@/lib/analytics/client':{},'@/components/perfume-note-chips':{},'@/components/mate-feature-chips':{},'@/lib/catalog/mate-card-features':{},'@/lib/catalog/matero-taxonomy':{},'@/components/product-price-panel':{},'@/lib/payments/installments':{},'./product-card.module.css':{default:{photo:'photo',cartPhoto:'cart',backdrop:'backdrop'}}});
 const product={name:'Perfume',imagePlaceholder:'P',primaryImageUrl:storage('products/p/1.webp'),primaryImageAlt:'Perfume'};
 renderToStaticMarkup(React.createElement(ProductImage,{product}));
 renderToStaticMarkup(React.createElement(ProductImage,{product,compact:true}));
 renderToStaticMarkup(React.createElement(ProductImage,{product:{...product,primaryImageUrl:'https://elsewhere.test/a.jpg'}}));
 const [card,cart,foreign]=image.calls;
 assert.equal(card.fill,true);assert.equal(card.unoptimized,false);
 assert.equal(card.sizes,'(min-width: 1024px) 320px, (min-width: 768px) 34vw, 50vw');
 assert.equal(cart.sizes,'80px');
 assert.equal(foreign.unoptimized,true,'foreign hosts are never sent to the optimizer');
 assert.equal(card.loading,'lazy');
}));

test('product gallery: main photo high priority sized to its column, thumbnails sized to the thumbnail',()=>withSupabaseUrl(SUPABASE,()=>{
 const image=imageStub();
 const {ProductImageGallery}=load('components/product-image-gallery.tsx',{'react':React,'react/jsx-runtime':jsx,'next/image':image.module});
 const photo=(n,primary)=>({url:storage(`products/p/${n}.webp`),alt:null,sort_order:n,is_primary:primary});
 const html=renderToStaticMarkup(React.createElement(ProductImageGallery,{images:[photo(1,true),photo(2,false)],placeholder:'P',productName:'Perfume'}));
 const [main,second,...thumbs]=image.calls;
 assert.equal(main.src,storage('products/p/1.webp'));
 assert.equal(main.fetchPriority,'high');assert.equal(main.loading,'eager');
 assert.equal(main.sizes,'(min-width: 1024px) 610px, (min-width: 768px) 45vw, 100vw');
 assert.equal(main.unoptimized,false);
 // The photos share one sliding track: the second waits for the first and never takes its priority.
 assert.equal(second.src,storage('products/p/2.webp'));assert.equal(second.loading,'lazy');assert.equal(second.fetchPriority,undefined);
 assert.match(html,/snap-x snap-mandatory/);
 assert.match(html,/aria-live="polite"[^>]*>Foto 1 de 2</);
 assert.equal(thumbs.length,2);
 for(const thumb of thumbs){assert.equal(thumb.sizes,'68px');assert.equal(thumb.loading,'lazy');assert.equal(thumb.alt,'');}
 // While loading, the 3:4 box of the catalog format is reserved (CLS).
 assert.match(html,/aspect-ratio:0\.75/);
}));
