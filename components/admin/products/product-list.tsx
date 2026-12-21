"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { rowClass, rowItem, RowFigure } from "@/components/admin/orders/list-parts";
import { BulkStatusPanel } from "@/components/admin/products/bulk-status-panel";
import { QuickEditPanel } from "@/components/admin/products/quick-edit-panel";
import { AVAILABILITY_FILTERS, PAGE_SIZE, productsHref, rowContext, STATUS_FILTERS, stockText, type ProductListOptions, type ProductRow } from "@/lib/admin/product-list";

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";

type Counts = { out: number; low: number; review: number };

function Thumb({ row }: { row: ProductRow }) {
  return <span className={adminUi.thumb}>{row.imageUrl
    ? <img src={row.imageUrl} alt="" loading="lazy" className="size-full object-cover" />
    : <span aria-hidden="true" className="font-semibold">{row.name.trim().charAt(0).toUpperCase()}</span>}</span>;
}

function RowText({ row, withQuality }: { row: ProductRow; withQuality: boolean }) {
  const context = rowContext(row, withQuality);
  return <span className="min-w-0 flex-1">
    <span className="block font-semibold leading-snug wrap-anywhere">{row.name}</span>
    <span className="block text-sm text-sf-muted">{context.text}{context.warnings.length ? <span className="font-semibold text-sf-warning">, {context.warnings.join(", ")}</span> : null}</span>
  </span>;
}

/**
 * The products list (owner approval 19/12/2026): search as you type, three quick buttons and folded filters, all in the
 * address; a tap opens the product's quick edit; «Elegir varios» changes the status of several at once.
 */
