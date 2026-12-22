import Link from "next/link";
import { adminWholeMoneyFromCents } from "@/lib/admin/money";
import { compactMoney } from "./chart-parts";

export type TrendPoint = { month: string; label: string; salesCents: number };

/** Paid sales of the last six months: one bar per month with its amount written on top, the month on screen in the
 * accent and the rest in a tint. Each bar opens its month. */
export function TrendChart({ points, selected }: { points: TrendPoint[]; selected: string }) {
  const max = Math.max(1, ...points.map(point => point.salesCents));
  return <ol className="grid h-56 grid-cols-6 gap-1.5 sm:gap-4" aria-label="Ventas pagadas por mes">
    {points.map(point => {
      const current = point.month === selected;
      return <li key={point.month} className="min-w-0">
        <Link href={`?month=${point.month}`} aria-current={current ? "page" : undefined} aria-label={`${point.label}: ${adminWholeMoneyFromCents(point.salesCents)}`}
          className="group flex h-full flex-col items-center gap-1.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive">
          <span className="flex w-full flex-1 flex-col items-center justify-end gap-1">
            <span className={`text-[11px] whitespace-nowrap tabular-nums sm:text-xs ${current ? "font-semibold text-sf-heading" : "text-sf-muted"}`}>
              {point.salesCents ? <><span className="max-sm:hidden">$ </span>{compactMoney(point.salesCents).slice(2)}</> : "—"}</span>
            <span aria-hidden="true" className={`w-full max-w-16 rounded-t-lg transition-colors motion-reduce:transition-none ${current ? "bg-sf-olive" : "bg-sf-olive/25 group-hover:bg-sf-olive/45"}`}
              style={{ height: `${point.salesCents ? Math.max(2, point.salesCents / max * 80) : 1}%` }} />
          </span>
          <span className={`text-xs ${current ? "font-semibold text-sf-heading" : "text-sf-muted"}`}>{point.label}</span>
        </Link>
      </li>;
    })}
  </ol>;
}
