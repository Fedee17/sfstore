import Link from "next/link";
import type { ReactNode } from "react";
import { AdminIcon } from "@/components/admin/admin-icons";
import { AdminNav } from "@/components/admin/admin-nav";
import { adminUi } from "@/components/admin/admin-ui";
import { SalesHeatmapView } from "@/components/admin/analytics/sales-heatmap-view";
import { RowFigure, rowItem } from "@/components/admin/orders/list-parts";
import { requireAdminSession } from "@/lib/admin-session";
import { ABC_WINDOW_DAYS, type AbcIdleRow, type AbcRow, type CatalogAbc } from "@/lib/admin/catalog-abc";
import { adminWholeMoneyFromCents as money } from "@/lib/admin/money";
import { ROTATION_MIN_PRODUCTS, rotationView, wholePercent } from "@/lib/admin/report-view";
import type { SalesHeatmap } from "@/lib/admin/sales-heatmap";
import { getSalesRotation } from "@/services/commercial-history";

// «Rotación y horarios» (owner request 22/12/2026): its own tab of Informes, the last 90 days up to today, never the
// month chosen in «Resumen del mes». What to restock and what to clear first, then when the store sells.
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const day = (value: string) => value.split("-").reverse().join("/");
const fold = "group/fold " + rowItem;
const summary = "flex min-h-16 cursor-pointer list-none items-center gap-3 px-3.5 py-3 transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive motion-reduce:transition-none sm:px-4 [&::-webkit-details-marker]:hidden";
const productLink = "font-semibold wrap-anywhere underline-offset-4 hover:underline";

export default async function SalesRotationPage() {
  await requireAdminSession();
  let data: Awaited<ReturnType<typeof getSalesRotation>> | null = null;
  try { data = await getSalesRotation(); } catch { data = null; }
  return <main className="min-h-screen bg-sf-canvas text-sf-heading">
    <AdminNav />
    <section className={adminUi.screen}>
      <h1 className={adminUi.title}>Rotación y horarios</h1>
      <p className="mt-1 text-sf-muted">Últimos {ABC_WINDOW_DAYS} días, hasta hoy.</p>
      {data ? <>
        <Rotation data={data.rotation} error={data.rotationError} />
        <Heatmap data={data.heatmap} />
      </> : <p role="alert" className={adminUi.note + " mt-6"}>No se pudieron leer las ventas. Recargá para reintentar.</p>}
    </section>
  </main>;
}

