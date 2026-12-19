"use client";

import { useEffect, useRef } from "react";

const DIALOG_ID = "admin-search";

function typingTarget(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/** Opens the one search dialog from any button of the admin chrome. */
export function openAdminSearch() {
  const dialog = document.getElementById(DIALOG_ID);
  if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
}

/** Ctrl/Cmd + K, or «/» outside a text field, opens the admin-wide search from any screen. */
export function GlobalSearchShortcut() {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const open = event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey) || event.key === "/" && !typingTarget(event.target);
      if (!open || dialog.current?.open) return;
      event.preventDefault();
      openAdminSearch();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <dialog ref={dialog} id={DIALOG_ID} aria-labelledby="global-search-title" className="mx-auto mt-[12vh] w-[min(36rem,calc(100%-2rem))] rounded-2xl border border-sf-border/80 bg-sf-surface p-5 text-sf-heading shadow-xl backdrop:bg-sf-night/40" onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <form action="/admin/buscar" method="get" role="search" className="grid gap-3">
        <label id="global-search-title" htmlFor="global-search-input" className="font-semibold">Buscar en el admin</label>
        <input id="global-search-input" name="q" type="search" autoFocus minLength={2} maxLength={80} required placeholder="Producto, SKU, cliente, número de venta o proveedor" className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-sf-muted">Enter para buscar · Esc para cerrar</p>
          <button type="submit" className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong">Buscar</button>
        </div>
      </form>
    </dialog>
  );
}
