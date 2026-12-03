"use client";

import type { ReactNode } from "react";
import { CartItemIdentity } from "@/components/cart-item-identity";
import { publicCategoryLabels as categoryLabels } from "@/lib/catalog/public-product-visibility";
import { formatWebPrice, getWebTransferSubtotal } from "@/lib/web-transfer-pricing";
import { cartItemKey, type CartItem } from "@/store/cart-store";
import styles from "./checkout.module.css";

/** Products and amounts of the order, shared by the delivery step and the checkout summary (owner request 01/12: the first
 *  step also shows what is being bought). `listPrices` shows list prices (Mercado Pago in installments); `children` adds
 *  the rows that depend on the step (total, payment). */
export function CheckoutSummaryLines({ items, totalItems, subtotal, listPrices = false, children }: {
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  listPrices?: boolean;
  children?: ReactNode;
}) {
  const cashSubtotal = getWebTransferSubtotal(items);
  return (
    <>
      <div className="grid gap-3.5">
        {items.map((item) => (
          <div key={cartItemKey(item)} className={styles.lineItem}>
            <div className="min-w-0">
              <CartItemIdentity item={item} />
              <p className={`${styles.lineMeta} mt-1`}>{categoryLabels[item.category]} · {item.quantity} {item.quantity === 1 ? "unidad" : "unidades"}</p>
            </div>
            <p className={styles.linePrice}>{formatWebPrice(listPrices ? item.price * item.quantity : getWebTransferSubtotal([item]))}</p>
          </div>
        ))}
      </div>
      <div className={styles.rows}>
        <div><span>Productos</span><span>{totalItems}</span></div>
        <div><span>Subtotal de lista</span><span>{formatWebPrice(subtotal)}</span></div>
        {/* Owner request 03/12: paying cash, the saving shows as an amount. */}
        {listPrices || subtotal <= cashSubtotal ? null : <div className={styles.discountRow}><span>Descuento por pago de contado</span><span>− {formatWebPrice(subtotal - cashSubtotal)}</span></div>}
        {listPrices ? null : <div><span>Productos a precio de contado</span><span>{formatWebPrice(cashSubtotal)}</span></div>}
        {children}
      </div>
    </>
  );
}
