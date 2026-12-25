// «Mirá antes de elegir»: the reels of the store's own Instagram (owner request 25/12/2026). Synthetic data only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import * as whatsAppWorkflow from '../lib/orders/workflow.ts';
import * as availability from '../lib/products/public-families.ts';
import * as prices from '../lib/web-transfer-pricing.ts';
import * as recommendations from '../lib/catalog/perfume-recommendation.ts';
import * as attributes from '../lib/catalog/attribute-config.ts';

const require = createRequire(import.meta.url);
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
function load(file, modules = {}) {
  const out = {};
  const js = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  new Function('require', 'exports', js)(id => modules[id] ?? (id.endsWith('.module.css') ? { default: new Proxy({}, { get: (_, key) => key }) } : require(id)), out);
  return out;
}
const api = load('lib/instagram/api.ts');
const selection = load('lib/catalog/home-selection.ts', { '../products/public-families': availability, '../web-transfer-pricing': prices, './perfume-recommendation': recommendations, './attribute-config': attributes });
const home = load('lib/instagram/home-reels.ts', { './api': api, '../catalog/home-selection': selection, '../checkout/contract': load('lib/checkout/contract.ts', { '../orders/workflow.ts': whatsAppWorkflow }) });

const token = 'IG' + 'x'.repeat(80);
const media = (id, extra = {}) => ({ id: String(id), media_type: 'VIDEO', media_product_type: 'REELS', caption: `Reel ${id}`, permalink: `https://www.instagram.com/reel/r${id}/`,
  media_url: `https://scontent.cdninstagram.com/v/${id}.mp4?oe=1`, thumbnail_url: `https://scontent.cdninstagram.com/v/${id}.jpg`, timestamp: `2026-12-${String(id).padStart(2, '0')}T12:00:00+0000`, ...extra });
/** Answers each call with the next body and keeps the addresses asked for. */
function fakeFetch(...answers) {
  const urls = [];
  const fetcher = async url => { urls.push(new URL(url)); const next = answers.shift(); if (next instanceof Error) throw next; const [body, status = 200] = Array.isArray(next) ? next : [next]; return { status, json: async () => body }; };
  return Object.assign(fetcher, { urls });
}
const reason = expected => error => error.reason === expected && !error.message.includes(token);

test('only complete reels are read; photos, carousels and foreign addresses are not', () => {
  assert.deepEqual(api.parseReel(media(5)), { id: '5', title: 'Reel 5', permalink: 'https://www.instagram.com/reel/r5/', publishedAt: '2026-12-05T12:00:00.000Z',
    video: 'https://scontent.cdninstagram.com/v/5.mp4?oe=1', cover: 'https://scontent.cdninstagram.com/v/5.jpg' });
  for (const wrong of [{ media_type: 'IMAGE' }, { media_type: 'CAROUSEL_ALBUM' }, { media_product_type: 'FEED' }, { id: 'x' }, { timestamp: 'ayer' }, { permalink: 'https://malo.example/reel/1' }, { permalink: 'javascript:alert(1)' }]) assert.equal(api.parseReel(media(5, wrong)), null, JSON.stringify(wrong));
  assert.equal(api.parseReel(null), null);
  // Licensed music: Instagram leaves the file out and the reel stays, to be watched there.
  assert.equal(api.parseReel(media(5, { media_url: undefined })).video, null);
  assert.equal(api.parseReel(media(5, { media_url: 'https://cdninstagram.com.malo.example/a.mp4' })).video, null);
  // Without the product type, the address says whether it is a reel.
  assert.ok(api.parseReel(media(5, { media_product_type: undefined })));
  assert.equal(api.parseReel(media(5, { media_product_type: undefined, permalink: 'https://www.instagram.com/p/abc/' })), null);
});

test('the title is the first line that says something, without hashtags', () => {
  assert.equal(api.reelTitle('🔥🔥\n#perfumes\nHawas vs Hawas Tropical #arabes\nMás abajo'), 'Hawas vs Hawas Tropical');
  assert.equal(api.reelTitle(''), 'Reel de Instagram');
  assert.equal(api.reelTitle(undefined), 'Reel de Instagram');
  const long = api.reelTitle('palabra '.repeat(30));
  assert.ok(long.length <= 81 && long.endsWith('palabra…'));
});

