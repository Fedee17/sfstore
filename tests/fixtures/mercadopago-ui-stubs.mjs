import { createElement } from 'react';
import * as reservationDeadline from '../../lib/checkout/reservation-deadline.ts';
import * as carriers from '../../lib/checkout/carriers.ts';
import { freeShippingStubs } from './free-shipping-stubs.mjs';

// Render regressions see Mercado Pago enabled, the only web payment (owner, 04/12/2026); the payment choice itself has
// its own tests (checkout-choice-presentation) and renders nothing here. The receipt never renders the payment component.
// Mercado Pago down (the WhatsApp fallback) has its own tests (checkout-mp-only).
// The paid receipt (02/12/2026) renders its heading, message and order details; its buttons, «Seguí tu envío» and
// «Combinalo con» have their own tests (checkout-followup-ui).
export const mercadoPagoUiStubs = {
  '@/lib/checkout/shipping-client': { postShippingAction: async () => { throw new Error('No network in tests'); } },
  '@/components/checkout-payment-choice': {
    useMercadoPagoAvailable: () => ({ status: 'enabled', installments: false }),
    CheckoutPaymentChoice: () => null,
    // The shared option card (delivery choice, 03/12) renders its texts; its look has its own test (checkout-choice-presentation).
    CheckoutChoice: ({ title, selected, onSelect, price, highlight, detail, note }) => createElement('button', { type: 'button', 'aria-pressed': selected, onClick: onSelect },
      ...[title, price, highlight, detail, note].filter(Boolean).map((text, i) => createElement('span', { key: i }, text))),
    checkoutRequestPayment: p => ({ paymentMethod: 'mercadopago', priceMode: p === 'mp-cuotas' ? 'financiado' : 'contado' }),
  },
  '@/lib/whatsapp': { buildWhatsAppUrl: () => '/synthetic-whatsapp', buildCheckoutWhatsAppUrl: () => '/synthetic-whatsapp' },
  // Recovery of an unpaid order (31/12/2026) has its own tests (checkout-payment-recovery).
  '@/lib/checkout/contract': { isUuid: value => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value ?? '') },
  '@/lib/checkout/ordered-cart': { saveOrderedCart: () => {} },
  '@/components/checkout-buy-again': { CheckoutBuyAgain: () => null },
  '@/components/mercadopago-payment': { MercadoPagoPayment: () => null },
  '@/lib/payments/mercadopago-browser': { mercadoPagoCheckoutUrl: async () => { throw Error('Unexpected Mercado Pago redirect'); } },
  '@/components/checkout-paid-thanks': { CheckoutPaidThanks: ({ message, children }) => createElement('section', null, createElement('h1', null, '¡Gracias por tu compra!'), createElement('p', null, message), children) },
  '@/lib/checkout/reservation-deadline': reservationDeadline,
  // Only Andreani since 04/12/2026: the checkout sends the fixed carrier.
  '@/lib/checkout/carriers': carriers,
  '@/components/checkout-follow-up': { CheckoutFollowUp: () => null },
  '@/components/checkout-combo-offer': { CheckoutComboOffer: () => null },
  ...freeShippingStubs,
};
