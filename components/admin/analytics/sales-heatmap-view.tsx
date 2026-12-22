"use client";

import { useState } from "react";
import { adminWholeMoneyFromCents } from "@/lib/admin/money";
import { SALES_PEAK_MIN, salesPeak } from "@/lib/admin/report-view";
import { HEATMAP_WINDOW_DAYS, WEEKDAYS, type SalesHeatmap } from "@/lib/admin/sales-heatmap";

const day = (value: string) => value.split("-").reverse().join("/");
const salesCount = (count: number) => `${count} ${count === 1 ? "venta" : "ventas"}`;
const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")} h`;

/** Paid sales by weekday and hour; the owner switches between the last 90 days and the whole history. The title names
 * the best moment only with enough sales (same criterion as Comportamiento). */
export function SalesHeatmapView({ recent, all }: { recent: SalesHeatmap; all: SalesHeatmap }) {
  const [range, setRange] = useState<"recent" | "all">("recent");
  const data = range === "recent" ? recent : all;
  const peak = salesPeak(data);
  const active = data.cells.flatMap(row => row.flatMap((cell, hour) => cell.sales ? [hour] : []));
  const hours = active.length ? Array.from({ length: Math.max(...active) - Math.min(...active) + 1 }, (_, i) => Math.min(...active) + i) : [];
  const max = Math.max(1, ...data.cells.flat().map(cell => cell.sales));
  const scope = range === "recent" ? `últimos ${HEATMAP_WINDOW_DAYS} días` : "todo el historial";
  return <div className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="horarios-title" className="text-xl font-semibold tracking-tight">{peak ? peak.title : "Días y horarios de venta"}</h2>
      <div role="group" aria-label="Período" className="flex w-fit gap-1 rounded-full border border-sf-border bg-sf-surface p-1">
        {(["recent", "all"] as const).map(r => <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}
          className={`min-h-9 rounded-full px-3 text-sm ${range === r ? "bg-sf-olive-soft font-semibold text-sf-olive-strong" : "text-sf-muted"}`}>{r === "recent" ? `Últimos ${HEATMAP_WINDOW_DAYS} días` : "Todo el historial"}</button>)}
      </div>
    </header>
    <p className="text-sm text-sf-muted">Ventas pagadas del {day(data.from)} al {day(data.to)}, por día y hora.</p>
    {data.totalSales ? <div className="overflow-x-auto"><table className="border-separate border-spacing-1 text-center text-xs"><caption className="sr-only">Ventas pagadas por día de la semana y hora, {scope}</caption>
      <thead><tr><th scope="col" className="p-1 text-left"><span className="sr-only">Día</span></th>{hours.map(hour => <th key={hour} scope="col" className="p-1 font-normal text-sf-muted">{String(hour).padStart(2, "0")}</th>)}</tr></thead>
      <tbody>{data.cells.map((row, weekday) => <tr key={weekday}><th scope="row" className="p-1 pr-2 text-left font-semibold">{WEEKDAYS[weekday].slice(0, 3)}</th>{hours.map(hour => {
        const cell = row[hour], ratio = cell.sales / max, isPeak = peak?.weekday === weekday && peak.hour === hour;
        return <td key={hour} title={`${WEEKDAYS[weekday]} ${hourLabel(hour)}: ${salesCount(cell.sales)} · ${adminWholeMoneyFromCents(cell.amountCents)}`}
          className={`size-8 min-w-8 rounded-md tabular-nums ${ratio > 0.5 ? "text-sf-surface" : "text-sf-heading"} ${isPeak ? "font-bold outline-2 outline-offset-1 outline-sf-warning" : ""}`}
          style={{ backgroundColor: cell.sales ? `color-mix(in srgb, var(--color-sf-olive) ${Math.round(15 + 85 * ratio)}%, transparent)` : "var(--color-sf-canvas)" }}>{cell.sales || ""}</td>;
      })}</tr>)}</tbody></table></div> : <p className="text-sm text-sf-muted">No hay ventas pagadas con hora registrada en este período.</p>}
    {!peak && data.totalSales && data.totalSales < SALES_PEAK_MIN ? <p className="text-sm text-sf-muted">{`Con ${salesCount(data.totalSales)} todavía no se puede elegir el mejor horario: hacen falta ${SALES_PEAK_MIN}.`}</p> : null}
    <p className="text-xs text-sf-muted">{salesCount(data.totalSales)} con hora registrada.{data.skippedLateEntry ? ` ${data.skippedLateEntry === 1 ? "1 venta cargada otro día queda fuera, porque su hora no es" : `${data.skippedLateEntry} ventas cargadas otro día quedan fuera, porque su hora no es`} la de la venta.` : ""}{data.skippedHistorical ? ` ${data.skippedHistorical === 1 ? "1 venta histórica importada no tiene" : `${data.skippedHistorical} ventas históricas importadas no tienen`} hora, así que no aparece${data.skippedHistorical === 1 ? "" : "n"}.` : ""}</p>
  </div>;
}
