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
  onResize: (listener: () => void) => () => void;
};

export function browserYieldEnvironment(): YieldEnvironment {
  return {
    IntersectionObserver: window.IntersectionObserver,
    MutationObserver: window.MutationObserver,
    root: document.body,
    viewport: () => ({ width: window.innerWidth, height: window.innerHeight }),
    onResize: (listener) => {
      window.addEventListener("resize", listener);
      return () => window.removeEventListener("resize", listener);
    },
  };
}

/** Reports whether a buy action is under the button. Returns the cleanup. */
export function watchBuyActionsUnder(button: Element, onCovering: (covering: boolean) => void, env: YieldEnvironment) {
  const covered = new Set<Element>();
  let observer: IntersectionObserver | undefined;
  const report = () => onCovering(covered.size > 0);
  const observeActions = () => env.root.querySelectorAll(BUY_ACTION_SELECTOR).forEach((action) => observer?.observe(action));

  const measure = () => {
    observer?.disconnect();
    observer = undefined;
    covered.clear();
    const rect = button.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      observer = new env.IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) covered.add(entry.target);
          else covered.delete(entry.target);
        }
        report();
      }, { rootMargin: coverZoneMargin(rect, env.viewport()) });
      observeActions();
    }
    report();
  };

  const mutations = new env.MutationObserver(() => {
    for (const action of covered) if (!action.isConnected) covered.delete(action);
    observeActions();
    report();
  });
  mutations.observe(env.root as Node, { childList: true, subtree: true });
  const stopResize = env.onResize(measure);
  measure();

  return () => {
    mutations.disconnect();
    stopResize();
    observer?.disconnect();
  };
}