/** One fold per group: what it is, how much it sold, and its products inside. Every group starts open (owner request 22/12/2026). */
function Group({ title, tone, figure, detail, advice, children }: { title: string; tone?: "warning"; figure: string; detail: string; advice?: string; children: ReactNode }) {
  return <details className={fold} open>
    <summary className={summary}>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold ${tone === "warning" ? "text-sf-warning" : ""}`}>{title}</span>
        {advice ? <span className="block text-[.9375rem] text-sf-muted">{advice}</span> : null}
      </span>
      <RowFigure amount={figure} detail={detail} />
      <AdminIcon name="chevron" className="size-4 shrink-0 text-sf-muted transition-transform group-open/fold:rotate-180 motion-reduce:transition-none" />
    </summary>
    <ul className="border-t border-sf-border bg-sf-canvas/60">{children}</ul>
  </details>;
}

function ProductRow({ row }: { row: AbcRow }) {
  return <li className={rowItem + " flex items-center gap-3 px-3.5 py-2.5 sm:px-4"}>
    <span className="min-w-0 flex-1">
      <Link className={productLink} href={`/admin/productos/${row.id}/editar`}>{row.name}</Link>
      <span className="block text-sm text-sf-muted">{row.variant_label ? `${row.variant_label} · ` : null}{row.available === 0 ? <span className="font-semibold text-sf-warning">Sin stock</span> : `Stock hoy: ${row.available}`}</span>
    </span>
    <RowFigure amount={money(row.revenueCents)} detail={`${plural(row.units, "unidad", "unidades")} · ${row.marginCents === null ? "sin costo guardado" : `ganancia ${money(row.marginCents)}`}`} />
  </li>;
}

function IdleRow({ row }: { row: AbcIdleRow }) {
  return <li className={rowItem + " flex items-center gap-3 px-3.5 py-2.5 sm:px-4"}>
    <span className="min-w-0 flex-1">
      <Link className={productLink} href={`/admin/productos/${row.id}/editar`}>{row.name}</Link>
      {row.variant_label ? <span className="block text-sm text-sf-muted">{row.variant_label}</span> : null}
    </span>
    <RowFigure amount={row.retainedCents === null ? undefined : money(row.retainedCents)} detail={`${plural(row.available, "unidad", "unidades")}${row.retainedCents === null ? " · sin costo cargado" : ""}`} />
  </li>;
}

function Rotation({ data, error }: { data: CatalogAbc | null; error: string | null }) {
  if (!data) return <section className="mt-8"><h2 className={adminUi.subtitle}>Qué reponer y qué liquidar</h2>
    <p role="alert" className={adminUi.note + " mt-3"}>No pudimos calcular la rotación del catálogo. Recargá para reintentar.{error ? <span className="block text-sm font-normal">Código: {error}</span> : null}</p></section>;
  const view = rotationView(data);
  const withoutCost = data.idle.filter(row => row.retainedCents === null).length;
  const left = [
    data.uncertainSales ? plural(data.uncertainSales, "venta con datos incompletos", "ventas con datos incompletos") : null,
    data.unidentifiedLines ? plural(data.unidentifiedLines, "producto vendido que ya no existe", "productos vendidos que ya no existen") : null,
    data.recentExcluded ? plural(data.recentExcluded, `producto cargado en los últimos ${ABC_WINDOW_DAYS} días`, `productos cargados en los últimos ${ABC_WINDOW_DAYS} días`) : null,
  ].filter(Boolean);
  return <section className="mt-8" aria-labelledby="rotacion-title">
    <h2 id="rotacion-title" className={adminUi.subtitle}>{view.title}</h2>
    <p className="mt-1 text-sm text-sf-muted">Ventas pagadas sin envío, del {day(data.from)} al {day(data.to)}.</p>
    <div className={adminUi.list + " mt-4"}>
      {view.enough ? <>
        <Group title="Los que más venden" figure={money(view.bestCents)} detail={`${plural(view.best.length, "producto", "productos")} · ${wholePercent(view.bestCents, data.totalRevenueCents) ?? "—"}`}
          advice="Que no falten: reponelos antes de quedarte sin stock.">{view.best.map(row => <ProductRow key={row.id} row={row} />)}</Group>
        <Group title="Venden poco" figure={money(view.slowCents)} detail={`${plural(view.slow.length, "producto", "productos")} · ${wholePercent(view.slowCents, data.totalRevenueCents) ?? "—"}`}
          advice="Revisá precio, fotos y exhibición, o si conviene seguir trayéndolos.">{view.slow.map(row => <ProductRow key={row.id} row={row} />)}</Group>
      </> : view.best.length ? <Group title="Lo que se vendió" figure={money(view.bestCents)} detail={plural(view.best.length, "producto", "productos")}>{view.best.map(row => <ProductRow key={row.id} row={row} />)}</Group> : null}
      {data.idle.length ? <Group title="Con stock y sin ventas" tone="warning" figure={money(data.idleRetainedCents)} detail={`${plural(data.idle.length, "producto", "productos")} · mercadería parada`}
        advice="Candidatos a liquidar, armar un combo o dejar de reponer.">{data.idle.map(row => <IdleRow key={row.id} row={row} />)}</Group>
        : <p className="px-4 py-3.5 text-sf-muted">Todos los productos con stock tuvieron ventas en el período.</p>}
    </div>
    {!view.enough ? <p className="mt-3 text-sm text-sf-muted">{view.best.length
      ? `Con ${plural(view.best.length, "producto vendido", "productos vendidos")} todavía no se separan los que más venden: hacen falta ${ROTATION_MIN_PRODUCTS}.`
      : "No hay ventas pagadas con producto identificado en este período."}</p> : null}
    <p className="mt-3 text-xs text-sf-muted">{[
      "La mercadería parada se cuenta a costo actual.",
      withoutCost ? `${plural(withoutCost, "producto sin costo cargado no suma", "productos sin costo cargado no suman")} a la mercadería parada.` : null,
      left.length ? `Quedan fuera: ${left.join(", ")}.` : null,
    ].filter(Boolean).join(" ")}</p>
  </section>;
}

function Heatmap({ data }: { data: { recent: SalesHeatmap; all: SalesHeatmap } | null }) {
  return <section id="horarios" className="mt-10 scroll-mt-6 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:p-5" aria-labelledby="horarios-title">
    {data ? <SalesHeatmapView recent={data.recent} all={data.all} />
      : <><h2 id="horarios-title" className="text-xl font-semibold tracking-tight">Días y horarios de venta</h2><p role="alert" className="mt-3 text-sm text-sf-danger">No pudimos armar el mapa de horarios. Recargá para reintentar.</p></>}
  </section>;
}
