import { createElement } from 'react';
import * as reservationDeadline from '../../lib/checkout/reservation-deadline.ts';

// Mercado Pago (26/11/2026) stays unavailable in render regressions: the checkout keeps its transfer-only UI and the
// receipt never renders the payment component. Rendering the choice while disabled is a test failure.
// The paid receipt (02/12/2026) renders its heading, message and order details; its buttons, «Seguí tu envío» and
// «Combinalo con» have their own tests (checkout-followup-ui).
export const mercadoPagoUiStubs = {
  '@/components/checkout-payment-choice': {
    useMercadoPagoAvailable: () => ({ enabled: false, installments: false }),
    CheckoutPaymentChoice: () => { throw Error('Mercado Pago choice rendered while disabled'); },
    // The shared option card (delivery choice, 03/12) renders its texts; its look has its own test (checkout-choice-presentation).
    CheckoutChoice: ({ title, selected, onSelect, price, highlight, detail, note }) => createElement('button', { type: 'button', 'aria-pressed': selected, onClick: onSelect },
      ...[title, price, highlight, detail, note].filter(Boolean).map((text, i) => createElement('span', { key: i }, text))),
    checkoutRequestPayment: p => p === 'transfer' ? { paymentMethod: 'transfer' } : { paymentMethod: 'mercadopago', priceMode: p === 'mp-cuotas' ? 'financiado' : 'contado' },
  },
  '@/components/mercadopago-payment': { MercadoPagoPayment: () => null },
  '@/lib/payments/mercadopago-browser': { mercadoPagoCheckoutUrl: async () => { throw Error('Unexpected Mercado Pago redirect'); } },
  '@/components/checkout-paid-thanks': { CheckoutPaidThanks: ({ message, children }) => createElement('section', null, createElement('h1', null, '¡Gracias por tu compra!'), createElement('p', null, message), children) },
  '@/lib/checkout/reservation-deadline': reservationDeadline,
  '@/components/checkout-follow-up': { CheckoutFollowUp: () => null },
  '@/components/checkout-combo-offer': { CheckoutComboOffer: () => null },
};
