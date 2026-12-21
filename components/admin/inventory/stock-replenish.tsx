"use client";

import Link from "next/link";
import { useDeferredValue, useState, type ReactNode } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { More } from "@/components/admin/consulta/reply-parts";
import { Facts, RowFigure, rowClass, rowItem } from "@/components/admin/orders/list-parts";
import { SidePanel } from "@/components/admin/orders/side-panel";
import { InventoryAdjustmentForm } from "@/components/admin/products/inventory-adjustment-form";
import { adminMoneyFromCents } from "@/lib/admin/money";
import { coverageDaysLabel, STOCK_RISK_DAYS } from "@/lib/admin/stock-health";
import { findStock, groupStock, idleSummary, STOCK_FILTERS, STOCK_GROUP_PREVIEW, stockContext, type StockFilter, type StockItem } from "@/lib/admin/stock-replenish";
import { productStatusLabel } from "@/lib/products/product-availability";

const PANEL = "stock-panel";
const HISTORICAL = "/admin/productos?availability=historical";
const units = (value: number) => `${value} ${value === 1 ? "unidad" : "unidades"}`;
const openPanel = (id: string) => (document.getElementById(id) as HTMLDialogElement | null)?.showModal();

function Row({ item, search, onOpen }: { item: StockItem; search: boolean; onOpen: (item: StockItem) => void }) {
  const context = stockContext(item, search);
  const body = <>
    <span className="min-w-0 flex-1">
      <span className="block font-semibold wrap-anywhere">{item.name}</span>
      {context.length ? <span className="block text-[.9375rem] wrap-anywhere text-sf-muted">{context.map((part, index) => <span key={part}>{index ? " · " : ""}{part === "Sin stock" ? <span className="font-semibold text-sf-danger">{part}</span> : part}</span>)}</span> : null}
    </span>
    <RowFigure amount={item.stock} />
  </>;
  return <li className={rowItem}>{item.internalHref
    ? <Link href={item.internalHref} className={rowClass}>{body}</Link>
    : <button type="button" aria-haspopup="dialog" className={rowClass} onClick={() => onOpen(item)}>{body}</button>}</li>;
}

/** First ten, the rest one tap away. */
function List({ items, search, onOpen }: { items: StockItem[]; search: boolean; onOpen: (item: StockItem) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, STOCK_GROUP_PREVIEW);
  return <>
    <ul className={adminUi.list}>{shown.map(item => <Row key={item.id} item={item} search={search} onOpen={onOpen} />)}</ul>
    {items.length > shown.length ? <button type="button" onClick={() => setAll(true)} className={adminUi.link + " mt-1"}>Ver los otros {items.length - shown.length}</button> : null}
  </>;
}

function Folded({ id, title, summary, items, empty, children, onOpen }: { id?: string; title: string; summary?: string; items: StockItem[]; empty?: string; children?: ReactNode; onOpen: (item: StockItem) => void }) {
  return <details className="border-t border-sf-border">
    <summary id={id} className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold select-none focus-visible:outline-2 focus-visible:outline-sf-olive">
      {title}<span className="font-normal text-sf-muted tabular-nums">{items.length}{summary ? ` · ${summary}` : ""}</span>
    </summary>
    <div className="pb-5">
      {items.length ? <List items={items} search={false} onOpen={onOpen} /> : <p className="text-sf-muted">{empty ?? "No hay ninguno."}</p>}
      {children}
    </div>
  </details>;
}

