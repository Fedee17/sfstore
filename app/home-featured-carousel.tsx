"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import styles from "./home-featured.module.css";
import { reducedMotionQuery, useCarouselRotation } from "@/components/use-carousel-rotation";

const tabletQuery = "(min-width: 768px)";

function subscribeToLayout(update: () => void) {
  const queries = [tabletQuery, reducedMotionQuery].map(query => window.matchMedia(query));
  queries.forEach(query => query.addEventListener("change", update));
  return () => queries.forEach(query => query.removeEventListener("change", update));
}

function getColumns(layout: "featured" | "ritual" | "banner") {
  if (window.matchMedia(reducedMotionQuery).matches) return 0;
  // Owner decision 01/12: the gift banners show one category at a time.
  if (layout === "banner") return 1;
  // Owner request 20/11: Ritual Matero shows two horizontal cards from tablets on.
  if (layout === "ritual") return window.matchMedia(tabletQuery).matches ? 2 : 1;
  // Owner decisions 01/12: three «Los más elegidos» cards per view on desktops and, to avoid wide empty cards, tablets.
  return window.matchMedia(tabletQuery).matches ? 3 : 2;
}

function nextSlide(index: number, direction: number, last: number, loop: boolean) {
  if (loop) {
    if (index < 0 || index > last) return { index, animate: true };
    return { index: index + direction, animate: true };
  }
  const next = Math.min(index, last) + direction;
  if (next > last) return { index: 0, animate: false };
  if (next < 0) return { index: last, animate: false };
  return { index: next, animate: true };
}

