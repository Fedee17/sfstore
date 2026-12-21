// Stock window (owner approval of the admin-simple mockup, 21/12/2026): what to buy first, the rest folded by reason.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stockFixture } from './fixtures/stock-health-data.mjs';
import { findStock, groupStock, idleSummary, movementDayTitle, movementDelta, movementReason, movementsHref, stockContext, stockItems } from '../lib/admin/stock-replenish.ts';

function scenario() {
  const f = stockFixture();
  f.product('risk', { available: 2, reserved: 1, name: 'Mate imperial' }); f.sale('risk', { quantity: 30 });
  f.product('gone', { available: 0, name: 'Lattafa Asad' }); f.sale('gone', { quantity: 9 });
  f.product('slow', { available: 5, name: 'Termo', variant_label: 'Color: Negro' }); f.sale('slow', { quantity: 2 });
  f.product('idle', { available: 3, cost: '1000.00', name: 'Bolso matero' });
  f.product('idle-nocost', { available: 4, cost: null, name: 'Adaptador HDMI' });
  f.product('archived', { available: 2, status: 'archived', cost: '500.00', name: 'Vaso térmico' });
  f.product('new', { available: 4, created_at: '2026-11-01T12:00:00Z', name: 'Lattafa Fakhar' });
  f.product('empty', { available: 0, name: 'Afnan Turathi' });
  const health = f.run();
  const product = (id, patch = {}) => ({ id, name: health.rows.find(row => row.id === id)?.name ?? id, slug: id, sku: null, status: 'active', stock: health.rows.find(row => row.id === id)?.available ?? 0, ...patch });
  const products = [
    product('risk', { sku: 'MAT-IMP' }), product('gone'), product('slow'), product('idle'), product('idle-nocost'), product('archived', { status: 'archived' }),
    product('new', { status: 'draft' }), product('empty'), product('archived-quiet', { status: 'archived', stock: 0 }),
    { id: 'combo', name: 'Combo cabezal + cable', slug: 'combo', sku: null, status: 'active', stock: 4, component_offer: true },
    { id: 'internal', name: 'Ignite V150', slug: 'inventario-interno-ignite-v150', sku: null, status: 'draft', stock: 6, historical_identity: false, web_visible: false, commercial_blocked: true },
  ];
  return { health, products };
}

test('each product lands in one group, and archived ones only when their stock sits idle', () => {
  const { health, products } = scenario();
  const groups = groupStock(stockItems(products, health));
  const ids = Object.fromEntries(Object.entries(groups).map(([key, rows]) => [key, rows.map(row => row.id)]));
  assert.deepEqual(ids.comprar, ['gone', 'risk']);
  assert.deepEqual(ids.quieto, ['idle', 'archived', 'idle-nocost']);
  assert.deepEqual(ids.agotado, ['empty']);
  assert.deepEqual(ids.alcanza, ['new', 'slow']);
  assert.deepEqual(ids.combo, ['combo']);
  assert.deepEqual(ids.interno, ['internal']);
  assert.deepEqual(ids.plano, []);
});

test('without the sales reading nothing is claimed to run out: one list from lowest to highest stock', () => {
  const { products } = scenario();
  const items = stockItems(products, null);
  const groups = groupStock(items);
  assert.deepEqual(groups.comprar, []);
  assert.deepEqual(groups.quieto, []);
  assert.deepEqual(groups.plano.map(row => row.stock), [0, 0, 2, 3, 4, 4, 5]);
  assert.ok(!items.some(row => row.status === 'archived'));
  assert.deepEqual(findStock(items, '', 'risk'), []);
  assert.deepEqual(stockContext(groups.plano[0], false), ['Sin stock']);
});