function ProductPanel({ item, calculated }: { item: StockItem | null; calculated: boolean }) {
  if (!item) return null;
  const notActive = item.status !== "active";
  const reserved = item.reserved ?? 0;
  return <>
    <p className="text-[2.5rem] leading-none font-bold tracking-[-.04em] tabular-nums">{item.stock > 0 ? `${item.stock} ${item.stock === 1 ? "disponible" : "disponibles"}` : <span className="text-sf-danger">Sin stock</span>}</p>
    {reserved ? <p className="mt-2 text-sf-muted">Además hay {units(reserved)} en reserva</p> : null}
    {notActive ? <p className="mt-3"><span className={adminUi.tag + " bg-sf-warning-soft text-sf-warning"}>{productStatusLabel(item.status)}</span></p> : null}
    {item.combo ? <p className="mt-4 mb-5 text-sf-muted">El stock sale de sus piezas: se ajusta en cada una.</p> : <>
      {calculated && item.measured ? <div className="mt-5"><Facts rows={[
        item.soldUnits && item.stock > 0 && item.coverageDays !== null ? ["Alcanza para", <span key="days" className={item.coverageDays < STOCK_RISK_DAYS ? "font-semibold text-sf-danger" : ""}>{coverageDaysLabel(item.coverageDays)}</span>] : null,
        ["Vendiste en 30 días", item.soldUnits || "Nada"],
        item.group === "quieto" ? ["Sin vender", "60 días o más"] : null,
        item.stock > 0 ? ["En mercadería", item.retainedCents === null ? "Costo sin cargar" : adminMoneyFromCents(item.retainedCents)] : null,
      ]} /></div> : null}
      <section aria-labelledby="stock-panel-adjust" className="my-6">
        <h3 id="stock-panel-adjust" className="mb-2.5 font-semibold">Ajustar stock</h3>
        <InventoryAdjustmentForm key={item.id} productId={item.id} productName={item.name} productSlug={item.slug} currentStock={item.stock} />
      </section>
    </>}
    <More title="Código y reservas" hint={item.sku || "Sin SKU"}><Facts rows={[
        ["Código (SKU)", item.sku || "Sin SKU"],
        ["Publicación", productStatusLabel(item.status)],
        !item.combo ? ["Disponibles", item.stock] : null,
        !item.combo && item.reserved !== null ? ["Reservados", item.reserved] : null,
        !item.combo && item.reserved !== null ? ["En el estante, según registro", item.stock + item.reserved] : null,
      ]} /></More>
    <p className="mt-3 flex flex-wrap gap-x-6">
      {item.combo ? <Link href="/admin/productos/componentes" className={adminUi.link}>Ver sus piezas</Link>
        : <Link href={`/admin/inventario?view=movements&product=${encodeURIComponent(item.id)}`} className={adminUi.link}>Ver movimientos</Link>}
      <Link href={`/admin/productos/${item.id}/editar`} className={adminUi.link}>Ver producto</Link>
    </p>
  </>;
}

export type StockNotes = { to: string; from: string; idleFrom: string; unverifiedHistoricalSales: number; unidentifiedLines: number; uncertainExcluded: number } | null;
const day = (value: string) => value.split("-").reverse().join("/");

function Calculation({ notes, idle, total }: { notes: StockNotes; idle: string; total: number }) {
  return <SidePanel id="stock-calculo" title="Cómo se calcula">
    {notes ? <>
      <Facts rows={[
        ["Actualizado", day(notes.to)],
        ["Para comprar", `Alcanza para menos de ${STOCK_RISK_DAYS} días`, `Ventas del ${day(notes.from)} al ${day(notes.to)}`],
        ["Sin vender", "60 días sin ventas", `Del ${day(notes.idleFrom)} al ${day(notes.to)}`],
        ["Plata parada, a costo vigente", idle || "Nada"],
        ["Publicaciones", total],
      ]} />
      <div className="mt-4 grid gap-3.5">
        <p>Lo disponible ya descuenta las reservas. El registro no reemplaza contar en el estante.</p>
        <p>Los combos comparten piezas y no suman stock.</p>
        <p>Ventas y stock se leen por separado: pueden cambiar mientras trabajás.</p>
        {notes.unverifiedHistoricalSales || notes.unidentifiedLines ? <p className={adminUi.note}>{notes.unverifiedHistoricalSales} ventas históricas sin fecha confirmada y {notes.unidentifiedLines} renglones sin producto no entran en la cuenta. Por eso {notes.uncertainExcluded} productos quedan fuera de la plata parada. Que no haya ventas registradas no prueba que no se haya vendido.</p> : null}
      </div>
    </> : <p role="alert" className={adminUi.note}>No pudimos calcular cuántos días alcanza el stock. Recargá para reintentar.</p>}
  </SidePanel>;
}

