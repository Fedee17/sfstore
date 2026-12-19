"use client";

import { useEffect, useState } from "react";
import type { QuickCatalogProduct } from "@/lib/admin/quick-catalog";
import { FindProduct, type FindState } from "./find-product";
import { GuideCustomer } from "./guide-customer";
import { useCopy } from "./use-copy";

export type ReplyWay = "search" | "recommend";
const WAYS: [ReplyWay, string][] = [["search", "Pregunta por un producto"], ["recommend", "No sabe qué llevar"]];

export function CustomerReply({ products, initialWay, initialFind }: { products: QuickCatalogProduct[]; initialWay: ReplyWay; initialFind: FindState }) {
  const [way, setWay] = useState(initialWay);
  const [find, setFind] = useState(initialFind);
  const [openId, setOpenId] = useState<string | null>(null);
  const copy = useCopy();

  // The address keeps the search, so coming back from a product finds the same screen.
  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (way === "recommend") params.set("mode", way);
      if (find.query.trim()) params.set("search", find.query.trim());
      for (const [key, value] of Object.entries(find.filters)) params.set(["category", "status", "stock"].includes(key) ? key : `attribute_${key}`, value);
      const next = window.location.pathname + (params.size ? `?${params}` : "");
      if (next !== window.location.pathname + window.location.search) window.history.replaceState(null, "", next);
    }, 400);
    return () => clearTimeout(timer);
  }, [way, find]);

  const change = (next: ReplyWay) => { setWay(next); setOpenId(null); copy.clear(); };

  return <>
    <div role="group" aria-label="Qué te preguntó" className="mb-5 grid grid-cols-2 gap-1 rounded-[15px] bg-sf-border/45 p-1">
      {WAYS.map(([value, label]) => <button key={value} type="button" aria-pressed={way === value} onClick={() => change(value)} className="min-h-12 rounded-[11px] px-2.5 py-1.5 text-sm leading-tight font-semibold text-sf-muted transition-colors hover:text-sf-heading focus-visible:outline-2 focus-visible:outline-sf-olive aria-pressed:bg-sf-surface aria-pressed:text-sf-heading aria-pressed:shadow-sf-lift motion-reduce:transition-none sm:text-base">{label}</button>)}
    </div>
    {way === "search"
      ? <FindProduct products={products} state={find} onChange={setFind} openId={openId} setOpenId={setOpenId} copy={copy} onGuide={() => change("recommend")} />
      : <GuideCustomer products={products} openId={openId} setOpenId={setOpenId} copy={copy} onOpenProduct={product => { change("search"); setOpenId(product.id); setFind({ query: product.name, filters: {}, showAll: false }); }} />}
  </>;
}
