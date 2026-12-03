"use client";

import { useId, type ReactNode } from "react";
import { formatWebPrice } from "@/lib/web-transfer-pricing";
import { financedCftea } from "@/lib/products/commercial-pricing";
import { isValidPaymentPrices, type PaymentPrices } from "@/lib/products/payment-prices";
import { getProductPriceDisplay, PriceTagIcon, ProductPriceUnavailable } from "./product-price-panel";
import panelStyles from "./product-price-panel.module.css";

/** Product-page price presentation, Mercado Libre order (owner, 03/12/2026): the cash price first, then the list price in installments as «Otra opción de compra». */
export type PaymentOption = "installments" | "cash";

/** The cash price, the most frequent purchase, starts selected; installments are one tap away. */
export const INITIAL_PAYMENT_OPTION: PaymentOption = "cash";

const valueClass = "product-price-value min-w-0 max-w-full font-extrabold leading-none tracking-tight [overflow-wrap:anywhere]";
const mutedClass = "text-[var(--boutique-muted)]";
const fromClass = "mb-1 block text-xs leading-none font-semibold tracking-normal text-[var(--boutique-olive)]";

function PaymentChoice({ name, title, checked, onSelect, titleClass, hideTitle = false, hideMark = false, className = "", children }: {
  name: string;
  title: string;
  checked: boolean;
  onSelect: () => void;
  titleClass?: string;
  hideTitle?: boolean;
  hideMark?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <label className={`relative block min-w-0 cursor-pointer space-y-2 ${className}`}>
      <input type="radio" name={name} checked={checked} onChange={onSelect}
        aria-labelledby={titleId} className="peer sr-only" />
      <span className={`flex min-w-0 items-center justify-between gap-3 rounded-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--boutique-focus)] ${hideTitle ? "absolute end-0 top-1" : ""}`}>
        <span id={titleId} className={hideTitle ? "sr-only" : titleClass}>{title}</span>
        {!hideMark && <span aria-hidden="true"
          className={`grid size-6 shrink-0 origin-right place-items-center rounded-full border-2 border-[var(--boutique-olive)] text-sm font-bold leading-none motion-safe:transition-[background-color,scale] motion-safe:duration-200 ${checked ? "scale-105 bg-[var(--boutique-olive)] text-white" : "bg-[var(--boutique-surface)] text-transparent"}`}>
          ✓
        </span>}
      </span>
      {children}
    </label>
  );
}

function cfteaText({ list, cash }: PaymentPrices, installments: number) {
  const rate = financedCftea(BigInt(Math.round(cash * 100)), BigInt(Math.round(list * 100)), installments);
  return rate.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";
}

/**
 * Prices come from the product (or chosen variant) through lib/products/payment-prices.ts; nothing is recalculated here.
 * `installments` is null while card installments are not an enabled payment method: only the cash price is shown.
 */
export function ProductPriceOptions({ prices, from = false, installments, payment, onPaymentChange }: {
  prices: PaymentPrices | null;
  from?: boolean;
  installments: number | null;
  payment: PaymentOption;
  onPaymentChange: (option: PaymentOption) => void;
}) {
  const paymentName = useId();
  if (!isValidPaymentPrices(prices)) return <ProductPriceUnavailable />;
  const display = getProductPriceDisplay(prices);
  // Whole pesos, rounded up (owner rule: no cents, no «aprox.»).
  const installment = installments ? Math.ceil(prices.list / installments) : null;
  const fromLabel = from ? <span className={fromClass}>Desde </span> : null;

  return (
    <fieldset data-testid="product-price-options" aria-label="Precio del producto" className="@container grid min-w-0 gap-3 [overflow-wrap:anywhere]">
      <legend className="sr-only">Elegí cómo pagar</legend>
      <PaymentChoice name={paymentName} title="Precio de contado" checked={payment === "cash"}
        onSelect={() => onPaymentChange("cash")} hideTitle hideMark={!installments}>
        <span className="grid min-w-0 gap-2">
          <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 pe-9">
            {display.discounted && (
              <span className={`text-lg font-semibold ${mutedClass}`}>
                <span className="sr-only">Precio de lista: </span>
                <s>{display.list}</s>
              </span>
            )}
            <span className="max-w-full rounded-full bg-[var(--boutique-badge)] px-2.5 py-1 text-sm font-bold text-[var(--boutique-olive)]">
              Precio de contado
            </span>
          </span>
          <span className={`${panelStyles.cashShineLoop} flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-[var(--boutique-soft)] px-3 py-2.5`}>
            <span data-testid="variant-transfer-price" className={`${valueClass} grow text-[clamp(2.25rem,11cqi,2.75rem)] text-[var(--boutique-price)]`}>
              {fromLabel}{display.cash}
            </span>
            {display.discounted && (
              <span className="flex min-w-0 max-w-full items-center gap-2 border-s border-[var(--boutique-olive)]/45 ps-3 text-base leading-tight font-semibold text-[var(--boutique-olive)]">
                <PriceTagIcon className="size-5 shrink-0" />
                <span className="min-w-0">
                  Ahorrás
                  <strong data-testid="price-savings" className="block text-lg leading-tight font-bold">{display.savings}</strong>
                </span>
              </span>
            )}
          </span>
        </span>
      </PaymentChoice>
      {installments && installment !== null && (
        <PaymentChoice name={paymentName} title="Otra opción de compra" checked={payment === "installments"}
          onSelect={() => onPaymentChange("installments")} titleClass={`text-sm font-semibold ${mutedClass}`}
          className="border-t border-[var(--boutique-border)] pt-3">
          <span data-testid="variant-list-price" className={`block ${valueClass} text-[clamp(1.75rem,8cqi,2rem)] text-[var(--boutique-heading)]`}>
            {fromLabel}{display.list}
          </span>
          <span data-testid="price-installments" className="block text-base leading-snug font-semibold text-[var(--boutique-olive)]">
            Mismo precio en {installments} cuotas de {formatWebPrice(installment)}
          </span>
          {/* Res. 4/2025 art. 2 d: with installments the page states the cash price (above), their number and amount, and the CFTEA. */}
          <span data-testid="price-cftea" className="block text-xs leading-snug text-[var(--boutique-muted)]/80">
            CFTEA: {cfteaText(prices, installments)}
          </span>
        </PaymentChoice>
      )}
    </fieldset>
  );
}
