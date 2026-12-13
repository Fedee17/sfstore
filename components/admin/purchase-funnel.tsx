import { FUNNEL_WINDOW_DAYS } from "@/lib/catalog/purchase-funnel";
import { getPurchaseFunnel } from "@/services/purchase-funnel";

const panel = "mt-6 min-w-0 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5";
const title = <h3 className="text-xl font-semibold">Embudo de compra web</h3>;
const number = new Intl.NumberFormat("es-AR");
const pct = (value: number) => `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(value)} %`;

export function PurchaseFunnelFallback() {
  return <section className={panel} aria-busy="true">{title}<p className="mt-3 text-sm text-sf-muted">Cargando embudo…</p></section>;
}

/** How far store visits got in the last days: own anonymous counts per step, then web orders and payments. */
export async function PurchaseFunnel() {
  let funnel: Awaited<ReturnType<typeof getPurchaseFunnel>>;
  try { funnel = await getPurchaseFunnel(); }
  catch { return <section className={panel}>{title}<p role="alert" className="mt-3 text-sm text-sf-danger">No pudimos leer el embudo de compra. El resto del informe no se ve afectado.</p></section>; }
  const max = Math.max(1, ...funnel.steps.map(step => step.count));
  return <section className={panel + " space-y-4"} aria-label="Embudo de compra web">
    {title}
    <p className="text-sm text-sf-muted">{`Últimos ${FUNNEL_WINDOW_DAYS} días. Se cuentan pestañas del navegador (una vez por pestaña, sin cookies ni datos de quien visita; no incluye bots), no personas. Los pedidos y pagos web se cuentan por pedido, no por pestaña. No se incluyen transferencias coordinadas por WhatsApp.`}</p>
    {funnel.days < FUNNEL_WINDOW_DAYS ? <p className="text-sm text-sf-muted">{funnel.days === 0 ? "Todavía no hay visitas medidas: la medición empieza cuando se activa." : `Hay visitas medidas en ${funnel.days} ${funnel.days === 1 ? "día" : "días"}; los pedidos cubren todo el período.`}</p> : null}
    <ol className="grid gap-3">{funnel.steps.map(step => <li key={step.key} className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold">{step.label}</span>
        <span className="text-sf-muted">{number.format(step.count)}{step.fromPrevious === null ? "" : ` · ${pct(step.fromPrevious)} del paso anterior`}</span>
      </div>
      {step.detail ? <p className="text-sm text-sf-muted">{step.detail}</p> : null}
      <div className="mt-1 h-3 rounded-full bg-sf-canvas" aria-hidden="true"><div className="h-3 rounded-full bg-sf-olive" style={{ width: `${(step.count / max) * 100}%` }} /></div>
    </li>)}</ol>
    <aside aria-label="Actividad de WhatsApp" className="rounded-xl bg-sf-canvas px-3 py-2 text-sm">
      <p className="font-semibold">Abrieron WhatsApp: {number.format(funnel.whatsappOpens)}</p>
      <p className="text-sf-muted">No confirma que se haya enviado el mensaje ni que se haya hecho el pedido.</p>
    </aside>
  </section>;
}
