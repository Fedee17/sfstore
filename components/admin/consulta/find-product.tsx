"use client";

import Link from "next/link";
import { useMemo, useRef } from "react";
import { MATE_ATTRIBUTE_FIELDS, PERFUME_ATTRIBUTE_FIELDS, getCatalogAttributeNameAliases, getCatalogAttributeOptionLabel, getCatalogAttributeValues, type CatalogAttributeField, type CatalogAttributeKey } from "@/lib/catalog/attribute-config";
import { canSell, findProducts, optionsText, STATUS_LABELS } from "@/lib/admin/customer-reply";
import { filterQuickCatalogProducts, type QuickCatalogProduct } from "@/lib/admin/quick-catalog";
import { AdminIcon } from "@/components/admin/admin-icons";
import { adminUi } from "@/components/admin/admin-ui";
import { ProductRow } from "./product-row";
import { More, PhotoTile, tileGrid } from "./reply-parts";
import { CopiedText, type Copy } from "./use-copy";

/** `category`, `status`, `stock` or the key of a product characteristic. */
export type ReplyFilters = Readonly<Record<string, string>>;
export type FindState = { query: string; filters: ReplyFilters; showAll: boolean };

const ATTRIBUTE_ALIASES = Object.fromEntries([...PERFUME_ATTRIBUTE_FIELDS, ...MATE_ATTRIBUTE_FIELDS].map(({ key }) => [key, getCatalogAttributeNameAliases(key)]));
const TILES = [["perfumes", "Perfumes", "perfumes"], ["mates", "Mates", "mates"], ["termos", "Termos", "termos"], ["accesorios-materos", "Accesorios materos", "accesorios"]] as const;
const STOCK_LABELS = { in: "Con stock", out: "Sin stock" };

type FilterField = { key: string; label: string; all: string; options: [value: string, label: string][] };