test('the reels come newest first, page by page, and a failed page fails the whole read', async () => {
  const pages = () => [{ data: [media(3), media(9)], paging: { cursors: { after: 'c1' }, next: 'https://malo.example/robar' } }, { data: [media(7)], paging: { cursors: { after: 'c2' } } }];
  const fetcher = fakeFetch(...pages());
  assert.deepEqual((await api.readInstagramReels('17', token, fetcher)).map(reel => reel.id), ['9', '7', '3']);
  assert.ok(fetcher.urls.every(url => url.origin === 'https://graph.instagram.com'), 'the address of the next page is never followed');
  assert.equal(fetcher.urls[1].searchParams.get('after'), 'c1');
  await assert.rejects(api.readInstagramReels('17', token, fakeFetch(pages()[0], [{ error: { code: 1, message: token } }, 500])), reason('UNAVAILABLE'));
  await assert.rejects(api.readInstagramReels('17', token, fakeFetch(new Error('timeout ' + token))), reason('UNAVAILABLE'));
  await assert.rejects(api.readInstagramReels('17', token, fakeFetch([{ error: { code: 190 } }, 400])), reason('TOKEN_REJECTED'));
});

test('an account that refuses the caption is read again without it', async () => {
  const fetcher = fakeFetch([{ error: { code: 100 } }, 400], { data: [media(4, { caption: undefined, media_product_type: undefined })] });
  assert.equal((await api.readInstagramReels('17', token, fetcher))[0].title, 'Reel de Instagram');
  assert.doesNotMatch(fetcher.urls[1].searchParams.get('fields'), /caption|product_type/);
});

test('the token is renewed after a day, then weekly, and a bad answer changes nothing', async () => {
  const now = new Date('2026-12-25T12:00:00Z'), ago = days => new Date(now.getTime() - days * 86_400_000).toISOString();
  assert.equal(api.tokenRefreshDue({ connected_at: ago(0.5), refreshed_at: null }, now), false);
  assert.equal(api.tokenRefreshDue({ connected_at: ago(2), refreshed_at: null }, now), true);
  assert.equal(api.tokenRefreshDue({ connected_at: ago(30), refreshed_at: ago(6) }, now), false);
  assert.equal(api.tokenRefreshDue({ connected_at: ago(30), refreshed_at: ago(7) }, now), true);
  const next = 'IG' + 'y'.repeat(80);
  assert.deepEqual(await api.refreshInstagramToken(token, fakeFetch({ access_token: next, expires_in: 86400 }), now), { token: next, expiresAt: '2026-12-26T12:00:00.000Z' });
  for (const bad of [{}, { access_token: next }, { access_token: 'corto', expires_in: 86400 }, { access_token: next, expires_in: -1 }]) await assert.rejects(api.refreshInstagramToken(token, fakeFetch(bad), now), reason('UNAVAILABLE'));
  assert.equal(api.isInstagramToken('hola que tal'), false);
});

const product = (id, extra = {}) => ({ id, name: id, slug: id, category: 'perfumes', stock: 1, price: 100, transferPrice: 75, featured: false, shortDescription: '', imagePlaceholder: '', primaryImageUrl: '/x.webp', ...extra });
const reel = (id, extra = {}) => ({ ...api.parseReel(media(id)), ...extra });

test('the home shows the newest eight that are not hidden, each with its products', () => {
  const reels = Array.from({ length: 12 }, (_, index) => reel(20 - index));
  const catalog = [product('a'), product('agotado', { stock: 0 }), product('familia', { kind: 'family', stock: 0, variants: [product('v1'), product('v2')] })];
  const choice = (media_id, product_ids, hidden = false) => ({ media_id, product_ids, hidden });
  const plan = home.planHomeReels(reels, [choice('20', [], true), choice('19', ['a', 'agotado', 'borrado']), choice('18', ['v1', 'v2'])], catalog);
  assert.deepEqual(plan.map(entry => entry.id), ['19', '18', '17', '16', '15', '14', '13', '12']);
  assert.deepEqual(plan[0].products.map(entry => [entry.product.id, entry.available]), [['a', true], ['agotado', false]]);
  assert.deepEqual(plan[1].products.map(entry => entry.product.id), ['familia'], 'two options of a family are one entry');
  assert.deepEqual(plan[2].products, []);
});

test('only valid choices are saved', () => {
  const A = '0f8fad5b-d9cb-469f-a165-70867728950e';
  assert.deepEqual(home.parseReelChoice('12', [A], false), { media_id: '12', product_ids: [A], hidden: false });
  for (const wrong of [['x', [A], false], ['12', [A, A], false], ['12', ['a'], false], ['12', 'a', false], ['12', [], 'no'], ['12', Array.from({ length: 7 }, (_, i) => A.slice(0, -1) + i), false]]) assert.equal(home.parseReelChoice(...wrong), null);
});

