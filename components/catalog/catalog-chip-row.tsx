"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Sideways row of filter links that starts with the chosen one on screen (mobile review 31/12: it stayed out of view). */
export function CatalogChipRow({ label, active, className, children }: { label: string; active?: string; className: string; children: ReactNode }) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const chosen = row.current?.querySelector<HTMLElement>('[aria-current="page"]');
    // Only the row moves: scrollIntoView would also move the page.
    if (row.current && chosen) row.current.scrollLeft = chosen.offsetLeft - row.current.offsetLeft - (row.current.clientWidth - chosen.offsetWidth) / 2;
  }, [active]);
  return <nav ref={row} aria-label={label} className={className}>{children}</nav>;
}
