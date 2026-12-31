import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {CONSUMER_COMPLAINTS_URL,WITHDRAWAL_DAYS,createWithdrawalCode,buildWithdrawalMessage,validateWithdrawalRequest} from '../lib/legal/consumer.ts';

const source=(path)=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('withdrawal code is dated, readable and unique per request',()=>{
  const bytes=[0,1,2,3,4,5];
  const code=createWithdrawalCode(new Date('2026-11-30T02:00:00Z'),bytes);
  // Argentina date (UTC-3): the night of the 29th still belongs to the 29th.
  assert.equal(code,'ARR-261129-ABCDEF');
  assert.match(createWithdrawalCode(new Date(),[31,30,29,28,27,26]),/^ARR-\d{6}-[A-Z2-9]{6}$/);
  assert.notEqual(createWithdrawalCode(new Date(),[1,2,3,4,5,6]),createWithdrawalCode(new Date(),[6,5,4,3,2,1]));
});

test('the request asks only for a name; order and product are optional, and nothing else is required',()=>{
  assert.deepEqual(validateWithdrawalRequest({name:'  Ana  Pérez ',order:'',product:'',comment:''}),{ok:true,value:{name:'Ana Pérez',order:'',product:'',comment:''}});
  assert.equal(validateWithdrawalRequest({name:'A',order:'',product:'',comment:''}).ok,false);
  assert.equal(validateWithdrawalRequest({name:'x'.repeat(121),order:'',product:'',comment:''}).ok,false);
  assert.equal(validateWithdrawalRequest({name:'Ana',order:'x'.repeat(41),product:'',comment:''}).ok,false);
  assert.equal(validateWithdrawalRequest({name:'Ana',order:'',product:'',comment:'x'.repeat(501)}).ok,false);
});

test('the WhatsApp message carries the code and the data the buyer typed',()=>{
  const message=buildWithdrawalMessage('ARR-261129-ABCDEF',{name:'Ana Pérez',order:'SF-1024',product:'Mate Imperial',comment:''});
  assert.match(message,/Botón de arrepentimiento/);
  assert.match(message,/Código: ARR-261129-ABCDEF/);
  assert.match(message,/Nombre: Ana Pérez/);
  assert.match(message,/Pedido: SF-1024/);
  assert.match(message,/Producto: Mate Imperial/);
  assert.doesNotMatch(buildWithdrawalMessage('ARR-261129-ABCDEF',{name:'Ana',order:'',product:'',comment:''}),/Pedido:|Producto:|Comentario:/);
});

test('legal constants follow Ley 24.240 art. 34 and Res. 274/2021',()=>{
  assert.equal(WITHDRAWAL_DAYS,10);
  assert.equal(CONSUMER_COMPLAINTS_URL,'https://www.argentina.gob.ar/produccion/defensadelconsumidor/formulario');
});

test('every public page shows the footer with the withdrawal button and the consumer complaints link; admin does not',()=>{
  const layout=source('app/layout.tsx');
  assert.match(layout,/<SiteFooter \/>/);
  const footer=source('components/site-footer.tsx');
  assert.match(footer,/pathname\?\.startsWith\("\/admin"\)/);
  assert.match(footer,/href="\/arrepentimiento"/);
  assert.match(footer,/Botón de arrepentimiento/);
  assert.match(footer,/Defensa de las y los Consumidores\. Para reclamos\./);
  assert.match(footer,/Ingrese aquí/);
  assert.match(footer,/href=\{CONSUMER_COMPLAINTS_URL\}/);
});

test('the withdrawal page needs no account, shows the code on screen and sends it by WhatsApp',()=>{
  const page=source('app/arrepentimiento/page.tsx');
  assert.match(page,/WITHDRAWAL_DAYS/);
  assert.doesNotMatch(page,/requireAdminSession|getCheckoutSession|login/i);
  const form=source('components/withdrawal-form.tsx');
  assert.match(form,/crypto\.getRandomValues/);
  assert.match(form,/buildWhatsAppUrl\(buildWithdrawalMessage\(/);
  // The buyer knows before tapping that the request goes by WhatsApp.
  assert.ok(form.indexOf('Se abre WhatsApp con tu solicitud')>0&&form.indexOf('Se abre WhatsApp con tu solicitud')<form.indexOf('<button type="submit"'));
  assert.match(form,/role="status"/);
});
