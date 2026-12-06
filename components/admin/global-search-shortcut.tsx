"use client";

import { useEffect, useRef } from "react";
import { AdminIcon } from "@/components/admin/admin-icons";

function typingTarget(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

/** Ctrl/Cmd + K, or «/» outside a text field, opens the admin-wide search from any screen. */
export function GlobalSearchShortcut() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const open = event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey) || event.key === "/" && !typingTarget(event.target);
      if (!open || dialog.current?.open) return;
      event.preventDefault();
      dialog.current?.showModal();
      input.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return <>
    <button type="button" onClick={() => { dialog.current?.showModal(); input.current?.focus(); }} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-sf-border bg-sf-surface px-3.5 text-left text-sm text-sf-muted transition-colors hover:border-sf-olive/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive">
      <AdminIcon name="search" className="size-4" /><span className="truncate">Buscar<span className="hidden sm:inline"> producto, venta o cliente</span></span><kbd className="ml-auto hidden rounded-md border border-sf-border px-1.5 text-xs font-normal sm:inline">Ctrl K</kbd>
    </button>
    <dialog ref={dialog} aria-labelledby="global-search-title" className="mx-auto mt-[12vh] w-[min(36rem,calc(100%-2rem))] rounded-2xl border border-sf-border/80 bg-sf-surface p-5 text-sf-heading shadow-xl backdrop:bg-black/30" onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <form action="/admin/buscar" method="get" role="search" className="grid gap-3">
        <label id="global-search-title" htmlFor="global-search-input" className="font-semibold">Buscar en el admin</label>
        <input ref={input} id="global-search-input" name="q" type="search" minLength={2} maxLength={80} required placeholder="Producto, SKU, cliente, número de venta o proveedor" className="h-11 min-w-0 rounded-xl border border-sf-border bg-sf-canvas px-3 font-normal" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-sf-muted">Enter para buscar · Esc para cerrar</p>
          <button type="submit" className="h-11 rounded-xl bg-sf-olive px-5 text-sm font-semibold text-sf-surface hover:bg-sf-olive-strong">Buscar</button>
        </div>
      </form>
    </dialog>
  </>;
}
