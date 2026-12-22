// Shared pieces of the Informes charts. One accent (olive, owner request 22/12/2026): the bars and cells use
// bg-sf-olive or its tints, and every chart also ships its values as text (labels, a tooltip or a table).
const compact = new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 });
export const compactMoney = (cents: number) => `${cents < 0 ? "−" : ""}$ ${compact.format(Math.abs(cents) / 100)}`;

export function ChartTooltip({ leftPercent, title, children }: { leftPercent: number; title: string; children: React.ReactNode }) {
  const align = leftPercent > 70 ? "-translate-x-full" : leftPercent < 30 ? "" : "-translate-x-1/2";
  return <div role="status" className={`pointer-events-none absolute top-8 z-10 min-w-44 rounded-xl border border-sf-border bg-sf-surface p-3 text-sm shadow-lg ${align}`} style={{ left: `${leftPercent}%` }}>
    <p className="font-semibold">{title}</p>
    <dl className="mt-2 grid gap-1">{children}</dl>
  </div>;
}

export function TooltipRow({ name, value }: { name: string; value: string }) {
  return <div className="flex items-center justify-between gap-4">
    <dt className="text-sf-muted">{name}</dt>
    <dd className="font-semibold tabular-nums">{value}</dd>
  </div>;
}
