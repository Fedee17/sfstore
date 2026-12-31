import { MAX_INSTALLMENTS } from "@/lib/products/commercial-pricing";

// Owner decision 31/12/2026: card installments are offered. The Mercado Pago account finances 2 and 3 installments
// without buyer interest. The checkout has its own switch (checkout_payment_settings.mercadopago_installments_enabled):
// turn both off together.
const INSTALLMENTS_PAYMENT_ENABLED = true;

/** Number of installments the product cards and pages may advertise, or null when none may be shown. */
export function getPublicInstallments(): number | null {
  return INSTALLMENTS_PAYMENT_ENABLED ? MAX_INSTALLMENTS : null;
}
