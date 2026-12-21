"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { AdminIcon } from "@/components/admin/admin-icons";

/** Opens the panel with that id. Rows and panels are separate, so a row that changes group never closes its panel. */
export function PanelButton({ panel, className, children }: { panel: string; className: string; children: ReactNode }) {
  return <button type="button" aria-haspopup="dialog" className={className} onClick={() => (document.getElementById(panel) as HTMLDialogElement | null)?.showModal()}>{children}</button>;
}

/**
 * The side panel of every list. Opened by a PanelButton, or held open by `open` when the page decides what it shows;
 * closing it (×, Escape or the shade) calls `onClose`. A `footer` stays at the bottom while the content scrolls.
 */
export function SidePanel({ id, title, subtitle, open, onClose, footer, children }: { id: string; title: string; subtitle?: ReactNode; open?: boolean; onClose?: () => void; footer?: ReactNode; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element || open === undefined) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return <dialog ref={dialog} id={id} aria-labelledby={`${id}-title`} className={adminUi.panel + (footer ? " pb-0 sm:pb-0" : "")} onClose={onClose} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0 pt-1.5">
        <h2 id={`${id}-title`} className="text-2xl leading-tight font-semibold tracking-tight wrap-anywhere">{title}</h2>
        {subtitle ? <p className="mt-1 text-sf-muted">{subtitle}</p> : null}
      </div>
      <button type="button" aria-label="Cerrar" onClick={event => event.currentTarget.closest("dialog")?.close()} className="grid size-11 shrink-0 place-items-center rounded-xl text-sf-muted hover:bg-sf-olive-soft/60 focus-visible:outline-2 focus-visible:outline-sf-olive"><AdminIcon name="close" /></button>
    </div>
    {children}
    {footer ? <div className="sticky bottom-0 -mx-5 mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-sf-border bg-sf-canvas px-5 py-4 sm:-mx-7 sm:px-7">{footer}</div> : null}
  </dialog>;
}
