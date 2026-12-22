// Admin menu with one entry per task (owner approval 19/12/2026): every screen is reachable in at most two clicks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const nav = readFileSync(new URL('../components/admin/admin-nav.tsx', import.meta.url), 'utf8');
const groups = [...nav.matchAll(/\{label:"([^"]+)",links:\[(.*?)\]\}/g)].map(([, label, links]) => [label, [...links.matchAll(/\["([^"]+)","([^"]+)"\]/g)].map(([, href, text]) => [href, text])]);

test('the menu has one entry per task in a fixed order', () => {
  assert.deepEqual(groups.map(([label]) => label), ['Inicio', 'Responder a un cliente', 'Ventas', 'Pedidos', 'Productos', 'Stock', 'Compras', 'Tienda online', 'Informes']);
});

test('each entry holds the screens of its task', () => {
  const hrefs = Object.fromEntries(groups.map(([label, links]) => [label, links.map(([href]) => href)]));
  assert.deepEqual(hrefs, {
    'Inicio': ['/admin'],
    'Responder a un cliente': ['/admin/consulta'],
    'Ventas': ['/admin/ventas'],
    'Pedidos': ['/admin/checkout', '/admin/pedidos'],
    'Productos': ['/admin/productos', '/admin/productos/familias', '/admin/productos/componentes', '/admin/productos/precios'],
    'Stock': ['/admin/inventario', '/admin/inventario?view=movements'],
    'Compras': ['/admin/compras', '/admin/proveedores'],
    'Tienda online': ['/admin/configuracion/banners', '/admin/configuracion/destacados', '/admin/configuracion'],
    'Informes': ['/admin/analytics', '/admin/analytics/rotacion', '/admin/analytics/comportamiento'],
  });
});

test('links with a query or an anchor never steal the menu mark', () => {
  assert.match(nav, /filter\(href=>!\/\[\?#\]\/\.test\(href\)\)/);
});

test('«Rotación y horarios» is its own tab, and Comportamiento links to its hours', () => {
  assert.match(readFileSync(new URL('../app/admin/analytics/rotacion/page.tsx', import.meta.url), 'utf8'), /export default async function SalesRotationPage/);
  assert.match(readFileSync(new URL('../components/admin/customer-behavior.tsx', import.meta.url), 'utf8'), /href="\/admin\/analytics\/rotacion#horarios"/);
  assert.match(readFileSync(new URL('../app/admin/analytics/rotacion/page.tsx', import.meta.url), 'utf8'), /<section id="horarios"/);
  assert.doesNotMatch(nav, /ultimos-dias/);
});
