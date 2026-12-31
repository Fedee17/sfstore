import { cartItemKey, readCartLines, useCartStore, type CartItem } from "@/store/cart-store";

/** The cart empties when the order is created. Its lines stay in this browser so a buyer whose reservation expired can
 *  buy the same products again (mobile review 31/12/2026). Only the last order; products only, no personal data. */
const orderedCartKey = "sfstore-ordered-cart";

export function saveOrderedCart(orderId: string, items: CartItem[]) {
  try { localStorage.setItem(orderedCartKey, JSON.stringify({ orderId, items })); } catch {}
}

export function readOrderedCartText() {
  try { return localStorage.getItem(orderedCartKey); } catch { return null; }
}

export function parseOrderedCart(text: string | null, orderId: string): CartItem[] {
  try {
    const saved = JSON.parse(text ?? "null") as { orderId?: unknown; items?: unknown } | null;
    return saved?.orderId === orderId ? readCartLines(saved.items) : [];
  } catch { return []; }
}

/** Adds the order's lines to the current cart, keeping what it already has. The cart page brings price and stock up to
 *  date and the server checks both again. False when this browser does not hold that order. */
export function buyOrderedCartAgain(orderId: string) {
  const lines = parseOrderedCart(readOrderedCartText(), orderId);
  if (!lines.length) return false;
  const { items, restoreItems } = useCartStore.getState();
  const current = new Set(items.map(cartItemKey));
  restoreItems([...items, ...lines.filter(line => !current.has(cartItemKey(line)))]);
  return true;
}
