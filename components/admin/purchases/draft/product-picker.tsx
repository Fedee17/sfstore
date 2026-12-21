"use client";

import { useState, type Ref } from "react";

import { adminUi } from "@/components/admin/admin-ui";
import { adminMoney } from "@/lib/admin/money";
import { searchDraftProducts } from "@/lib/purchases/draft-form";
import type { PurchaseProduct } from "@/services/purchases";

export const fieldLabel = "grid min-w-0 gap-1.5 text-[.9375rem] font-semibold";

export function productStatusText(product: PurchaseProduct) {
  return product.status === "draft" ? "sin publicar" : product.status === "archived" ? "archivado" : "";
}

/** One product search for the entry row and for a line being corrected: name or code, arrows and Enter, «Crear …» last. */
export function ProductPicker({ id, query, chosen, products, suggestions = [], suggestionsTitle = "", usedAt, inputRef, onType, onPick, onCreate, onChosenEnter }: {
  id: string;
  query: string;
  chosen: boolean;
  products: PurchaseProduct[];
  /** Shown with the search empty: what was bought before to this supplier. */
  suggestions?: PurchaseProduct[];
  suggestionsTitle?: string;
  /** Line number (1, 2…) where a product is already loaded, to say so in the results. */
  usedAt: (productId: string) => number | null;
  inputRef?: Ref<HTMLInputElement>;
  onType: (query: string) => void;
  onPick: (product: PurchaseProduct) => void;
  onCreate: (name: string) => void;
  onChosenEnter: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [marked, setMarked] = useState(0);
  const { matches, exact } = searchDraftProducts(products, query);
  const empty = query.trim() === "";
  const options: (PurchaseProduct | null)[] = empty ? suggestions : exact ? matches : [...matches, null];
  const shown = open && !chosen && options.length > 0;
  const active = Math.min(marked, options.length - 1);
  const listId = `${id}-opciones`;

  function choose(option: PurchaseProduct | null | undefined) {
    if (option === undefined) return;
    setOpen(false);
    if (option) onPick(option);
    else onCreate(query.trim().replace(/\s+/g, " "));
  }

  return <div className="relative min-w-0">
    <label htmlFor={id} className={fieldLabel}>Producto</label>
    <input ref={inputRef} id={id} type="search" role="combobox" autoComplete="off" enterKeyHint="next" placeholder="Nombre o código" value={query}
      aria-autocomplete="list" aria-expanded={shown} aria-controls={listId} aria-activedescendant={shown ? `${listId}-${active}` : undefined}
      onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
      onChange={(event) => { onType(event.target.value); setMarked(0); setOpen(true); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (!shown) setOpen(true);
          else setMarked((active + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
        } else if (event.key === "Enter") {
          event.preventDefault();
          if (shown) choose(options[active]);
          else if (chosen) onChosenEnter();
          else setOpen(true);
        } else if (event.key === "Escape" && shown) {
          event.stopPropagation();
          setOpen(false);
        } else if (event.key === "Tab" && !event.shiftKey && shown && options[active]) {
          event.preventDefault();
          choose(options[active]);
        }
      }} className={adminUi.field + " mt-1.5"} />
    {shown ? <div id={listId} role="listbox" aria-label={empty ? suggestionsTitle : "Productos"} className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-[340px] overflow-y-auto rounded-2xl border border-sf-border bg-sf-surface p-1.5 shadow-lg">
      {empty ? <p aria-hidden="true" className="px-3 pt-1.5 pb-1 text-sm text-sf-muted">{suggestionsTitle}</p> : null}
      {options.map((product, index) => {
        const line = product ? usedAt(product.id) : null;
        const detail = !product ? "" : line ? `ya está en el renglón ${line}`
          : empty ? (product.cost === null ? "sin costo" : `costo ${adminMoney(Number(product.cost))}`)
          : [productStatusText(product), product.sku].filter(Boolean).join(" · ");
        return <div key={product?.id ?? "crear"} id={`${listId}-${index}`} role="option" aria-selected={index === active}
          onMouseDown={(event) => event.preventDefault()} onClick={() => choose(product)}
          className={"flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 rounded-xl px-3 py-2 aria-selected:bg-sf-olive-soft " + (product ? "" : "font-semibold text-sf-olive")}>
          {product ? <><span className="min-w-0">{product.name}</span>{detail ? <span className="text-sm text-sf-muted">{detail}</span> : null}</> : <>{matches.length ? "" : "No está en el catálogo · "}Crear «{query.trim()}»</>}
        </div>;
      })}
    </div> : null}
  </div>;
}
