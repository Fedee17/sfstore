import { createElement } from 'react';
import * as paymentPreference from '../../lib/checkout/payment-preference.ts';
import * as contactDraft from '../../lib/checkout/contact-draft.ts';
import * as postalCodeFormat from '../../lib/checkout/postal-code-format.ts';

// Free shipping from $ 175.000 (owner, 10/12/2026): the real amount, key and arithmetic; the progress bar renders its
// message so render regressions see it. Its own tests: checkout-free-shipping.
const FREE_SHIPPING_FROM = 175000;
const freeShippingMissing = cashSubtotal => Math.max(0, FREE_SHIPPING_FROM - cashSubtotal);
// The payment preference, contact draft and shipping cost have their own tests (direct-purchase).
export const freeShippingStubs = {
  '@/lib/checkout/payment-preference': paymentPreference,
  '@/lib/checkout/contact-draft': contactDraft,
  '@/lib/checkout/postal-code-format': postalCodeFormat,
  '@/lib/checkout/shipping-fee': { useShippingFee: () => null },
  '@/lib/payments/installments': { getPublicInstallments: () => 3 },
  '@/components/installments-notice': { InstallmentsNotice: () => null },
  '@/components/product-buy-bar': { ProductBuyBar: () => null },
  '@/lib/checkout/free-shipping': { FREE_SHIPPING_FROM, FREE_SHIPPING_QUOTE_KEY: '0'.repeat(64),
    freeShippingText: 'Envío gratis con Andreani en compras desde $ 175.000.', freeShippingMissing },
  '@/components/free-shipping-progress': { FreeShippingProgress: ({ cashSubtotal }) => createElement('p', { role: 'status' },
    freeShippingMissing(cashSubtotal) === 0 ? 'Tenés envío gratis con Andreani.' : 'Te faltan para el envío gratis.') },
};
