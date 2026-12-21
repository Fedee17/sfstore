"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { historyListHref } from "@/lib/admin/history-navigation";
import { shortDay } from "@/lib/admin/customer-order-agenda";
import type { CommercialListOptions } from "@/lib/commercial-reporting/list-reader";

const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";
const origins: Record<string, string> = { current: "Cargadas en el sistema", historical: "Traídas del Excel" };

/** Search filters while typing; «Filtros» folds origin and dates. Every active filter stays in view and is removed by touching it. */
export function PurchaseFinder({ options, children }: { options: CommercialListOptions; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const applied = options.search ?? "", from = options.from || options.date || "", to = options.to || options.date || "";
  const [search, setSearch] = useState(applied);
  // The address is the truth: going back, or a link that clears it, refreshes what is written here.
  const [seen, setSeen] = useState(applied), [sent, setSent] = useState(applied);
  if (applied !== seen) { setSeen(applied); if (applied !== sent) { setSent(applied); setSearch(applied); } }
  const [showFilters, setShowFilters] = useState(false);
  const [dates, setDatesState] = useState({ from, to });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function go(patch: Partial<CommercialListOptions>) {
    clearTimeout(timer.current);
    const next = { ...options, date: "", from, to, search: search.trim(), ...patch };
    setSent(next.search ?? "");
    startTransition(() => router.replace(historyListHref(next, 1), { scroll: false }));
  }
  function write(value: string) {
    setSearch(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ search: value.trim() }), value ? 450 : 0);
  }
  const invalid = Boolean(dates.from && dates.to && dates.from > dates.to);
  function setDates(next: { from: string; to: string }) {
    setDatesState(next);
    if (next.from && next.to && next.from > next.to) return;
    go(next);
  }
  const chips = [
    options.origin && options.origin !== "all" ? [origins[options.origin], { origin: "all" as const }] as const : null,
    from ? [`Desde el ${shortDay(from)}`, { from: "" }] as const : null,
    to ? [`Hasta el ${shortDay(to)}`, { to: "" }] as const : null,
  ].filter(chip => chip !== null);
  const clearAll = () => { setSearch(""); setDatesState({ from: "", to: "" }); go({ search: "", origin: "all", from: "", to: "" }); };

  return <>
    <div className="mt-7 flex gap-2.5">
      <form role="search" className="min-w-0 flex-1" onSubmit={event => { event.preventDefault(); go({}); }}>
        <input type="search" value={search} maxLength={100} aria-label="Buscar compras" placeholder="Producto o proveedor" onChange={event => write(event.target.value)} className={adminUi.field} />
      </form>
      <button type="button" aria-expanded={showFilters} aria-controls="purchase-filters" onClick={() => setShowFilters(open => !open)} className={adminUi.secondary + " shrink-0"}>Filtros</button>
    </div>
    <div id="purchase-filters" hidden={!showFilters}>
      <div className="mt-3 grid items-end gap-3.5 sm:grid-cols-3">
        <label className={label}>Origen<select value={options.origin ?? "all"} onChange={event => go({ origin: event.target.value as CommercialListOptions["origin"] })} className={adminUi.field}><option value="all">Todas</option>{Object.entries(origins).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        <label className={label}>Desde<input type="date" value={dates.from} onChange={event => setDates({ ...dates, from: event.target.value })} className={adminUi.field} /></label>
        <label className={label}>Hasta<input type="date" value={dates.to} aria-invalid={invalid} onChange={event => setDates({ ...dates, to: event.target.value })} className={adminUi.field} /></label>
      </div>
      {invalid ? <p role="alert" className="mt-2 font-semibold text-sf-danger">La fecha «Desde» es posterior a «Hasta».</p> : null}
    </div>
    {chips.length || applied ? <div className="mt-3 flex flex-wrap items-center gap-2">
      {chips.map(([text, patch]) => <button key={text} type="button" aria-pressed aria-label={`Quitar filtro ${text}`} onClick={() => { if ("from" in patch || "to" in patch) setDatesState({ ...dates, ...patch }); go(patch); }} className={adminUi.chip}>{text} <span aria-hidden="true">×</span></button>)}
      <button type="button" onClick={clearAll} className={adminUi.link + " px-2 text-[.9375rem]"}>Sacar filtros</button>
    </div> : null}
    <div aria-busy={pending} className={"transition-opacity motion-reduce:transition-none " + (pending ? "opacity-60" : "")}>{children}</div>
  </>;
}
