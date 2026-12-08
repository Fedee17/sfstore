import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import * as yieldLib from '../lib/floating-button-yield.ts';

// Mobile review 07/12 (owner choice A): the floating WhatsApp button covered «Agregar al carrito» in the catalog grids.
// It stays on screen, but steps aside while a buy action sits under it and comes back when nothing is covered.
const root=resolve(import.meta.dirname,'..');
const read=file=>readFileSync(resolve(root,file),'utf8');

test('the observed zone is the button rectangle plus a small gap, as a viewport root margin',()=>{
 const zone={top:760,right:378,bottom:812,left:326};
 assert.equal(yieldLib.coverZoneMargin(zone,{width:390,height:844}),'-752px -4px -24px -318px');
});

function fakeEnv(){
 const observers=[],mutations=[],resizes=new Set();
 const actions=[{id:'a',isConnected:true},{id:'b',isConnected:true}];
 class IO{constructor(cb,options){this.cb=cb;this.options=options;this.targets=new Set();this.closed=false;observers.push(this);}observe(t){this.targets.add(t);}disconnect(){this.closed=true;this.targets.clear();}}
 class MO{constructor(cb){this.cb=cb;this.closed=false;mutations.push(this);}observe(){}disconnect(){this.closed=true;}}
 const env={IntersectionObserver:IO,MutationObserver:MO,root:{querySelectorAll:selector=>{assert.equal(selector,'[data-buy-action]');return actions.filter(a=>a.isConnected);}},
  viewport:()=>({width:390,height:844}),onLayoutChange:fn=>{resizes.add(fn);return()=>resizes.delete(fn);}};
 return {env,observers,mutations,resizes,actions};
}
const button=rect=>({rect,getBoundingClientRect(){return this.rect;}});
const shown={top:760,right:378,bottom:812,left:326,width:52,height:52};
// The cookie notice lifts the button with CSS after load: no resize fires, so the zone must follow the button itself.
const lifted={top:555,right:378,bottom:607,left:326,width:52,height:52};

test('a buy action under the button hides it; it comes back when nothing is covered',()=>{
 const {env,observers,actions}=fakeEnv(),calls=[];
 const stop=yieldLib.watchBuyActionsUnder(button(shown),value=>calls.push(value),env);
 const io=observers.at(-1);
 assert.equal(io.options.rootMargin,'-752px -4px -24px -318px');
 assert.deepEqual([...io.targets],actions);
 io.cb([{target:actions[0],isIntersecting:true}]);
 io.cb([{target:actions[1],isIntersecting:true}]);
 io.cb([{target:actions[0],isIntersecting:false}]);
 assert.equal(calls.at(-1),true,'still one buy action under it');
 io.cb([{target:actions[1],isIntersecting:false}]);
 assert.equal(calls.at(-1),false);
 stop();
 assert.equal(io.closed,true);
});

test('new buy actions are watched, removed ones stop hiding the button, and the zone follows the button when it moves',()=>{
 const {env,observers,mutations,resizes,actions}=fakeEnv(),calls=[];
 const floating=button(shown);
 const stop=yieldLib.watchBuyActionsUnder(floating,value=>calls.push(value),env);
 const io=observers.at(-1);
 io.cb([{target:actions[0],isIntersecting:true}]);
 actions[0].isConnected=false;actions.push({id:'c',isConnected:true});
 mutations[0].cb([]);
 assert.equal(calls.at(-1),false,'a buy action that left the page no longer hides it');
 assert.ok(io.targets.has(actions[2]));
 [...resizes][0]();
 assert.equal(io.closed,false,'a scroll or resize that leaves the button in place keeps the same zone');
 assert.equal(observers.length,1);
 floating.rect=lifted;
 [...resizes][0]();
 assert.equal(io.closed,true);
 assert.equal(observers.at(-1).options.rootMargin,'-547px -4px -229px -318px');
 floating.rect=shown;
 mutations[0].cb([]);
 assert.equal(observers.length,3,'the notice leaving the page brings the zone back down');
 assert.equal(observers.at(-1).options.rootMargin,'-752px -4px -24px -318px');
 stop();
 assert.equal(mutations[0].closed,true);
 assert.equal(observers.at(-1).closed,true);
 assert.equal(resizes.size,0);
});

test('a button that is not displayed watches nothing and stays as it is',()=>{
 const {env,observers}=fakeEnv(),calls=[];
 const stop=yieldLib.watchBuyActionsUnder(button({top:0,right:0,bottom:0,left:0,width:0,height:0}),value=>calls.push(value),env);
 assert.equal(observers.length,0);
 assert.deepEqual(calls,[false]);
 stop();
});

test('card buy buttons are marked; the floating button hides while covering, but not while it has keyboard focus',()=>{
 const card=read('components/add-to-cart-button.tsx');
 assert.equal(card.match(/data-buy-action=""/g)?.length,2,'the add button and the «Consultar precio» link');
 const hook=read('components/use-buy-action-yield.ts');
 assert.ok(hook.includes('return watchBuyActionsUnder(ref.current, setCovering, browserYieldEnvironment());'));
 const component=read('components/whatsapp-floating-button.tsx');
 assert.ok(component.includes('useBuyActionYield<HTMLAnchorElement>(!absent, pathname)'));
 assert.ok(component.includes('data-covering={covering ? "" : undefined}'));
 assert.doesNotMatch(component,/watchBuyActionsUnder/,'one shared hook, no second copy of the wiring');
 const css=read('components/whatsapp-floating-button.module.css');
 assert.match(css,/\.cart\[data-covering\]:not\(:focus-visible\),\s*\.floating\[data-covering\]:not\(:focus-visible\)\s*\{[^}]*opacity: 0;[^}]*visibility: hidden;[^}]*\}/);
});

// Mobile review 07/12: with items in the cart, the floating cart covered «Agregar al carrito» the same way.
test('the floating cart steps aside too, but the inline «Ver carrito» button in the checkout offer never does',()=>{
 const drawer=read('components/cart-drawer.tsx');
 assert.ok(drawer.includes('useBuyActionYield<HTMLButtonElement>(Boolean(yieldToBuyActions) && !hidden, hidden)'));
 assert.ok(drawer.includes('<button type="button" ref={trigger} data-covering={covering ? "" : undefined}'));
 const header=read('components/site-header.tsx');
 assert.ok(header.includes('<CartDrawer yieldToBuyActions label={cartLabel}'));
 assert.doesNotMatch(read('components/checkout-combo-offer.tsx'),/yieldToBuyActions/);
});
