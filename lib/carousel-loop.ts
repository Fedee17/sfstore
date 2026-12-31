/**
 * Endless carousel without duplicated cards: each card repeats every `lap` pixels, and a card that has left the view on
 * the left waits one lap further on, so it comes in again on the right. It needs one card more than the view holds.
 */

/** How many laps ahead a card stands when the list is scrolled to `position`. */
export function lapsAhead(position: number, left: number, width: number, lap: number) {
  return Math.max(0, Math.ceil((position - left - width) / lap));
}

/** The same view inside the second lap, which leaves a whole lap to swipe to either side. */
export function centerLap(position: number, lap: number) {
  return lap > 0 ? lap + ((position % lap) + lap) % lap : position;
}

/** Where an arrow stops: whole cards, also when the list was left between two of them. */
export function cardStop(position: number, stride: number, cards: number) {
  const at = position / stride;
  return (cards > 0 ? Math.floor(at + .02) : Math.ceil(at - .02)) * stride + cards * stride;
}

/** Time a card takes to cross its own width: slow enough to read the price while it moves. */
const secondsPerCard = 7;

/** Runs the loop on a list that scrolls sideways: `view` scrolls and `list` holds the cards (it may be the same element). */
export function createCarouselLoop(view: HTMLElement, list: HTMLElement) {
  let cards: { element: HTMLElement; left: number; width: number; laps: number }[] = [];
  let stride = 0;
  let lap = 0;

  function moveTo(position: number) {
    for (const card of cards) {
      const laps = lapsAhead(position, card.left, card.width, lap);
      if (laps === card.laps) continue;
      card.laps = laps;
      card.element.style.transform = laps ? `translateX(${laps * lap}px)` : "";
    }
    if (Math.abs(view.scrollLeft - position) > .01) view.scrollLeft = position;
  }
  function measure() {
    const elements = [...list.children] as HTMLElement[];
    const place = stride ? view.scrollLeft / stride : 0;
    stride = elements.length > 1 ? elements[1].offsetLeft - elements[0].offsetLeft : 0;
    lap = stride * elements.length;
    cards = elements.map(element => ({ element, left: element.offsetLeft, width: element.offsetWidth, laps: -1 }));
    list.style.setProperty("--carousel-room", `${lap * 3}px`);
    if (lap) moveTo(centerLap(place * stride, lap));
  }
  function follow() { if (lap) moveTo(view.scrollLeft); }
  function center() { if (lap) moveTo(centerLap(view.scrollLeft, lap)); }

  const observer = new ResizeObserver(measure);
  observer.observe(list);
  view.addEventListener("scroll", follow, { passive: true });
  view.addEventListener("scrollend", center);
  view.addEventListener("pointerdown", center);

  return {
    /** Slides without stopping until the returned function is called; `onAdvance` gets what it moved, as a share of the way to the last card. */
    slide(onAdvance: (share: number) => void) {
      let before = 0;
      let position: number | null = null;
      let frame = requestAnimationFrame(function step(now) {
        frame = requestAnimationFrame(step);
        // A tab that comes back from the background goes on from where it was.
        const advance = before ? Math.min(now - before, 100) / 1000 * stride / secondsPerCard : 0;
        before = now;
        if (!lap) return;
        // The browser may round the scroll to whole pixels, so the exact place is kept here.
        position = centerLap((position ?? view.scrollLeft) + advance, lap);
        moveTo(position);
        onAdvance(advance / (lap - view.clientWidth));
      });
      return () => cancelAnimationFrame(frame);
    },
    /** Arrows: that many whole cards forward or back. */
    turn(count: number, behavior: ScrollBehavior) {
      if (!lap) return;
      center();
      view.scrollTo({ left: cardStop(view.scrollLeft, stride, count), behavior });
    },
    disconnect() {
      observer.disconnect();
      view.removeEventListener("scroll", follow);
      view.removeEventListener("scrollend", center);
      view.removeEventListener("pointerdown", center);
      for (const card of cards) card.element.style.transform = "";
      list.style.removeProperty("--carousel-room");
      view.scrollLeft = 0;
    },
  };
}
