import Link from "next/link";
import { adminMoney } from "@/lib/admin/money";
import { AdminNav } from "@/components/admin/admin-nav";
import {historyListHref,safeHistoryReturnPath} from "@/lib/admin/history-navigation";
import type { DateQuality, Money, PurchaseFact, SaleFact } from "@/lib/commercial-reporting/contracts";
import type { CommercialListOptions } from "@/lib/commercial-reporting/list-reader";

export const displayMoney=(value:Money|null|undefined)=>value==null?"Costo no disponible":adminMoney(Number(value));
export const displayCents=(value:number)=>adminMoney(value/100);
export function displayDate(value:string){return new Intl.DateTimeFormat("es-AR",{timeZone:"UTC"}).format(new Date(value+"T00:00:00Z"));}
export const paymentLabels:Record<string,string>={pending:"Pendiente",partial:"Pago parcial",paid:"Pagada",approved:"Aprobado",refunded:"Reintegrada",rejected:"Rechazado"};
const methodLabels:Record<string,string>={cash:"Efectivo",transfer:"Transferencia",card:"Tarjeta (sin especificar)",debit:"Débito",credit:"Crédito",qr:"QR",other:"Otro",mercadopago:"Mercado Pago"};
export function DateQualityLabel({quality}:{quality:DateQuality}){
  return quality==="imputed"?<span className="font-semibold text-sf-brown">Fecha imputada</span>:quality==="unknown"?<span>Procedencia de fecha no verificada</span>:null;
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
 return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
  <Link href={returnTo?safeHistoryReturnPath(returnTo,sale?"sales":"purchases"):`/admin/${kind}?origin=historical`} className="text-sm font-semibold text-sf-brown">Volver a {kind}</Link>
  <div className="mt-4"><OriginLabel historical excluded={fact.excluded}/><h1 className="mt-3 break-words text-3xl font-semibold sm:text-4xl">{title}</h1><p className="mt-3">Fecha: {displayDate(fact.occurredOn)} <DateQualityLabel quality={fact.dateQuality}/></p>
  {provenance?<p className="mt-2 text-sm text-sf-heading/60">Procedencia: {provenance.source_sheet} · fila {provenance.source_row}</p>:null}</div>
  <p role="note" className="mt-6 rounded-2xl border border-sf-olive/20 bg-sf-olive/5 p-5 text-sm font-semibold">Registro histórico de solo lectura. No permite modificar pagos ni generar movimientos de inventario. Los importes originales no se recalculan.</p>
  <section className="mt-6 grid gap-4" aria-label="Productos históricos">
   {sale?sale.lines.map(item=><article key={item.id} className="grid min-w-0 gap-3 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-5 sm:grid-cols-[minmax(0,1fr)_auto]"><div className="min-w-0"><h2 className="break-words text-lg font-semibold">{item.product_name}</h2><p>{item.quantity} unidades · {item.category_name??"Categoría no registrada"}</p></div><div className="text-sm sm:text-right"><p>Precio unitario registrado: <strong>{displayMoney(item.unit_price)}</strong></p><p>Importe de línea: <strong>{displayMoney(item.subtotal)}</strong></p><p>Costo histórico: <strong>{displayMoney(item.unit_cost_snapshot)}</strong></p></div></article>):purchase!.lines.map(item=><article key={item.id} className="grid min-w-0 gap-3 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-5 sm:grid-cols-[minmax(0,1fr)_auto]"><div className="min-w-0"><h2 className="break-words text-lg font-semibold">{item.product_name_snapshot}</h2><p>{item.quantity} unidades</p></div><div className="text-sm sm:text-right"><p>Costo proveedor unitario: <strong>{displayMoney(item.unit_purchase_cost)}</strong></p><p>Subtotal proveedor: <strong>{displayMoney(item.supplier_line_total)}</strong></p><p>Costo efectivo unitario: <strong>{displayMoney(item.effective_unit_cost)}</strong></p><p>Total efectivo: <strong>{displayMoney(item.effective_line_total)}</strong></p></div></article>)}
  </section>
  <section className="mt-6 rounded-[2rem] border border-sf-olive/20 bg-sf-olive/5 p-5"><h2 className="text-xl font-semibold">Importes registrados</h2><p className="mt-3 text-lg">Total: <strong>{displayCents(fact.totalCents)}</strong></p>
   {sale?<><p>Pagos aprobados registrados: <strong>{displayCents(sale.approvedCents)}</strong></p><p>Saldo según registros: <strong>{displayCents(sale.pendingCents)}</strong></p><p className="mt-2 text-sm">No hay evidencia suficiente para reconstruir el precio de lista y descuento originales.</p></>:<><p>Subtotal proveedor: {displayMoney(purchase!.original.supplier_subtotal)}</p><p>Envío registrado: {displayMoney(purchase!.original.shipping_cost)}</p></>}
  </section>
  {sale?<section className="mt-6 rounded-[2rem] border border-sf-brown/15 bg-sf-surface/70 p-5"><h2 className="text-xl font-semibold">Pagos originales</h2>{sale.payments.length?sale.payments.map(payment=><article key={payment.id} className="mt-3 rounded-xl bg-sf-canvas p-4 text-sm"><p>{methodLabels[payment.store_payment_method??payment.method]??payment.method} · {paymentLabels[payment.status]??payment.status} · <strong>{displayMoney(payment.amount)}</strong></p><p>{payment.paid_at?`Acreditación: ${new Intl.DateTimeFormat("es-AR",{timeZone:"America/Argentina/Buenos_Aires",dateStyle:"short",timeStyle:"short"}).format(new Date(payment.paid_at))}`:"Fecha de acreditación no disponible"}</p></article>):<p className="mt-3">Sin pagos registrados. El importe no se presenta como cobrado.</p>}</section>:null}
 </section></main>;
}
