"use client";

import { useState, type KeyboardEvent } from "react";
import { HomeProductCarousel } from "./home-product-card";
import type { PublicProduct } from "@/services/products";
import featuredStyles from "./home-featured.module.css";
import styles from "./ritual-matero.module.css";

type Group = { label: string; products: PublicProduct[] };
const firstRowImageCount = 4;

/** Tabs of product carousels: Ritual Matero, and «¿Cómo querés oler?» with the «Los más elegidos» cards (owner request 10/12). */
export function RitualMatero({ groups, id = "ritual-matero", title = "Ritual Matero", tabsLabel = "Categorías de Ritual Matero", layout = "ritual", groupLabel = true, deep = false }: {
  groups: Group[]; id?: string; title?: string; tabsLabel?: string; layout?: "featured" | "ritual";
  /** Ritual Matero names each card after its tab; the perfume finder uses each product's own category. */
  groupLabel?: boolean;
  /** Dark olive band of the boutique mockup (owner request 10/12). */
  deep?: boolean;
}) {
  const [active, setActive] = useState(0);
  // Owner request 01/12: the rotation goes through every tab (Mates, then Termos, then back) until the visitor picks one.
  const [chosen, setChosen] = useState(false);
  const nextTab = () => setActive(current => (current + 1) % groups.length);

  function moveTab(event: KeyboardEvent<HTMLDivElement>) {
    let next: number;
    switch (event.key) {
      case "ArrowRight": next = (active + 1) % groups.length; break;
      case "ArrowLeft": next = (active + groups.length - 1) % groups.length; break;
      case "Home": next = 0; break;
      case "End": next = groups.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setChosen(true);
    setActive(next);
    event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
  }

  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`${featuredStyles.section}${deep ? ` ${featuredStyles.deepBand}` : ""} mx-auto max-w-6xl px-5 py-6 sm:px-8 lg:py-10`}>
      <h2 id={`${id}-title`} className={featuredStyles.sectionTitle}>{title}</h2>
      {groups.length > 1 ? <>
        <div className={deep ? `${styles.tabs} ${styles.onDeep}` : styles.tabs} role="tablist" aria-label={tabsLabel} onKeyDown={moveTab}>
          {groups.map(({ label }, index) => (
            <button key={label} type="button" role="tab" id={`${id}-tab-${index}`}
              aria-selected={index === active} aria-controls={`${id}-panel-${index}`}
              tabIndex={index === active ? 0 : -1} onClick={() => { setChosen(true); setActive(index); }}>
              {label}
            </button>
          ))}
        </div>
        {groups.map(({ label, products }, index) => (
          <div key={label} role="tabpanel" id={`${id}-panel-${index}`}
            aria-labelledby={`${id}-tab-${index}`} hidden={index !== active}>
            {index === active ? <HomeProductCarousel products={products} label={groupLabel ? label : undefined} directPurchase layout={layout} hideLabel eagerImageCount={firstRowImageCount}
              onRotationEnd={chosen ? undefined : nextTab} /> : null}
          </div>
        ))}
      </> : <HomeProductCarousel products={groups[0].products} label={groupLabel ? groups[0].label : undefined} directPurchase layout={layout} hideLabel eagerImageCount={firstRowImageCount} />}
    </section>
  );
}