test('the row says why it is there; the search adds the reason the group title gave', () => {
  const { health, products } = scenario();
  const items = stockItems(products, health), byId = id => items.find(row => row.id === id);
  assert.deepEqual(stockContext(byId('risk'), false), ['Quedan 2', 'alcanza para 2 días']);
  assert.deepEqual(stockContext(byId('risk'), true), ['Alcanza para 2 días']);
  assert.deepEqual(stockContext(byId('gone'), false), ['Sin stock', 'vendiste 9 en 30 días']);
  assert.deepEqual(stockContext(byId('idle'), false), ['$\u00a03.000 en mercadería']);
  assert.deepEqual(stockContext(byId('idle-nocost'), true), ['60 días sin vender', 'Costo sin cargar']);
  assert.deepEqual(stockContext(byId('archived'), false), ['$\u00a01.000 en mercadería', 'Archivado']);
  assert.deepEqual(stockContext(byId('new'), false), ['Nuevo, todavía sin ventas', 'Borrador']);
  assert.deepEqual(stockContext(byId('slow'), false), ['Alcanza para 75 días']);
  assert.equal(byId('slow').name, 'Termo · Color: Negro');
  assert.deepEqual(stockContext(byId('empty'), false), []);
  assert.deepEqual(stockContext(byId('empty'), true), ['Sin stock', 'sin ventas en 30 días']);
  assert.deepEqual(stockContext(byId('combo'), true), ['Combo']);
  assert.deepEqual(stockContext(byId('internal'), false), []);
  assert.deepEqual(stockContext(byId('internal'), true), ['Ficha interna']);
});

test('search ignores accents and case, and the three filters keep today\'s rules', () => {
  const { health, products } = scenario();
  const items = stockItems(products, health);
  assert.deepEqual(findStock(items, 'mat-imp', '').map(row => row.id), ['risk']);
  assert.deepEqual(findStock(items, 'VASO TERMICO', '').map(row => row.id), ['archived']);
  assert.deepEqual(findStock(items, '', 'out').map(row => row.id), ['empty', 'gone']);
  assert.deepEqual(findStock(items, '', 'low').map(row => row.id), ['risk', 'archived', 'idle']);
  assert.deepEqual(findStock(items, '', 'risk').map(row => row.id), ['gone', 'risk']);
  assert.deepEqual(findStock(items, '', '').map(row => row.stock), [0, 0, 2, 2, 3, 4, 4, 4, 5, 6]);
});

test('the money sitting idle adds only known costs and says how many have none', () => {
  const { health, products } = scenario();
  const quiet = groupStock(stockItems(products, health)).quieto;
  assert.equal(idleSummary(quiet), '$\u00a04.000 y 1 sin costo');
  assert.equal(idleSummary(quiet.filter(row => row.retainedCents === null)), 'sin costos confirmados');
  assert.equal(idleSummary([]), '');
});

test('movements read in plain words: day, sign and web-order reasons', () => {
  assert.equal(movementDayTitle('2026-12-21', '2026-12-21'), 'Hoy');
  assert.equal(movementDayTitle('2026-12-20', '2026-12-21'), 'Ayer');
  assert.equal(movementDayTitle('2026-12-18', '2026-12-21'), 'Viernes 18 de diciembre');
  assert.equal(movementDayTitle('2025-12-18', '2026-12-21'), 'Jueves 18 de diciembre de 2025');
  assert.equal(movementDelta({ previous_stock: 4, new_stock: 6, quantity: 2 }), '+2');
  assert.equal(movementDelta({ previous_stock: 4, new_stock: 1, quantity: 3 }), '−3');
  assert.equal(movementReason('PAY-01 pending reservation'), 'Reservado por un pedido web');
  assert.equal(movementReason('PAY-01 confirmed reservation'), 'Pedido web pagado');
  assert.equal(movementReason('PAY-01 expired'), 'Venció la reserva web');
  assert.equal(movementReason('PAY-01 cancelled'), 'Se canceló el pedido web');
  assert.equal(movementReason('Conteo físico'), 'Conteo físico');
  assert.equal(movementReason(null), 'Sin motivo');
  assert.equal(movementsHref({ search: 'mate', type: 'sale', from: '', to: '2026-12-01', product: '' }, 2), '/admin/inventario?view=movements&search=mate&type=sale&to=2026-12-01&page=2');
  assert.equal(movementsHref({}, 1), '/admin/inventario?view=movements');
});
