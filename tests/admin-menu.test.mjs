// Admin menu grouped by task (owner decision 28/11/2026): every screen is reachable in at most two clicks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const nav = readFileSync(new URL('../components/admin/admin-nav.tsx', import.meta.url), 'utf8');
const groups = [...nav.matchAll(/\{label:"([^"]+)",links:\[(.*?)\]\}/g)].map(([, label, links]) => [label, [...links.matchAll(/\["([^"]+)","([^"]+)"\]/g)].map(([, href, text]) => [href, text])]);

test('the menu is grouped by task in a fixed order', () => {
  assert.deepEqual(groups.map(([label]) => label), ['Vender', 'Catálogo', 'Stock y compras', 'Tienda', 'Informes']);
});

test('each group holds the screens of its task', () => {
  const hrefs = Object.fromEntries(groups.map(([label, links]) => [label, links.map(([href]) => href)]));
  assert.deepEqual(hrefs['Vender'], ['/admin/ventas', '/admin/checkout', '/admin/pedidos']);
  assert.deepEqual(hrefs['Catálogo'], ['/admin/productos', '/admin/productos/familias', '/admin/productos/componentes', '/admin/productos/precios', '/admin/productos/dolar', '/admin/productos/masivo']);
  assert.deepEqual(hrefs['Stock y compras'], ['/admin/consulta', '/admin/inventario', '/admin/inventario?view=movements', '/admin/compras', '/admin/proveedores']);
  assert.deepEqual(hrefs['Tienda'], ['/admin/configuracion/banners', '/admin/configuracion/destacados', '/admin/configuracion']);
  assert.deepEqual(hrefs['Informes'], ['/admin/analytics', '/admin/analytics#ultimos-dias', '/admin/analytics/comportamiento']);
});

test('links with a query or an anchor never steal the current page mark', () => {
  assert.match(nav, /href\.includes\("\?"\)\|\|href\.includes\("#"\)/);
  assert.doesNotMatch(nav, />Datos de la tienda<\/Link>/, 'store data moved into the Tienda group');
  assert.match(readFileSync(new URL('../app/admin/analytics/page.tsx', import.meta.url), 'utf8'), /id="ultimos-dias"/);
});
