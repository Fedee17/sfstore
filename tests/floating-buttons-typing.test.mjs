import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Audit M11 (owner request 01/12): on phones and tablets the floating WhatsApp and cart buttons covered form fields.
// While a text field, text area or select has focus they step aside; they come back as soon as the field is left.
const css=readFileSync(resolve(import.meta.dirname,'..','components/whatsapp-floating-button.module.css'),'utf8');

test('floating buttons hide while a field is being filled, below the desktop breakpoint',()=>{
 const rule=css.match(/@media \(width < 1024px\) \{\s*:global\(body:has\(:is\(input:not\(\[type="checkbox"\], \[type="radio"\], \[type="button"\], \[type="submit"\]\), textarea, select\):focus\)\) :is\(\.floating, \.cart\) \{([^}]*)\}/);
 assert.ok(rule,'typing rule');
 assert.match(rule[1],/opacity: 0;/);
 assert.match(rule[1],/visibility: hidden;/);
});

test('the fade is skipped with reduced motion',()=>{
 assert.match(css,/\.floating, \.cart \{[^}]*transition: opacity 150ms ease, visibility 150ms;/);
 assert.match(css,/@media \(prefers-reduced-motion: reduce\) \{ \.floating, \.cart \{ transition: none; \} \}/);
});
