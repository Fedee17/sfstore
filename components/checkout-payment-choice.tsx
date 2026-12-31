"use client";

import { Fragment, useEffect, useState } from "react";
import { formatWebPrice, installmentAmount } from "@/lib/web-transfer-pricing";
import { financedCftea, MAX_INSTALLMENTS } from "@/lib/products/commercial-pricing";
import styles from "@/app/checkout/checkout.module.css";

// Payment choice in the existing checkout (owner decisions 26/11, 03/12, 04/12 and 10/12/2026). Mercado Pago in one
// payment or in installments (with their own switch), or bank transfer at the cash price: a transfer order is sent by
// WhatsApp, where the store gives the bank details, and creates no web order. While the server reports Mercado Pago
// unavailable the checkout sends the order by WhatsApp instead. Amounts shown here are previews; the server prices the order.
export type CheckoutPayment = "mp-contado" | "mp-cuotas" | "transferencia";
type MercadoPagoPayment = Exclude<CheckoutPayment, "transferencia">;
export type MercadoPagoAvailability = { status: "loading" | "enabled" | "unavailable"; installments: boolean };

export function useMercadoPagoAvailable(): MercadoPagoAvailability {
  const [availability, setAvailability] = useState<MercadoPagoAvailability>({ status: "loading", installments: false });
  useEffect(() => {
    let active = true;
    // Development-only preview of the installments option (?vistaPreviaCuotas=1).
    if (process.env.NODE_ENV === "development" && new URLSearchParams(window.location.search).get("vistaPreviaCuotas") === "1") {
      setAvailability({ status: "enabled", installments: true });
      return;
    }
    fetch("/api/mercadopago/status", { cache: "no-store" }).then(r => r.ok ? r.json() : null)
      .then(data => { if (active) setAvailability({ status: data?.enabled === true ? "enabled" : "unavailable", installments: data?.enabled === true && data?.installments === true }); })
      .catch(() => { if (active) setAvailability({ status: "unavailable", installments: false }); });
    return () => { active = false; };
  }, []);
  return availability;
}

export function checkoutRequestPayment(payment: MercadoPagoPayment) {
  return { paymentMethod: "mercadopago" as const, priceMode: payment === "mp-cuotas" ? "financiado" as const : "contado" as const };
}

const cents = (value: number) => Math.round(value * 100);
const percent = (value: number) => value.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";

/** Installment plan shown with the price (Res. 4/2025): number and amount of installments (whole pesos, rounded up) and CFTEA. */
export function installmentLines(cash: number, list: number) {
  return [MAX_INSTALLMENTS, 2].filter((n, i, all) => all.indexOf(n) === i).map(n => ({
    installments: n,
    amount: installmentAmount(list, n),
    cftea: percent(financedCftea(BigInt(cents(cash)), BigInt(cents(list)), n)),
  }));
}

/** Checkout option card (delivery and payment, owner 03/12): title with a check mark, optional large price, a highlighted line, detail and a small note. */
export function CheckoutChoice({ title, selected, disabled, onSelect, price, highlight, detail, note }: {
  title: string; selected: boolean; disabled?: boolean; onSelect: () => void;
  price?: string; highlight?: React.ReactNode; detail?: React.ReactNode; note?: React.ReactNode;
}) {
  return (
    <button type="button" className={`${styles.option} ${styles.choice}`} aria-pressed={selected} data-selected={selected || undefined}
      disabled={disabled} onClick={onSelect}>
      <span className={styles.choiceBody}>
        <span className={styles.choiceHead}>
          <span className={styles.choiceTitle}>{title}</span>
          <span className={styles.choiceMark} aria-hidden="true">✓</span>
        </span>
        {price ? <span className={styles.choicePrice}>{price}</span> : null}
        {highlight ? <span className={styles.choiceHighlight}>{highlight}</span> : null}
        {detail ? <span className={styles.choiceDetail}>{detail}</span> : null}
        {note ? <span className={styles.choiceNote}>{note}</span> : null}
      </span>
    </button>
  );
}

export function CheckoutPaymentChoice({ value, onChange, cashTotal, listTotal, shipping, installments, disabled }: {
  value: CheckoutPayment; onChange: (value: CheckoutPayment) => void;
  cashTotal: number; listTotal: number; shipping: number; installments: boolean; disabled?: boolean;
}) {
  // Each option leads with what the buyer pays, like the product page: the total large, then the cash saving or the
  // installments, then the payment means; the CFTEA closes the installments option (Res. 4/2025).
  const option = (id: CheckoutPayment, title: string, total: number, highlight: React.ReactNode, detail: string, note?: React.ReactNode) => (
    <CheckoutChoice key={id} title={title} selected={value === id} disabled={disabled} onSelect={() => onChange(id)}
      price={formatWebPrice(total + shipping)} highlight={highlight} detail={detail} note={note} />
  );
  // Plans on what Mercado Pago charges: the list price plus shipping.
  const plans = listTotal >= cashTotal && cashTotal > 0 ? installmentLines(cashTotal + shipping, listTotal + shipping) : [];
  const [most, ...others] = plans;
  const saving = listTotal - cashTotal;
  return (
    <section className={styles.panel} aria-labelledby="checkout-payment-title">
      <h2 id="checkout-payment-title">¿Cómo querés pagar?</h2>
      <div className={styles.legacyOptions}>
        {option("mp-contado", "Mercado Pago · 1 pago", cashTotal,
          <>Precio de contado{saving > 0 ? <> · <span className={styles.choiceNum}>Ahorrás {formatWebPrice(saving)}</span></> : null}</>, "Dinero en cuenta, débito o crédito.")}
        {installments && most ? option("mp-cuotas", `Mercado Pago · Hasta ${MAX_INSTALLMENTS} cuotas`, listTotal,
          <><span className={styles.choiceNum}>{most.installments} cuotas de {formatWebPrice(most.amount)}</span>{others.map(p => <Fragment key={p.installments}> o <span className={styles.choiceNum}>{p.installments} de {formatWebPrice(p.amount)}</span></Fragment>)}</>,
          "Mismo precio con tarjeta de crédito.",
          <>CFTEA: {plans.map((p, i) => <Fragment key={p.installments}>{i ? " · " : ""}<span className={styles.choiceNum}>{p.installments} cuotas {p.cftea}</span></Fragment>)}</>) : null}
        {option("transferencia", "Transferencia", cashTotal, "Precio de contado", "Te pasamos los datos por WhatsApp.")}
      </div>
    </section>
  );
}
