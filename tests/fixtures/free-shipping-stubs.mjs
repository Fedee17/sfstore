import { createElement } from 'react';

// Free shipping from $ 175.000 (owner, 10/12/2026): the real amount, key and arithmetic; the progress bar renders its
// message so render regressions see it. Its own tests: checkout-free-shipping.
const FREE_SHIPPING_FROM = 175000;
const freeShippingMissing = cashSubtotal => Math.max(0, FREE_SHIPPING_FROM - cashSubtotal);
export const freeShippingStubs = {
  '@/lib/checkout/free-shipping': { FREE_SHIPPING_FROM, FREE_SHIPPING_QUOTE_KEY: '0'.repeat(64),
    freeShippingText: 'Envío gratis con Andreani en compras desde $ 175.000.', freeShippingMissing },
  '@/components/free-shipping-progress': { FreeShippingProgress: ({ cashSubtotal }) => createElement('p', { role: 'status' },
    freeShippingMissing(cashSubtotal) === 0 ? 'Tenés envío gratis con Andreani.' : 'Te faltan para el envío gratis.') },
};
