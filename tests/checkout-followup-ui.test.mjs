import * as whatsAppWorkflow from '../lib/orders/workflow.ts';
// Owner request 02/12/2026: «Seguí tu envío» and «Combinalo con» 5% OFF on the paid receipt (approved mockup).
import { analyticsRenderStubs } from './fixtures/analytics-render-stubs.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { renderToStaticMarkup } from 'react-dom/server';
import * as jsx from 'react/jsx-runtime';
import * as combos from '../lib/products/component-combos.ts';
import * as prices from '../lib/web-transfer-pricing.ts';
import { brand } from '../lib/brand.ts';
import * as shipment from '../lib/checkout/shipment.ts';

const require = createRequire(import.meta.url);
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
function load(file, modules = {}, globals = {}) {
  modules = { ...analyticsRenderStubs, '@/lib/web-transfer-pricing': prices, '@/lib/checkout/shipment': shipment, '@/lib/brand': { brand }, ...modules };
  const exports = {};
  const code = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', ...Object.keys(globals), code)(name => modules[name] ?? require(name), exports, ...Object.values(globals));
  return exports;
}
const memory = new Map(), storage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k) };
// Owner decision 04/12/2026: the web checkout accepts only Mercado Pago, enabled here.
const contract = load('lib/checkout/contract.ts',{'../orders/workflow.ts':whatsAppWorkflow}), parseCheckoutRequest = value => contract.parseCheckoutRequest(value, { mercadopago: true });
const cartStore = load('store/cart-store.ts', { '@/lib/products/component-combos': combos }, { localStorage: storage });
const { useCartStore } = cartStore;
const product = (id, extra = {}) => ({ id, name: `Producto ${id}`, slug: id, category: 'mates', kind: 'simple', price: 20000, transferPrice: 15300, stock: 3, featured: false, shortDescription: '', imagePlaceholder: 'P', ...extra });
const future = () => new Date(Date.now() + 3600_000).toISOString();
const OFFER = '11111111-1111-4111-8111-111111111111';

test('combo offer price matches the server rounding', () => {
  assert.equal(cartStore.comboOfferPrice(15300), 14535);
  assert.equal(cartStore.comboOfferPrice(6413), 6093);
  assert.equal(cartStore.comboOfferActive({ expiresAt: new Date(Date.now() - 1).toISOString() }), false);
  assert.equal(cartStore.comboOfferActive({ expiresAt: future() }), true);
});

test('cart adds one discounted unit, caps it at 1 and drops the discount when it expires', () => {
  const cart = useCartStore.getState(); cart.clearCart();
  assert.equal(cart.addOffer(product('a'), { id: OFFER, expiresAt: future() }), true);
  let [line] = useCartStore.getState().items;
  assert.equal(line.transferPrice, 14535); assert.equal(line.quantity, 1); assert.deepEqual(line.offer, { id: OFFER, expiresAt: line.offer.expiresAt, cashPrice: 15300 });
  useCartStore.getState().increaseQuantity('a');
  assert.equal(useCartStore.getState().items[0].quantity, 1);
  assert.equal(useCartStore.getState().addOffer(product('b', { stock: 0 }), { id: OFFER, expiresAt: future() }), false);
  assert.equal(useCartStore.getState().addOffer(product('c'), { id: OFFER, expiresAt: new Date(Date.now() - 1).toISOString() }), false);
  useCartStore.setState(state => ({ items: state.items.map(item => ({ ...item, offer: { ...item.offer, expiresAt: new Date(Date.now() - 1).toISOString() } })) }));
  useCartStore.getState().syncCatalog({ a: { price: 20000, cashPrice: 15300, stock: 3 } });
  [line] = useCartStore.getState().items;
  assert.equal(line.offer, undefined); assert.equal(line.transferPrice, 15300);
  assert.match(useCartStore.getState().syncNotices.join(' '), /Venció el 5% OFF de Producto a/);
});

test('cart refuses the offer when the same product already has 2 units', () => {
  const cart = useCartStore.getState(); cart.clearCart();
  cart.addItem(product('a')); useCartStore.getState().increaseQuantity('a');
  assert.equal(useCartStore.getState().addOffer(product('a'), { id: OFFER, expiresAt: future() }), false);
  assert.equal(useCartStore.getState().items[0].offer, undefined);
});

test('checkout contract accepts offerId only on one plain unit', () => {
  const base = { operationKey: '22222222-2222-4222-8222-222222222222', customer: { fullName: 'Ana', phone: '3515550000' }, shipping: { method: 'pickup' }, paymentMethod: 'mercadopago' };
  const item = { productId: '33333333-3333-4333-8333-333333333333', quantity: 1, offerId: OFFER };
  assert.doesNotThrow(() => parseCheckoutRequest({ ...base, items: [item] }));
  for (const bad of [{ ...item, quantity: 2 }, { ...item, offerId: 'x' }, { ...item, comboConnector: 'cc' }])
    assert.throws(() => parseCheckoutRequest({ ...base, items: [bad] }), /CHECKOUT_INVALID_REQUEST/);
  const orders = read('services/orders.ts');
  assert.match(orders, /\.\.\.\(item\.offer \? \{ offerId: item\.offer\.id \} : \{\}\)/);
  // The shipping quotation sends the same lines, offer included, so the accepted order matches the quote.
  assert.match(orders, /items: checkoutRequestItems\(payload\.items\)/);
  assert.match(read('app/checkout/page.tsx'), /items:checkoutRequestItems\(items\) \};/);
});

