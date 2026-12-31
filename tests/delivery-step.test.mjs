import { freeShippingStubs } from './fixtures/free-shipping-stubs.mjs';
import * as whatsAppWorkflow from '../lib/orders/workflow.ts';
// Owner request 20/11: delivery type is chosen in its own step between cart and checkout.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import * as prices from '../lib/web-transfer-pricing.ts';
import * as delivery from '../lib/checkout/delivery-choice.ts';
import * as categories from '../lib/catalog/public-product-visibility.ts';
import {brand} from '../lib/brand.ts';
import { analyticsRenderStubs } from './fixtures/analytics-render-stubs.mjs';
import { mercadoPagoUiStubs } from './fixtures/mercadopago-ui-stubs.mjs';
const require=createRequire(import.meta.url);
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
function load(f,modules){if((f==='app/checkout/page.tsx'||f==='app/checkout/entrega/page.tsx')&&!modules['./checkout-summary-lines']){const lines=load('app/checkout/checkout-summary-lines.tsx',modules);modules={'./checkout-summary-lines':lines,'../checkout-summary-lines':lines,...modules};}const out={};new Function('require','exports',ts.transpileModule(read(f),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(n=>Object.hasOwn(modules,n)?modules[n]:(n.endsWith('.module.css')?{default:new Proxy({}, {get:(_,key)=>key})}:require(n)),out);return out;}
const items=[{productId:'synthetic',name:'Mate prueba',slug:'mate',category:'mates',price:1000,transferPrice:750,quantity:1,stock:2}];
const hooks={...React,useState:v=>[typeof v==='function'?v():v,()=>{}],useRef:()=>({current:null}),useEffect:()=>{}};
const base={...analyticsRenderStubs,'@/lib/checkout/quoter-destination':{useQuoterDestination:()=>null},'react':hooks,'react/jsx-runtime':jsx,'@/lib/web-transfer-pricing':prices,'@/lib/checkout/delivery-choice':delivery,...freeShippingStubs,'@/lib/orders/workflow':whatsAppWorkflow,'@/lib/brand':{brand},'@/lib/catalog/public-product-visibility':categories,'@/components/catalog/catalog-frame':{CatalogFrame:({children})=>React.createElement('main',null,children)},'@/components/cart-item-identity':{CartItemIdentity:({item})=>React.createElement('span',null,item.name)},'@/lib/whatsapp':{buildWhatsAppUrl:()=>'/synthetic'},'next/navigation':{useRouter:()=>({push(){}})},'@/lib/checkout/argentina':{ARGENTINA_PROVINCES:['Córdoba','Santa Fe']}};
const withCart=list=>({...base,'@/store/cart-store':{useCartHydrated:()=>true,useCartStore:()=>({items:list,totalItems:list.length,subtotal:1000,clearCart(){}}),cartItemKey:i=>i.productId}});

test('only the two known query values select a method; anything else keeps the checkout asking',()=>{
 assert.equal(delivery.parseDeliveryChoice('retiro'),'pickup');
 assert.equal(delivery.parseDeliveryChoice('envio'),'shipping');
 for(const value of [null,'','RETIRO','shipping','envio ','x'])assert.equal(delivery.parseDeliveryChoice(value),null);
 assert.equal(delivery.deliveryChoiceHref('pickup'),'/checkout?entrega=retiro');
 assert.equal(delivery.deliveryChoiceHref('shipping'),'/checkout?entrega=envio');
});

test('cart continues to the delivery step; pickup is a link and shipping opens its address form in place',()=>{
 const Cart=load('components/cart-content.tsx',withCart(items)).default;
 assert.match(renderToStaticMarkup(React.createElement(Cart)),/href="\/checkout\/entrega"[^>]*>Continuar<\/a>/);
 const Step=load('app/checkout/entrega/page.tsx',withCart(items)).default;
 const html=renderToStaticMarkup(React.createElement(Step));
 assert.match(html,/¿Cómo querés recibir tu compra\?/);
 // Owner request 04/12: the site no longer offers bank transfer (#126).
 assert.match(html,/Precio de contado de los productos \(1 pago con cualquier tarjeta\)\./);
 assert.doesNotMatch(html,/transferencia/i);
 assert.match(html,/href="\/checkout\?entrega=retiro"[^>]*>[\s\S]*Retiro en el local[\s\S]*Sin cargo/);
 assert.match(html,/<button type="button"[^>]*aria-expanded="false"[^>]*aria-controls="delivery-shipping"[^>]*>[\s\S]*Envío a domicilio/);
 assert.doesNotMatch(html,/id="delivery-shipping"|entrega=envio/);
 // Same page with the shipping option open (its open choice is the only state that starts undefined).
 const open=renderToStaticMarkup(React.createElement(load('app/checkout/entrega/page.tsx',{...withCart(items),react:{...hooks,useState:v=>[v===undefined?true:v,()=>{}]}}).default));
 assert.match(open,/aria-expanded="true"/);assert.match(open,/<form id="delivery-shipping"/);
 for(const label of ['Provincia','Localidad','Dirección','Código postal'])assert.match(open,new RegExp('<label for="delivery-[a-zA-Z]+">'+label+'</label>'));
 assert.match(open,/autoComplete="street-address"/);assert.doesNotMatch(open,/Transporte preferido|<option value="Andreani">/);assert.match(open,/type="submit"[^>]*>Continuar</);
 assert.ok(html.includes(brand.address));
 const empty=renderToStaticMarkup(React.createElement(load('app/checkout/entrega/page.tsx',withCart([])).default));
 assert.match(empty,/Tu carrito está vacío/);assert.doesNotMatch(empty,/entrega=/);
});

test('shipping address uses one rule set and only a complete, well-formed draft is reused',()=>{
 const memory=new Map();globalThis.sessionStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v)),removeItem:k=>memory.delete(k)};
 try{
  assert.deepEqual(Object.keys(delivery.validateShippingAddress(delivery.emptyShippingAddress)),['province','city','address','postalCode']);
  const full={province:'Córdoba',city:'San Francisco',address:'Calle 1',postalCode:'2400'};
  assert.deepEqual(delivery.validateShippingAddress(full),{});
  assert.equal(delivery.parseShippingDraft(memory.get("sfstore-checkout-shipping")??null),null);
  delivery.saveShippingDraft(full);assert.deepEqual(delivery.parseShippingDraft(memory.get("sfstore-checkout-shipping")??null),full);
  // A draft saved before 04/12/2026 still carries a carrier: the address is reused and the carrier ignored.
  memory.set('sfstore-checkout-shipping',JSON.stringify({...full,carrier:'Via Cargo'}));assert.deepEqual(delivery.parseShippingDraft(memory.get("sfstore-checkout-shipping")??null),full);
  memory.set('sfstore-checkout-shipping',JSON.stringify({...full,city:' '}));assert.equal(delivery.parseShippingDraft(memory.get("sfstore-checkout-shipping")??null),null);
  memory.set('sfstore-checkout-shipping','{');assert.equal(delivery.parseShippingDraft(memory.get("sfstore-checkout-shipping")??null),null);
  delivery.saveShippingDraft(full);delivery.clearShippingDraft();assert.equal(delivery.parseShippingDraft(memory.get("sfstore-checkout-shipping")??null),null);
 // Mobile review 31/12/2026: what was typed survives a reload, but only a complete address reaches the checkout.
  delivery.saveShippingDraft({...full,address:'Belgrano'});const typed=memory.get("sfstore-checkout-shipping");
  assert.equal(delivery.parseTypedShippingAddress(typed).address,'Belgrano');assert.equal(delivery.parseShippingDraft(typed),null);
  for(const address of ['Belgrano','Barrio Centro'])assert.match(delivery.validateShippingAddress({...full,address}).address,/número, o S\/N/,address);
  for(const address of ['Belgrano 120','Ruta 19 km 3','Belgrano S/N','belgrano sn','Belgrano sin número'])assert.deepEqual(delivery.validateShippingAddress({...full,address}),{},address);
 }finally{delete globalThis.sessionStorage;}
 // The checkout no longer keeps its own copy of the rules or the carrier list.
 const checkout=read('app/checkout/page.tsx');
 assert.match(checkout,/validateShippingAddress\(form\)/);assert.doesNotMatch(checkout,/Ingresá la provincia|"Via Cargo"|Transporte preferido/);
 assert.match(checkout,/clearCart\(\);\s*clearShippingDraft\(\);/);
});

