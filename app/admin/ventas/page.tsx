import Link from "next/link";
import {historyDetailHref,historyReadError,saleDetailPath} from "@/lib/admin/history-navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { requireAdminSession } from "@/lib/admin-session";
import { getSalesWorkspace } from "@/services/commercial-history";
import { commercialDate } from "@/lib/commercial-reporting/periods";
import { SalesDashboard } from "@/components/admin/sales/sales-dashboard";
import { StockHealthDashboard } from '@/components/admin/sales/stock-health';
import { getStoreSaleDisplayName } from "@/lib/store-sales";
import { HistoryFilters,HistoryPagination,OriginLabel,DateQualityLabel,displayDate,displayCents,paymentLabels,listOptions,type HistoryParams } from "@/components/admin/commercial-history-ui";

const shell="mx-auto max-w-6xl px-4 py-8 sm:px-8";
const control="h-11 rounded-xl border border-sf-border bg-sf-surface px-3 text-sm";
function Header(){
 return <div><h1 className="text-3xl font-semibold tracking-tight">Ventas</h1><p className="mt-1 text-sm text-sf-muted">Actuales e históricas, con sus pagos registrados.</p></div>;
}

export default async function AdminSalesPage({searchParams}:HistoryParams){
 await requireAdminSession();const options=listOptions("sales",searchParams?await searchParams:{});
 const month=options.month||commercialDate(new Date().toISOString()).slice(0,7);
 let result;try{result=await getSalesWorkspace({...options,month},month);}catch(error){return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={shell}><Header/><HistoryFilters options={options}/><p role="alert" className="mt-6 text-sf-danger">{historyReadError(error)}</p><Link className="mt-4 inline-flex min-h-11 items-center font-semibold text-sf-olive underline" href="/admin/ventas">Restablecer consulta</Link></section></main>;}
 return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={shell}>
  <div className="flex flex-wrap items-end justify-between gap-4"><Header/>
   <form aria-label="Mes del panel" className="flex items-end gap-2"><label className="grid gap-1 text-xs font-semibold text-sf-muted">Mes del panel<input type="month" name="month" min="1900-01" defaultValue={month} required className={control+" text-sf-heading"}/></label>{Object.entries({origin:options.origin,channel:options.channel,search:options.search,from:options.from,to:options.to,date:options.date}).filter(([,value])=>value).map(([name,value])=><input key={name} type="hidden" name={name} value={String(value)}/>)}<button className={control+" font-semibold text-sf-olive hover:border-sf-olive/40"}>Ver mes</button></form>
  </div>
  <SalesDashboard analytics={result.analytics}/>
  <StockHealthDashboard health={result.stockHealth}/>
  <h2 className="mt-10 text-lg font-semibold">Historial de ventas</h2>
  <HistoryFilters options={result.options}/><p className="mt-2 text-xs text-sf-muted">Actuales primero; históricos por fecha original. Las pruebas identificadas no aparecen en este listado.</p>
  {!result.sales.length?<p className="mt-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center text-sm text-sf-muted">No hay ventas para este filtro.</p>:<ul className="mt-3 overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface">{result.sales.map(fact=>{
   const url=historyDetailHref(saleDetailPath(fact),result.options);
   return <li key={fact.id} data-record-id={fact.id} className="border-t border-sf-border/70 first:border-t-0"><Link href={url} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive">
    <span className="min-w-0 flex-1">
     <span className="block break-words font-semibold">{getStoreSaleDisplayName(fact.original.order_number??fact.id,fact.lines)}</span>
     <span className="mt-0.5 block break-words text-sm text-sf-muted">{fact.original.order_number?<>Venta {fact.original.order_number} · </>:null}{fact.original.historical_import?"Local histórico":fact.original.channel==="store"?"Local":"Web / pedido"} · {displayDate(fact.occurredOn)} · {fact.lines.length} productos</span>
     <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs"><OriginLabel historical={fact.original.historical_import} excluded={fact.excluded}/><span className="text-xs font-semibold text-sf-muted">{paymentLabels[fact.original.payment_status]??fact.original.payment_status}</span><DateQualityLabel quality={fact.dateQuality}/></span>
    </span>
    <span className="shrink-0 text-right"><span className="block font-semibold">{displayCents(fact.totalCents)}</span><span className={"block text-xs "+(fact.pendingCents>0?"font-semibold text-sf-warning":"text-sf-muted")}>{fact.pendingCents>0?"Saldo "+displayCents(fact.pendingCents):"Cobrado "+displayCents(fact.approvedCents)}</span></span>
    <AdminIcon name="chevron" className="size-4 shrink-0 -rotate-90 text-sf-muted transition-transform group-hover:translate-x-0.5"/>
   </Link></li>;
  })}</ul>}
  <HistoryPagination {...result} options={result.options}/>
 </section></main>;
}
