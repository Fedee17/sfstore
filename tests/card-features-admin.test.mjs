import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseCardFeatures, storedCardFeatures, CARD_FEATURE_LIMIT, CARD_FEATURE_MAX_LENGTH,
} from '../lib/catalog/mate-card-features.ts';

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const MIGRATION = 'supabase/migrations/202612110002_card_features_admin.sql';

test('the admin field trims, drops empty boxes and repeats, and keeps the typed order', () => {
  assert.deepEqual(parseCardFeatures(['  1,2 L ', '', 'Acero   inoxidable', 'acero inoxidable', ' ']), ['1,2 L', 'Acero inoxidable']);
  assert.deepEqual(parseCardFeatures([]), []);
});

test('the admin field refuses more chips than a card shows or a chip longer than a line', () => {
  assert.equal(CARD_FEATURE_LIMIT, 4);
  assert.throws(() => parseCardFeatures(['a', 'b', 'c', 'd', 'e']), /hasta 4/);
  assert.throws(() => parseCardFeatures(['x'.repeat(CARD_FEATURE_MAX_LENGTH + 1)]), /30 caracteres/);
  assert.deepEqual(parseCardFeatures(['x'.repeat(CARD_FEATURE_MAX_LENGTH)]), ['x'.repeat(30)]);
});

test('the editor opens with the stored characteristics in card order', () => {
  assert.deepEqual(storedCardFeatures([
    { name: 'caracteristica', value: 'Pico cebador', sort_order: 202 },
    { name: 'Marca', value: 'STANLEY', sort_order: 10 },
    { name: 'caracteristica', value: '1 L', sort_order: 200 },
    { name: 'caracteristica', value: 'Acero inoxidable', sort_order: 201 },
  ]), ['1 L', 'Acero inoxidable', 'Pico cebador']);
  assert.deepEqual(storedCardFeatures(undefined), []);
});

test('the product form and save declare the field only for Mates-section categories', () => {
  const form = source('components/admin/products/product-form.tsx');
  assert.match(form, /isMateroSubcategory\(selectedCategory\?\.slug \?\? ""\)/);
  assert.match(form, /name=\{CARD_FEATURE_MARKER\}/);
  assert.match(form, /name=\{CARD_FEATURE_INPUT\}/);
  const actions = source('app/admin/productos/actions.ts');
  assert.match(actions, /parseCardFeatures\(formData\.getAll\(CARD_FEATURE_INPUT\)\)/);
  assert.match(actions, /card_features_managed: true/);
});

test('the save migration patches the atomic save once per anchor, writes no data and shares a family', () => {
  const migration = source(MIGRATION);
  const previous = ['202610060001_atomic_product_save', '202611280001_perfume_volume_attribute', '202612100001_simple_product_web_visible']
    .map(name => source(`supabase/migrations/${name}.sql`)).join('\n');
  const anchors = [...migration.matchAll(/patch_once\(definition,\s*\$a\$([\s\S]*?)\$a\$,/g)].map(m => m[1]);
  assert.ok(anchors.length >= 5);
  for (const anchor of anchors) assert.ok(previous.includes(anchor), anchor.slice(0, 60));
  assert.match(migration, /'card_features_managed'/);
  assert.match(migration, /family_id = v_old\.family_id/);
  assert.match(migration, /CARD_FEATURES_BASE_CONTRACT_CHANGED/);
  const outside = migration.replace(/\$migration\$[\s\S]*\$migration\$/, '');
  assert.doesNotMatch(outside, /\b(insert|update|delete)\b/i);
});