test('tracking code and carrier pages follow the database rule', () => {
  assert.equal(shipment.normalizeTrackingCode(' ab-1234 '), 'AB-1234');
  assert.equal(shipment.normalizeTrackingCode('ab'), null);
  assert.equal(shipment.normalizeTrackingCode('AB 1234'), null);
  assert.equal(shipment.carrierTrackingPage('Andreani'), 'https://www.andreani.com/');
  assert.equal(shipment.carrierTrackingPage('toString'), null);
  // Andreani opens the shipment with the code already loaded (route /envio/[trackingNumber], checked 02/12/2026).
  assert.equal(shipment.carrierTrackingPage('Andreani', 'AB1234'), 'https://www.andreani.com/envio/AB1234');
  // Owner decision 04/12/2026: only Andreani. Older orders with another carrier get no tracking link.
  assert.equal(shipment.carrierTrackingPage('Correo Argentino', 'AB1234'), null);
  assert.equal(shipment.carrierTrackingPage('Via Cargo', 'AB1234'), null);
  assert.equal('carrierLoadsCode' in shipment, false);
});

const styles = new Proxy({}, { get: (_, key) => String(key) });
const { CheckoutFollowUp } = load('components/checkout-follow-up.tsx', { '@/app/checkout/checkout.module.css': { default: styles } });

test('«Seguí tu envío» shows the mockup steps and offers the carrier link only once dispatched', () => {
  const html = renderToStaticMarkup(jsx.jsx(CheckoutFollowUp, { pickup: false, carrier: 'Andreani', paidAt: '2026-12-02T17:41:00.000Z', shipment: null }));
  assert.match(html, /Seguí tu envío/); assert.match(html, /Andreani/);
  assert.match(html, /data-state="done"[^]*Pago confirmado[^]*2\/12 · 14:41/);
  assert.match(html, /data-state="current"[^]*Preparando tu pedido/);
  // Owner, 31/12/2026: the receipt promises the same dispatch time as the help page.
  assert.ok(html.includes(brand.delivery.dispatch)); assert.doesNotMatch(html, /24 a 48/);
  assert.match(html, /data-state="pending"[^]*Despachado[^]*Acá vas a ver el código de seguimiento\./);
  assert.doesNotMatch(html, /Ver seguimiento/);
  const sent = renderToStaticMarkup(jsx.jsx(CheckoutFollowUp, { pickup: false, carrier: 'Andreani', paidAt: '2026-12-02T17:41:00.000Z', shipment: { tracking_code: 'AB1234', dispatched_at: '2026-12-03T13:00:00.000Z', delivered_at: null } }));
  assert.match(sent, /<a class="followLink" href="https:\/\/www\.andreani\.com\/envio\/AB1234" target="_blank" rel="noopener noreferrer">/);
  assert.match(sent, /Código de seguimiento: AB1234/); assert.doesNotMatch(sent, /Copiá el código/);
  const correo = renderToStaticMarkup(jsx.jsx(CheckoutFollowUp, { pickup: false, carrier: 'Correo Argentino', paidAt: null, shipment: { tracking_code: 'AB1234', dispatched_at: '2026-12-03T13:00:00.000Z', delivered_at: null } }));
  assert.doesNotMatch(correo, /followLink|Copiá el código/);
  const pickup = renderToStaticMarkup(jsx.jsx(CheckoutFollowUp, { pickup: true, carrier: null, paidAt: null, shipment: null }));
  assert.match(pickup, /Seguí tu pedido/); assert.doesNotMatch(pickup, /followLink/);
  // A paid pickup order can be collected right away: it never asks the buyer to wait for a notice.
  assert.match(pickup, /data-state="current"[^]*Listo para retirar[^]*data-state="pending"[^]*Retirado/);
  assert.doesNotMatch(pickup, /Te avisamos|Preparando/);
  const collected = renderToStaticMarkup(jsx.jsx(CheckoutFollowUp, { pickup: true, carrier: null, paidAt: null, shipment: { tracking_code: null, dispatched_at: '2026-12-03T13:00:00.000Z', delivered_at: '2026-12-03T21:00:00.000Z' } }));
  assert.match(collected, /Retirado<\/p><p>3\/12 · 18:00/); assert.doesNotMatch(collected, /data-state="(current|pending)"/);
});

