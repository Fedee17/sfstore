import type { ReactNode } from "react";
import { AdminIcon } from "../admin-icons";

/**
 * One row of the product sheet: closed it shows its current value; open, its fields. The fields stay in the form
 * while closed, so a closed row still saves what it holds.
 */
export function SheetRow({ label, summary, open, children }: { label: string; summary: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details data-row={label} open={open || undefined} className="group border-b border-sf-border">
      <summary className="grid min-h-[60px] cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-sm py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive sm:grid-cols-[180px_minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
        <span className="font-semibold">{label}</span>
        <span className="col-start-1 row-start-2 min-w-0 truncate sm:col-start-2 sm:row-start-1">{summary}</span>
        <AdminIcon name="chevron" className="col-start-2 row-span-2 row-start-1 size-4 text-sf-muted transition-transform group-open:rotate-180 motion-reduce:transition-none sm:col-start-3 sm:row-span-1" />
      </summary>
      <div className="grid min-w-0 gap-4 pb-6 pt-1 sm:pl-[196px]">{children}</div>
    </details>
  );
}
