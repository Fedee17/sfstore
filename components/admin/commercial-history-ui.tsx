import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import {historyListHref,safeHistoryReturnPath} from "@/lib/admin/history-navigation";
import type { DateQuality, Money, PurchaseFact, SaleFact } from "@/lib/commercial-reporting/contracts";
import type { CommercialListOptions } from "@/lib/commercial-reporting/list-reader";

export const displayMoney=(value:Money|null|undefined)=>value==null?"Costo no disponible":adminMoney(Number(value));
export const displayCents=(value:number)=>adminMoney(value/100);
export function displayDate(value:string){return new Intl.DateTimeFormat("es-AR",{timeZone:"UTC"}).format(new Date(value+"T00:00:00Z"));}
export const paymentLabels:Record<string,string>={pending:"Pendiente",partial:"Pago parcial",paid:"Pagada",approved:"Aprobado",refunded:"Reintegrada",rejected:"Rechazado"};
const methodLabels:Record<string,string>={cash:"Efectivo",transfer:"Transferencia",card:"Tarjeta (sin especificar)",debit:"Débito",credit:"Crédito",qr:"QR",other:"Otro",mercadopago:"Mercado Pago"};
export function DateQualityLabel({quality}:{quality:DateQuality}){
  return quality==="imputed"?<span className="font-semibold text-sf-warning">Fecha imputada</span>:quality==="unknown"?<span>Procedencia de fecha no verificada</span>:null;
}
export function OriginLabel({historical,excluded=false}:{historical:boolean;excluded?:boolean}){
 return <span className="rounded-full bg-sf-olive-soft px-2.5 py-0.5 text-xs font-semibold text-sf-deep">{historical?"Histórico · Excel":"Actual"}{excluded?" · Prueba excluida de métricas":""}</span>;
}
export type HistoryParams={searchParams?:Promise<Record<string,string|string[]|undefined>>};
export function scalar(value:string|string[]|undefined){return typeof value==="string"?value:"";}
export function listOptions(kind:"sales"|"purchases",params:Record<string,string|string[]|undefined>):CommercialListOptions{
 const origin=scalar(params.origin),channel=scalar(params.channel),page=Number(scalar(params.page)||1);
 return{kind,origin:origin==="current"||origin==="historical"?origin:"all",page,
  channel:channel==="store"||channel==="web"||channel==="order"?channel:"all",paymentStatus:"",date:scalar(params.date),search:scalar(params.search),from:scalar(params.from),to:scalar(params.to),month:scalar(params.month)};
}
export function HistoryFilters({options}:{options:CommercialListOptions}){
 const field="grid gap-2 text-sm font-semibold",input="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal";
 return <form className={"mt-3 grid gap-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:grid-cols-2 sm:items-end "+(options.kind==="sales"?"lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]":"lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]")}>
  {options.month?<input type="hidden" name="month" value={options.month}/>:null}
  <label className={field+" sm:col-span-2 lg:col-span-1"}>{options.kind==="sales"?"Producto o número de venta":"Producto o proveedor"}<input name="search" defaultValue={options.search??""} maxLength={100} className={input} placeholder="Escribí para buscar" /></label>
  <label className={field}>Origen<select className={input} name="origin" defaultValue={options.origin??"all"}><option value="all">Todos</option><option value="current">Actuales</option><option value="historical">Históricos</option></select></label>
  {options.kind==="sales"?<>
   <label className={field}>Canal<select className={input} name="channel" defaultValue={options.channel??"all"}><option value="all">Todos</option><option value="store">Local (actual e histórico)</option><option value="web">Web</option><option value="order">Pedido</option></select></label>
  </>:null}
  <label className={field}>Desde<input type="date" name="from" defaultValue={options.from||options.date||""} className={input}/></label>
  <label className={field}>Hasta<input type="date" name="to" defaultValue={options.to||options.date||""} className={input}/></label>
  <button className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong">Filtrar</button>
 </form>;
}
const pager="inline-flex min-h-11 items-center rounded-xl border border-sf-border bg-sf-surface px-4 font-semibold text-sf-olive hover:border-sf-olive/40";
export function HistoryPagination({page,pages,total,options}:{page:number;pages:number;total:number;options:CommercialListOptions}){
 function href(next:number){return historyListHref(options,next);}
 return <nav aria-label="Paginación del historial" className="mt-6 flex flex-wrap items-center justify-between gap-4 text-sm">
  <p className="text-sf-muted">{total} registros · Página {page} de {pages}</p><div className="flex gap-2">{page>1?<Link className={pager} href={href(page-1)}>Anterior</Link>:null}{page<pages?<Link className={pager} href={href(page+1)}>Siguiente</Link>:null}</div>
 </nav>;
}
export function HistoricalDetail({sale,purchase,returnTo}:{sale?:SaleFact;purchase?:PurchaseFact;returnTo?:string}){
 const fact=sale??purchase!;const kind=sale?"ventas":"compras";
 const title=sale?`Venta histórica ${sale.original.order_number??""}`:purchase!.original.supplier_name_snapshot??"Compra histórica";
 const provenance=fact.provenance;
 const panel="min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface";
 const row="grid min-w-0 gap-2 border-t border-sf-border/70 px-4 py-3.5 text-sm first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4";
 const amount=(label:string,value:string)=><span className="flex justify-between gap-3 sm:justify-end"><span className="text-sf-muted">{label}</span><strong>{value}</strong></span>;
 return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
  <Link href={returnTo?safeHistoryReturnPath(returnTo,sale?"sales":"purchases"):`/admin/${kind}?origin=historical`} className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-sf-olive hover:underline"><AdminIcon name="chevron" className="size-4 rotate-90"/>Volver a {kind}</Link>
  <div className="mt-2 flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h1 className="break-words text-3xl font-semibold tracking-tight">{title}</h1><p className="mt-1 text-sm text-sf-muted">{displayDate(fact.occurredOn)} <DateQualityLabel quality={fact.dateQuality}/>{provenance?<> · Excel: {provenance.source_sheet}, fila {provenance.source_row}</>:null}</p></div><OriginLabel historical excluded={fact.excluded}/></div>
  <p role="note" className="mt-4 rounded-xl bg-sf-olive-soft px-4 py-2.5 text-sm text-sf-deep">Solo lectura: no modifica pagos ni stock, y los importes originales no se recalculan.</p>
  <div className="mt-6 grid gap-3 sm:grid-cols-3">
   <section className={panel+" p-5"}><h2 className="text-sm text-sf-muted">Total</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{displayCents(fact.totalCents)}</p></section>
   {sale?<><section className={panel+" p-5"}><h2 className="text-sm text-sf-muted">Pagos aprobados</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{displayCents(sale.approvedCents)}</p></section><section className={panel+" p-5"}><h2 className="text-sm text-sf-muted">Saldo según registros</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{displayCents(sale.pendingCents)}</p></section></>
   :<><section className={panel+" p-5"}><h2 className="text-sm text-sf-muted">Subtotal proveedor</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{displayMoney(purchase!.original.supplier_subtotal)}</p></section><section className={panel+" p-5"}><h2 className="text-sm text-sf-muted">Envío registrado</h2><p className="mt-2 text-3xl font-semibold tracking-tight">{displayMoney(purchase!.original.shipping_cost)}</p></section></>}
  </div>
  {sale?<p className="mt-2 text-xs text-sf-muted">No hay datos suficientes para reconstruir el precio de lista y el descuento originales.</p>:null}
  <h2 className="mt-8 text-lg font-semibold">Productos</h2>
  <section className={panel+" mt-3 overflow-hidden"} aria-label="Productos históricos">
   {sale?sale.lines.map(item=><div key={item.id} className={row}><div className="min-w-0"><p className="break-words font-semibold">{item.product_name}</p><p className="text-sf-muted">{item.quantity} unidades · {item.category_name??"Categoría no registrada"}</p></div><div className="grid gap-0.5">{amount("Precio unitario",displayMoney(item.unit_price))}{amount("Importe",displayMoney(item.subtotal))}{amount("Costo histórico",displayMoney(item.unit_cost_snapshot))}</div></div>)
   :purchase!.lines.map(item=><div key={item.id} className={row}><div className="min-w-0"><p className="break-words font-semibold">{item.product_name_snapshot}</p><p className="text-sf-muted">{item.quantity} unidades</p></div><div className="grid gap-0.5">{amount("Costo proveedor unitario",displayMoney(item.unit_purchase_cost))}{amount("Subtotal proveedor",displayMoney(item.supplier_line_total))}{amount("Costo efectivo unitario",displayMoney(item.effective_unit_cost))}{amount("Total efectivo",displayMoney(item.effective_line_total))}</div></div>)}
  </section>
  {sale?<><h2 className="mt-8 text-lg font-semibold">Pagos originales</h2><div className={panel+" mt-3 p-4"}>{sale.payments.length?<ul>{sale.payments.map(payment=><li key={payment.id} className="flex flex-wrap justify-between gap-3 border-t border-sf-border/70 py-2.5 text-sm first:border-t-0 first:pt-0"><span><strong>{methodLabels[payment.store_payment_method??payment.method]??payment.method}</strong> <span className="text-sf-muted">· {paymentLabels[payment.status]??payment.status} · {payment.paid_at?`Acreditación: ${new Intl.DateTimeFormat("es-AR",{timeZone:"America/Argentina/Buenos_Aires",dateStyle:"short",timeStyle:"short"}).format(new Date(payment.paid_at))}`:"Fecha de acreditación no disponible"}</span></span><strong>{displayMoney(payment.amount)}</strong></li>)}</ul>:<p className="text-sm text-sf-muted">Sin pagos registrados. El importe no se presenta como cobrado.</p>}</div></>:null}
 </section></main>;
}