export function HomeFeaturedCarousel({ cards, previews, layout = "featured", onRotationEnd }: { cards: ReactNode[]; previews?: ReactNode[]; layout?: "featured" | "ritual" | "banner"; onRotationEnd?: () => void }) {
  const trackId = useId();
  const columns = useSyncExternalStore(subscribeToLayout, () => getColumns(layout), () => 0);
  const carousel = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [slide, setSlide] = useState({ index: 0, animate: false });
  const [visible, setVisible] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [stopped, setStopped] = useState(false);
  const enabled = columns > 0 && cards.length > columns;
  const swipe = enabled && (columns === 1 || columns === 2);
  const arrows = enabled && (!swipe || layout === "ritual");
  const loop = arrows && !swipe && previews?.length === cards.length;
  const last = loop ? cards.length - 1 : enabled ? cards.length - columns : 0;
  const index = loop ? Math.max(-1, Math.min(slide.index, cards.length)) : Math.max(0, Math.min(slide.index, last));
  const offset = loop ? columns + 1 : 0;
  const entries = cards.map((card, position) => ({ card, position, key: `product-${position}` }));
  if (loop) {
    const before = Array.from({ length: offset }, (_, position) => ({
      card: previews[(cards.length - offset + position) % cards.length],
      position: position - offset,
      key: `before-${position}`,
    }));
    const after = Array.from({ length: offset }, (_, position) => ({
      card: previews[position % cards.length],
      position: cards.length + position,
      key: `after-${position}`,
    }));
    entries.unshift(...before);
    entries.push(...after);
  }

  const dots = enabled && layout === "banner";

  /** In swipe mode the visible slide is wherever the finger left the scroll, not the last programmatic index. */
  function swipedIndex() {
    const current = viewport.current;
    const first = track.current?.children[0] as HTMLElement | undefined;
    const second = track.current?.children[1] as HTMLElement | undefined;
    const stride = first && second ? second.offsetLeft - first.offsetLeft : 0;
    return swipe && current && stride > 0 ? Math.round(current.scrollLeft / stride) : null;
  }

  function move(direction: number) {
    const visibleIndex = swipedIndex();
    setSlide(previous => nextSlide(visibleIndex ?? previous.index, direction, last, loop));
  }

  function syncSwipedSlide() {
    const visibleIndex = swipedIndex();
    if (visibleIndex !== null) setSlide(previous => previous.index === visibleIndex ? previous : { index: visibleIndex, animate: false });
  }

  // A carousel that hands over at its end (Ritual Matero tabs) also waits on screen when its cards fit without rotating.
  const handsOver = Boolean(onRotationEnd) && columns > 0;
  const rotates = enabled || handsOver;
  useEffect(() => {
    if (!rotates || !carousel.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio >= 0.55), { threshold: 0.55 });
    observer.observe(carousel.current);
    return () => observer.disconnect();
  }, [rotates]);

  // Owner requests 01/12: the price reveal (product-price-panel.module.css) plays once, when the product cards are first
  // seen («Los más elegidos» and each Ritual Matero tab).
  const reveals = layout !== "banner";
  const [priceReveal, setPriceReveal] = useState<"waiting" | "go" | null>(reveals ? "waiting" : null);
  useEffect(() => {
    const element = carousel.current;
    if (!reveals || !element) return;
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
  }, [reveals]);

  // Owner report 01/12: first move 1.5 s after entering the view, then every 4 s. Owner request 01/12: at the last slide a
  // carousel with onRotationEnd hands over (the next Ritual Matero tab) instead of going back to the first one.
  useCarouselRotation(rotates && visible && !hovering && !stopped, () => {
    if (onRotationEnd && (!enabled || (!loop && index >= last))) return onRotationEnd();
    setSlide(previous => nextSlide(previous.index, 1, last, loop));
  }, 4000, 1500);

  useEffect(() => {
    if (!swipe || !viewport.current || !track.current) return;
    const first = track.current.children[0] as HTMLElement;
    const current = track.current.children[index] as HTMLElement;
    viewport.current.scrollTo({ left: current.offsetLeft - first.offsetLeft, behavior: slide.animate ? "smooth" : "instant" });
  }, [swipe, index, slide]);

  return (
    <div
      ref={carousel}
      className={styles.carousel}
      data-rotating-layout={enabled || undefined}
      data-swipe={swipe || undefined}
      data-layout={layout}
      data-price-reveal={priceReveal ?? undefined}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocusCapture={() => setStopped(true)}
      onPointerDown={() => setStopped(true)}
    >
      {arrows && (
        <button type="button" className={styles.previous} aria-label="Producto anterior" aria-controls={trackId} onClick={() => move(-1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
        </button>
      )}
      <div className={styles.window}>
       <div ref={viewport} className={styles.viewport} onScrollEnd={swipe ? syncSwipedSlide : undefined}>
        <div
          ref={track}
          id={trackId}
          className={styles.track}
          data-animate={arrows && slide.animate && index === slide.index || undefined}
          style={{ "--featured-index": index + offset } as CSSProperties}
          onTransitionEnd={event => {
            if (!loop || event.target !== track.current || event.propertyName !== "transform") return;
            setSlide(previous => {
              if (previous.index >= cards.length) return { index: 0, animate: false };
              if (previous.index < 0) return { index: cards.length - 1, animate: false };
              return previous;
            });
          }}
        >
          {entries.map(({ card, position, key }) => {
            const peripheral = arrows && !swipe && (position < index || position >= index + columns);
            return <div key={key} inert={peripheral} aria-hidden={peripheral || undefined}
              data-peripheral={peripheral || undefined}>{card}</div>;
          })}
        </div>
       </div>
      </div>
      {arrows && (
        <button type="button" className={styles.next} aria-label="Producto siguiente" aria-controls={trackId} onClick={() => move(1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
        </button>
      )}
      {dots && (
        <div className={styles.dots}>
          {cards.map((_, position) => (
            <button key={position} type="button" aria-controls={trackId} aria-label={`Ver ${position + 1} de ${cards.length}`}
              aria-current={position === index || undefined}
              onClick={() => { setStopped(true); setSlide({ index: position, animate: true }); }} />
          ))}
        </div>
      )}
    </div>
  );
}

