import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync,readFileSync,writeFileSync,rmSync,readdirSync,existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';
const require=createRequire(import.meta.url), root=resolve(import.meta.dirname,'..');

test('real physical-sale form synchronizes automatic payments and preserves manual amounts',
 {skip:!process.env.SFSTORE_TEST_PLAYWRIGHT_MODULE},async()=>{
  const dir=mkdtempSync(join(tmpdir(),'sfstore-sales-ui-'));let server,browser;
  try{
    const transpile=(source,target)=>writeFileSync(join(dir,target),ts.transpileModule(readFileSync(join(root,source),'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText);
    transpile('components/admin/sales/store-sale-form.tsx','form.js');transpile('components/admin/pending-submit-button.tsx','pending.js');transpile('lib/store-sales.ts','model.js');transpile('lib/money-input.ts','money-input.ts');
    transpile('lib/products/component-combos.ts','combos.js');transpile('lib/commercial-reporting/periods.ts','periods.js');
    transpile('components/admin/unsaved-changes-guard.tsx','guard.js');
    transpile('lib/admin/money.ts','admin-money.js');
    writeFileSync(join(dir,'navigation.js'),`export function useRouter(){return {refresh(){window.refreshes=(window.refreshes||0)+1}};}`);
    writeFileSync(join(dir,'action.js'),`export async function createStoreSaleAction(state,form){ window.submitted.push(Object.fromEntries(form)); window.lastItems=form.getAll('unitPrice'); window.lastMethods=form.getAll('paymentMethod'); return window.rejectSynthetic ? {status:'error',message:'Precio actualizado: revisá el total.'} : {status:'success',orderId:'synthetic',paymentStatus:'paid',message:'Venta confirmada sintética'}; }`);
    writeFileSync(join(dir,'link.js'),`import React from 'react';export default function Link({href,children,...rest}){return React.createElement('a',{href,...rest},children);}`);
    writeFileSync(join(dir,'entry.js'),`import React from 'react';import{createRoot}from'react-dom/client';import{StoreSaleForm}from'./form.js';window.submitted=[];window.rejectSynthetic=true;createRoot(document.getElementById('root')).render(React.createElement(StoreSaleForm,{initialProductId:window.location.search.includes("prefill")?"11111111-1111-4111-8111-111111111111":undefined,products:[{id:'11111111-1111-4111-8111-111111111111',name:'SYNTHETIC PRODUCT',slug:'synthetic',sku:'TEST-100',price:100,transfer_price:1,stock:2,status:'active',categories:null}]}));`);
    const webpack=require('next/dist/compiled/webpack/webpack').webpack;
    const compiler=webpack({mode:'development',target:'web',entry:join(dir,'entry.js'),devtool:false,output:{path:join(dir,'out'),filename:'bundle.js'},resolve:{modules:[join(root,'node_modules')],alias:{'@/lib/admin/money':join(dir,'admin-money.js'),'@/lib/commercial-reporting/periods':join(dir,'periods.js'),'@/components/admin/unsaved-changes-guard':join(dir,'guard.js'),'@/app/admin/ventas/actions':join(dir,'action.js'),'@/components/admin/pending-submit-button':join(dir,'pending.js'),'@/lib/store-sales':join(dir,'model.js'),'@/lib/money-input':join(dir,'money-input.ts'),'@/lib/products/component-combos':join(dir,'combos.js'),'next/navigation':join(dir,'navigation.js'),'next/link':join(dir,'link.js')}},performance:{hints:false}});
    await new Promise((resolve,reject)=>compiler.run((err,stats)=>err?reject(err):stats.hasErrors()?reject(new Error(stats.toString({all:false,errors:true}))):resolve()));
    await new Promise((resolve,reject)=>compiler.close(err=>err?reject(err):resolve()));
    const assets=join(root,'.next/static');
    const css=existsSync(assets)?readdirSync(assets,{recursive:true}).filter(name=>name.endsWith('.css')).map(name=>readFileSync(join(assets,name),'utf8')).join('\n'):'';
    server=createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/bundle.js'?'text/javascript; charset=utf-8':req.url==='/styles.css'?'text/css':'text/html; charset=utf-8');res.end(req.url==='/bundle.js'?readFileSync(join(dir,'out','bundle.js')):req.url==='/styles.css'?css:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"><div id="root" style="max-width:1100px;margin:auto;padding:16px;font-family:Arial,sans-serif"></div><script src="/bundle.js"></script>');});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`;
    const {chromium}=require(process.env.SFSTORE_TEST_PLAYWRIGHT_MODULE);browser=await chromium.launch({headless:true,channel:process.env.SFSTORE_TEST_BROWSER_CHANNEL||'msedge'});
    for(const viewport of [{width:320,height:720},{width:390,height:844},{width:648,height:572},{width:1366,height:768}]){
      const context=await browser.newContext({viewport});await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
      const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
      const search=page.getByRole('searchbox');await search.fill('TEST-100');await page.getByRole('button',{name:/SYNTHETIC PRODUCT/}).click();
      await page.evaluate(()=>{const link=document.createElement('a');link.href='/discard';link.id='leave-draft';link.textContent='Salir del borrador';document.body.append(link);});
      const dismissed=page.waitForEvent('dialog').then(async dialog=>{assert.match(dialog.message(),/cambios sin guardar/);await dialog.dismiss();});
      await page.locator('#leave-draft').click();await dismissed;assert.equal(new URL(page.url()).pathname,'/');
      await page.getByLabel('Fecha de venta',{exact:true}).fill('2025-09-12');await page.locator('input[name="quantity"]').fill('2');assert.equal(await page.locator('input[name="unitPrice"]').inputValue(),'75.00');
      const submit=page.getByRole('button',{name:'Registrar venta',exact:true});
      const amounts=page.locator('input[name="paymentAmount"]');
      const methods=page.locator('select[name="paymentMethod"]');
      const completeBalance=page.getByRole('button',{name:/Completar con el saldo/});
      assert.equal(await amounts.inputValue(),'150,00');
      assert.equal(await completeBalance.count(),0);
      assert.equal(await page.getByLabel('Saldo pendiente').count(),0);
      assert.equal(await submit.isEnabled(),true);
      await methods.selectOption('debit');
      assert.equal(await amounts.inputValue(),'200,00');
      await methods.selectOption('cash');
      assert.equal(await amounts.inputValue(),'150,00');
      await page.getByRole('button',{name:'Agregar otro medio'}).click();assert.equal(await submit.isDisabled(),true);
      assert.deepEqual(await amounts.evaluateAll(inputs=>inputs.map(input=>input.value)),['150,00','']);
      await amounts.nth(0).fill('100');
      await methods.nth(1).selectOption('transfer');
      assert.match(await page.getByLabel('Saldo pendiente').innerText(),/50,00/);
      await completeBalance.nth(1).click();
      assert.equal(await amounts.nth(1).inputValue(),'50,00');
      assert.equal(await submit.isEnabled(),true);
      await methods.nth(1).selectOption('debit');assert.equal(await page.locator('input[name="unitPrice"]').inputValue(),'100.00');assert.equal(await submit.isDisabled(),true);
      assert.deepEqual(await amounts.evaluateAll(inputs=>inputs.map(input=>input.value)),['100','50,00']);
      await completeBalance.nth(1).click();assert.equal(await submit.isEnabled(),true);
      const key=await page.locator('input[name="idempotencyKey"]').inputValue();await submit.click();await page.getByRole('alert').filter({hasText:'Precio actualizado'}).waitFor();
      assert.deepEqual(await page.evaluate(()=>window.lastItems),['100.00']);assert.deepEqual(await page.evaluate(()=>window.lastMethods),['cash','debit']);
      assert.equal(await page.locator('input[name="idempotencyKey"]').inputValue(),key);
      await page.locator('select[name="paymentMethod"]').nth(1).selectOption('transfer');await page.locator('input[name="paymentAmount"]').nth(1).fill('50');
      await page.evaluate(()=>{window.rejectSynthetic=false});await submit.click();try{await page.getByRole('status').filter({hasText:'Venta confirmada sintética'}).waitFor({timeout:3000});}catch{throw new Error(JSON.stringify(await page.evaluate(()=>({submits:window.submitted.length,reject:window.rejectSynthetic,feedback:document.querySelector('[role=alert],[role=status]')?.textContent,invalid:[...document.querySelectorAll('input:invalid')].map(x=>({name:x.name,reason:x.validationMessage})),errors:[]}))));}
      assert.equal(await submit.isDisabled(),true);assert.equal(await page.evaluate(()=>window.submitted.length),2);assert.deepEqual(errors,[]);
      assert.equal(await page.locator('[name="customerName"],[name="notes"]').count(),0);
      await page.getByRole('button',{name:'Registrar otra venta',exact:true}).click();
      assert.notEqual(await page.locator('input[name="idempotencyKey"]').inputValue(),key);
      assert.equal(await page.locator('input[name="productId"]').count(),0);
      await search.fill('TEST-100');await page.getByRole('button',{name:/SYNTHETIC PRODUCT/}).click();
      await page.waitForFunction(()=>document.activeElement?.getAttribute('name')==='quantity');
      await page.locator('input[name="saleUnitPrice"]').fill('');
      assert.equal(await amounts.inputValue(),'');
      assert.equal(await page.getByLabel('Total de la venta').innerText(),'—');
      assert.equal(await submit.isDisabled(),true);
      await page.locator('input[name="saleUnitPrice"]').fill('68,50');
      assert.equal(await page.locator('input[name="saleUnitPrice"]').inputValue(),'68,50');
      assert.equal(await amounts.inputValue(),'68,50');
      assert.match(await page.getByLabel('Subtotal de SYNTHETIC PRODUCT').innerText(),/68,50/);
      assert.match(await page.getByLabel('Total de la venta').innerText(),/68,50/);
      assert.match(await page.getByLabel('Descuento aplicado').innerText(),/31,50/);
      for(const method of ['transfer','credit','qr','cash']) {
        await methods.selectOption(method);
        assert.equal(await page.locator('input[name="unitPrice"]').inputValue(),method==='transfer'||method==='cash'?'75.00':'100.00');
        assert.equal(await page.locator('input[name="saleUnitPrice"]').inputValue(),'68,50');
        assert.equal(await amounts.inputValue(),'68,50');
      }
      assert.equal(await submit.isEnabled(),true);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(css&&viewport.width>=768) {
        const bottoms=await page.locator('article').first().locator('input[name="quantity"], input[name="saleUnitPrice"], output, button').evaluateAll(elements=>elements.map(element=>element.getBoundingClientRect().bottom));
        assert.equal(bottoms.length,4);
        assert.ok(Math.max(...bottoms)-Math.min(...bottoms)<=1,JSON.stringify(bottoms));
      }
      if(process.env.SFSTORE_TEST_ARTIFACT_DIR)await page.screenshot({path:join(process.env.SFSTORE_TEST_ARTIFACT_DIR,`store-sale-agreed-${viewport.width}.png`),fullPage:true,animations:'disabled'});
      await submit.click();
      await page.getByRole('status').filter({hasText:'Venta confirmada sintética'}).waitFor();
      assert.equal(await page.evaluate(()=>window.submitted.length),3);assert.equal(await page.evaluate(()=>window.submitted[0].saleDate),'2025-09-12');
      assert.equal(await page.evaluate(()=>window.submitted[2].saleUnitPrice),'68,50');
      assert.equal(await page.evaluate(()=>window.submitted[2].unitPrice),'75.00');
      assert.equal(await page.evaluate(()=>window.submitted[2].paymentAmount),'68,50');
      assert.equal(await page.evaluate(()=>window.refreshes),1);
      await context.close();
    }
    const prefilled=await browser.newPage({viewport:{width:390,height:844}});await prefilled.goto(base+'?prefill=1');
    assert.equal(await prefilled.locator('input[name="productId"]').inputValue(),'11111111-1111-4111-8111-111111111111');
    assert.equal(await prefilled.locator('input[name="quantity"]').inputValue(),'1');
    const prefilledAmount=prefilled.locator('input[name="paymentAmount"]');
    assert.equal(await prefilledAmount.inputValue(),'75,00');
    await prefilled.locator('article').getByRole('button',{name:'Quitar',exact:true}).click();
    assert.equal(await prefilledAmount.inputValue(),'');
    await prefilled.getByRole('searchbox').fill('TEST-100');
    await prefilled.getByRole('button',{name:/SYNTHETIC PRODUCT/}).click();
    await prefilledAmount.fill('55');
    await prefilled.locator('select[name="paymentMethod"]').selectOption('qr');
    assert.equal(await prefilledAmount.inputValue(),'55');
    assert.match(await prefilled.getByLabel('Saldo pendiente').innerText(),/45,00/);
    await prefilled.getByRole('button',{name:/Completar con el saldo/}).click();
    assert.equal(await prefilledAmount.inputValue(),'100,00');
    await prefilled.close();
  } finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));assert.ok(dir.startsWith(join(tmpdir(),'sfstore-sales-ui-')));rmSync(dir,{recursive:true,force:true});}
});
