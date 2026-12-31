import { analyticsRenderStubs } from './fixtures/analytics-render-stubs.mjs';
import { imageRenderStubs } from './fixtures/page-render-stubs.mjs';
import { loadProductDetailUi } from './fixtures/product-detail-render.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import {getFamilyRepresentativeImage} from '../lib/products/family-presentation.ts';
import {groupPublicProducts} from '../lib/products/public-families.ts';
import * as prices from '../lib/web-transfer-pricing.ts';
const image={url:'/synthetic-grey.svg',alt:'Gris de prueba',is_primary:true,sort_order:0};
const black={id:'black',kind:'variant',familyId:'family',familyName:'Familia de prueba',familySlug:'family',name:'Prueba Negro',sku:'BLACK',slug:'black',category:'mates',price:100,transferPrice:75,stock:2,featured:false,shortDescription:'Prueba',imagePlaceholder:'PR',variantOptions:{Color:'Negro'},primaryImageUrl:'/synthetic-black.svg',images:[{...image,url:'/synthetic-black.svg'}]};
const grey={...black,id:'grey',sku:'GREY',name:'Prueba Gris',price:120,transferPrice:90,variantOptions:{Color:'Gris'},images:[image,{...image,url:'/synthetic-grey-detail.svg',is_primary:false,sort_order:1}]};
const green={...black,id:'green',sku:'GREEN',stock:0,variantOptions:{Color:'Verde'}};
const [family]=groupPublicProducts([black,grey,green]);
const approvals=[{familyId:'family',sourceProductId:'grey',imageUrl:image.url,label:'Gris'}];

test('representative photo requires an explicit family, SKU and exact image approval; it does not select or mutate a variant',()=>{
 const before=JSON.stringify(family);
 assert.deepEqual(getFamilyRepresentativeImage(family,approvals),{image,label:'Gris'});
 assert.equal(getFamilyRepresentativeImage(family),null);
 assert.equal(getFamilyRepresentativeImage({...family,id:'different'},approvals),null);
 assert.equal(getFamilyRepresentativeImage(black,approvals),null);
 assert.equal(JSON.stringify(family),before);
 assert.equal(family.variantOptions,undefined);
});
test('removed photo/source never falls back to a different photo, variant or family',()=>{
 assert.equal(getFamilyRepresentativeImage({...family,variants:[black,green]},approvals),null);
 assert.equal(getFamilyRepresentativeImage({...family,variants:[black,{...grey,images:grey.images.slice(1)}]},approvals),null);
});
test('approved Stanley reference resolves only its published image, independent of SKU order or price',()=>{
 const url='https://xspvoicelbxlmtqoiolc.supabase.co/storage/v1/object/public/product-images/products/5585ed23-1d19-40b0-a443-81953a999e9c/7b39b57749fafde6eddde539961f1724.webp';
 const f={...family,id:'e0eab95c-2f62-5e54-8d12-69870bffbaf8',variants:[black,{...grey,id:'475f74c8-622e-5f0b-801b-309041a3dc3e',images:[{...image,url}]}]};
 assert.equal(getFamilyRepresentativeImage(f)?.image.url,url);
 assert.equal(getFamilyRepresentativeImage({...f,variants:[...f.variants].reverse()})?.label,'Gris');
});

test("approved Stanley 650 ml cover resolves the Verde detail photo",()=>{
 const url="https://xspvoicelbxlmtqoiolc.supabase.co/storage/v1/object/public/product-images/products/bdd20c4c-f7fc-45a3-95bf-0021e4a013e1/4cdf99d556fb357d2ea4b40188d15966.webp";
 const f={...family,id:"c0a40b60-e93b-4679-ae1e-d9149e4c013a",variants:[black,{...green,id:"bdd20c4c-f7fc-45a3-95bf-0021e4a013e1",images:[{...image,url}]}]};
 assert.deepEqual(getFamilyRepresentativeImage(f),{image:{...image,url},label:"Verde"});
});