export function FindProduct({ products, state, onChange, openId, setOpenId, copy, onGuide }: {
  products: QuickCatalogProduct[]; state: FindState; onChange: (state: FindState) => void;
  openId: string | null; setOpenId: (id: string | null) => void; copy: Copy; onGuide: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { filters, showAll } = state, query = state.query.trim();

  const groups = useMemo(() => {
    const categories = new Map(products.flatMap(({ category }) => category ? [[category.id, category.name] as const] : []));
    // Only the values some product has.
    const fields = (list: readonly CatalogAttributeField[]): FilterField[] => list.map(({ key, label, options }) => {
      const used = new Set<string>(products.flatMap(product => getCatalogAttributeValues(product.attributes, key)));
      return { key, label, all: "Todos", options: options.filter(({ value }) => used.has(value)).map((item): [string, string] => [item.value, item.label]) };
    }).filter(({ options }) => options.length > 0);
    const general: FilterField[] = [
      { key: "category", label: "Categoría", all: "Todas", options: [...categories].sort(([, a], [, b]) => a.localeCompare(b, "es")) },
      { key: "status", label: "Estado", all: "Todos", options: Object.entries(STATUS_LABELS) },
      { key: "stock", label: "Stock", all: "Todos", options: Object.entries(STOCK_LABELS) },
    ];
    return { general, perfumes: fields(PERFUME_ATTRIBUTE_FIELDS), mates: fields(MATE_ATTRIBUTE_FIELDS) };
  }, [products]);

  const { products: results, recovered } = useMemo(() => {
    const { category, status, stock, ...attributes } = filters;
    return findProducts(filterQuickCatalogProducts(products, { categoryId: category, status, stock: stock === "in" || stock === "out" ? stock : undefined, attributes, attributeAliases: ATTRIBUTE_ALIASES }), query);
  }, [products, filters, query]);

  const active = Object.entries(filters);
  const optionLabel = (key: string, value: string) => groups.general.find(field => field.key === key)?.options.find(([option]) => option === value)?.[1]
    ?? getCatalogAttributeOptionLabel(key as CatalogAttributeKey, value);
  const setFilter = (key: string, value: string) => {
    const rest = Object.fromEntries(active.filter(([name]) => name !== key));
    setOpenId(null);
    onChange({ ...state, filters: value ? { ...rest, [key]: value } : rest });
  };
  const clearFilters = () => { dialog.current?.close(); onChange({ ...state, filters: {}, showAll: false }); };

  const idle = !query && !active.length && !showAll;
  const sellable = results.filter(canSell);
  const inStock = results.filter(product => product.status === "active" && product.stock > 0).length;
  const unpublished = results.filter(product => product.status !== "active").length;
  const counts = [[inStock, "con stock"], [results.length - inStock - unpublished, "sin stock"], [unpublished, "sin publicar"]].filter(([count]) => count).map(([count, label]) => `${count} ${label}`).join(", ");
  // The only result opens by itself: it is the one being asked about.
  const isOpen = (product: QuickCatalogProduct) => openId === null ? Boolean(query) && results.length === 1 : openId === product.id;

  const select = (field: FilterField) => <label key={field.key} className="grid min-w-0 gap-1.5 text-sm font-semibold">{field.label}
    <select value={filters[field.key] ?? ""} onChange={event => setFilter(field.key, event.target.value)} className={adminUi.field}>
      <option value="">{field.all}</option>{field.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>;
  const summary = (fields: FilterField[]) => fields.filter(({ key }) => filters[key]).map(({ key }) => optionLabel(key, filters[key])).join(", ") || "todos";

  return <>
    <div className="flex items-end gap-2.5">
      <label className="min-w-0 flex-1"><span className="sr-only">Producto por el que pregunta</span>
        <input type="search" value={state.query} autoFocus autoComplete="off" enterKeyHint="search" placeholder="Asad, mate imperial…" className={adminUi.field + " h-14 px-4 text-lg"}
          onChange={event => { setOpenId(null); copy.clear(); onChange({ ...state, query: event.target.value }); }} />
      </label>
      <button type="button" onClick={() => dialog.current?.showModal()} className={adminUi.secondary + " h-14"}><AdminIcon name="filter" className="size-5 max-sm:hidden" />{active.length ? `Filtros (${active.length})` : "Filtros"}</button>
    </div>
    {active.length ? <div className="mt-3 flex flex-wrap gap-2">{active.map(([key, value]) => <button key={key} type="button" onClick={() => setFilter(key, "")} aria-label={`Quitar filtro ${optionLabel(key, value)}`} className={adminUi.chip}>{optionLabel(key, value)}<AdminIcon name="close" className="size-4" /></button>)}</div> : null}

    <div className="mt-5">
      {idle ? <>
        <div className={tileGrid + " lg:grid-cols-4"}>{TILES.map(([slug, label, photo]) => {
          const category = products.find(product => product.category?.slug === slug)?.category;
          return category ? <PhotoTile key={slug} label={label} image={`/home/category-${photo}.webp`} onClick={() => setFilter("category", category.id)} /> : null;
        })}</div>
        <button type="button" onClick={() => onChange({ ...state, showAll: true })} className={adminUi.link + " mt-2.5"}>Ver todos los productos</button>
      </> : !results.length ? <div className={adminUi.empty}>
        <p className="text-lg font-semibold text-sf-heading">{query ? `No hay nada con «${query}»` : "Ningún producto cumple esos filtros"}</p>
        <p className="mt-1">{active.length ? "Puede estar escondido por los filtros." : "Probá con menos palabras o con la marca."}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2.5">
          {active.length ? <button type="button" onClick={clearFilters} className={adminUi.secondary}>Limpiar filtros</button> : null}
          <button type="button" onClick={onGuide} className={adminUi.secondary}>Buscarle algo parecido</button>
          <Link href="/admin/pedidos/nuevo" className={adminUi.secondary}>Anotar encargo</Link>
        </div>
      </div> : <>
        {recovered ? <p className={adminUi.note + " mb-3"}>No hay nada escrito «{query}». Lo más parecido:</p> : null}
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-5">
          <p role="status" className="text-sf-muted">{counts}</p>
          {sellable.length > 1 && sellable.length <= 5 ? <button type="button" onClick={() => copy.copy("list", optionsText(sellable, "¡Hola! Sí, tengo estos:"))} className={adminUi.link}>Copiar los {sellable.length} con stock</button> : null}
          {showAll && !query && !active.length ? <button type="button" onClick={() => onChange({ ...state, showAll: false })} className={adminUi.link}>Cerrar la lista</button> : null}
        </div>
        <CopiedText id="list" copied={copy.copied} />
        <ul className={adminUi.list + " mt-1"}>{results.map(product => <ProductRow key={product.id} product={product} products={products} copy={copy}
          open={isOpen(product)} onToggle={() => setOpenId(isOpen(product) ? "" : product.id)}
          onOpenProduct={other => { copy.clear(); setOpenId(other.id); onChange({ query: other.name, filters: {}, showAll: false }); }} />)}</ul>
      </>}
    </div>

    <dialog ref={dialog} aria-labelledby="reply-filters-title" className={adminUi.panel} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id="reply-filters-title" className="text-2xl font-semibold tracking-tight">Filtros</h2>
        <button type="button" aria-label="Cerrar" onClick={() => dialog.current?.close()} className="grid size-11 place-items-center rounded-xl text-sf-muted hover:bg-sf-olive-soft/60 focus-visible:outline-2 focus-visible:outline-sf-olive"><AdminIcon name="close" /></button>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3.5">{groups.general.map(select)}</div>
      {groups.perfumes.length ? <More title="De perfumes" hint={summary(groups.perfumes)}><div className="grid grid-cols-2 gap-3.5">{groups.perfumes.map(select)}</div></More> : null}
      {groups.mates.length ? <More title="De mates" hint={summary(groups.mates)}><div className="grid grid-cols-2 gap-3.5">{groups.mates.map(select)}</div></More> : null}
      <div className="mt-6 flex flex-wrap gap-2.5">
        <button type="button" onClick={() => { dialog.current?.close(); onChange({ ...state, showAll: true }); }} className={adminUi.primary}>Ver {results.length} {results.length === 1 ? "producto" : "productos"}</button>
        <button type="button" onClick={clearFilters} className={adminUi.secondary}>Limpiar filtros</button>
      </div>
    </dialog>
  </>;
}
