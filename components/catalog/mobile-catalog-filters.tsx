"use client";

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import type { CatalogCategoryOption, CatalogFilterGroup } from "./catalog-sidebar";
import { countDraftMatches, mobileFilterHref, readMobileFilterDraft } from "@/lib/catalog/mobile-filter-state";
import styles from "./catalog.module.css";

type Props = {
  basePath: string;
  categories: CatalogCategoryOption[];
  filtersByCategory: Record<string, CatalogFilterGroup[]>;
  selectedCategory: string;
  /** The page shows the categories as chips: the sheet drops its category list, and its button when nothing is left. */
  categoryChips?: boolean;
  /** Filter values of each product («categoria» too when the sheet lets change it), to count the results before applying. */
  productValues?: Record<string, string[]>[];
  /** Shown at the end of the button row, e.g. the order control. */
  children?: ReactNode;
};

export function MobileCatalogFilters({ basePath, categories, filtersByCategory, selectedCategory, categoryChips = false, productValues, children }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const id = useId();
  const bar = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const savedOverflow = useRef<string | null>(null);
  const [draftCategory, setDraftCategory] = useState("");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [stuck, setStuck] = useState(false);
  const [pending, startTransition] = useTransition();
  const category = categories.find((item) => item.matchValue === selectedCategory || item.hrefValue === params.get("categoria"));
  const groups = filtersByCategory[category?.matchValue ?? ""] ?? [];
  const selectedDraftCategory = categories.find((item) => item.hrefValue === draftCategory);
  const draftGroups = filtersByCategory[selectedDraftCategory?.matchValue ?? ""] ?? [];
  const matches = productValues ? countDraftMatches(productValues, draftGroups, draft, categoryChips ? undefined : selectedDraftCategory?.matchValue) : undefined;
  const activeCount = Object.keys(readMobileFilterDraft(groups, new URLSearchParams(params.toString()))).length;

  const groupTitles: Record<string, string> = basePath === "/perfumes"
    ? { familia: "¿Qué aromas te gustan?", intensidad: "¿Qué intensidad preferís?", momento: "¿Para qué ocasión?", genero: "¿Para quién buscás?", precio: "¿Cuánto querés gastar?", marca: "¿Qué marca buscás?", nota: "¿Qué nota querés que tenga?", contenido: "¿De qué tamaño?" }
    : { tipo: "¿Qué estilo de mate te gusta?", material: "¿Qué material preferís?", color: "Elegí un color", uso: "¿Cómo lo vas a usar?" };
  const categoryLabel = basePath === "/perfumes" ? "Tipo de perfume" : "¿Qué estás buscando?";

  function unlock() {
    if (savedOverflow.current !== null) {
      document.body.style.overflow = savedOverflow.current;
      savedOverflow.current = null;
    }
  }

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) dialog.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => { desktop.removeEventListener("change", closeOnDesktop); unlock(); };
  }, []);

  useEffect(() => {
    if (!bar.current) return;
    // One pixel above the screen edge, the bar at rest is whole and the bar held at the top is not.
    const observer = new IntersectionObserver(([entry]) => setStuck(entry.intersectionRatio < 1 && entry.boundingClientRect.top <= 0), { rootMargin: "-1px 0px 0px 0px", threshold: 1 });
    observer.observe(bar.current);
    return () => observer.disconnect();
  }, []);

  function open() {
    setDraftCategory(category?.hrefValue ?? "");
    setDraft(readMobileFilterDraft(groups, new URLSearchParams(params.toString())));
    savedOverflow.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
  }

  function changeCategory(value: string) {
    const next = categories.find((item) => item.hrefValue === value);
    setDraftCategory(value);
    // What was already chosen stays when the new category also has it.
    setDraft((current) => readMobileFilterDraft(filtersByCategory[next?.matchValue ?? ""] ?? [], new URLSearchParams(current)));
  }

  function navigate(href: string) {
    // The bar follows the list down; a new selection starts from its first product.
    const page = bar.current?.parentElement;
    if (page && page.getBoundingClientRect().top < 0) page.scrollIntoView({ block: "start" });
    startTransition(() => router.push(href, { scroll: false }));
  }

  return <div ref={bar} data-stuck={stuck || undefined} className={`${styles.filterBar} -mx-5 mt-2 min-w-0 px-5 py-2 sm:-mx-8 sm:px-8 lg:hidden`} aria-busy={pending}>
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
    {categoryChips && !groups.length ? <span /> : <button ref={opener} type="button" aria-haspopup="dialog" aria-controls={id} disabled={pending} onClick={open} className={`${styles.contact} inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold`}>
      <Image unoptimized src="/icons/adjustments-horizontal.svg" alt="" aria-hidden="true" width={16} height={16} className="h-4 w-4 opacity-70" />
      Elegí a tu gusto{activeCount ? ` (${activeCount})` : ""}
    </button>}
    {children}
    </div>
    <p role="status" className={pending ? `${styles.link} mt-1 text-xs` : "sr-only"}>{pending ? "Actualizando productos…" : activeCount ? `${activeCount} ${activeCount === 1 ? "preferencia elegida" : "preferencias elegidas"}` : ""}</p>
    <dialog ref={dialog} id={id} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`} onKeyDown={(event) => {
      if (event.key !== "Tab") return;
      const items = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), select:not(:disabled), summary, a[href], [tabindex='0']")].filter((item) => item.getClientRects().length > 0);
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }} onClose={() => { unlock(); opener.current?.focus({ preventScroll: true }); }} onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.currentTarget.close();
    }} className={`${styles.dialog} fixed inset-x-0 bottom-0 top-auto m-0 h-[58dvh] max-h-[58dvh] w-full max-w-none flex-col overflow-hidden rounded-t-3xl border-0 p-0 shadow-2xl open:flex`}>
      <div className={`${styles.divider} flex shrink-0 items-center justify-between gap-3 px-5 py-2`}>
        <div><h2 id={`${id}-title`} className={`${styles.heading} text-xl font-semibold`}>Elegí a tu gusto</h2><p id={`${id}-description`} className={`${styles.hint} text-xs`}>Encontrá lo que buscás</p></div>
        <button type="button" autoFocus aria-label="Cerrar preferencias" onClick={() => dialog.current?.close()} className={`${styles.contact} min-h-11 min-w-11 rounded-full text-xl`}>×</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3" data-testid="filter-scroll-region">
        {categoryChips ? null : <label className="mt-3 grid gap-1 text-sm font-semibold">{categoryLabel}
          <select value={draftCategory} className={`${styles.field} min-h-11 rounded-xl px-3 text-base`} onChange={(event) => { changeCategory(event.target.value); }}>
            <option value="">Todos</option>{categories.map((item) => <option key={item.hrefValue} value={item.hrefValue}>{item.label}</option>)}
          </select>
        </label>}
        {!draftGroups.length && <p className={`${styles.hint} py-4 text-sm`}>{selectedDraftCategory ? "Ya podés explorar todas estas opciones." : "Elegí qué buscás para personalizar tu selección."}</p>}
        {draftGroups.map((group, index) => <details key={`${draftCategory}-${group.param}`} open={index === 0} className={styles.divider}>
          <summary className={`${styles.heading} min-h-11 cursor-pointer py-3 text-sm font-semibold`}>{groupTitles[group.param] ?? group.label}{draft[group.param] ? `: ${group.options.find((option) => option.value === draft[group.param])?.label}` : ""}</summary>
          <div className="grid grid-cols-2 gap-2 pb-3" role="group" aria-label={groupTitles[group.param] ?? group.label}>
            {group.options.map((option) => <button key={option.value} type="button" aria-pressed={draft[group.param] === option.value} onClick={() => setDraft((current) => ({ ...current, [group.param]: current[group.param] === option.value ? "" : option.value }))} className={`${styles.option} min-h-11 break-words rounded-xl border px-3 py-2 text-sm ${draft[group.param] === option.value ? "font-semibold" : ""}`}>{option.label}</button>)}
          </div>
        </details>)}
      </div>
      <div className={`${styles.dialogBar} flex shrink-0 gap-3 border-t px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]`} data-testid="filter-actions">
        <button type="button" onClick={() => setDraft({})} className={`${styles.contact} min-h-12 rounded-xl px-4 text-sm font-semibold`}>Borrar selección</button>
        <button type="button" disabled={matches === 0} onClick={() => { const href = mobileFilterHref(basePath, selectedDraftCategory, draftGroups, draft, new URLSearchParams(params.toString())); dialog.current?.close(); navigate(href); }} className={`${styles.primary} min-h-12 flex-1 rounded-xl px-4 text-sm font-semibold disabled:opacity-60`}><span aria-live="polite">{matches === undefined ? "Ver productos" : matches === 0 ? "Sin productos con esa combinación" : `Ver ${matches} ${matches === 1 ? "producto" : "productos"}`}</span></button>
      </div>
    </dialog>
  </div>;
}
