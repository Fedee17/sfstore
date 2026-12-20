"use client";

import type { ReactNode } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { AdminIcon } from "@/components/admin/admin-icons";

/** Opens the panel with that id. Rows and panels are separate, so a row that changes group never closes its panel. */
export function PanelButton({ panel, className, children }: { panel: string; className: string; children: ReactNode }) {
  return <button type="button" aria-haspopup="dialog" className={className} onClick={() => (document.getElementById(panel) as HTMLDialogElement | null)?.showModal()}>{children}</button>;
}

export function SidePanel({ id, title, subtitle, children }: { id: string; title: string; subtitle?: string; children: ReactNode }) {
  return <dialog id={id} aria-labelledby={`${id}-title`} className={adminUi.panel} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0 pt-1.5">
        <h2 id={`${id}-title`} className="text-2xl leading-tight font-semibold tracking-tight wrap-anywhere">{title}</h2>
        {subtitle ? <p className="mt-1 text-sf-muted">{subtitle}</p> : null}
      </div>
      <button type="button" aria-label="Cerrar" onClick={event => event.currentTarget.closest("dialog")?.close()} className="grid size-11 shrink-0 place-items-center rounded-xl text-sf-muted hover:bg-sf-olive-soft/60 focus-visible:outline-2 focus-visible:outline-sf-olive"><AdminIcon name="close" /></button>
    </div>
    {children}
  </dialog>;
}
