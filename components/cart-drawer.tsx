"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cartAddedEvent } from "@/store/cart-store";
import { useBuyActionYield } from "@/components/use-buy-action-yield";
import CartContent, { refreshCartCatalog } from "./cart-content";
import styles from "./cart-drawer.module.css";

/** Opens the drawer and refreshes the cart against the current public catalog. */
function showCart(dialog: HTMLDialogElement | null) {
  refreshCartCatalog();
  if (dialog && !dialog.open) dialog.showModal();
}

export function CartDrawer({ children, className, label, hidden, yieldToBuyActions }: {
  children: ReactNode;
  className: string;
  label: string;
  hidden?: boolean;
  /** Floating trigger only: it steps aside while a buy action sits under it (mobile review 07/12). */
  yieldToBuyActions?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { ref: trigger, covering } = useBuyActionYield<HTMLButtonElement>(Boolean(yieldToBuyActions) && !hidden, hidden);
  const titleId = useId();
  const dialogId = useId();
  // Owner review 04/12: the drawer renders on <body>, so the page it opens from (e.g. the paid receipt) never restyles it.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);

  // Owner request 20/11: adding a product opens the cart, so the buyer sees it was added and what to do next.
  useEffect(() => {
    // The added line is brought into view: on a small phone the list shows one product at a time.
    const open = (event: Event) => {
      showCart(dialog.current);
      const key: unknown = event instanceof CustomEvent ? event.detail : null;
      requestAnimationFrame(() => {
        const lines = [...dialog.current?.querySelectorAll<HTMLElement>("[data-line]") ?? []];
        (lines.find(line => line.dataset.line === key) ?? lines.at(-1))?.scrollIntoView({ block: "nearest" });
      });
    };
    window.addEventListener(cartAddedEvent, open);
    return () => window.removeEventListener(cartAddedEvent, open);
  }, []);

  return (
    <>
      <button type="button" ref={trigger} data-covering={covering ? "" : undefined} data-storefront-theme="boutique" hidden={hidden} className={className} aria-label={label} aria-haspopup="dialog" aria-controls={dialogId}
        onClick={() => showCart(dialog.current)}>
        {children}
      </button>
      {host ? createPortal(<dialog ref={dialog} id={dialogId} data-storefront-theme="boutique" aria-labelledby={titleId} className={`${styles.drawer} font-sans`}
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <button type="button" className={styles.close} aria-label="Cerrar carrito" onClick={() => dialog.current?.close()}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 6 12 12M6 18 18 6" /></svg>
        </button>
        <CartContent compact titleId={titleId} onContinueShopping={() => dialog.current?.close()} />
      </dialog>, host) : null}
    </>
  );
}
