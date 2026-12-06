import Link from "next/link";
import {historyDetailHref,historyReadError} from "@/lib/admin/history-navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { AdminIcon } from "@/components/admin/admin-icons";
import { requireAdminSession } from "@/lib/admin-session";
import { getCommercialList } from "@/services/commercial-history";
import { HistoryFilters,HistoryPagination,OriginLabel,DateQualityLabel,displayDate,displayCents,listOptions,type HistoryParams } from "@/components/admin/commercial-history-ui";

const shell="mx-auto max-w-6xl px-4 py-8 sm:px-8";
const labels:Record<string,string>={draft:"Borrador",confirmed:"Confirmada",cancelled:"Cancelada",historical:"Histórica"};
function Header(){
 return <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-semibold tracking-tight">Compras</h1><p className="mt-1 text-sm text-sf-muted">Actuales e históricas. Las históricas son de solo lectura.</p></div><Link href="/admin/compras/nueva" className="inline-flex h-11 items-center rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong">Nueva compra</Link></div>;
}

export default async function AdminPurchasesPage({searchParams}:HistoryParams){
 await requireAdminSession();const options=listOptions("purchases",searchParams?await searchParams:{});
 let result;try{result=await getCommercialList(options);}catch(error){return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={shell}><Header/><HistoryFilters options={options}/><p role="alert" className="mt-6 text-sf-danger">{historyReadError(error)}</p><Link className="mt-4 inline-flex min-h-11 items-center font-semibold text-sf-olive underline" href="/admin/compras">Restablecer consulta</Link></section></main>;}
 return <main className="min-h-screen bg-sf-canvas text-sf-heading"><AdminNav/><section className={shell}>
  <Header/>
  <HistoryFilters options={result.options}/><p className="mt-2 text-xs text-sf-muted">Actuales primero; históricos por fecha original. Las fechas imputadas se identifican.</p>
  {!result.purchases.length?<p className="mt-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center text-sm text-sf-muted">No hay compras para este filtro.</p>:<ul className="mt-3 overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface">{result.purchases.map(fact=><li key={fact.id} data-record-id={fact.id} className="border-t border-sf-border/70 first:border-t-0"><Link href={historyDetailHref(`/admin/compras/${fact.id}`,result.options)} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive">
   <span className="min-w-0 flex-1">
    <span className="block break-words font-semibold">{fact.original.supplier_name_snapshot??"Proveedor sin nombre"}</span>
    <span className="mt-0.5 block break-words text-sm text-sf-muted">{labels[fact.original.status]??fact.original.status} · {displayDate(fact.occurredOn)} · {fact.lines.length} productos · {fact.original.total_units??fact.lines.reduce((n,l)=>n+l.quantity,0)} unidades</span>
    <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs"><OriginLabel historical={fact.original.historical_import} excluded={fact.excluded}/><DateQualityLabel quality={fact.dateQuality}/></span>
   </span>
   <span className="shrink-0 text-right font-semibold">{displayCents(fact.totalCents)}</span>
   <AdminIcon name="chevron" className="size-4 shrink-0 -rotate-90 text-sf-muted transition-transform group-hover:translate-x-0.5"/>
  </Link></li>)}</ul>}
  <HistoryPagination {...result} options={result.options}/>
 </section></main>;
}
