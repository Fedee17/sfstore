"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buyOrderedCartAgain, parseOrderedCart, readOrderedCartText } from "@/lib/checkout/ordered-cart";
import { useCartHydrated } from "@/store/cart-store";
import styles from "@/app/checkout/checkout.module.css";

const noSubscription = () => () => {};

/** Way out of an expired or cancelled order: its products back in the cart, or the store when this browser no longer has them. */
export function CheckoutBuyAgain({ orderId }: { orderId: string }) {
  const router = useRouter();
  const saved = useSyncExternalStore(noSubscription, readOrderedCartText, () => null);
  const hydrated = useCartHydrated();
  return parseOrderedCart(saved, orderId).length
    ? <button type="button" className={styles.primary} disabled={!hydrated} onClick={() => { if (buyOrderedCartAgain(orderId)) router.push("/carrito"); }}>Volver a comprar estos productos</button>
    : <Link href="/" className={styles.primary}>Volver a la tienda</Link>;
}
