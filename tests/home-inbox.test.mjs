import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {buildHomeInbox,RESERVATION_WARNING_HOURS} from '../lib/admin/home-inbox.ts';

const source=(path)=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const order=(id,status,estimated_date=null)=>({id,status,estimated_date});
const reservation=(expires_at,reported=false)=>({expires_at,reported});
const NOW='2026-11-27T12:00:00.000Z';
const product=(id,status,patch={})=>({id,name:id,slug:id,status,price:100,cost:50,stock:1,product_images:[{url:'x.webp'}],...patch});

test('lists only what needs attention, most urgent first, with the filtered link',()=>{
  const inbox=buildHomeInbox({checkout:{deliver:0,quotes:0},today:'2026-11-27',now:NOW,reservations:[reservation('2026-11-27T15:00:00.000Z')],
    orders:[order('late','ordered','2026-11-20'),order('due','pending','2026-11-27'),order('ready','ready'),order('done','delivered','2026-11-01')],
    coverage:new Map([['a',{risk:true}],['b',{risk:false}],['c',{risk:true}]]),
    products:[product('ok','active'),product('nophoto','active',{product_images:[]}),product('draft','draft',{product_images:[]})]});
  assert.deepEqual(inbox.items.map(i=>[i.key,i.tone,i.count,i.href]),[
    ['overdue-orders','critical',1,'/admin/pedidos'],
    ['stock-risk','warning',2,'/admin/inventario?stock=risk'],
    ['ready-orders','warning',1,'/admin/pedidos?status=ready'],
    ['expiring-reservations','warning',1,'/admin/checkout?view=orders'],
    ['incomplete-products','info',1,'/admin/productos?review=incomplete&status=active'],
  ]);
  assert.deepEqual(inbox.unavailable,[]);
});

test('an order due today is not overdue; delivered and cancelled never count',()=>{
  const inbox=buildHomeInbox({checkout:{deliver:0,quotes:0},today:'2026-11-27',now:NOW,reservations:[],orders:[order('today','ordered','2026-11-27'),order('x','cancelled','2026-11-01')],coverage:new Map(),products:[]});
  assert.deepEqual(inbox.items,[]);
});

test('a failed source is reported as unavailable instead of a zero',()=>{
  const inbox=buildHomeInbox({checkout:{deliver:0,quotes:0},today:'2026-11-27',now:NOW,reservations:null,orders:null,coverage:null,products:[product('nophoto','active',{product_images:[]})]});
  assert.deepEqual(inbox.items.map(i=>i.key),['incomplete-products']);
  assert.deepEqual(inbox.unavailable,['encargos','reservas web','stock']);
});

test('warns about web reservations that expire within six hours and still have no payment notice',()=>{
  const inbox=buildHomeInbox({checkout:{deliver:0,quotes:0},today:'2026-11-27',now:NOW,orders:[],coverage:new Map(),products:[],reservations:[
    reservation('2026-11-27T12:30:00.000Z'),reservation('2026-11-27T18:00:00.000Z'),
    reservation('2026-11-27T18:00:00.001Z'),reservation('2026-11-27T11:59:59.000Z'),reservation('2026-11-27T13:00:00.000Z',true)]});
  assert.deepEqual(inbox.items.map(i=>[i.key,i.count,i.title]),[['expiring-reservations',2,'2 reservas web vencen en menos de 6 horas']]);
  const one=buildHomeInbox({checkout:{deliver:0,quotes:0},today:'2026-11-27',now:NOW,orders:[],coverage:new Map(),products:[],reservations:[reservation('2026-11-27T13:00:00.000Z')]});
  assert.equal(one.items[0].title,'1 reserva web vence en menos de 6 horas');
  assert.match(one.items[0].detail,/no pagó ni avisó el pago/);
});

test('orders say who is waiting, with the date when it is late',()=>{
  const named=(id,status,date,customer_name)=>({...order(id,status,date),customer_name});
  const inbox=buildHomeInbox({checkout:{deliver:0,quotes:0},today:'2026-11-27',now:NOW,reservations:[],coverage:new Map(),products:[],orders:[
    named('1','ordered','2026-11-20','Cliente Uno'),named('2','ready',null,'Cliente Dos'),named('3','ready',null,'Cliente Tres'),named('4','ready',null,'Cliente Cuatro'),named('5','ready',null,'Cliente Cinco')]});
  assert.equal(inbox.items.find(i=>i.key==='overdue-orders').detail,'Cliente Uno, para el 20/11');
  assert.equal(inbox.items.find(i=>i.key==='ready-orders').detail,'Cliente Dos · Cliente Tres · Cliente Cuatro y 1 más');
});

test('sales of today with amounts that do not add up become a task',()=>{
  const base={checkout:{deliver:0,quotes:0},today:'2026-11-27',now:NOW,reservations:[],coverage:new Map(),products:[],orders:[]};
  assert.deepEqual(buildHomeInbox({...base,salesToReview:1}).items.map(i=>[i.key,i.title,i.href]),[['sales-review','Revisar los importes de 1 venta de hoy','/admin/ventas']]);
  assert.deepEqual(buildHomeInbox({...base,salesToReview:0}).items,[]);
});

test('reads expiring reservations without touching checkout writes, and fails closed on a partial read',()=>{
  const service=source('services/checkout-manual-admin.ts');
  const block=service.slice(service.indexOf('export async function listExpiringCheckoutReservations'),service.indexOf('export async function listShippingQuotationRequests'));
  assert.match(block,/await requireAdminActionSession\(\)/);
  assert.match(block,/\.eq\("state", "pending"\)/);
  assert.match(block,/count !== data\.length/);
  assert.doesNotMatch(block,/\.(rpc|update|insert|delete|upsert)\(/);
  assert.equal(RESERVATION_WARNING_HOURS,6);
});

test('home streams the inbox and keeps web payment shortcuts as links only',()=>{
  const page=source('app/admin/page.tsx');
  assert.match(page,/<Suspense fallback=\{<InboxFallback\/>\}><HomeInbox salesToReview=\{data\?\.reviewCount \?\? 0\}\/><\/Suspense>/);
  assert.doesNotMatch(page,/title="Pedidos web por entregar"/);
  assert.match(source('lib/admin/home-inbox.ts'),/key: "web-deliveries", tone: "warning", count: deliver, href: "\/admin\/checkout"/);
  const inbox=source('components/admin/home-inbox.tsx');
  assert.match(inbox,/getStockCoverage\(\)\.catch\(\(\) => null\)/);
  assert.match(inbox,/No pudimos revisar/);
  assert.match(inbox,/listExpiringCheckoutReservations\(until\)\.catch\(\(\) => null\)/);
  assert.match(inbox,/countCheckoutInboxes\(\)\.catch\(\(\) => null\)/);
  assert.doesNotMatch(inbox,/confirm|release|reject|approve|resolve|authorize/i);
  assert.match(page,/Revisando encargos, pedidos web, reservas, stock y fichas/);
});