/** Reponer: what to buy first, the rest folded by reason. Search and filters answer while typing and stay in the address. */
export function StockReplenish({ items, notes, initialSearch, initialFilter }: { items: StockItem[]; notes: StockNotes; initialSearch: string; initialFilter: StockFilter }) {
  const [search, setSearch] = useState(initialSearch);
  const [filter, setFilter] = useState<StockFilter>(initialFilter);
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const query = useDeferredValue(search);
  const calculated = notes !== null;

  function remember(nextSearch: string, nextFilter: StockFilter) {
    const params = new URLSearchParams();
    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    if (nextFilter) params.set("stock", nextFilter);
    window.history.replaceState(null, "", "/admin/inventario" + (params.size ? `?${params}` : ""));
  }
  const write = (value: string) => { setSearch(value); remember(value, filter); };
  const choose = (value: StockFilter) => { const next = filter === value ? "" : value; setFilter(next); remember(search, next); };
  const open = (item: StockItem) => { setSelected(item.id); openPanel(PANEL); };
  // The panel reads the current list, so a saved adjustment shows the new balance at once.
  const current = items.find(item => item.id === selected) ?? null;

  const flat = Boolean(query.trim() || filter || !calculated);
  const found = flat ? findStock(items, query, filter) : [];
  const groups = groupStock(items);
  const idle = idleSummary(groups.quieto);
  const chips = (Object.keys(STOCK_FILTERS) as Exclude<StockFilter, "">[]).filter(key => showFilters || key === filter);

  return <>
    <div className="mt-6 flex gap-2.5">
      <form role="search" className="min-w-0 flex-1" onSubmit={event => event.preventDefault()}>
        <input type="search" value={search} maxLength={100} autoComplete="off" aria-label="Buscar producto o código" placeholder={`Buscar entre ${items.length} productos`} onChange={event => write(event.target.value)} className={adminUi.field} />
      </form>
      <button type="button" aria-expanded={showFilters} aria-controls="stock-filtros" onClick={() => setShowFilters(value => !value)} className={adminUi.secondary}>Filtros</button>
    </div>
    {chips.length ? <div id="stock-filtros" role="group" aria-label="Disponibilidad" className="mt-3 flex flex-wrap gap-2">
      {chips.map(key => <button key={key} type="button" aria-pressed={key === filter} onClick={() => choose(key)} className={adminUi.chip}>{STOCK_FILTERS[key]}{key === filter ? <span aria-hidden="true">×</span> : null}</button>)}
    </div> : <div id="stock-filtros" hidden />}
    {calculated ? null : <p role="alert" className={adminUi.note + " mt-4"}>No pudimos calcular cuántos días alcanza el stock. Abajo está lo que hay, de menor a mayor. Recargá para reintentar.</p>}
    <p role="status" className="mt-3 min-h-6 text-[.9375rem] text-sf-muted">{query !== search ? "Buscando…" : flat && found.length ? `${found.length} ${found.length === 1 ? "producto" : "productos"}` : ""}</p>

    {flat ? found.length ? <List key={query + filter} items={found} search onOpen={open} />
      : <div className={adminUi.empty}><p className="font-semibold text-sf-heading">No hay productos con esa búsqueda</p><p className="mt-1">Si es una ficha interna, buscala en <Link href={HISTORICAL} className={adminUi.link}>Identidades históricas</Link></p></div>
    : <>
      <h2 id="stock-risk-title" className={adminUi.subtitle + " mt-2 mb-2.5"}>Para comprar{groups.comprar.length ? <span className="ml-2 font-normal text-sf-muted tabular-nums">{groups.comprar.length}</span> : null}</h2>
      {groups.comprar.length ? <List items={groups.comprar} search={false} onOpen={open} />
        : <div className={adminUi.empty}><p className="font-semibold text-sf-heading">Nada para reponer</p><p className="mt-1">Según las ventas registradas, todo alcanza para {STOCK_RISK_DAYS} días o más.</p></div>}
      <div className="mt-9">
        <Folded title="Con stock" items={groups.alcanza} onOpen={open} />
        <Folded id="stock-idle-title" title="60 días sin vender" summary={idle} items={groups.quieto} empty="No hay productos con stock que lleven 60 días sin ventas registradas." onOpen={open}>
          <p className="mt-2.5 text-[.9375rem] text-sf-muted">No incluye productos incorporados en los últimos 30 días.</p>
        </Folded>
        <Folded title="Agotados, sin ventas en 30 días" items={groups.agotado} onOpen={open} />
        <Folded title="Combos" items={groups.combo} onOpen={open}><p className="mt-2.5 text-[.9375rem] text-sf-muted">Comparten piezas: no suman stock.</p></Folded>
        <Folded title="Fichas internas" items={groups.interno} onOpen={open}><Link href={HISTORICAL} className={adminUi.link + " mt-1"}>Buscar otra en Identidades históricas</Link></Folded>
      </div>
    </>}

    <SidePanel id={PANEL} title={current?.name ?? "Producto"}><ProductPanel item={current} calculated={calculated} /></SidePanel>
    <Calculation notes={notes} idle={idle} total={items.length} />
  </>;
}

/** «Más»: how the numbers are made, and where to find an internal record that is not listed. */
export function StockMoreMenu() {
  return <details className="relative">
    <summary className={adminUi.secondary + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>Más</summary>
    <ul className={adminUi.list + " absolute right-0 z-10 mt-2 w-64"}>
      <li className={rowItem}><button type="button" aria-haspopup="dialog" onClick={event => { event.currentTarget.closest("details")?.removeAttribute("open"); openPanel("stock-calculo"); }} className={rowClass + " min-h-12 text-[.9375rem] font-semibold"}>Cómo se calcula</button></li>
      <li className={rowItem}><Link href={HISTORICAL} className={rowClass + " min-h-12 text-[.9375rem] font-semibold"}>Identidades históricas</Link></li>
    </ul>
  </details>;
}