function render(choices={},product=family,payment='cash'){
 const require=createRequire(import.meta.url);
 const load=(file,modules={})=>{
  const exports={};
  const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
  new Function('require','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>modules[n]??require(n),exports);
  return exports;
 };
 const modules={...analyticsRenderStubs,...loadProductDetailUi(load,{
  '@/lib/whatsapp':{getProductWhatsAppLink:p=>'/synthetic?sku='+encodeURIComponent(p.sku??''),buildWhatsAppUrl:message=>'/synthetic?text='+encodeURIComponent(message)},
 }),
  'react':{...React,useState:(()=>{let call=0;return()=>[call++%2?payment:choices,()=>{}];})()},'react/jsx-runtime':jsx,
  'next/link':{default:({children,...props})=>React.createElement('a',props,children)},
  '@/lib/catalog/public-product-visibility':{publicCategoryPaths:{mates:'/mates'}},
  '@/lib/products/family-presentation':{getFamilyRepresentativeImage:p=>getFamilyRepresentativeImage(p,approvals)},
  '@/lib/web-transfer-pricing':prices,'@/components/site-header':{SiteHeader:()=>null},
  '@/lib/whatsapp':{getProductWhatsAppLink:p=>'/synthetic?sku='+encodeURIComponent(p.sku??''),buildWhatsAppUrl:message=>'/synthetic?text='+encodeURIComponent(message)},
  '@/components/product-information':{ProductInformation:()=>null},'@/components/shipping-quoter':{ShippingQuoter:()=>null},
  '@/components/product-image-gallery':{ProductImageGallery:({images=[],showThumbnails=true})=>React.createElement('div',{'data-gallery':JSON.stringify(images.map(i=>i.url)),'data-thumbnails':showThumbnails})},
  '@/components/add-to-cart-button':{AddToCartButton:({product:p})=>React.createElement('button',{disabled:p.stock<=0,'data-cart-product':p.id,'data-cart-price':p.price},'Agregar al carrito')},
 };
 const exports=load('components/product-family-detail.tsx',modules);
 return renderToStaticMarkup(React.createElement(exports.ProductFamilyDetail,{product,installments:null}));
}
test('initial family renders the representative cover without any selected option or purchasable SKU',()=>{
 const html=render();
 assert.match(html,/Imagen representativa: Gris/);assert.match(html,/synthetic-grey.svg/);
 assert.doesNotMatch(html,/aria-pressed="true"|data-cart-product/);
 // Mobile review 31/12/2026: the buy button says what is missing instead of a gray «Agregar al carrito».
 assert.match(html,/<button type="button" class="[^"]*">Elegí tu color<\/button>/);assert.doesNotMatch(html,/Agregar al carrito<\/button>/);
 assert.doesNotMatch(html,/Todavía no|Elegí un color para continuar|Elegí tu variante|Elegí un color para agregar/);
 assert.match(html,/Desde .*75/);assert.match(html,/Verde · Agotado/);
});
test('selected SKU controls its own price, availability and images, not the cover SKU',()=>{
 const html=render({Color:'Negro'});
 assert.match(html,/data-cart-product="black"/);assert.match(html,/data-cart-price="100"/);
 assert.match(html,/Disponible: 2 unidades/);assert.match(html,/aria-label="Ver la foto de Negro"/);assert.match(html,/synthetic-black.svg/);
 assert.doesNotMatch(html,/Imagen representativa|synthetic-grey.svg|Desde /);
 const greyHtml=render({Color:'Gris'});
 assert.match(greyHtml,/data-cart-product="grey"/);assert.match(greyHtml,/data-cart-price="120"/);
 assert.match(greyHtml,/90/);assert.match(greyHtml,/synthetic-grey-detail.svg/);
 assert.match(greyHtml,/data-thumbnails="true"/);
});
test('sold-out and invalid selections cannot create a purchasable cart line',()=>{
 assert.match(render({Color:'Verde'}),/Sin stock de esta variante/);
 assert.match(render({Color:'Verde'}),/<button disabled="" data-cart-product="green"/);
 assert.doesNotMatch(render({Color:'Missing'}),/data-cart-product/);
 assert.match(render({Color:'Missing'}),/Esta combinación no está disponible/);
});
test('all dimensions remain required; an incomplete combination never resolves an SKU',()=>{
 const p={...family,variants:[{...black,variantOptions:{Color:'Negro',Capacidad:'1 L'}},{...grey,variantOptions:{Color:'Gris',Capacidad:'2 L'}}]};
 assert.doesNotMatch(render({Color:'Negro'},p),/data-cart-product/);
 assert.match(render({Color:'Negro',Capacidad:'1 L'},p),/data-cart-product="black"/);
 assert.doesNotMatch(render({Color:'Negro',Capacidad:'2 L'},p),/data-cart-product/);
});

function renderGallery(props){
 const require=createRequire(import.meta.url),exports={};
 const source=readFileSync(new URL('../components/product-image-gallery.tsx',import.meta.url),'utf8');
 new Function('require','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText)(n=>imageRenderStubs[n]??require(n),exports);
 return renderToStaticMarkup(React.createElement(exports.ProductImageGallery,{images:[image],productName:'Prueba',placeholder:'PR',...props}));
}
test('gallery fits the full original image within the visible frame',()=>{
 const html=renderGallery({});
 assert.match(html,/<img[^>]*object-contain/);
 assert.doesNotMatch(html,/aspect-square|object-cover|background-image/);
 // Mobile review 31/12/2026: a tap opens the photo full screen; a single photo has nothing else to press.
 assert.deepEqual([...html.matchAll(/<button[^>]*aria-label="([^"]+)"/g)].map(m=>m[1]),['Ampliar foto 1 de Prueba']);
 assert.doesNotMatch(html,/<dialog/);
});
test('the first photo sets the gallery height, so changing photos never moves the page',()=>{
 const source=readFileSync(new URL('../components/product-image-gallery.tsx',import.meta.url),'utf8');
 assert.match(source,/const firstUrl = sortedImages\[0\]\?\.url;\s+const trackRatio = !firstUrl/);
 assert.doesNotMatch(source,/transition-\[height\]/);
});
test('a missing image remains an honest placeholder',()=>{
 const html=renderGallery({images:[]});
 assert.match(html,/Imagen no disponible de Prueba/);
 assert.doesNotMatch(html,/<img/);
});

test('family thumbnails can be omitted without removing stored photos or changing the default gallery',()=>{
 const props={images:grey.images};
 const before=JSON.stringify(props);
 const normal=renderGallery(props),hidden=renderGallery({...props,showThumbnails:false});
 for(const html of [normal,hidden]){
  assert.match(html,/aria-label="Foto anterior"/);
  assert.match(html,/aria-label="Foto siguiente"/);
 }
 // With a finger the arrows would swallow the swipe; without thumbnails they stay as the other way through.
 assert.match(normal,/pointer-coarse:hidden/);assert.doesNotMatch(hidden,/pointer-coarse:hidden/);
 assert.match(normal,/aria-label="Ver imagen 1 de Prueba" aria-pressed="true"/);
 assert.match(normal,/aria-label="Ver imagen 2 de Prueba" aria-pressed="false"/);
 assert.match(normal,/synthetic-grey-detail.svg/);
 assert.match(hidden,/synthetic-grey.svg/);
 assert.doesNotMatch(hidden,/aria-pressed|Ver imagen/);assert.match(hidden,/synthetic-grey-detail.svg/);
 assert.equal(JSON.stringify(props),before);
 assert.equal((hidden.match(/<img/g)??[]).length,2);
});

test('the detail rounds displayed prices while keeping the selected SKU price exact for the cart',()=>{
 const variant={...black,price:129333.67,transferPrice:97000.25};
 const html=render({Color:'Negro'},{...family,variants:[variant,grey,green]});
 assert.match(html,/<s>[^<]*129\.334<\/s>/);
 assert.match(html,/data-testid="variant-transfer-price"[^>]*>[^<]*97\.001<\/span>/);
 assert.match(html,/data-cart-price="129333\.67"/);
});
test('approved Lata Matera cover is the Cromado catalog photo of its own SKU',()=>{
 const url='https://xspvoicelbxlmtqoiolc.supabase.co/storage/v1/object/public/product-images/products/b8a90822-19d2-4ade-b6f9-ce834a2a68a9/e8ce5502cef7f135e3986239e2340900.webp';
 const cromado={...grey,id:'b8a90822-19d2-4ade-b6f9-ce834a2a68a9',variantOptions:{Color:'Cromado'},images:[{...image,url}]};
 const f={...family,id:'06635cf0-f4ac-4e84-9539-17b7a277f9d8',variants:[black,cromado]};
 assert.deepEqual(getFamilyRepresentativeImage(f),{image:cromado.images[0],label:'Cromado'});
 assert.equal(getFamilyRepresentativeImage({...f,variants:[black]}),null);
});
