import type { ReactNode } from "react";
import { SEARCH_DEMAND_WINDOW_DAYS, type SearchDemandItem } from "@/lib/catalog/search-demand";
import { getSearchDemand } from "@/services/search-demand";

const panel = "min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5";
const times = (n: number) => `${n} ${n === 1 ? "vez" : "veces"}`;

export function SearchDemandFallback() {
  return <section className={panel} aria-busy="true"><h3 className="text-lg font-semibold">Búsquedas</h3><p className="mt-3 text-sm text-sf-muted">Cargando búsquedas…</p></section>;
}

/** One search as a chip: the term, with how many times and on how many days in its tooltip and screen-reader text. */
function Chips({ items, tone }: { items: SearchDemandItem[]; tone: string }) {
  return <ul className="flex flex-wrap gap-2">{items.map(item => <li key={item.term} title={`${times(item.searches)}${item.days > 1 ? ` · ${item.days} días` : ""}`}
    className={`max-w-full break-words rounded-full px-3 py-1 text-sm font-semibold ${tone}`}>
    {item.term}<span className="ml-1.5 font-normal opacity-75">{item.searches}</span><span className="sr-only">{` ${times(item.searches)}`}</span>
  </li>)}</ul>;
}

function Panel({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return <section className={`${panel} space-y-3`} aria-label={title}>
    <h3 className="text-lg font-semibold">{title}</h3>
    <p className="text-xs text-sf-muted">{detail}</p>
    {children}
  </section>;
}

/** What shoppers looked for in the store, and what they did not find (last days, store searches only). */
export async function SearchDemand() {
  let demand: Awaited<ReturnType<typeof getSearchDemand>>;
  try { demand = await getSearchDemand(); }
  catch { return <section className={panel}><h3 className="text-lg font-semibold">Búsquedas</h3><p role="alert" className="mt-3 text-sm text-sf-danger">No pudimos leer las búsquedas de la tienda. El resto del informe no se ve afectado.</p></section>; }
  const none = <p className="text-sm text-sf-muted">Ninguna en el período.</p>;
  return <>
    <Panel title="Lo más buscado" detail={`Últimos ${SEARCH_DEMAND_WINDOW_DAYS} días, con o sin resultado`}>
      {demand.top.length ? <Chips items={demand.top} tone="bg-sf-olive-soft text-sf-olive-strong" /> : none}
    </Panel>
    <Panel title="Buscaron y no encontraron" detail="Sin resultado, o sólo productos parecidos">
      {demand.none.length || demand.approximate.length ? <>
        {demand.none.length ? <Chips items={demand.none} tone="bg-sf-warning-soft text-sf-warning" /> : null}
        {demand.approximate.length ? <div className="space-y-2"><p className="text-xs font-semibold text-sf-muted">Con resultados aproximados</p>
          <Chips items={demand.approximate} tone="border border-sf-border bg-sf-canvas text-sf-heading" /></div> : null}
      </> : none}
    </Panel>
  </>;
}
