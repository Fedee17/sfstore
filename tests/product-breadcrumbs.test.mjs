// Owner request 31/12: a better looking trail on the product page, with the category inside its section.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const root = new URL('../', import.meta.url);
function load(file) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(file, root), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  new Function('require', 'exports', code)(name => {
    if (name === 'next/link') return { __esModule: true, default: ({ children, prefetch, ...props }) => React.createElement('a', props, children) };
    if (!name.startsWith('@/') && !name.startsWith('.')) return require(name);
    const path = name.startsWith('@/') ? name.slice(2) : 'lib/catalog/' + name.replace('./', '');
    return load(['', '.ts', '.tsx'].map(ext => path + ext).find(candidate => /\.tsx?$/.test(candidate) && existsSync(new URL(candidate, root))));
  }, exports);
  return exports;
}
const { productTrail } = load('lib/catalog/product-trail.ts');
const { Breadcrumbs } = load('components/breadcrumbs.tsx');

test('the trail names the section and the category of the product', () => {
  const attributes = [{ name: 'commercial_category', value: 'arabe' }];
  assert.deepEqual(productTrail({ category: 'perfumes', attributes }), [{ label: 'Perfumes', href: '/perfumes' }, { label: 'Árabe', href: '/perfumes?categoria=arabe' }]);
  assert.deepEqual(productTrail({ category: 'perfumes', attributes: [] }), [{ label: 'Perfumes', href: '/perfumes' }]);
  assert.deepEqual(productTrail({ category: 'mates', categorySlug: 'termos' }), [{ label: 'Mates', href: '/mates' }, { label: 'Termos', href: '/mates?categoria=termos' }]);
  assert.deepEqual(productTrail({ category: 'mates', categorySlug: 'mates' }), [{ label: 'Mates', href: '/mates' }], 'never «Mates › Mates»');
  assert.deepEqual(productTrail({ category: 'accesorios' }), [{ label: 'Accesorios', href: '/accesorios' }]);
});

test('breadcrumbs are an ordered list of links ending in the current page', () => {
  const html = renderToStaticMarkup(React.createElement(Breadcrumbs, { label: 'Ruta del producto', steps: [{ label: 'Perfumes', href: '/perfumes' }], current: 'Lattafa Khamrah' }));
  assert.match(html, /<nav aria-label="Ruta del producto"[^>]*><ol/);
  assert.match(html, /<a href="\/" aria-label="Inicio"/);
  assert.match(html, /<a href="\/perfumes"[^>]*>Perfumes<\/a>/);
  assert.match(html, /<span aria-current="page"[^>]*>Lattafa Khamrah<\/span>/);
});
