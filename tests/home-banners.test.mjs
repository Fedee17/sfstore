// Editable home banners: validated input, date windows in Argentina time, a safe fallback and a guarded table.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { bannerStatus, bannerStoragePath, DEFAULT_HOME_SLIDES, isInternalHref, parseBannerInput, toHeroSlide, toLocalInput, visibleBanners } from '../lib/catalog/home-banners.ts';

const root = resolve(import.meta.dirname, '..');
const read = path => readFileSync(resolve(root, path), 'utf8');
const migration = 'supabase/migrations/202611290009_home_banners.sql';
const STORAGE = 'https://x.supabase.co/storage/v1/object/public/product-images/banners/';
const valid = { title: 'Día del Padre', subtitle: 'Regalos para él.', ctaLabel: 'Ver regalos', ctaHref: '/perfumes?genero=masculino', imageAlt: 'Perfumes para hombre', position: 'right', active: 'on', startsAt: '2026-12-01T00:00', endsAt: '2026-12-20T23:59' };
const row = (over = {}) => ({ id: 'a', title: 'T', subtitle: '', cta_label: 'Ver', cta_href: '/', image_desktop_url: '/home/x.webp', image_mobile_url: null, image_alt: 'Alt', desktop_position: 'center', sort_order: 0, active: true, starts_at: null, ends_at: null, ...over });

test('only internal links of the store are accepted', () => {
  for (const href of ['/', '/perfumes', '/perfumes?categoria=arabe&genero=femenino', '/producto/yara']) assert.equal(isInternalHref(href), true, href);
  for (const href of ['', 'perfumes', '//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/ espacio', '/' + 'x'.repeat(200)]) assert.equal(isInternalHref(href), false, href);
});

test('a valid form becomes a banner; dates are read in Argentina time', () => {
  const r = parseBannerInput(valid);
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { title: 'Día del Padre', subtitle: 'Regalos para él.', cta_label: 'Ver regalos', cta_href: '/perfumes?genero=masculino', image_alt: 'Perfumes para hombre', desktop_position: 'right', active: true, starts_at: '2026-12-01T03:00:00.000Z', ends_at: '2026-12-21T02:59:00.000Z' });
  assert.equal(toLocalInput(r.value.starts_at), '2026-12-01T00:00');
  const open = parseBannerInput({ ...valid, startsAt: '', endsAt: '', active: undefined });
  assert.equal(open.ok, true); assert.equal(open.value.starts_at, null); assert.equal(open.value.ends_at, null); assert.equal(open.value.active, false);
});

test('every invalid field is reported, never saved', () => {
  const r = parseBannerInput({ ...valid, title: ' ', ctaHref: 'https://evil.com', ctaLabel: 'x'.repeat(41), imageAlt: '', position: 'arriba', startsAt: '2026-12-20T00:00', endsAt: '2026-12-01T00:00' });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ['ctaHref', 'ctaLabel', 'endsAt', 'imageAlt', 'position', 'title']);
  assert.equal(parseBannerInput({ ...valid, startsAt: '2026-13-01T00:00' }).ok, false);
});

test('status and visibility follow the switch and the date window', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  assert.equal(bannerStatus(row(), now), 'active');
  assert.equal(bannerStatus(row({ active: false }), now), 'paused');
  assert.equal(bannerStatus(row({ starts_at: '2026-12-11T03:00:00Z' }), now), 'scheduled');
  assert.equal(bannerStatus(row({ ends_at: '2026-12-10T11:59:59Z' }), now), 'ended');
  const rows = [row({ id: 'c', sort_order: 2 }), row({ id: 'p', active: false }), row({ id: 'a', sort_order: 1 }), row({ id: 's', starts_at: '2027-01-01T00:00:00Z' }), row({ id: 'b', sort_order: 1 })];
  assert.deepEqual(visibleBanners(rows, now).map(r => r.id), ['a', 'b', 'c']);
});

