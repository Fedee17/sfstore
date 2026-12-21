"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { historyListHref } from "@/lib/admin/history-navigation";
import type { CommercialListOptions } from "@/lib/commercial-reporting/list-reader";
import { shortDay } from "@/lib/admin/customer-order-agenda";

const label = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";
const channels: Record<string, string> = { store: "En el local", web: "Por la web", order: "Por encargo" };
const origins: Record<string, string> = { current: "Cargadas en el sistema", historical: "Traídas del Excel" };
const monthBounds = (month: string) => ({ from: month + "-01", to: new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10) });

/** The chosen month rules the totals on top; picking another one puts the list back on that month. */
export function SalesMonth({ options, month }: { options: CommercialListOptions; month: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <input type="month" aria-label="Mes" aria-busy={pending} min="1900-01" required defaultValue={month} className={adminUi.field + " order-last max-w-[190px] sm:order-none"}
    onChange={event => {
      const value = event.target.value;
      if (!value || !event.target.validity.valid) return;
      startTransition(() => router.push(historyListHref({ ...options, month: value, date: "", from: "", to: "", allDates: false }, 1)));
    }} />;
}

/** Search, «Falta cobrar» and the folded filters. Every choice applies at once and stays in the address. */
export function SalesFinder({ options, month, everyDate, children }: { options: CommercialListOptions; month: string; everyDate: boolean; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const applied = options.search ?? "", from = options.from || options.date || "", to = options.to || options.date || "";
  const [search, setSearch] = useState(applied);
  // The address is the truth: going back, or clearing from a link, refreshes what is written here.
  const [seen, setSeen] = useState(applied), [sent, setSent] = useState(applied);
  if (applied !== seen) { setSeen(applied); if (applied !== sent) { setSent(applied); setSearch(applied); } }
  const [showFilters, setShowFilters] = useState(false);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function go(patch: Partial<CommercialListOptions>) {
    clearTimeout(timer.current);
    const next = { ...options, date: "", from, to, month, search: search.trim(), ...patch };
    setSent(next.search);
    startTransition(() => router.replace(historyListHref(next, 1), { scroll: false }));
  }
  function write(value: string) {
    setSearch(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ search: value.trim() }), value ? 450 : 0);
  }
  function setDates(next: { from: string; to: string }) {
    setRange(next);
    if (next.from && next.to && next.from > next.to) return;
    go({ ...next, allDates: false });
  }
  const period = range || from || to ? "between" : everyDate ? "all" : "month";
  const dates = range ?? { from, to }, invalid = Boolean(dates.from && dates.to && dates.from > dates.to);
  function setPeriod(value: string) {
    if (value === "between") { setRange({ from, to }); return; }
    setRange(null);
    // A search looks in every date, so keeping it inside the month means asking for that month's days.
    go(value === "all" ? { from: "", to: "", allDates: true } : { allDates: false, ...(search.trim() || options.pending ? monthBounds(month) : { from: "", to: "" }) });
  }
  const clearAll = () => { setSearch(""); setRange(null); go({ search: "", pending: false, channel: "all", origin: "all", from: "", to: "", allDates: false }); };
  const chips = [
    options.channel && options.channel !== "all" ? [channels[options.channel], { channel: "all" as const }] as const : null,
    options.origin && options.origin !== "all" ? [origins[options.origin], { origin: "all" as const }] as const : null,
    from || to ? [from && to ? from === to ? `El ${shortDay(from)}` : `Del ${shortDay(from)} al ${shortDay(to)}` : from ? `Desde el ${shortDay(from)}` : `Hasta el ${shortDay(to)}`, { from: "", to: "" }] as const
      : options.allDates ? ["Todas las fechas", { allDates: false }] as const : null,
  ].filter(chip => chip !== null);

  return <>
    <div className="mt-8 flex flex-wrap gap-2.5 sm:flex-nowrap">
      <form role="search" className="min-w-0 basis-full sm:flex-1" onSubmit={event => { event.preventDefault(); go({}); }}>
        <input type="search" value={search} maxLength={100} aria-label="Buscar ventas" placeholder="Buscar producto, cliente o número" onChange={event => write(event.target.value)} className={adminUi.field} />
      </form>
      <button type="button" aria-pressed={Boolean(options.pending)} onClick={() => go({ pending: !options.pending })} className={adminUi.chip + " shrink-0"}>Falta cobrar</button>
      <button type="button" aria-expanded={showFilters} aria-controls="sales-filters" onClick={() => setShowFilters(open => !open)} className={adminUi.secondary}>Filtros</button>
    </div>
    <div id="sales-filters" hidden={!showFilters}><div className="mt-3 grid items-end gap-3.5 sm:grid-cols-3">
      <label className={label}>Dónde se vendió<select value={options.channel ?? "all"} onChange={event => go({ channel: event.target.value as CommercialListOptions["channel"] })} className={adminUi.field}><option value="all">Todas</option>{Object.entries(channels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      <label className={label}>De dónde viene<select value={options.origin ?? "all"} onChange={event => go({ origin: event.target.value as CommercialListOptions["origin"] })} className={adminUi.field}><option value="all">Todas</option>{Object.entries(origins).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      <label className={label}>Fechas<select value={period} onChange={event => setPeriod(event.target.value)} className={adminUi.field}><option value="month">El mes elegido arriba</option><option value="all">Todas las fechas</option><option value="between">Entre dos fechas</option></select></label>
      {period === "between" ? <>
        <label className={label}>Desde<input type="date" value={dates.from} onChange={event => setDates({ ...dates, from: event.target.value })} className={adminUi.field} /></label>
        <label className={label}>Hasta<input type="date" value={dates.to} aria-invalid={invalid} onChange={event => setDates({ ...dates, to: event.target.value })} className={adminUi.field} /></label>
      </> : null}
    </div>
    {invalid ? <p role="alert" className="mt-2 font-semibold text-sf-danger">«Desde» tiene que ser anterior a «Hasta».</p> : null}</div>
    {chips.length || options.pending || applied ? <div className="mt-3 flex flex-wrap items-center gap-2">
      {chips.map(([text, patch]) => <button key={text} type="button" aria-pressed aria-label={`Quitar filtro ${text}`} onClick={() => { if ("from" in patch) setRange(null); go(patch); }} className={adminUi.chip}>{text} <span aria-hidden="true">×</span></button>)}
      <button type="button" onClick={clearAll} className={adminUi.link + " px-2 text-[.9375rem]"}>Sacar filtros</button>
    </div> : null}
    <div aria-busy={pending} className={"transition-opacity motion-reduce:transition-none " + (pending ? "opacity-60" : "")}>{children}</div>
  </>;
}
