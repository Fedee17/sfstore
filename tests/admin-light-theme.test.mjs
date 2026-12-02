// Owner request 02/12/2026: the admin was unreadable with the device in dark mode (light text inherited on white
// cards). The admin is designed in light colors only, so its pages keep the light palette and native controls.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('every admin page is wrapped in the light admin theme', () => {
  const layout = read('app/admin/layout.tsx');
  assert.match(layout, /<div data-admin-theme="light" className="contents">\{children\}<\/div>/);
});

test('the light admin theme overrides the dark palette and the native controls', () => {
  const css = read('app/globals.css');
  const rule = css.match(/:root:has\(\[data-admin-theme="light"\]\) \{([^}]*)\}/);
  assert.ok(rule, 'admin light rule present');
  assert.match(rule[1], /--background: #ffffff;/);
  assert.match(rule[1], /--foreground: #171717;/);
  assert.match(rule[1], /color-scheme: light;/);
  assert.ok(css.indexOf(rule[0]) > css.indexOf('@media (prefers-color-scheme: dark)'), 'declared after the dark palette');
});
