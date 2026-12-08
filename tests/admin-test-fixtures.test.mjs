import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COMMERCIAL_EVIDENCE, isKnownFixture } from '../lib/commercial-reporting/evidence.ts';

// Owner review 05/12/2026: the reviewed test fixtures the reports already exclude must not show up in the admin either.
const source = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('fixture registry: same reviewed ids the reports exclude, nothing else', () => {
  for (const id of COMMERCIAL_EVIDENCE.excludedOrderIds) assert.equal(isKnownFixture('order', id), true);
  for (const id of COMMERCIAL_EVIDENCE.excludedCategoryIds) assert.equal(isKnownFixture('category', id), true);
  assert.equal(isKnownFixture('order', 'c87ad085-0fff-47e5-a877-ba105792e339'), false);
  // An id is only a fixture for its own kind.
  assert.equal(isKnownFixture('category', COMMERCIAL_EVIDENCE.excludedOrderIds[0]), false);
});

test('«Por entregar»: list and counters skip known fixtures from the same id source', () => {
  const service = source('services/checkout-manual-admin.ts');
  assert.match(service, /import \{ isKnownFixture \} from "@\/lib\/commercial-reporting\/evidence";/);
  const ids = service.slice(service.indexOf('async function checkoutDeliveryIds'), service.indexOf('export async function listCheckoutOrdersToDeliver'));
  // Filtered after the fail-closed limit check, so a fixture never hides a partial read.
  assert.ok(ids.indexOf('throw new Error(`Hay más de') < ids.indexOf('isKnownFixture("order"'));
  assert.match(source('app/admin/checkout/page.tsx'), /listCheckoutOrdersToDeliver\(\)/);
});

test('Productos: the category filter hides known fixture categories', () => {
  const page = source('app/admin/productos/page.tsx');
  assert.match(page, /import \{ isKnownFixture \} from "@\/lib\/commercial-reporting\/evidence";/);
  assert.match(page, /\(categoriesResult\.data \?\? \[\]\)\.filter\(\(category\) => !isKnownFixture\("category", category\.id\)\)/);
});