test('a banner becomes a slide; an uploaded image keeps its own desktop and mobile files', () => {
  const slide = toHeroSlide(row({ image_desktop_url: STORAGE + 'a/d.webp', image_mobile_url: STORAGE + 'a/m.webp', desktop_position: 'right', subtitle: 'S' }));
  assert.deepEqual(slide, { composition: 'continuous', desktopImagePosition: '85% center', imageSrc: STORAGE + 'a/d.webp', mobileImageSrc: STORAGE + 'a/m.webp', imageAlt: 'Alt', title: 'T', subtitle: 'S', primaryCtaLabel: 'Ver', primaryCtaHref: '/' });
  assert.equal(toHeroSlide(row()).mobileImageSrc, '/home/x.webp', 'without a mobile image the desktop one is used');
  assert.equal(toHeroSlide(row()).desktopImagePosition, 'center');
  assert.equal('desktopImagePosition' in toHeroSlide(row({ desktop_position: 'far-right' })), false, 'the carousel default sends nothing');
  assert.equal(DEFAULT_HOME_SLIDES.length, 2);
  assert.ok(DEFAULT_HOME_SLIDES.every(s => s.imageSrc?.startsWith('/home/') && s.primaryCtaHref.startsWith('/perfumes')));
});

test('the store reads banners through a cached, tagged read and falls back to the current banners on failure', () => {
  const service = read('services/home-banners.ts');
  assert.match(service, /unstable_cache\(/);
  assert.match(service, /HOME_BANNERS_CACHE_TAG/);
  assert.match(service, /DEFAULT_HOME_SLIDES/);
  const page = read('app/page.tsx');
  assert.match(page, /getHomeSlides\(\)/);
  assert.doesNotMatch(page, /femenino-desktop-1600/, 'the slides no longer live in the page');
});

test('the table is closed to the public, validated and seeded with the current banners', () => {
  const sql = read(migration).replace(/^--.*$/gm, '');
  assert.match(sql, /create table public\.home_banners/);
  assert.match(sql, /alter table public\.home_banners enable row level security/);
  assert.match(sql, /revoke all on public\.home_banners from public, anon, authenticated/);
  assert.match(sql, /cta_href ~ '\^\/\(\[\^\/\\\\\]\|\$\)'/);
  assert.match(sql, /desktop_position in \('left', 'center', 'right', 'far-right'\)/);
  assert.match(sql, /'Perfumes árabes para mujer', 'far-right', 1\)/);
  assert.match(sql, /'Perfumes árabes para hombre', 'right', 2\)/);
  assert.match(sql, /ends_at is null or starts_at is null or ends_at > starts_at/);
  assert.equal((sql.match(/'\/home\/(femenino|masculino)-desktop-1600\.webp'/g) ?? []).length, 2);
  assert.match(read('reports/home-banners-rollback.sql'), /drop table if exists public\.home_banners/);
  const bytes = readFileSync(resolve(root, migration));
  const entry = JSON.parse(read('staging/migration-manifest.json')).applicationOrder.find(e => e.source === migration);
  assert.ok(entry); assert.equal(bytes.includes(13), false);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sourceSha256);
});

test('only images uploaded for a banner can be deleted from storage, never the original /home photos', () => {
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  assert.equal(bannerStoragePath(STORAGE + id + '/desktop-0123456789abcdef.webp'), 'banners/' + id + '/desktop-0123456789abcdef.webp');
  for (const url of ['/home/femenino-desktop-1600.webp', STORAGE + '../products/x.webp', STORAGE + id + '/otra.webp', 'http://x.supabase.co/storage/v1/object/public/product-images/banners/' + id + '/desktop-0123456789abcdef.webp', 'https://x.supabase.co/storage/v1/object/public/product-images/products/' + id + '/a.webp']) {
    assert.equal(bannerStoragePath(url), null, url);
  }
  const actions = read('app/admin/configuracion/banners/actions.ts');
  for (const guard of ['requireAdminActionSession()', 'isUuid(id)', 'parseBannerInput(fields)', 'revalidateTag(HOME_BANNERS_CACHE_TAG', 'form.get("confirm") !== "on"']) assert.ok(actions.includes(guard), guard);
});
