import Link from "next/link";
import type { ReactNode } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { adminMoneyFromCents } from "@/lib/admin/money";
import { countLabel, groupByReason } from "@/lib/admin/price-groups";

/** Pieces shared by «Por porcentaje», «En dólares» and the families' prices. */
export const priceField = "min-h-11 min-w-0 rounded-xl border border-sf-border bg-sf-surface px-3 text-base font-normal focus:border-sf-olive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive";
export const successNote = "rounded-2xl bg-sf-success-soft px-4 py-3 font-medium text-sf-success";
export const dangerNote = "rounded-2xl bg-sf-danger-soft px-4 py-3 font-medium text-sf-danger";

/** Sub-tabs of «Precios», drawn like the section tabs of the menu. */
export function PriceTabs({ current, aside }: { current: "percent" | "usd"; aside?: ReactNode }) {
  const tabs = [["percent", "/admin/productos/precios", "Por porcentaje"], ["usd", "/admin/productos/dolar", "En dólares"]] as const;
  return <div className="flex flex-wrap items-center justify-between gap-3">
    <nav aria-label="Precios"><ul className="flex gap-2">
      {tabs.map(([key, href, label]) => <li key={key}><Link href={href} aria-current={key === current ? "page" : undefined} className={adminUi.chip + (key === current ? " border-sf-olive bg-sf-olive-soft text-sf-deep" : "")}>{label}</Link></li>)}
    </ul></nav>
    {aside}
  </div>;
}

/** The new amount and, under it, the one it replaces. */
export function MoveFigure({ move }: { move: { fromCents: number; toCents: number } }) {
  return <span className="block text-right tabular-nums">
    <span className="block font-semibold">{adminMoneyFromCents(move.toCents)}</span>
    <span className="block text-sm text-sf-muted">antes {adminMoneyFromCents(move.fromCents)}</span>
  </span>;
}

/** What is not adjusted, folded, with each reason said once. */
export function SkipList<T extends { reason: string }>({ items, one, many, name }: { items: readonly T[]; one: string; many: string; name: (item: T) => string }) {
  if (!items.length) return null;
  return <details className="border-y border-sf-border">
    <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-sf-heading select-none focus-visible:outline-2 focus-visible:outline-sf-olive">{countLabel(items.length, one, many)} no se {items.length === 1 ? "ajusta" : "ajustan"}</summary>
    <div className="grid gap-4 pb-4">{groupByReason(items).map(group => <section key={group.reason}>
      <h3 className="font-semibold">{group.reason}</h3>
      <p className="mt-1 text-sf-muted wrap-anywhere">{group.items.map(name).join(", ")}</p>
    </section>)}</div>
  </details>;
}
