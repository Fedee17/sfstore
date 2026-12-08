// Mobile review 07/12 (owner choice A): a floating button steps aside while a buy action sits under it, and comes
// back when nothing is covered. Buy actions carry data-buy-action.
export const BUY_ACTION_SELECTOR = "[data-buy-action]";
const GAP = 8;

type Box = { top: number; right: number; bottom: number; left: number };
type Size = { width: number; height: number };

/** Viewport root margin that shrinks the observed area to the button rectangle, widened by a small gap. */
export function coverZoneMargin(zone: Box, viewport: Size) {
  const inset = (value: number) => `${-Math.max(0, Math.round(value))}px`;
  return [zone.top - GAP, viewport.width - zone.right - GAP, viewport.height - zone.bottom - GAP, zone.left - GAP].map(inset).join(" ");
}

export type YieldEnvironment = {
  IntersectionObserver: typeof IntersectionObserver;
  MutationObserver: typeof MutationObserver;
  root: ParentNode;
  viewport: () => Size;
  /** Scroll and resize: the button can move without a resize (the cookie notice lifts it with CSS). */
  onLayoutChange: (listener: () => void) => () => void;
};

export function browserYieldEnvironment(): YieldEnvironment {
  return {
    IntersectionObserver: window.IntersectionObserver,
    MutationObserver: window.MutationObserver,
    root: document.body,
    viewport: () => ({ width: window.innerWidth, height: window.innerHeight }),
    onLayoutChange: (listener) => {
      window.addEventListener("resize", listener);
      window.addEventListener("scroll", listener, { passive: true });
      return () => {
        window.removeEventListener("resize", listener);
        window.removeEventListener("scroll", listener);
      };
    },
  };
}

/** Reports whether a buy action is under the button. Returns the cleanup. */
export function watchBuyActionsUnder(button: Element, onCovering: (covering: boolean) => void, env: YieldEnvironment) {
  const covered = new Set<Element>();
  let observer: IntersectionObserver | undefined;
  let measuredZone: string | undefined;
  const report = () => onCovering(covered.size > 0);
  const observeActions = () => env.root.querySelectorAll(BUY_ACTION_SELECTOR).forEach((action) => observer?.observe(action));

  // Rebuilds the observed zone only when the button or the viewport changed; otherwise the current one stays.
  const measure = () => {
    const rect = button.getBoundingClientRect();
    const viewport = env.viewport();
    const zone = [rect.top, rect.right, rect.bottom, rect.left, rect.width, rect.height, viewport.width, viewport.height].join();
    if (zone === measuredZone) return;
    measuredZone = zone;
    observer?.disconnect();
    observer = undefined;
    covered.clear();
    if (rect.width > 0 && rect.height > 0) {
      observer = new env.IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) covered.add(entry.target);
          else covered.delete(entry.target);
        }
        report();
      }, { rootMargin: coverZoneMargin(rect, viewport) });
      observeActions();
    }
    report();
  };

  const mutations = new env.MutationObserver(() => {
    for (const action of covered) if (!action.isConnected) covered.delete(action);
    observeActions();
    report();
    measure();
  });
  mutations.observe(env.root as Node, { childList: true, subtree: true });
  const stopLayout = env.onLayoutChange(measure);
  measure();

  return () => {
    mutations.disconnect();
    stopLayout();
    observer?.disconnect();
  };
}
