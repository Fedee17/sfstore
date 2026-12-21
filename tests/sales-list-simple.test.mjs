import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildSalesWorkspace} from '../lib/admin/sales-workspace.ts';
import {historyListHref} from '../lib/admin/history-navigation.ts';
import {readCustomerNames} from '../lib/admin/sales-customers.ts';

const policy={version:'synthetic',excludedOrderIds:['fixture'],excludedProductIds:[],excludedCategoryIds:[],excludedPurchaseIds:[],sourceBatches:[],imputedPurchases:[],exclusionCoverage:'reviewed_complete'};
function fixture(){
  const snapshot={orders:[],saleLines:[],payments:[],purchases:[],purchaseLines:[],provenance:[],products:[],batches:[]},names=new Map();
  function sale(id,{day='2026-11-07',name='Mate',total=100,paid=total,channel='store',historical=false,status,client}={}){
    const state=status??(paid>=total?'paid':paid>0?'partial':'pending');
    snapshot.orders.push({id,order_number:'V-'+id,channel,status:state,payment_status:state,historical_import:historical,historical_occurred_on:historical?day:null,affects_inventory:!historical,created_at:day+'T15:00:00Z',subtotal:total,discount:0,shipping_cost:0,total,cost_snapshot_policy:null});
    snapshot.saleLines.push({id:'l-'+id,order_id:id,product_id:'p',product_name:name,category_name:'Mates',quantity:1,unit_price:total,subtotal:total,list_unit_price_snapshot:null,unit_cost_snapshot:null});
    if(paid)snapshot.payments.push({id:'p-'+id,order_id:id,method:'cash',store_payment_method:'cash',status:'approved',amount:paid,paid_at:day+'T15:00:00Z'});
    if(client)names.set(id,client);
  }
  return{sale,names,run:(options={},month='2026-11',customers=names)=>buildSalesWorkspace(snapshot,{kind:'sales',...options},month,policy,customers)};
}
const ids=result=>result.sales.map(sale=>sale.id);

test('without filters the list shows the chosen month, newest first, mixing system and Excel sales',()=>{
  const f=fixture();f.sale('old',{day:'2026-10-30'});f.sale('a',{day:'2026-11-03'});f.sale('excel',{day:'2026-11-05',historical:true});f.sale('b',{day:'2026-11-09'});
  assert.deepEqual(ids(f.run()),['b','excel','a']);
  assert.deepEqual(ids(f.run({},'2026-10')),['old']);
  assert.equal(f.run().everyDate,false);
});
test('searching or asking for debts looks across every date',()=>{
  const f=fixture();f.sale('old',{day:'2026-08-01',name:'Térmo',paid:40});f.sale('new',{name:'Termo'});f.sale('other');
  assert.deepEqual(ids(f.run({search:'termo'})),['new','old']);
  assert.equal(f.run({search:'termo'}).everyDate,true);
  assert.deepEqual(ids(f.run({pending:true})),['old']);
  assert.equal(f.run({pending:true}).filteredPendingCents,6000);
  assert.deepEqual(ids(f.run({allDates:true})),['new','other','old']);
  assert.deepEqual(ids(f.run({search:'termo',from:'2026-11-01'})),['new']);
  assert.deepEqual(ids(f.run({date:'2026-08-01'})),['old']);
});
test('clients are found by name without accents; a failed name read is reported, not hidden',()=>{
  const f=fixture();f.sale('a',{client:'Lucía Ferreyra'});f.sale('b',{client:'Diego Paz'});
  const result=f.run({search:'LUCIA'});
  assert.deepEqual(ids(result),['a']);assert.equal(result.customers.get('a'),'Lucía Ferreyra');assert.equal(result.customersRead,true);
  assert.equal(f.run({search:'lucia'},'2026-11',null).customersRead,false);
});
test('debts add store sales and encargos of every month, oldest first; web and Excel are told apart',()=>{
  const f=fixture();f.sale('nov',{total:100,paid:30});f.sale('aug',{day:'2026-08-02',channel:'order',total:50,paid:0});
  f.sale('web',{channel:'web',total:900,paid:0});f.sale('excel',{historical:true,total:700,paid:0});f.sale('back',{status:'refunded',paid:0});f.sale('fixture',{total:999,paid:0});
  const {debts}=f.run();
  assert.deepEqual(debts.sales.map(sale=>sale.id),['aug','nov']);
  assert.equal(debts.totalCents,12000);assert.equal(debts.web,1);assert.equal(debts.excel,1);
  assert.deepEqual(ids(f.run({pending:true})).sort(),['aug','excel','nov','web']);
});
test('each day shows its collected total, and «Ver más» adds twenty without losing the first ones',()=>{
  const f=fixture();for(let i=10;i<35;i++)f.sale('s'+i);f.sale('owed',{paid:0});
  const first=f.run(),second=f.run({page:2});
  assert.equal(first.sales.length,20);assert.equal(second.sales.length,26);assert.equal(second.total,26);
  assert.equal(first.dayCents.get('2026-11-07'),250000);assert.equal(first.filteredCents,260000);
});
test('links keep every filter so going back returns to the same list',()=>{
  const href=historyListHref({kind:'sales',search:'mate',pending:true,allDates:true,month:'2026-11'},2);
  for(const part of ['search=mate','pending=1','period=all','month=2026-11','page=2'])assert.ok(href.includes(part),part);
  assert.ok(!historyListHref({kind:'purchases'}).includes('pending'));
});
test('client names are read page by page and never returned half read',async()=>{
  const pages=[[{id:'a',customer_name:' Ana ',sale_name:null},{id:'b',customer_name:null,sale_name:'Beto'}],[{id:'c',customer_name:'',sale_name:null}],[]];
  const asked=[];const names=await readCustomerNames(async after=>{asked.push(after);return pages.shift();});
  assert.deepEqual([...names],[['a','Ana'],['b','Beto']]);assert.deepEqual(asked,[null,'b','c']);
  await assert.rejects(readCustomerNames(async()=>[{id:'a',customer_name:'x',sale_name:null}]),/COMMERCIAL_NON_MONOTONIC_PAGE/);
});
