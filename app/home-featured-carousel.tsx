"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import styles from "./home-featured.module.css";
import { reducedMotionQuery, useCarouselDrift, useCarouselPause, useCarouselRotation } from "@/components/use-carousel-rotation";

const tabletQuery = "(min-width: 768px)";

function subscribeToLayout(update: () => void) {
  const queries = [tabletQuery, reducedMotionQuery].map(query => window.matchMedia(query));
  queries.forEach(query => query.addEventListener("change", update));
  return () => queries.forEach(query => query.removeEventListener("change", update));
}

function getColumns(layout: "featured" | "ritual") {
  if (window.matchMedia(reducedMotionQuery).matches) return 0;
  // Owner request 20/11: Ritual Matero shows two horizontal cards from tablets on.
  if (layout === "ritual") return window.matchMedia(tabletQuery).matches ? 2 : 1;
  // Owner decisions 01/12: three «Los más elegidos» cards per view on desktops and, to avoid wide empty cards, tablets.
  return window.matchMedia(tabletQuery).matches ? 3 : 2;
}

export function HomeFeaturedCarousel({ cards, layout = "featured", onRotationEnd }: { cards: ReactNode[]; layout?: "featured" | "ritual"; onRotationEnd?: () => void }) {
  const trackId = useId();
  const columns = useSyncExternalStore(subscribeToLayout, () => getColumns(layout), () => 0);
  const carousel = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [hovering, setHovering] = useState(false);
  // Owner requests 10/12 and 31/12: touching a carousel only pauses it, and it slides on again soon after.
  const { stopped, hold, pause } = useCarouselPause(3000);
  const enabled = columns > 0 && cards.length > columns;
  // Phones with two cards in view have no arrows: the cards move by themselves and with the finger.
  const arrows = enabled && (columns !== 2 || layout === "ritual");

  // A carousel that hands over at its end (Ritual Matero tabs) also waits on screen when its cards fit without rotating.
  const handsOver = Boolean(onRotationEnd) && columns > 0;
  const rotates = enabled || handsOver;
  useEffect(() => {
    if (!rotates || !carousel.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.3 });
    observer.observe(carousel.current);
    return () => observer.disconnect();
  }, [rotates]);

  // Owner requests 01/12: the price reveal (product-price-panel.module.css) plays once, when the product cards are first
  // seen («Los más elegidos» and each Ritual Matero tab).
  const [priceReveal, setPriceReveal] = useState<"waiting" | "go">("waiting");
  useEffect(() => {
    const element = carousel.current;
    if (!element) return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) reveal(); }, { threshold: 0.4 });
    function reveal() {
      setPriceReveal("go");
      observer.disconnect();
      cancelAnimationFrame(frame);
    }
    observer.observe(element);
    // A carousel already on screen at load did not always get the observer's first report (seen 01/12): check once too.
    frame = requestAnimationFrame(() => {
      const box = element.getBoundingClientRect();
      const shown = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0);
      if (box.height > 0 && shown / box.height >= 0.4) reveal();
    });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);

  const moving = visible && !hovering && !stopped;
  const { turn } = useCarouselDrift({ scroller: viewport, track, enabled, active: moving, onEnd: onRotationEnd });
  // Owner request 01/12: Ritual Matero goes on to the next tab also when the cards of this one fit without moving.
  useCarouselRotation(handsOver && !enabled && moving, () => onRotationEnd?.(), 4000);

  return (
    <div
      ref={carousel}
      className={styles.carousel}
      data-rotating-layout={enabled || undefined}
      data-layout={layout}
      data-price-reveal={priceReveal}
      onPointerEnter={event => { if (event.pointerType === "mouse") setHovering(true); }}
      onPointerLeave={() => setHovering(false)}
      // Keyboard focus inside keeps it still until focus leaves (WCAG 2.2.2); a tap or click only pauses it.
      onFocusCapture={event => { if (event.target.matches(":focus-visible")) hold(); }}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) pause(); }}
      onPointerDown={pause}
    >
      {arrows && (
        <button type="button" className={styles.previous} aria-label="Producto anterior" aria-controls={trackId} onClick={() => turn(-1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
        </button>
      )}
      <div className={styles.window}>
       <div ref={viewport} className={styles.viewport}>
        <div ref={track} id={trackId} className={styles.track}>
          {cards.map((card, position) => <div key={position}>{card}</div>)}
        </div>
       </div>
      </div>
      {arrows && (
        <button type="button" className={styles.next} aria-label="Producto siguiente" aria-controls={trackId} onClick={() => turn(1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
        </button>
      )}
    </div>
  );
}

