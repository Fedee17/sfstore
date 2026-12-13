import type { ReactNode } from "react";
import { FUNNEL_WINDOW_DAYS } from "@/lib/catalog/purchase-funnel";
import { getStoreSignals } from "@/services/store-signals";

const panel = "mt-6 min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5";
const row = "flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sf-canvas px-3 py-2";
const number = new Intl.NumberFormat("es-AR");
const count = (n: number, one: string, many: string) => `${number.format(n)} ${n === 1 ? one : many}`;

function Panel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return <section className={panel + " space-y-3"} aria-label={title}>
    <h3 className="text-xl font-semibold">{title}</h3>
    <p className="text-sm text-sf-muted">{note}</p>
    {children}
  </section>;
}

const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-sf-muted">{children}</p>;

export function StoreSignalsFallback() {
  return <section className={panel} aria-busy="true"><h3 className="text-xl font-semibold">De dónde llegan</h3><p className="mt-3 text-sm text-sf-muted">Cargando datos de la tienda…</p></section>;
}

/** Arrival sources, out-of-stock inquiries and most viewed products (anonymous daily totals, last days). */
export async function StoreSignals() {
  let data: Awaited<ReturnType<typeof getStoreSignals>>;
  try { data = await getStoreSignals(); }
  catch { return <section className={panel}><h3 className="text-xl font-semibold">De dónde llegan</h3><p role="alert" className="mt-3 text-sm text-sf-danger">No pudimos leer los datos de la tienda. El resto del informe no se ve afectado.</p></section>; }
  const days = `Últimos ${FUNNEL_WINDOW_DAYS} días`;
  return <>
    <Panel title="De dónde llegan" note={`${days}, por pestaña. Una señal de compra es abrir WhatsApp o crear un pedido web; no confirma una venta. En la bio de Instagram usá el enlace con ?utm_source=instagram para que no figure como directo.`}>
      {data.sources.length ? <ol className="grid gap-1 text-sm">{data.sources.map(source => <li key={source.source} className={row}>
        <span className="font-semibold">{source.label}</span>
        <span className="text-sf-muted">{count(source.visits, "visita", "visitas")} · {count(source.orders, "señal de compra", "señales de compra")}</span>
      </li>)}</ol> : <Empty>Todavía no hay visitas medidas.</Empty>}
    </Panel>
    <Panel title="Consultas sin stock" note={`${days}: veces que tocaron «Sin stock: consultar» o «Consultar disponibilidad».`}>
      {data.inquiries.length ? <ol className="grid gap-1 text-sm">{data.inquiries.map(item => <li key={item.id} className={row}>
        <span className="min-w-0 break-words font-semibold">{item.name}</span>
        <span className="text-sf-muted">{count(item.inquiries, "consulta", "consultas")} · {item.stock > 0 ? `stock ${number.format(item.stock)}` : "sin stock"}</span>
      </li>)}</ol> : <Empty>Ninguna en el período.</Empty>}
    </Panel>
    <Panel title="Productos más mirados" note={`${days}: visitas a la página del producto y unidades vendidas en todos los canales.`}>
      {data.views.length ? <ol className="grid gap-1 text-sm">{data.views.map(item => <li key={item.id} className={row}>
        <span className="min-w-0 break-words font-semibold">{item.name}</span>
        <span className={item.sold ? "text-sf-muted" : "font-semibold text-sf-danger"}>{count(item.views, "visita", "visitas")} · {item.sold ? count(item.sold, "vendido", "vendidos") : "sin ventas"}</span>
      </li>)}</ol> : <Empty>Todavía no hay visitas medidas.</Empty>}
    </Panel>
  </>;
}
