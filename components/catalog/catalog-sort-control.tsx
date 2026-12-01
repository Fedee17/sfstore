"use client";

import Form from "next/form";
import { useId } from "react";
import { CATALOG_ORDER_OPTIONS, type CatalogOrder } from "@/lib/catalog/availability-order";
import styles from "./catalog.module.css";

type Props = {
  basePath: string;
  /** Current search params: filters and category travel with the new order. */
  params: Record<string, string | undefined>;
  order: CatalogOrder | null;
};

/** GET form: the order is a shareable URL param, works without JavaScript and keeps every active filter. */
export function CatalogSortControl({ basePath, params, order }: Props) {
  const id = useId();
  const kept = Object.entries(params).filter((entry): entry is [string, string] => entry[0] !== "orden" && typeof entry[1] === "string" && entry[1] !== "");
  // Owner decision 01/12: a pill «⇅ Ordenar» button (the chosen order when there is one). The native select sits
  // invisible over it, so keyboard, screen readers and phones keep the native list.
  const shown = CATALOG_ORDER_OPTIONS.find(option => option.value === order)?.label ?? "Ordenar";
  return <Form action={basePath} scroll={false} className="flex min-w-0 items-center justify-end gap-2">
    {kept.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
    <label htmlFor={id} className="sr-only">Ordenar por</label>
    <div className={`${styles.sortButton} ${styles.contact} relative inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold`}>
      {/* Heroicons arrows-up-down (MIT, public/icons/HEROICONS-LICENSE.txt). */}
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 7.5 7.5 3m0 0L12 7.5M7.5 3v13.5m13.5 0L16.5 21m0 0L12 16.5m4.5 4.5V7.5" />
      </svg>
      <span aria-hidden="true">{shown}</span>
      <select id={id} name="orden" defaultValue={order ?? ""} onChange={(event) => event.currentTarget.form?.requestSubmit()} className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0">
        <option value="">Recomendados</option>
        {CATALOG_ORDER_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
    <noscript><button type="submit" className={`${styles.contact} min-h-11 rounded-xl px-3 text-sm font-semibold`}>Aplicar</button></noscript>
  </Form>;
}
