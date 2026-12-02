import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

// Owner's first real Mercado Pago purchase (02/12): three defects seen in production.
const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('placing the order never flashes the empty-cart view while the receipt opens', () => {
  const page = read('app/checkout/page.tsx');
  // The cart is emptied only after the order exists; until the receipt loads, the page shows a loading state instead.
  assert.match(page, /const \[openingReceipt, setOpeningReceipt\] = useState\(false\);/);
  assert.match(page, /setOpeningReceipt\(true\);\s*clearCart\(\);/);
  assert.match(page, /!cartHydrated \|\| openingReceipt \?/);
  assert.match(page, /Abriendo tu pedido…/);
});

test('coming back from Mercado Pago with the browser back button re-enables the pay button', () => {
  const payment = read('components/mercadopago-payment.tsx');
  // A page restored from the back-forward cache keeps the «Abriendo Mercado Pago…» state; pageshow resets it.
  assert.match(payment, /addEventListener\("pageshow", reopen\)/);
  assert.match(payment, /removeEventListener\("pageshow", reopen\)/);
  assert.match(payment, /if \(event\.persisted\) setBusy\(false\);/);
});

test('the admin order card names Mercado Pago as the payment method', () => {
  const card = read('components/admin/checkout/order-card.tsx');
  assert.match(card, /mercadopago: "Mercado Pago"/);
  assert.match(card, /transfer: "Transferencia"/);
  assert.match(card, /cash: "Efectivo"/);
  assert.match(card, /\?\? "Medio no registrado"/);
});
