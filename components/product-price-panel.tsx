import { displayedWebPrice, formatExactPesos, formatWebPrice, installmentAmount } from "@/lib/web-transfer-pricing";
import { getSavingsPercent } from "@/lib/pricing";
import { isValidPaymentPrices, type PaymentPrices } from "@/lib/products/payment-prices";
import styles from "./product-price-panel.module.css";


export function PriceTagIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 3v8L11 21l-8-8L13 3z" /><circle cx="16.5" cy="7.5" r=".75" />
    </svg>
  );
}

/** Shared list / cash display for cards and product pages; the saving is the difference between both displayed amounts
 * (whole pesos, owner review 05/12), or between the exact ones when both round to the same peso. */
export function getProductPriceDisplay({ list, cash }: PaymentPrices) {
  const discounted = cash < list;
  const listDisplay = formatWebPrice(list);
  const cashDisplay = formatWebPrice(cash);
  const displayExactPrices = discounted && listDisplay === cashDisplay;
  return {
    discounted,
    list: displayExactPrices ? formatExactPesos(list) : listDisplay,
    cash: displayExactPrices ? formatExactPesos(cash) : cashDisplay,
    savings: displayExactPrices
      ? formatExactPesos((Math.round(list * 100) - Math.round(cash * 100)) / 100)
      : formatWebPrice(displayedWebPrice(list) - displayedWebPrice(cash)),
  };
}

export function ProductPriceUnavailable() {
  return <div><p className="text-sm text-[var(--boutique-muted,#45576A)]">Precio a confirmar</p><p className="text-xl font-semibold">Consultar precio</p></div>;
}

/**
 * Compact price of home and catalog cards. Product pages use ProductPriceOptions.
 * `options` (owner decision 01/12, «Los más elegidos»): the list price with its installments line, then a soft box
 * with the cash price and the saving. The installments line names them only while the store
 * can take them (`installments` from getPublicInstallments); until then the list price stands alone (owner 03/12).
 */
export function ProductPricePanel({ prices, from = false, variant = "compact", installments = null }: {
  prices: PaymentPrices | null;
  from?: boolean;
  variant?: "compact" | "options";
  installments?: number | null;
}) {
  if (!isValidPaymentPrices(prices)) return <ProductPriceUnavailable />;
  const display = getProductPriceDisplay(prices);
  if (variant === "options") {
    return <div className={styles.options} aria-label="Precio del producto">
      <p data-testid="variant-list-price" className={styles.optionsList}>{from ? <span className={styles.from}>Desde </span> : null}{display.discounted ? <span className={styles.optionsStrike}>{display.list}</span> : display.list}</p>
      {installments ? <p className={styles.optionsNote}>Mismo precio en {installments} cuotas de <strong>{formatWebPrice(installmentAmount(prices.list, installments))}</strong>.</p> : null}
      {display.discounted ? <div className={styles.optionsCash}>
        <div className={styles.optionsRow}>
          <p data-testid="variant-transfer-price" className={styles.optionsValue}>{from ? <span className={styles.from}>Desde </span> : null}{display.cash}</p>
          <p className={styles.optionsSavings}>Precio de contado.<strong>Ahorrás {display.savings}.</strong></p>
        </div>
      </div> : null}
    </div>;
  }
  const percent = getSavingsPercent(prices.list, prices.cash);
  return <div className={styles.compact} aria-label="Precio del producto">
    {display.discounted ? <div className={styles.listRow}>
      <p className={styles.list}><span className="sr-only">Precio de lista: </span>{from ? "Desde " : ""}<span data-testid="variant-list-price" className="line-through">{display.list}</span></p>
      <span className={styles.badge}>{percent !== null ? `${percent}% OFF · ` : ""}Contado</span>
    </div> : null}
    <div className={display.discounted ? styles.valuePanel : undefined}>
      <p data-testid="variant-transfer-price" className={styles.value}>
        {from ? <span className={styles.from}>Desde </span> : null}{display.cash}
      </p>
      {display.discounted ? <p className={styles.savings}>
        <PriceTagIcon className={styles.tagIcon} />
        <span className="[overflow-wrap:anywhere]">Ahorrás<strong className={styles.savingsAmount}>{display.savings}</strong></span>
      </p> : null}
    </div>
  </div>;
}
