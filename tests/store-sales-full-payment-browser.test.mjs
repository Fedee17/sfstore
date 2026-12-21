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
    transpile('lib/admin/money.ts','admin-money.js');transpile('lib/web-transfer-pricing.ts','web-transfer-pricing.ts');transpile('lib/admin/payment-methods.ts','payment-methods.js');
    transpile('components/admin/admin-ui.ts','admin-ui.js');transpile('components/admin/orders/list-parts.tsx','list-parts.js');transpile('components/admin/consulta/reply-parts.tsx','reply-parts.js');
    writeFileSync(join(dir,'navigation.js'),`export function useRouter(){return {refresh(){window.refreshes=(window.refreshes||0)+1}};}`);
    writeFileSync(join(dir,'action.js'),`export async function createStoreSaleAction(state,form){ window.submitted.push(Object.fromEntries(form)); window.lastItems=form.getAll('unitPrice'); window.lastMethods=form.getAll('paymentMethod'); return window.rejectSynthetic ? {status:'error',message:'Precio actualizado: revisá el total.'} : {status:'success',orderId:'synthetic',paymentStatus:'paid',message:'Venta confirmada sintética'}; }`);
    writeFileSync(join(dir,'link.js'),`import React from 'react';export default function Link({href,children,...rest}){return React.createElement('a',{href,...rest},children);}`);
    writeFileSync(join(dir,'entry.js'),`import React from 'react';import{createRoot}from'react-dom/client';import{StoreSaleForm}from'./form.js';window.submitted=[];window.rejectSynthetic=true;createRoot(document.getElementById('root')).render(React.createElement(StoreSaleForm,{initialProductId:window.location.search.includes("prefill")?"11111111-1111-4111-8111-111111111111":undefined,products:[{id:'11111111-1111-4111-8111-111111111111',name:'SYNTHETIC PRODUCT',slug:'synthetic',sku:'TEST-100',price:100,transfer_price:1,stock:2,status:'active',categories:null,unavailableReason:null}]}));`);
    const webpack=require('next/dist/compiled/webpack/webpack').webpack;
    const compiler=webpack({mode:'development',target:'web',entry:join(dir,'entry.js'),devtool:false,output:{path:join(dir,'out'),filename:'bundle.js'},resolve:{modules:[join(root,'node_modules')],alias:{'../web-transfer-pricing.ts':join(dir,'web-transfer-pricing.ts'),'@/lib/admin/money':join(dir,'admin-money.js'),'@/lib/admin/payment-methods':join(dir,'payment-methods.js'),'@/components/admin/admin-ui':join(dir,'admin-ui.js'),'@/components/admin/orders/list-parts':join(dir,'list-parts.js'),'@/components/admin/consulta/reply-parts':join(dir,'reply-parts.js'),'@/lib/commercial-reporting/periods':join(dir,'periods.js'),'@/components/admin/unsaved-changes-guard':join(dir,'guard.js'),'@/app/admin/ventas/actions':join(dir,'action.js'),'@/components/admin/pending-submit-button':join(dir,'pending.js'),'@/lib/store-sales':join(dir,'model.js'),'@/lib/money-input':join(dir,'money-input.ts'),'@/lib/products/component-combos':join(dir,'combos.js'),'next/navigation':join(dir,'navigation.js'),'next/link':join(dir,'link.js')}},performance:{hints:false}});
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
      const search=page.getByRole('combobox',{name:/Buscar producto/}),submit=page.getByRole('button',{name:'Registrar venta',exact:true});
      const field=name=>page.locator('[name="'+name+'"]'),values=name=>field(name).evaluateAll(inputs=>inputs.map(input=>input.value));
      const pick=name=>page.getByRole('button',{name,exact:true}).click();
      // Keyboard only: type, Enter adds the marked product and the search is ready for the next one.
      await search.fill('TEST-100');await search.press('Escape');assert.equal(await page.getByRole('listbox').count(),0);
      await search.fill('TEST-10');await search.press('Enter');
      assert.equal(await field('productId').inputValue(),'11111111-1111-4111-8111-111111111111');
      assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('role')),'combobox');assert.equal(await search.inputValue(),'');
      await page.evaluate(()=>{const link=document.createElement('a');link.href='/discard';link.id='leave-draft';link.textContent='Salir del borrador';document.body.prepend(link);});
      const dismissed=page.waitForEvent('dialog').then(async dialog=>{assert.match(dialog.message(),/cambios sin guardar/);await dialog.dismiss();});
      await page.locator('#leave-draft').click();await dismissed;assert.equal(new URL(page.url()).pathname,'/');await page.evaluate(()=>document.getElementById('leave-draft').remove());
      await page.getByText('Fecha, cliente y nota').click();await page.getByLabel('Fecha de venta',{exact:true}).fill('2025-09-12');
      await page.getByRole('note').filter({hasText:'Venta anterior'}).waitFor();
      await pick('Uno más de SYNTHETIC PRODUCT');assert.equal(await field('quantity').inputValue(),'2');
      await pick('Uno más de SYNTHETIC PRODUCT');await page.getByRole('alert').filter({hasText:'No alcanza el stock'}).waitFor();assert.equal(await field('quantity').inputValue(),'2');
      // One payment: always the whole sale, at the price of that way of paying.
      assert.deepEqual([await values('unitPrice'),await values('paymentMethod'),await values('paymentAmount')],[['75.00'],['cash'],['150']]);assert.equal(await submit.isEnabled(),true);
      await pick('Débito');assert.deepEqual([await values('unitPrice'),await values('paymentAmount')],[['100.00'],['200']]);
      await pick('Efectivo');assert.deepEqual(await values('paymentAmount'),['150']);
      // Split: what is typed stays and the other part takes the rest.
      await pick('Dividir el pago');assert.deepEqual(await values('paymentMethod'),['cash','transfer']);assert.equal(await submit.isDisabled(),true);
      await page.waitForFunction(()=>document.activeElement.getAttribute('name')==='paymentAmount');await page.keyboard.type('100');
      assert.deepEqual(await values('paymentAmount'),['100','50']);assert.equal(await submit.isEnabled(),true);
      await field('paymentMethod').nth(1).selectOption('debit');
      assert.deepEqual([await values('unitPrice'),await values('paymentAmount')],[['100.00'],['100','100']]);
      await page.getByText('toda la venta va a precio de lista').waitFor();
      await field('paymentAmount').nth(1).fill('60');await page.getByText(/Falta cobrar/).waitFor();assert.equal(await submit.isDisabled(),true);
      await pick('Sumar a Débito');assert.deepEqual(await values('paymentAmount'),['100','100']);
      await field('paymentAmount').nth(1).fill('160');await page.getByText(/lo cobrado supera el total/).waitFor();assert.equal(await submit.isDisabled(),true);
      await field('paymentAmount').nth(1).fill('100');
      const key=await field('idempotencyKey').inputValue();await submit.click();await page.getByRole('alert').filter({hasText:'Precio actualizado'}).waitFor();
      assert.deepEqual(await page.evaluate(()=>[window.lastItems,window.lastMethods]),[['100.00'],['cash','debit']]);
      assert.equal(await field('idempotencyKey').inputValue(),key);
      await pick('Actualizar precios y stock');assert.equal(await page.evaluate(()=>window.refreshes),1);
      await field('paymentMethod').nth(1).selectOption('transfer');await field('paymentAmount').nth(1).fill('50');
      await page.evaluate(()=>{window.rejectSynthetic=false});await submit.click();
      await page.getByRole('status').filter({hasText:'Venta cobrada'}).waitFor({timeout:5000});
      assert.match(await page.getByRole('status').innerText(),/150[\s\S]*Efectivo[\s\S]*100[\s\S]*Transferencia[\s\S]*50/);
      assert.equal(await page.evaluate(()=>window.submitted.length),2);assert.deepEqual(errors,[]);
      await pick('Registrar otra venta');
      assert.notEqual(await field('idempotencyKey').inputValue(),key);assert.equal(await field('productId').count(),0);
      await search.fill('TEST-100');await page.getByRole('option',{name:/SYNTHETIC PRODUCT/}).click();
      // A price by hand does not move with the way of paying.
      await pick('Cambiar precio');await page.waitForFunction(()=>document.activeElement.getAttribute('name')==='saleUnitPrice');
      await field('saleUnitPrice').fill('');assert.equal(await page.getByLabel('Total de la venta').innerText(),'—');assert.equal(await submit.isDisabled(),true);
      await field('saleUnitPrice').fill('68,50');assert.deepEqual(await values('paymentAmount'),['68,50']);
      assert.match(await page.getByLabel('Subtotal de SYNTHETIC PRODUCT').innerText(),/68,50/);assert.match(await page.getByLabel('Total de la venta').innerText(),/68,50/);
      for(const [method,label] of [['transfer','Transferencia'],['credit','Crédito'],['qr','QR'],['cash','Efectivo']]){
        await pick(label);assert.deepEqual(await values('paymentMethod'),[method]);
        assert.deepEqual(await values('unitPrice'),[method==='transfer'||method==='cash'?'75.00':'100.00']);
        assert.deepEqual([await values('saleUnitPrice'),await values('paymentAmount')],[['68,50'],['68,50']]);
      }
      await pick('Cerrar');assert.deepEqual(await values('saleUnitPrice'),['68,50']);assert.equal(await submit.isEnabled(),true);
      await page.getByText('Fecha, cliente y nota').click();await field('customerName').fill('Cliente de prueba');await field('notes').fill('Para regalo');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(process.env.SFSTORE_TEST_ARTIFACT_DIR)await page.screenshot({path:join(process.env.SFSTORE_TEST_ARTIFACT_DIR,`store-sale-agreed-${viewport.width}.png`),fullPage:true,animations:'disabled'});
      await submit.click();await page.getByRole('status').filter({hasText:'Venta cobrada'}).waitFor();
      const [first,,last]=await page.evaluate(()=>window.submitted);
      assert.equal(first.saleDate,'2025-09-12');
      assert.deepEqual([last.saleUnitPrice,last.unitPrice,last.paymentAmount,last.customerName,last.notes],['68,50','75.00','68,50','Cliente de prueba','Para regalo']);
      assert.equal(await page.evaluate(()=>window.refreshes),2);assert.deepEqual(errors,[]);
      await context.close();
    }
    const prefilled=await browser.newPage({viewport:{width:390,height:844}});await prefilled.goto(base+'?prefill=1');
    assert.equal(await prefilled.locator('input[name="productId"]').inputValue(),'11111111-1111-4111-8111-111111111111');
    assert.equal(await prefilled.locator('input[name="quantity"]').inputValue(),'1');
    assert.equal(await prefilled.locator('input[name="paymentAmount"]').inputValue(),'75');
    await prefilled.getByRole('button',{name:'Quitar SYNTHETIC PRODUCT',exact:true}).click();
    assert.equal(await prefilled.locator('input[name="productId"]').count(),0);assert.equal(await prefilled.locator('input[name="paymentAmount"]').inputValue(),'');
    await prefilled.close();
  } finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));assert.ok(dir.startsWith(join(tmpdir(),'sfstore-sales-ui-')));rmSync(dir,{recursive:true,force:true});}
});