test('checkout preselects the chosen method, shows only its fields and links back to change it',()=>{
 const render=query=>{const Page=load('app/checkout/page.tsx',{...mercadoPagoUiStubs,...withCart(items),'next/navigation':{useRouter:()=>({}),useSearchParams:()=>new URLSearchParams(query)},'@/lib/checkout/guest-client':{},'@/lib/checkout/argentina':{ARGENTINA_PROVINCES:['Córdoba']},'@/components/checkout-captcha':{CheckoutCaptcha:()=>null},'@/services/orders':{}}).default;return renderToStaticMarkup(React.createElement(Page));};
 const shipping=render('entrega=envio');
 assert.match(shipping,/Envío a domicilio/);assert.match(shipping,/href="\/checkout\/entrega"[^>]*>Cambiar/);assert.match(shipping,/aria-label="Provincia"/);
 const pickup=render('entrega=retiro');
 assert.match(pickup,/Retiro en el local · Sin cargo/);assert.match(pickup,/>Cambiar</);assert.doesNotMatch(pickup,/aria-label="Provincia"/);
 assert.match(pickup,/Retirás el mismo día que se acredita el pago/);
 // With a complete address saved by the step: summary line instead of the address fields.
 const draft={province:'Córdoba',city:'San Francisco',address:'Calle 1',postalCode:'2400'};
 const Page=load('app/checkout/page.tsx',{...mercadoPagoUiStubs,...withCart(items),'@/lib/checkout/delivery-choice':{...delivery,useShippingDraft:()=>draft},'next/navigation':{useRouter:()=>({}),useSearchParams:()=>new URLSearchParams('entrega=envio')},'@/lib/checkout/guest-client':{},'@/lib/checkout/argentina':{ARGENTINA_PROVINCES:['Córdoba']},'@/components/checkout-captcha':{CheckoutCaptcha:()=>null},'@/services/orders':{}}).default;
 const fromStep=renderToStaticMarkup(React.createElement(Page));
 assert.match(fromStep,/Calle 1, San Francisco, Córdoba \(2400\)\. Envío por Andreani\./);
 assert.doesNotMatch(fromStep,/aria-label="Provincia"|id="checkout-city"/);assert.match(fromStep,/Calcular envío/);
 // Without a valid choice (old links, typed URLs) both options stay on screen.
 const legacy=render('entrega=otro');
 assert.doesNotMatch(legacy,/>Cambiar</);assert.match(legacy,/Por Andreani\. Si el pago se acredita hasta las 13 hs.*2 a 5 días hábiles/);
});