test('the section asks for no video until it is played, and offers Instagram when there is no file', () => {
  const { HomeReels } = load('app/home-reels.tsx', { 'next/link': { default: ({ children, ...props }) => React.createElement('a', props, children) },
    '@/components/add-to-cart-button': { AddToCartButton: ({ product }) => React.createElement('button', null, 'Agregar ' + product.id) }, '@/lib/brand': load('lib/brand.ts'), '@/components/use-carousel-rotation': { reducedMotionQuery: '' },
    '@/lib/catalog/home-card-presentation': load('lib/catalog/home-card-presentation.ts', { '../pricing': require('../lib/pricing.ts') }), '@/lib/web-transfer-pricing': prices });
  const render = reels => renderToStaticMarkup(React.createElement(HomeReels, { reels }));
  const products = [{ product: product('a'), available: true }, { product: product('b', { stock: 0 }), available: false }, { product: product('c', { kind: 'family' }), available: true }];
  const html = render([reel(9, { products }), reel(8, { products: [] })]);
  assert.match(html, /Mirá antes de elegir/);
  assert.doesNotMatch(html, /<video|\.mp4/);
  assert.match(html, /Ver con sonido<\/span><span class="sr-only">: Reel 9/);
  assert.equal(html.match(/>Agregar a</g).length, 1);
  assert.match(html, /Agotado/); assert.match(html, /Elegir opción/);
  const outside = render([reel(9, { video: null, products: [] })]);
  assert.doesNotMatch(outside, /Ver con sonido/);
  assert.match(outside, /href="https:\/\/www\.instagram\.com\/reel\/r9\/" target="_blank" rel="noopener noreferrer"/);
});

test('the token stays on the server and every door is guarded', () => {
  const sql = read('supabase/migrations/202612250002_instagram_reels.sql').replace(/^--.*$/gm, '');
  for (const table of ['instagram_connection', 'instagram_reels']) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${table} from public, anon, authenticated`));
    assert.match(read('reports/instagram-reels-rollback.sql'), new RegExp(`drop table if exists public\\.${table}`));
  }
  const service = read('services/instagram.ts');
  assert.match(service, /^import "server-only";/);
  assert.doesNotMatch(service.match(/export type InstagramAdminView[\s\S]*?;\n\n/)[0], /token/);
  const actions = read('app/admin/configuracion/reels/actions.ts');
  assert.equal(actions.match(/export async function/g).length, actions.match(/await requireAdminActionSession\(\);/g).length);
  assert.match(read('app/api/cron/instagram/route.ts'), /if \(!isCronRequest\(request\)\) return [^\n]*401/);
  assert.deepEqual(JSON.parse(read('vercel.json')).schedules.instagram, { schedule: '20 */6 * * *', path: '/api/cron/instagram', requestMethod: 'GET', jitter: 15 });
  assert.doesNotMatch(read('lib/instagram/api.ts') + service, /console\.\w+\([^)]*(token|error)/);
});

const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;
test('on the whole schema only the server reads or writes the connection and the choices', { skip: !runtimePath }, async () => {
  const { fullSchemaDatabase } = await import('./fixtures/full-schema-pglite.mjs');
  const db = await fullSchemaDatabase(runtimePath);
  try {
    for (const role of ['anon', 'authenticated']) for (const table of ['instagram_connection', 'instagram_reels']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(db.query(`select * from ${table}`), /permission denied/);
      await db.exec('reset role');
    }
    await db.exec('set role service_role');
    const connect = value => db.query(`insert into instagram_connection(account_id, username, access_token, expires_at) values('17', 'tienda', $1, now()) on conflict (singleton) do update set access_token = excluded.access_token`, [value]);
    await connect(token); await connect('IG' + 'z'.repeat(80));
    assert.equal((await db.query('select count(*)::int n from instagram_connection')).rows[0].n, 1);
    await db.query(`insert into instagram_reels(media_id, product_ids) values('12', array[gen_random_uuid()])`);
    await assert.rejects(db.query(`insert into instagram_reels(media_id, product_ids) select '13', array_agg(gen_random_uuid()) from generate_series(1, 7)`), /check constraint/);
  } finally { await db.close(); }
});
