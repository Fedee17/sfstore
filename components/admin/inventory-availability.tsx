import Link from "next/link";
import { getAdminProductPublications } from "@/services/admin";
import { getStockCoverage } from "@/services/commercial-history";
import { availabilityRows, LOW_STOCK_LIMIT, stockAdjustmentHref } from "@/lib/admin/catalog-review";
import { coverageDaysLabel, STOCK_RISK_DAYS, type StockCoverage } from "@/lib/admin/stock-health";
import { GetNavigationForm, GetNavigationSubmitButton } from "@/components/admin/get-navigation-form";
import { internalInventoryHref } from "@/lib/admin/internal-inventory";
import { productStatusLabel } from "@/lib/products/product-availability";

function CoverageNote({ coverage, stock }: { coverage?: StockCoverage; stock: number }) {
  if (!coverage) return null;
  if (!coverage.soldUnits) return <p className="text-xs text-sf-muted">Sin ventas en los últimos 30 días</p>;
  if (stock <= 0) return <p className="text-xs font-semibold text-sf-danger">Agotado · tuvo ventas en los últimos 30 días</p>;
  return <p className={`text-xs ${coverage.risk ? "font-semibold text-sf-danger" : "text-sf-muted"}`}>Alcanza para {coverageDaysLabel(coverage.coverageDays!)} al ritmo de los últimos 30 días</p>;
}

const action = "inline-flex min-h-11 items-center font-semibold text-sf-olive hover:underline";

export async function InventoryAvailability({ search, stock }: { search: string; stock: string }) {
  // Coverage is advisory: if sales cannot be read, availability still shows and nothing is claimed to run out.
  const [result, coverage] = await Promise.all([
    getAdminProductPublications({ search: search || undefined, requireComplete: true }),
    getStockCoverage().catch(() => null),
  ]);
  const rows = availabilityRows(result.data ?? [], stock, coverage);
  const field = "grid gap-2 text-sm font-semibold", input = "h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal";
  return <>
    {coverage ? null : <p role="alert" className="mt-5 rounded-2xl bg-sf-warning-soft p-4 text-sm text-sf-warning">No pudimos calcular cuántos días alcanza el stock. La disponibilidad se muestra igual; recargá para reintentar.</p>}
    <GetNavigationForm className="mt-5 grid gap-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-end">
      <label className={field}>Producto o SKU<input name="search" defaultValue={search} className={input} placeholder="Escribí para buscar" /></label>
      <label className={field}>Disponibilidad<select name="stock" defaultValue={stock} className={input}><option value="">Todos</option><option value="out">Sin stock</option><option value="low">Stock bajo (1 a {LOW_STOCK_LIMIT})</option><option value="risk">Por agotarse (menos de {STOCK_RISK_DAYS} días)</option></select></label>
      <GetNavigationSubmitButton pendingLabel="Buscando..." className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface transition hover:bg-sf-olive-strong">Consultar</GetNavigationSubmitButton>
    </GetNavigationForm>
    {result.error ? <p role="alert" className="mt-5 rounded-2xl bg-sf-danger-soft p-4 text-sm text-sf-danger">{result.error}</p> : <>
      <p className="mt-2 text-xs text-sf-muted">{rows.length} publicaciones · Los combos comparten componentes y no suman stock físico.</p>
      {!rows.length ? <p className="mt-3 rounded-2xl border border-sf-border/80 bg-sf-surface p-8 text-center text-sm text-sf-muted">No hay productos con estos filtros. Para una ficha interna, buscá en <Link className="font-semibold text-sf-olive underline" href="/admin/productos?availability=historical">Identidades históricas</Link>.</p> : <ul className="mt-3 overflow-hidden rounded-2xl border border-sf-border/80 bg-sf-surface">{rows.map(product => {
        const internalHref = internalInventoryHref(product);
        return <li key={product.id} className="grid min-w-0 gap-x-4 gap-y-1 border-t border-sf-border/70 px-4 py-3 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_17.5rem] sm:items-center">
        <div className="min-w-0"><h2 className="break-words font-semibold">{product.name}</h2><p className="mt-0.5 break-words text-xs text-sf-muted">{product.sku || "Sin SKU"} · {productStatusLabel(product.status)}{product.component_offer ? " · Combo por componentes" : ""}</p></div>
        <div className="grid gap-0.5"><p className={`font-semibold ${product.stock <= 0 ? "text-sf-danger" : ""}`}>{product.stock <= 0 ? "Sin stock" : `${product.stock} disponibles`}</p>{product.component_offer ? null : <CoverageNote coverage={coverage?.get(product.id)} stock={product.stock} />}</div>
        <div className="flex flex-wrap gap-x-4 text-sm">
          {internalHref ? <Link className={action} href={internalHref}>Inventario interno</Link> : <>
            <Link className={action} href={`/admin/productos/${product.id}/editar`}>Revisar</Link>
            {!product.component_offer ? <Link className={action} href={stockAdjustmentHref(product)}>Ajustar stock</Link> : null}
          </>}
          {!product.component_offer ? <Link className={action} href={`/admin/inventario?view=movements&product=${encodeURIComponent(product.id)}`}>Movimientos</Link> : null}
        </div>
      </li>})}</ul>}
    </>}
    <Link href="/admin/compras/nueva" className="mt-6 inline-flex h-11 items-center rounded-xl border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-olive transition hover:border-sf-olive/40">Cargar una compra</Link>
  </>;
}
