"use client";

import { usePaymentPreference } from "@/lib/checkout/payment-preference";
import { getPublicInstallments } from "@/lib/payments/installments";
import { formatWebPrice, installmentAmount } from "@/lib/web-transfer-pricing";

/** Installments picked on a product page: the cart and the delivery step, which show the cash price, say so. */
export function InstallmentsNotice({ listTotal }: { listTotal: number }) {
  const installments = usePaymentPreference() === "installments" ? getPublicInstallments() : null;
  if (installments === null) return null;
  return <p className="rounded-xl bg-[var(--boutique-soft,#e6f2ff)] px-3 py-2.5 text-sm leading-snug text-[var(--boutique-ink,#102033)]">
    Elegiste cuotas: <strong>{installments} de {formatWebPrice(installmentAmount(listTotal, installments))}</strong> (total {formatWebPrice(listTotal)}). Lo confirmás al pagar.
  </p>;
}