test('«Combinalo con» keeps its texts, timer and place on the receipt', () => {
  const component = read('components/checkout-combo-offer.tsx');
  for (const text of ['Combinalo con', 'Termina en', 'role="timer"', '>Agregar al combo<', 'válido 24 h desde la confirmación de tu pago'])
    assert.ok(component.includes(text), text);
  const css = read('app/checkout/checkout.module.css');
  assert.match(css, /\.offer \{[^}]*background: var\(--boutique-deep, #2f3a17\)/);
  assert.match(css, /:not\(\.followLink\):not\(\.offerProduct\)/);
  // Owner requests 04/12: once added, the button pops in as «Ver carrito» and opens the side cart (the checkout pages
  // have no header cart); the drawer renders on <body>, so the receipt styles never reach it.
  assert.match(component, /status === "added" \? <CartDrawer label="Ver carrito" className=\{`\$\{styles\.offerButton\} \$\{styles\.offerButtonAdded\}`\}>Ver carrito<\/CartDrawer>/);
  assert.doesNotMatch(component, /Agregado al carrito|href="\/carrito"|cartAddedEvent/);
  assert.match(css, /:not\(\.offerProduct\)\) \{/);
  assert.match(read('components/cart-drawer.tsx'), /createPortal\(<dialog[\s\S]*<\/dialog>, host\)/);
  assert.match(css, /\.offerButtonAdded \{[^}]*animation: offerButtonPop/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.offerButtonAdded, \.offerButtonAdded::after \{ animation: none; \}/);
  const thanks = read('components/checkout-paid-thanks.tsx');
  assert.ok(thanks.indexOf('{followUp}') > thanks.indexOf('Retiro en el local') && thanks.indexOf('{offer}') < thanks.indexOf('paidContact'));
});

// Owner request 03/12: boutique redesign: no badge or price box, slim button, compact countdown;
// the «Los más elegidos» note chips stay (owner decision). Later that day: the saving is a green benefit pill
// with the shared repeating sheen.
test('«Combinalo con» shows each product as a quiet boutique card, with notes from the server', () => {
  const component = read('components/checkout-combo-offer.tsx');
  assert.doesNotMatch(component, /<span>\{COMBO_OFFER_PERCENT\}% OFF<\/span>/);
  assert.match(component, /<p className=\{`\$\{styles\.offerSavings\} \$\{panelStyles\.cashShineLoop\}`\}>Ahorrás/);
  assert.match(component, /\{notes\.length \? <PerfumeNoteChips notes=\{notes\} \/> : null\}/);
  assert.match(component, /nameWithoutBrand\(product\.familyName \?\? product\.name, brand\)/);
  assert.match(component, /<strong>\{formatExactPesos\(offerPrice\)\}<\/strong><s>/);
  assert.match(component, /Ahorrás \{formatExactPesos\(cash - offerPrice\)\} \(\{COMBO_OFFER_PERCENT\}% OFF\)/);
  assert.match(component, /units\.map\(pad\)\.join\(":"\)/);
  // Owner decision 03/12: both offered products, each with its own offer and the shared deadline.
  assert.match(read('app/checkout/exito/page.tsx'), /offers=\{order\.offer\.items\.map\(item=>\(\{offerId:item\.id,product:item\.product,notes:perfumeCardNotes\(item\.product\)\}\)\)\}/);
  const service = read('services/checkout-combo-offer.ts');
  assert.match(service, /const COMBO_OFFER_PRODUCTS = 2;/);
  assert.match(service, /rpc\("ensure_checkout_combo_offers", \{ p_order_id: orderId, p_buyer_id: buyerId, p_product_ids: productIds \}\)/);
  assert.doesNotMatch(service, /ensure_checkout_combo_offer"/);
  const css = read('app/checkout/checkout.module.css');
  assert.match(css, /\.offerPhoto img \{ mix-blend-mode: multiply;/);
  assert.doesNotMatch(css, /\.offerNotes/);
  assert.match(css, /\.offerButton \{ min-height: 40px;[^}]*border-radius: 8px;/);
  assert.match(css, /\.offerTimer \[role="timer"\] \{[^}]*tabular-nums/);
  assert.match(css, /\.offerItems \{ display: grid; grid-template-columns: repeat\(auto-fit, minmax\(19rem, 1fr\)\)/);
});

// Mobile review 31/12: the receipt says where the order goes, what the shipping cost and how to open it again.
test('the receipt shows the delivery address and shipping cost, and how to see the order again', () => {
  const receipt = read('services/checkout-buyer-receipt.ts'), page = read('app/checkout/exito/page.tsx');
  assert.match(receipt, /shipping_address,shipping_city,shipping_province,shipping_postal_code,shipping_cost/);
  assert.match(receipt, /shipping_method === "shipping" && payment\.shipping_address/);
  assert.match(page, /order\.destination\.cost>0\?formatExactPesos\(order\.destination\.cost\):"Gratis"/);
  assert.match(read('components/checkout-paid-thanks.tsx'), /Para volver a verlo, abrí esta página en este mismo navegador\./);
});
