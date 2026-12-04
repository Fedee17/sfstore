// Builds lib/checkout/postal-codes-ar.json from the GeoNames postal code dump for Argentina (owner decision 04/12/2026).
// Usage: node scripts/build-postal-codes-ar.mjs <path to AR.txt from https://download.geonames.org/export/zip/AR.zip>
// GeoNames data is CC BY 4.0: the site credits it in /ayuda. The dump has no rows for Ciudad Autónoma de Buenos Aires;
// lib/checkout/postal-code.ts covers 1000-1499 with a rule. Each code keeps its provinces ordered by how many
// localities GeoNames lists there, so the first one is where most of that code is.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PROVINCES = ['Buenos Aires', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba', 'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja',
  'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe', 'Santiago del Estero', 'Tierra del Fuego', 'Tucumán'];
const plain = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const byPlainName = new Map(PROVINCES.map(name => [plain(name), name]));

const source = process.argv[2];
if (!source) throw new Error('Pasá la ruta de AR.txt de GeoNames.');
const counts = new Map();
for (const line of readFileSync(source, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const [country, code, , provinceName] = line.split('\t');
  const province = byPlainName.get(plain(provinceName ?? ''));
  if (country !== 'AR' || !/^\d{4}$/.test(code ?? '') || !province) throw new Error(`Fila inesperada: ${line.slice(0, 80)}`);
  const perCode = counts.get(code) ?? new Map();
  perCode.set(province, (perCode.get(province) ?? 0) + 1);
  counts.set(code, perCode);
}
const codes = Object.fromEntries([...counts.keys()].sort().map(code => [code,
  [...counts.get(code)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map(([province]) => province)]));
const output = { source: 'GeoNames, https://www.geonames.org/', license: 'CC BY 4.0', retrieved: '2026-12-04', codes };
writeFileSync(resolve(import.meta.dirname, '../lib/checkout/postal-codes-ar.json'), JSON.stringify(output) + '\n');
console.log(`${Object.keys(codes).length} códigos postales`);