test('checkout, receipt and payment controls use boutique tokens only, inside the shared catalog frame',()=>{
 for(const file of ['app/checkout/page.tsx','app/checkout/exito/page.tsx','components/checkout-payment-report-form.tsx','components/transfer-alias.tsx']){
  const source=read(file);assert.doesNotMatch(source,/#[0-9A-Fa-f]{6}|bg-\[|text-\[#|border-\[#/,file);
 }
 for(const file of ['app/checkout/page.tsx','app/checkout/exito/page.tsx','app/checkout/entrega/page.tsx'])assert.match(read(file),/<CatalogFrame>/,file);
 // Owner decisions 21/11: own error tone, no floating cart over checkout forms, thumbnails in tokens.
 assert.match(read('app/storefront-theme.css'),/--boutique-danger:/);
 const css=read('app/checkout/checkout.module.css');for(const rule of ['.error','.alert'])assert.match(css,new RegExp('\\'+rule+' \\{[^}]*--boutique-danger'),rule);
 assert.match(read('components/site-header.tsx'),/!pathname\.startsWith\("\/checkout"\)/);
 assert.doesNotMatch(read('components/cart-item-identity.tsx'),/-\[#/);
});

// Owner request 01/12: the delivery step shows what is being bought and its total; the next step does not ask again.
test('the delivery step shows the order summary and the data step only asks for the buyer data',()=>{
 const Step=load('app/checkout/entrega/page.tsx',withCart(items)).default;
 const html=renderToStaticMarkup(React.createElement(Step));
 assert.match(html,/Paso 1 de 2 · Entrega/);
 assert.match(html,/<aside[^>]*aria-label="Resumen del pedido"/);
 for(const item of items)assert.match(html,new RegExp(item.name));
 assert.match(html,/Total con retiro en el local/);
 assert.match(html,/el costo del envío se calcula en el paso siguiente/);
 // Empty cart: no summary.
 assert.doesNotMatch(renderToStaticMarkup(React.createElement(load('app/checkout/entrega/page.tsx',withCart([])).default)),/Resumen del pedido/);
 const checkout=read('app/checkout/page.tsx');
 assert.match(checkout,/chosenDelivery \? "Paso 2 de 2 · Tus datos" : "Finalizar compra"/);
 assert.match(checkout,/chosenDelivery \? "Completá tus datos para preparar el pedido\." : "Completá tus datos y elegí cómo recibir tu compra\."/);
 assert.match(checkout,/chosenDelivery \? "Entrega elegida" : "Tipo de entrega"/);
 // One summary markup for both steps.
 assert.match(checkout,/<CheckoutSummaryLines items=\{items\} totalItems=\{totalItems\} subtotal=\{subtotal\} listPrices=\{payment === "mp-cuotas"\}>/);
});
