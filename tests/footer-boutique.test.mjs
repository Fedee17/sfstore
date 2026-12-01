import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Owner decision 01/12: option B layout (small uppercase headings, Geist, a last row with © and the measurement
// preferences) with today's colors: dark olive background and ivory text, from the shared storefront tokens.
const root=resolve(import.meta.dirname,'..');
const source=file=>readFileSync(resolve(root,file),'utf8');

test('the footer joins the storefront theme: tokens, Geist and today\'s colors',()=>{
 const footer=source('components/site-footer.tsx');
 assert.match(footer,/<footer data-storefront-chrome="" className=\{styles\.footer\}>/);
 assert.doesNotMatch(footer,/#303919|#fffcf6|#eee9d9/);
 const css=source('components/site-footer.module.css');
 assert.match(css,/\.footer \{[^}]*background: var\(--boutique-action-hover\);[^}]*color: var\(--boutique-surface\);[^}]*font-family: var\(--font-geist-sans\)/);
 assert.match(css,/\.heading \{[^}]*text-transform: uppercase;/);
});

test('the last footer row holds © and a slot where the measurement preferences render',()=>{
 const footer=source('components/site-footer.tsx');
 assert.match(footer,/© \{brand\.name\}/);
 assert.match(footer,/id=\{CONSENT_SLOT_ID\}/);
 const consent=source('components/analytics-consent.tsx');
 assert.match(consent,/createPortal\(compact, slot\)/);
 // Without the footer (or before it mounts) the line still renders in place, readable on the page colors.
 assert.match(consent,/slot \? createPortal\(compact, slot\) : compact/);
 const css=source('components/analytics-consent.module.css');
 assert.match(css,/\.footer \{[^}]*color: inherit;/);
 assert.doesNotMatch(css,/\.footer \{[^}]*#454e1d/);
});
