"use client";

import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { formatWebPrice, installmentAmount } from "@/lib/web-transfer-pricing";
import type { PaymentOption } from "@/lib/checkout/payment-preference";
import { isValidPaymentPrices, type PaymentPrices } from "@/lib/products/payment-prices";
import { getProductPriceDisplay } from "./product-price-panel";
import styles from "./product-buy-bar.module.css";

/** Phones: price and purchase at hand while the page's own buy button (`watch`) is off screen (mobile review 31/12/2026). */
export function ProductBuyBar({ watch, prices, from = false, payment, installments, children }: {
  watch: RefObject<HTMLElement | null>;
  prices: PaymentPrices | null;
  from?: boolean;
  payment: PaymentOption;
  installments: number | null;
  children: ReactNode;
}) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!watch.current) return;
    const observer = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting), { threshold: 0.5 });
    observer.observe(watch.current);
    return () => observer.disconnect();
  }, [watch]);
  if (!away || !isValidPaymentPrices(prices)) return null;
  const display = getProductPriceDisplay(prices);
  const inInstallments = payment === "installments" && installments !== null;
  return (
    <div className={styles.bar} role="group" aria-label="Compra rápida" data-product-buy-bar="">
      <p className={styles.price}>
        <strong>{from ? <small>Desde </small> : null}{inInstallments ? `${installments} × ${formatWebPrice(installmentAmount(prices.list, installments))}` : display.cash}</strong>
        <span>{inInstallments ? `Total ${display.list}` : "Precio de contado"}</span>
      </p>
      <div className={styles.action}>{children}</div>
    </div>
  );
}
