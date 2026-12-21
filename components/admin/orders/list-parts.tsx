import type { ReactNode } from "react";
import { adminUi } from "@/components/admin/admin-ui";

/** Pieces shared by «De la web» and «Encargos». */
export const rowClass = "flex min-h-14 w-full min-w-0 items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-sf-olive-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sf-olive motion-reduce:transition-none sm:gap-4 sm:px-4";
export const rowItem = "border-b border-sf-border last:border-b-0";
export const dangerNote = "rounded-2xl bg-sf-danger-soft px-4 py-3 font-medium text-sf-danger";
export const dangerButton = adminUi.secondary + " text-sf-danger!";

export type Fact = [label: string, value: ReactNode, detail?: ReactNode] | false | null | undefined;
export function Facts({ rows }: { rows: Fact[] }) {
  return <dl>{rows.map(row => row ? <div key={row[0]} className="flex justify-between gap-4 border-b border-sf-border/70 py-2.5"><dt className="shrink-0 text-sf-muted">{row[0]}</dt><dd className="min-w-0 text-right wrap-anywhere">{row[1]}{row[2] ? <span className="block text-sm text-sf-muted">{row[2]}</span> : null}</dd></div> : null)}</dl>;
}

/** The figure of a row: the amount and, under it, what is out of the ordinary. */
export function RowFigure({ amount, detail, tone }: { amount?: ReactNode; detail?: ReactNode; tone?: "warning" | "danger" }) {
  return <span className="max-w-[45%] shrink-0 text-right text-[.9375rem] leading-snug tabular-nums">
    {amount ? <span className="block font-semibold">{amount}</span> : null}
    {detail ? <span className={"block text-sm " + (tone === "danger" ? "font-semibold text-sf-danger" : tone === "warning" ? "font-semibold text-sf-warning" : "text-sf-muted")}>{detail}</span> : null}
  </span>;
}

