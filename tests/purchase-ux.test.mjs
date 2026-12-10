import { freeShippingStubs } from './fixtures/free-shipping-stubs.mjs';
import * as whatsAppWorkflow from '../lib/orders/workflow.ts';
import * as deliveryChoice from '../lib/checkout/delivery-choice.ts';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import * as prices from '../lib/web-transfer-pricing.ts';
import { analyticsRenderStubs } from './fixtures/analytics-render-stubs.mjs';
import { mercadoPagoUiStubs } from './fixtures/mercadopago-ui-stubs.mjs';
import * as categories from '../lib/catalog/public-product-visibility.ts';
import { rotationStub } from './fixtures/carousel-rotation-stub.mjs';
const require=createRequire(import.meta.url);
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
function load(f,modules){if((f==='app/checkout/page.tsx'||f==='app/checkout/entrega/page.tsx')&&!modules['./checkout-summary-lines']){const lines=load('app/checkout/checkout-summary-lines.tsx',modules);modules={'./checkout-summary-lines':lines,'../checkout-summary-lines':lines,...modules};}const out={};new Function('require','exports',ts.transpileModule(read(f),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>Object.hasOwn(modules,n)?modules[n]:(n.endsWith('.module.css')?{default:new Proxy({}, {get:(_,key)=>key})}:require(n)),out);return out;}
const items=['cc','lightning'].map(connector=>({productId:'synthetic',comboConnector:connector,name:'Cargador '+connector,slug:connector,category:'accesorios',price:30666.67,transferPrice:23000,quantity:1,stock:2}));
const store={useCartStore:()=>({items,totalItems:2,subtotal:61333.34}),cartItemKey:i=>i.comboConnector};
const hooks={...React,useState:v=>[v,()=>{}],useRef:()=>({current:null}),useEffect:()=>{}};
const modules={...analyticsRenderStubs,'@/lib/checkout/delivery-choice':deliveryChoice,...freeShippingStubs,'@/lib/orders/workflow':whatsAppWorkflow,'@/components/catalog/catalog-frame':{CatalogFrame:({children})=>React.createElement('main',null,children)},'./checkout.module.css':{default:{}},'../checkout.module.css':{default:{}},'react':hooks,'react/jsx-runtime':jsx,'@/components/cart-item-identity':{CartItemIdentity:({item,action,children})=>React.createElement('span',null,item.name,action,children)},'@/lib/web-transfer-pricing':prices,'@/lib/catalog/public-product-visibility':categories,'@/store/cart-store':{...store,useCartHydrated:()=>true},'@/components/site-header':{SiteHeader:()=>null},'@/lib/whatsapp':{buildWhatsAppUrl:()=>'/synthetic'},'./use-carousel-rotation':rotationStub};

test('cart labels list, discount and transfer subtotal without applying the discount twice',()=>{
 const Cart=load('components/cart-content.tsx',modules).default;
 const html=renderToStaticMarkup(React.createElement(Cart));
 assert.match(html,/Subtotal de lista/);assert.match(html,/61\.334/);
 assert.match(html,/Descuento/);assert.match(html,/15\.334/);
 assert.match(html,/Productos a precio de contado/);assert.match(html,/46\.000/);
 assert.match(html,/Cargador cc/);assert.match(html,/Cargador lightning/);assert.doesNotMatch(html,/Se confirma al crear el pedido|Alias:/);
 assert.match(html,/Quitar una unidad/);assert.match(html,/Agregar una unidad/);
});
test('checkout line totals and pickup summary use the same unit-rounded transfer contract',()=>{
 const Page=load('app/checkout/page.tsx',{...mercadoPagoUiStubs,...modules,'next/navigation':{useRouter:()=>({}),useSearchParams:()=>new URLSearchParams()},'@/lib/checkout/guest-client':{},'@/lib/checkout/argentina':{ARGENTINA_PROVINCES:[]},'@/components/transfer-alias':{TransferAlias:()=>null},'@/components/checkout-captcha':{CheckoutCaptcha:()=>null},'@/services/orders':{}}).default;
 const html=renderToStaticMarkup(React.createElement(Page));
 assert.match(html,/Total con retiro en el local/);assert.match(html,/Total con retiro en el local<\/span><span>\$\s46\.000<\/span>/);
 assert.match(html,/Productos a precio de contado/);assert.doesNotMatch(html,/unidad\(es\)|25% OFF/);
 assert.equal((html.match(/23\.000<\/p>/g)||[]).length,2);
 assert.doesNotMatch(html,/Se confirma al crear el pedido/);
 assert.equal(prices.getWebTransferSubtotal([{transferPrice:prices.getWebTransferPrice(30666.67),quantity:3}]),69000);
 assert.equal(prices.getWebTransferSubtotal([{transferPrice:prices.getWebTransferPrice(100),quantity:2}]),150);
});
test('home hero does not render an unapproved raster advertisement or duplicate payment conditions',()=>{
 const Hero=load('components/home-hero-slider.tsx',modules).HomeHeroSlider;
 const html=renderToStaticMarkup(React.createElement(Hero,{slides:[{imageSrc:'/old-ad.png',title:'Perfumes',subtitle:'Elegí tu perfume',primaryCtaLabel:'Ver perfumes',primaryCtaHref:'/perfumes'}]}));
 assert.doesNotMatch(html,/25% OFF por transferencia|pago completo/);
 assert.doesNotMatch(html,/<img|cuotas|old-ad/);
});
