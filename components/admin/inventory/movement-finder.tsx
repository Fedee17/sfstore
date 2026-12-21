"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { movementsHref, type MovementOptions } from "@/lib/admin/stock-replenish";

const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";
const day = (value: string) => value.split("-").reverse().join("/");

/** Search, type and dates of Movimientos. Each choice applies at once and stays in the address; the product a link
 * arrived with shows as one more removable filter. */
export function MovementFinder({ options, types, productName, children }: { options: Required<MovementOptions>; types: [string, string][]; productName: string; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const applied = options.search;
  const [search, setSearch] = useState(applied);
  // The address is the truth: going back, or removing a filter, refreshes what is written here.
  const [seen, setSeen] = useState(applied), [sent, setSent] = useState(applied);
  if (applied !== seen) { setSeen(applied); if (applied !== sent) { setSent(applied); setSearch(applied); } }
  const [showFilters, setShowFilters] = useState(false);
  const [dates, setDates] = useState({ from: options.from, to: options.to });
  const invalid = Boolean(dates.from && dates.to && dates.from > dates.to);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function go(patch: MovementOptions) {
    clearTimeout(timer.current);
    const next = { ...options, search: search.trim(), ...patch };
    setSent(next.search);
    startTransition(() => router.replace(movementsHref(next, 1), { scroll: false }));
  }
  function write(value: string) {
    setSearch(value);
    clearTimeout(timer.current);
    // A new search looks in every product, like the field says.
    timer.current = setTimeout(() => go({ search: value.trim(), product: "" }), value ? 450 : 0);
  }
  function setDate(patch: { from?: string; to?: string }) {
    const next = { ...dates, ...patch };
    setDates(next);
    if (!(next.from && next.to && next.from > next.to)) go(next);
  }
  const typeName = types.find(([value]) => value === options.type)?.[1];
  const chips = [
    options.product ? [productName, { product: "" }] as const : null,
    typeName ? [typeName, { type: "" }] as const : null,
    options.from ? [`Desde ${day(options.from)}`, { from: "" }] as const : null,
    options.to ? [`Hasta ${day(options.to)}`, { to: "" }] as const : null,
  ].filter(chip => chip !== null);

  return <>
    <div className="mt-6 flex gap-2.5">
      <form role="search" className="min-w-0 flex-1" onSubmit={event => { event.preventDefault(); go({ product: "" }); }}>
        <input type="search" name="search" value={search} maxLength={100} autoComplete="off" aria-label="Buscar producto o código" placeholder="Buscar producto o código" onChange={event => write(event.target.value)} className={adminUi.field} />
      </form>
      <button type="button" aria-expanded={showFilters} aria-controls="movimientos-filtros" onClick={() => setShowFilters(open => !open)} className={adminUi.secondary}>Filtros</button>
    </div>
    <div id="movimientos-filtros" hidden={!showFilters} className="mt-3 grid items-end gap-3.5 sm:grid-cols-3">
      <label className={label}>Tipo<select name="type" value={options.type} onChange={event => go({ type: event.target.value })} className={adminUi.field}><option value="">Todos</option>{types.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      <label className={label}>Desde<input name="from" type="date" value={dates.from} onChange={event => setDate({ from: event.target.value })} className={adminUi.field} /></label>
      <label className={label}>Hasta<input name="to" type="date" value={dates.to} aria-invalid={invalid} onChange={event => setDate({ to: event.target.value })} className={adminUi.field} /></label>
    </div>
    {invalid ? <p role="alert" className="mt-3 rounded-2xl bg-sf-danger-soft px-4 py-3 font-medium text-sf-danger">La fecha Desde tiene que ser anterior a Hasta.</p> : null}
    {chips.length ? <div className="mt-3 flex flex-wrap items-center gap-2">
      {chips.map(([text, patch]) => <button key={text} type="button" aria-pressed aria-label={`Quitar filtro ${text}`} onClick={() => { if ("from" in patch || "to" in patch) setDates(current => ({ ...current, ...patch })); go(patch); }} className={adminUi.chip}>{text} <span aria-hidden="true">×</span></button>)}
      {chips.length > 1 ? <button type="button" onClick={() => { setSearch(""); setDates({ from: "", to: "" }); go({ search: "", product: "", type: "", from: "", to: "" }); }} className={adminUi.link + " px-2 text-[.9375rem]"}>Limpiar</button> : null}
    </div> : null}
    <p role="status" className="mt-2 min-h-6 text-[.9375rem] text-sf-muted">{pending ? "Buscando…" : ""}</p>
    <div aria-busy={pending} className={"transition-opacity motion-reduce:transition-none " + (pending ? "opacity-60" : "")}>{children}</div>
  </>;
}
