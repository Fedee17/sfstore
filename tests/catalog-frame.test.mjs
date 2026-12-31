import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const headerCalls = [];
const cssModule = new Proxy({}, { get: (_, key) => `css-${String(key)}` });
const modules = {
  'react/jsx-runtime': jsx,
  'next/link': { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) },
  '@/components/site-header': { SiteHeader: (props) => { headerCalls.push(props); return React.createElement('header', null); } },
  '@/components/storefront-surface.module.css': { __esModule: true, default: cssModule },
  './catalog-chip-row': { CatalogChipRow: ({ label, className, children }) => React.createElement('nav', { 'aria-label': label, className }, children) },
  './catalog.module.css': { __esModule: true, default: cssModule },
};
const code = ts.transpileModule(readFileSync(new URL('../components/catalog/catalog-frame.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText;
const frame = {};
new Function('require', 'exports', code)(name => modules[name] ?? require(name), frame);

test('catalog frame keeps the shared header outside and themes only the catalog canvas', () => {
  headerCalls.length = 0;
  const html = renderToStaticMarkup(React.createElement(frame.CatalogFrame, { searchQuery: 'mate' }, React.createElement('p', null, 'contenido')));
  assert.deepEqual(headerCalls, [{ searchQuery: 'mate' }]);
  assert.match(html, /^<main class="css-page font-sans"><header><\/header><div data-storefront-theme="boutique" class="css-canvas css-botanicalCorner css-canvas font-sans"><p>contenido<\/p><\/div><\/main>$/);
});

test('back link and empty state keep their destinations, copy and heading level', () => {
  const back = renderToStaticMarkup(React.createElement(frame.CatalogBackLink, { href: '/perfumes', label: 'Todos los perfumes' }));
  assert.match(back, /href="\/perfumes"/);
  assert.match(back, /Todos los perfumes/);
  const empty = renderToStaticMarkup(React.createElement(frame.CatalogEmptyState, { title: 'Sin resultados', text: 'Probá otro filtro.', href: '/perfumes', action: 'Limpiar filtros', titleAs: 'h2' }));
  assert.match(empty, /<h2 class="[^"]*">Sin resultados<\/h2>/);
  assert.match(empty, /<a href="\/perfumes"[^>]*>Limpiar filtros<\/a>/);
  assert.match(renderToStaticMarkup(React.createElement(frame.CatalogEmptyState, { title: 'T', text: 'x', href: '/', action: 'a' })), /<h3 /);
});

// Owner decision 01/12: the back link is a plain animated text link named after the section it returns to.
test('back link is a plain text link with its own label and an animated arrow', () => {
  const back = renderToStaticMarkup(React.createElement(frame.CatalogBackLink, { href: '/mates', label: 'Todo matero' }));
  assert.match(back, /^<a href="\/mates" class="css-backLink [^"]*"><span aria-hidden="true" class="css-backArrow">←<\/span><span class="css-backText">Todo matero<\/span><\/a>$/);
  assert.doesNotMatch(back, /Volver a categorías|css-contact/);
  const css = readFileSync(new URL('../components/catalog/catalog.module.css', import.meta.url), 'utf8');
  assert.match(css, /\.backLink:hover \.backArrow/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\.backArrow/);
});

// Owner decision 01/12: Accesorios materos shows its subcategories as always visible buttons above the products.
test('filter chips are links, the selected one marked as the current page', () => {
  const html = renderToStaticMarkup(React.createElement(frame.CatalogFilterChips, { label: 'Subcategorías', items: [
    { label: 'Todos', href: '/mates?categoria=accesorios-materos', active: false },
    { label: 'Latas de yerba', href: '/mates?categoria=accesorios-materos&subcategoria=latas-de-yerba', active: true },
  ] }));
  assert.match(html, /^<nav aria-label="Subcategorías" class="css-chips [^"]*">/);
  assert.match(html, /<a href="\/mates\?categoria=accesorios-materos" style="[^"]*" class="css-chip [^"]*">Todos<\/a>/);
  assert.match(html, /<a href="\/mates\?categoria=accesorios-materos&amp;subcategoria=latas-de-yerba" aria-current="page" style="[^"]*" class="css-chip [^"]*">Latas de yerba<\/a>/);
  assert.equal((html.match(/aria-current/g) ?? []).length, 1);
  // They slide in from the side one after the other, and stay still with reduced motion.
  assert.match(html, /style="--chip-index:0"[^>]*>Todos/);
  assert.match(html, /style="--chip-index:1"[^>]*>Latas de yerba/);
  const css = readFileSync(new URL('../components/catalog/catalog.module.css', import.meta.url), 'utf8');
  assert.match(css, /animation-delay: calc\(var\(--chip-index, 0\) \* 60ms\)/);
  assert.match(css, /@keyframes chipIn \{ from \{ opacity: 0; transform: translateX\(-16px\); \} \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\.chip \{ animation: none/);
});

// Owner report 01/12: after choosing a category the way back must sit in the sidebar, where the categories were.
test('with a sidebar, the way back lives inside it on desktop and the page link stays for phones', () => {
  const back = renderToStaticMarkup(React.createElement(frame.CatalogBackLink, { href: '/perfumes', label: 'Todos los perfumes', mobileOnly: true }));
  assert.match(back, /class="css-backLink [^"]*lg:hidden/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(frame.CatalogBackLink, { href: '/mates', label: 'Todo matero' })), /lg:hidden/);
  const sidebar = readFileSync(new URL('../components/catalog/catalog-sidebar.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(sidebar, /\{!compactFilters \? <button[^>]*>\s*← Volver a categorías/);
  assert.match(sidebar, /<button\s+type="button"\s+onClick=\{\(\) => router\.push\(basePath, \{ scroll: false \}\)\}\s+className=\{`\$\{styles\.backLink\}[^`]*`\}\s*>\s*<span aria-hidden="true" className=\{styles\.backArrow\}>←<\/span><span className=\{styles\.backText\}>Volver a categorías<\/span>/);
});