export function ProductList({ rows, options, counts, categories, openId, returnQuery, outcome }: {
  rows: ProductRow[];
  options: ProductListOptions;
  counts: Counts;
  categories: { id: string; name: string }[];
  openId: string | null;
  returnQuery: string;
  /** Changes when «Cambiar estado» comes back, done or not: the choice starts over. */
  outcome: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(options.search);
  // The address is the truth: going back, or clearing from a link, refreshes what is written here.
  const [seen, setSeen] = useState(options.search), [sent, setSent] = useState(options.search);
  if (options.search !== seen) { setSeen(options.search); if (options.search !== sent) { setSent(options.search); setSearch(options.search); } }
  const [showFilters, setShowFilters] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [open, setOpen] = useState<string | null>(openId);
  // A saved product can leave the filtered list; its panel keeps the last reading until it is closed.
  const [last, setLast] = useState<ProductRow | null>(null);
  const found = open ? rows.find(row => row.id === open) ?? null : null;
  if (found && found !== last) setLast(found);
  const current = found ?? (open && last?.id === open ? last : null);
  const [choosing, setChoosing] = useState(false);
  // Chosen products keep their row, so a choice survives another search («fuera de esta búsqueda»).
  const [chosen, setChosen] = useState<ReadonlyMap<string, ProductRow>>(new Map());
  const [changing, setChanging] = useState(false);
  const [lastOutcome, setLastOutcome] = useState(outcome);
  if (outcome !== lastOutcome) { setLastOutcome(outcome); setChoosing(false); setChosen(new Map()); setChanging(false); }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function go(patch: Partial<ProductListOptions>) {
    clearTimeout(timer.current);
    const next = { ...options, search: search.trim(), ...patch };
    setSent(next.search);
    setShown(PAGE_SIZE);
    startTransition(() => router.replace(productsHref(next), { scroll: false }));
  }
  function write(value: string) {
    setSearch(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ search: value.trim() }), value ? 450 : 0);
  }
  const clearAll = () => { setSearch(""); go({ search: "", category: "", status: "", availability: "", stock: "", featured: false, review: false, quality: false }); };
  const toggle = (row: ProductRow) => setChosen(current => { const next = new Map(current); if (next.has(row.id)) next.delete(row.id); else next.set(row.id, row); return next; });

  const category = categories.find(item => item.id === options.category)?.name;
  const chips = [
    category ? [category, { category: "" }] as const : null,
    options.status ? [STATUS_FILTERS.find(([value]) => value === options.status)![1], { status: "" }] as const : null,
    options.availability ? [AVAILABILITY_FILTERS.find(([value]) => value === options.availability)![1], { availability: "" as const }] as const : null,
    options.featured ? ["Sólo destacados", { featured: false }] as const : null,
    options.quality ? ["Fichas por completar", { quality: false }] as const : null,
  ].filter(chip => chip !== null);
  const filtered = Boolean(options.search || options.stock || options.review || chips.length);
  const quick = [
    ["Sin stock", counts.out, options.stock === "out", { stock: options.stock === "out" ? "" : "out" }],
    ["Quedan pocos", counts.low, options.stock === "low", { stock: options.stock === "low" ? "" : "low" }],
    ["Sin foto, precio o costo", counts.review, options.review, { review: !options.review }],
  ] as const;
  const outside = [...chosen.keys()].filter(id => !rows.some(row => row.id === id)).length;

  return <>
    <div className="mt-6 flex gap-2.5">
      <form role="search" className="min-w-0 flex-1" onSubmit={event => { event.preventDefault(); go({}); }}>
        <input type="search" value={search} maxLength={100} aria-label="Buscar productos" placeholder="Nombre, código o categoría" onChange={event => write(event.target.value)} className={adminUi.field} />
      </form>
      <button type="button" aria-expanded={showFilters} aria-controls="product-filters" onClick={() => setShowFilters(value => !value)} className={adminUi.secondary + " shrink-0"}>Filtros{chips.length ? ` ${chips.length}` : ""}</button>
    </div>
    <div id="product-filters" hidden={!showFilters} className="mt-3 grid items-end gap-3.5 sm:grid-cols-3">
      <label className={label}>Categoría<select value={options.category} onChange={event => go({ category: event.target.value })} className={adminUi.field}><option value="">Todas</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className={label}>Estado<select value={options.status} onChange={event => go({ status: event.target.value })} className={adminUi.field}>{STATUS_FILTERS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      <label className={label}>Venta y web<select value={options.availability} onChange={event => go({ availability: event.target.value as ProductListOptions["availability"] })} className={adminUi.field}><option value="">Todos</option>{AVAILABILITY_FILTERS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" checked={options.featured} onChange={event => go({ featured: event.target.checked })} className="size-5 accent-sf-olive" />Sólo destacados</label>
      <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" checked={options.quality} onChange={event => go({ quality: event.target.checked })} className="size-5 accent-sf-olive" />Fichas por completar</label>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {quick.map(([text, count, pressed, patch]) => <button key={text} type="button" aria-pressed={pressed} onClick={() => go(patch)} className={adminUi.chip}>{text} <span className="tabular-nums">{count}</span></button>)}
      {chips.map(([text, patch]) => <button key={text} type="button" aria-pressed aria-label={`Quitar filtro ${text}`} onClick={() => go(patch)} className={adminUi.chip}>{text} <span aria-hidden="true">×</span></button>)}
      {filtered ? <button type="button" onClick={clearAll} className={adminUi.link + " px-2 text-[.9375rem]"}>Limpiar</button> : null}
    </div>

    <div className="mt-6 flex min-h-11 items-center justify-between gap-3 border-b border-sf-border pb-1">
      <p aria-live="polite" className="text-[.9375rem] text-sf-muted">{pending ? "Buscando…" : `${rows.length} ${rows.length === 1 ? "producto" : "productos"}, precio de contado`}</p>
      {rows.length ? choosing
        ? <span className="flex gap-4">
          <button type="button" onClick={() => setChosen(current => new Map([...current, ...rows.map(row => [row.id, row] as const)]))} className={adminUi.link}>Elegir los {rows.length}</button>
          <button type="button" onClick={() => { setChoosing(false); setChosen(new Map()); }} className={adminUi.link}>Cancelar</button>
        </span>
        : <button type="button" onClick={() => setChoosing(true)} className={adminUi.link}>Elegir varios</button> : null}
    </div>

    <div aria-busy={pending} className={"transition-opacity motion-reduce:transition-none " + (pending ? "opacity-60" : "")}>
      {rows.length === 0 ? <div className={adminUi.empty + " mt-4"}>
        <p className="font-semibold text-sf-heading">{filtered ? "Sin resultados" : "Todavía no hay productos"}</p>
        {filtered ? <p className="mt-1">Probá con otra búsqueda o sacá filtros.{options.status === "" ? <> <button type="button" onClick={() => go({ status: "all" })} className={adminUi.link}>Ver también archivados</button></> : null}</p> : null}
      </div> : <ul className={adminUi.list + " mt-3"}>{rows.slice(0, shown).map(row => {
        const figure = stockText(row);
        const content = <><Thumb row={row} /><RowText row={row} withQuality={options.quality} /><RowFigure amount={row.cash === null ? "Sin precio" : money.format(row.cash)} detail={figure.text} tone={figure.danger ? "danger" : undefined} /></>;
        return <li key={row.id} className={rowItem}>{choosing
          ? <label className={rowClass + " cursor-pointer"}><input type="checkbox" checked={chosen.has(row.id)} onChange={() => toggle(row)} className="size-6 shrink-0 accent-sf-olive" />{content}</label>
          : row.internalHref ? <Link href={row.internalHref} className={rowClass}>{content}</Link>
          : <button type="button" aria-haspopup="dialog" onClick={() => setOpen(row.id)} className={rowClass}>{content}</button>}</li>;
      })}</ul>}
      {rows.length > shown ? <button type="button" onClick={() => setShown(value => value + PAGE_SIZE)} className={adminUi.secondary + " mt-4 w-full"}>Ver {Math.min(PAGE_SIZE, rows.length - shown)} más</button> : null}
    </div>

    {choosing ? <div className="sticky bottom-0 z-20 -mx-4 mt-6 flex items-center justify-between gap-3 border-t border-sf-border bg-sf-canvas/95 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8">
      <span><strong>{chosen.size} {chosen.size === 1 ? "elegido" : "elegidos"}</strong>{outside ? `, ${outside} fuera de esta búsqueda` : ""}</span>
      <button type="button" disabled={!chosen.size} onClick={() => setChanging(true)} className={adminUi.primary}>Cambiar estado</button>
    </div> : null}

    {current ? <QuickEditPanel key={current.id} row={current} onClose={() => setOpen(null)} /> : null}
    {changing ? <BulkStatusPanel rows={[...chosen.values()]} returnQuery={returnQuery} onClose={() => setChanging(false)} /> : null}
  </>;
}
