import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as money from '../lib/products/admin-price-calculation.ts';
import * as policy from '../lib/products/admin-product-policy.ts';
import * as pricing from '../lib/products/commercial-pricing.ts';
import * as usdPricing from '../lib/usd-pricing.ts';
import * as yaraPolicy from '../lib/products/yara-rosa-consolidation.ts';
import { ProductSaveError } from '../lib/products/atomic-save.ts';

test('strict monetary validation rejects invalid precision, signs, exponents and overflow',()=>{
  for(const value of ['', '-1', 'NaN','Infinity','1e3','1.001','1,234.56','10000000000'])assert.throws(()=>money.parseAdminMoneyCents(value));
  assert.equal(money.parseAdminMoneyCents('12,30'),BigInt(1230));
  assert.equal(money.parseAdminMoneyCents('9999999999.99'),BigInt('999999999999'));
});

function serverFixture(options={}){
  const plans=[],requests=[];
  const existing={id:'00000000-0000-4000-8000-000000000001',slug:'prueba',status:'active',category_id:'00000000-0000-4000-8000-000000000002',cost:10000,cost_source_purchase_item_id:null,historical_identity:false,family_id:options.family?'family':null,
    price:options.family?15600:21999,transfer_price:options.family?13500:16500,cost_usd:options.usd?6.5:null,markup_percent:options.markup??(options.usd?50:null)};
  const client={from(table){return {select(){return this},eq(){return this},async single(){return {data:{name:options.name??'Perfume',categories:{slug:options.category??'perfumes'},product_attributes:[{name:'Tipo',value:options.type??'Perfumes'}]},error:null}},async maybeSingle(){return {data:table==='categories'?{name:'Perfumes',slug:options.category??'perfumes'}:table==='products'?existing:null,error:null}}}}};
  const mocks={
    '@/lib/products/admin-price-calculation':money,
    '@/lib/products/commercial-pricing':pricing,
    '@/lib/usd-pricing':usdPricing,
    '@/lib/products/admin-product-policy':policy,
    '@/lib/products/yara-rosa-consolidation':yaraPolicy,
    '@/lib/products/atomic-save':{ProductSaveError},
    '@/lib/admin-session':{requireAdminActionSession:async()=>{}},
    '@/lib/supabase/server':{getSupabaseAdminClient:()=>client},
    '@/lib/uploads/limits':{assertUploadFormData:()=>{}},
    '@/lib/products/slug':{slugifyProductValue:v=>v},
    '@/lib/catalog/attribute-config':{getAttributeFieldsForCategory:()=>[],CATALOG_ATTRIBUTE_KEYS:{volume:'contenido'},getCatalogAttributeFieldMarker:key=>`catalog_attribute_${key}_field`},
    '@/lib/product-taxonomy':{PRODUCT_ATTRIBUTE_NAMES:{brand:'Marca',type:'Tipo'}},
    '@/lib/products/auto-descriptions':{getAutoDescriptions:()=>({}),applyAutoDescriptionFallbacks:p=>p},
    '@/lib/catalog/public-catalog-revalidation':{revalidateProducts:()=>{},revalidateAfterWrite:()=>{}},
    '@/services/product-save':{
      fingerprintProductSubmission:async()=> 'hash',
      createProductSaveService:request=>{requests.push(request);return {
        version:async()=> options.stale?'b'.repeat(64):'a'.repeat(64),
        buildImages:async()=>({images:null,uploads:[]}),
        save:async build=>{const plan=await build();plans.push(plan);return {plan,result:{version:'c'.repeat(64),product:{id:request.productId,...plan.payload.product,updated_at:'synthetic'}}}}
      }}
    }
  };
  const code=ts.transpileModule(readFileSync(new URL('../app/admin/productos/actions.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const actions={};new Function('require','exports',code)(id=>mocks[id]??{},actions);
  const form=({price='21999',special='16500',cost='10000',markup,type='Perfumes'}={})=>{
    const f=new FormData();for(const [key,value]of Object.entries({productId:existing.id,categoryId:existing.category_id,name:'Prueba',slug:'prueba',shortDescription:'Prueba',description:'Prueba',status:'active',price,transferPrice:special,cost,operationKey:'00000000-0000-4000-8000-000000000003',expectedVersion:'a'.repeat(64),cashPriceApproval:'calculator',type}))f.set(key,value);
    if(markup!==undefined)f.set('markupPercent',markup);return f;
  };
  return {actions,plans,requests,form};
}
test('actual server create/update actions save a hand-set pair without a % through the existing atomic save',async()=>{
  for(const action of ['createProduct','updateProduct']){
    const f=serverFixture();const r=await f.actions[action]({},f.form({price:'30700',special:'23000',markup:''}));
    assert.equal(r.status,'success',JSON.stringify(r));assert.equal(f.plans.length,1);
    assert.equal(f.plans[0].payload.product.price,30700);assert.equal(f.plans[0].payload.product.transfer_price,23000);
    assert.equal(f.plans[0].payload.product.cost,10000);assert.equal(f.plans[0].payload.product.markup_percent,null);
    assert.equal(f.plans[0].payload.product.cash_price_approved,true);
    assert.equal(f.requests[0].expectedVersion,action==='updateProduct'?'a'.repeat(64):null);
  }
});
test('actual server preserves manual exceptions and prices when saving unrelated or cost-only edits',async()=>{
  const f=serverFixture();const r=await f.actions.updateProduct({},f.form({cost:'20000'}));
  assert.equal(r.status,'success',JSON.stringify(r));assert.equal(f.plans[0].payload.product.price,21999);assert.equal(f.plans[0].payload.product.transfer_price,16500);assert.equal(f.plans[0].payload.product.cost,20000);
});
test('actual server rejects malformed money and malformed % before a save is prepared',async()=>{
  for(const input of [{price:'1.001'},{special:'NaN'},{cost:'-1'},{markup:'1.234'},{markup:'-1'},{markup:'10000.01'},{markup:'40%'}]){
    const f=serverFixture();assert.equal((await f.actions.updateProduct({},f.form(input))).status,'error');assert.equal(f.plans.length,0);assert.equal(f.requests.length,0);
  }
});
test('stale edits and a family SKU list typed by hand do not commit a save plan',async()=>{
  for(const options of [{stale:true},{family:true}]){
    const f=serverFixture(options);const r=await f.actions.updateProduct({},f.form({price:'22000',special:'13500'}));assert.equal(r.status,'error');assert.match(r.message,options.stale?/cambio/:/familia/);assert.equal(f.plans.length,0);
  }
});

// Owner decision 21/12/2026: with a cost and its %, the server prices the product itself; typed prices are ignored.
test('with a cost and a %, the server derives contado and lista and saves the %',async()=>{
  for(const action of ['createProduct','updateProduct']){
    const f=serverFixture();const r=await f.actions[action]({},f.form({cost:'66700',markup:'40',price:'1',special:'1'}));
    assert.equal(r.status,'success',JSON.stringify(r));const product=f.plans[0].payload.product;
    assert.deepEqual([product.transfer_price,product.price,product.markup_percent,product.cost],[93400,pricing.listPriceFromCash(93400),40,66700]);
    assert.equal('cash_price_approved' in product,false,'the database approves what it derives');
  }
});
test('a save without the % field keeps the stored % and still prices from the new cost',async()=>{
  const f=serverFixture({markup:50});const r=await f.actions.updateProduct({},f.form({cost:'2000',price:'1',special:'1'}));
  assert.equal(r.status,'success',JSON.stringify(r));const product=f.plans[0].payload.product;
  assert.equal('markup_percent' in product,false);assert.deepEqual([product.transfer_price,product.price],[3000,pricing.listPriceFromCash(3000)]);
});
test('a family SKU with a % writes its stored prices so the family check passes; the database derives its own list',async()=>{
  const f=serverFixture({family:true});const r=await f.actions.updateProduct({},f.form({cost:'20000',markup:'40',price:'1',special:'1'}));
  assert.equal(r.status,'success',JSON.stringify(r));const product=f.plans[0].payload.product;
  assert.deepEqual([product.price,product.transfer_price,product.markup_percent,product.cost],[15600,13500,40,20000]);
});
test('a dollar product keeps its MEP cost and takes no % from the sheet',async()=>{
  const ok=serverFixture({usd:true});const r=await ok.actions.updateProduct({},ok.form({cost:'99999',price:'1',special:'1'}));
  assert.equal(r.status,'success',JSON.stringify(r));const product=ok.plans[0].payload.product;
  assert.deepEqual([product.cost,product.transfer_price,product.price],[10000,15000,pricing.listPriceFromCash(15000)]);
  const tampered=serverFixture({usd:true});const t=await tampered.actions.updateProduct({},tampered.form({markup:'10'}));
  assert.equal(t.status,'error');assert.match(t.message,/Dólar/);assert.equal(tampered.plans.length,0);
});
