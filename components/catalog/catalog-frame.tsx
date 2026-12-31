import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { CatalogChipRow } from "./catalog-chip-row";
import surface from "@/components/storefront-surface.module.css";
import styles from "./catalog.module.css";

/** Shared public catalog frame: shared header plus the boutique canvas from app/storefront-theme.css. */
export function CatalogFrame({ children, searchQuery }: { children: ReactNode; searchQuery?: string }) {
  return (
    <main className={`${styles.page} font-sans`}>
      <SiteHeader searchQuery={searchQuery} />
      {/* Owner decision 20/11: same botanical corner as the approved product page. */}
      <div data-storefront-theme="boutique" className={`${surface.canvas} ${surface.botanicalCorner} ${styles.canvas} font-sans`}>
        {children}
      </div>
    </main>
  );
}

/**
 * Owner decision 01/12: plain text link named after the section it returns to, with an animated arrow.
 * mobileOnly: the page has a desktop sidebar, which carries its own way back.
 */
export function CatalogBackLink({ href, label, mobileOnly = false }: { href: string; label: string; mobileOnly?: boolean }) {
  return (
    <Link href={href} className={`${styles.backLink} mt-4 inline-flex min-h-11 w-fit items-center gap-2 text-sm font-semibold${mobileOnly ? " lg:hidden" : ""}`}>
      <span aria-hidden="true" className={styles.backArrow}>←</span><span className={styles.backText}>{label}</span>
    </Link>
  );
}

export type CatalogFilterChip = { label: string; href: string; active: boolean };

/** Owner decision 01/12: one always visible row of filter links; it scrolls sideways when it does not fit. */
export function CatalogFilterChips({ label, items }: { label: string; items: CatalogFilterChip[] }) {
  return (
    <CatalogChipRow label={label} active={items.find((item) => item.active)?.href} className={`${styles.chips} mt-4 flex min-w-0 gap-2 overflow-x-auto pb-1 lg:flex-wrap`}>
      {items.map((item, index) => (
        <Link key={item.href} href={item.href} scroll={false} aria-current={item.active ? "page" : undefined}
          style={{ "--chip-index": index } as CSSProperties}
          className={`${styles.chip} inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-semibold whitespace-nowrap transition`}>
          {item.label}
        </Link>
      ))}
    </CatalogChipRow>
  );
}

/** Always visible stock switch: one tap shows what can be bought now, or what is sold out. */
export function CatalogStockControl({ items }: { items: CatalogFilterChip[] }) {
  return (
    <nav aria-label="Disponibilidad" className={`${styles.stock} inline-flex min-h-11 items-stretch rounded-full p-1`}>
      {items.map((item) => (
        <Link key={item.href} href={item.href} scroll={false} aria-current={item.active ? "page" : undefined}
          className={`${styles.stockOption} inline-flex items-center rounded-full px-3 text-sm font-semibold whitespace-nowrap transition sm:px-4`}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

/** Chosen filters above the grid; each one is a link that takes it off. */
export function CatalogActiveFilters({ items }: { items: { label: string; href: string }[] }) {
  if (!items.length) return null;
  return (
    <ul aria-label="Filtros elegidos" className="mt-3 flex min-w-0 flex-wrap gap-2">
      {items.map((item) => (
        <li key={item.href} className="min-w-0">
          <Link href={item.href} scroll={false} aria-label={`Quitar filtro ${item.label}`}
            className={`${styles.activeFilter} inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition`}>
            <span className="min-w-0 truncate">{item.label}</span><span aria-hidden="true">×</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function CatalogEmptyState({ title, text, href, action, titleAs: Title = "h3" }: {
  title: string;
  text: string;
  href: string;
  action: string;
  titleAs?: "h2" | "h3";
}) {
  return (
    <div className={`${styles.panel} mt-8 rounded-2xl p-8 text-center`}>
      <Title className={`${styles.heading} text-xl font-semibold`}>{title}</Title>
      <p className={`${styles.emptyText} mt-2 text-sm leading-6`}>{text}</p>
      <Link href={href} className={`${styles.primary} mt-5 inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition`}>
        {action}
      </Link>
    </div>
  );
}

export { styles as catalogStyles };
