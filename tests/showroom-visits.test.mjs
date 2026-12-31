// Showroom visits (owner request 30/12/2026): times on offer, booking and closing. Synthetic data only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { brand } from '../lib/brand.ts';
import { buildHomeInbox } from '../lib/admin/home-inbox.ts';
import { visitReminderUrl } from '../lib/admin/visit-reminder.ts';
import { freeShowroomDays, parseVisitRequest, showroomCalendar, visitLabel, visitPhone } from '../lib/showroom.ts';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const wednesday = new Date('2026-12-30T12:00:00-03:00');
const times = (days, date) => days.find(day => day.date === date)?.slots.map(slot => slot.time);

test('half-hour times: weekdays 17:30 to 20:30, Saturday morning and afternoon, never on Sunday', () => {
  const days = showroomCalendar(wednesday);
  assert.deepEqual(times(days, '2026-12-30'), ['17:30', '18:00', '18:30', '19:00', '19:30', '20:00']);
  assert.deepEqual(times(days, '2027-01-02'), ['10:30', '11:00', '11:30', '12:00', '12:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30']);
  assert.equal(times(days, '2027-01-03'), undefined);
  assert.equal(days.at(-1).date, '2027-01-12');
  assert.equal(days[0].slots[0].startsAt, '2026-12-30T20:30:00.000Z');
  assert.equal(visitLabel('2027-01-02T13:30:00.000Z'), 'sábado 2 de enero a las 10:30');
});

test('the web leaves two hours of notice and hides what is taken, even late at night', () => {
  const at = time => new Date(`2026-12-30T${time}:00-03:00`);
  assert.deepEqual(times(freeShowroomDays(at('16:10'), []), '2026-12-30'), ['18:30', '19:00', '19:30', '20:00']);
  assert.equal(times(freeShowroomDays(at('23:30'), []), '2026-12-30'), undefined);
  assert.equal(freeShowroomDays(at('23:30'), [])[0].date, '2026-12-31');
  assert.ok(!times(freeShowroomDays(at('12:00'), [Date.parse('2026-12-30T18:00:00-03:00')]), '2026-12-30').includes('18:00'));
});

test('a booking needs a name, a WhatsApp that can be written to and a time on offer', () => {
  const good = { startsAt: '2027-01-02T13:30:00.000Z', name: '  Ana   Prueba ', phone: '3564 000000' };
  assert.deepEqual(parseVisitRequest(good, wednesday), { startsAt: good.startsAt, name: 'Ana Prueba', phone: '+5493564000000' });
  for (const wrong of [{ name: 'A' }, { name: 'x'.repeat(81) }, { phone: '356' }, { startsAt: '2027-01-03T13:30:00.000Z' }, { startsAt: '2027-01-02T13:45:00.000Z' }, { startsAt: '2026-12-29T20:30:00.000Z' }, { closed: true }])
    assert.equal(parseVisitRequest({ ...good, ...wrong }, wednesday), null, JSON.stringify(wrong));
  for (const wrong of [null, [], 'x']) assert.equal(parseVisitRequest(wrong, wednesday), null);
  assert.equal(visitPhone(visitPhone('0056912345678')), '+56912345678');
});

test('the panel home says when to open the store, and never hides a failed read', () => {
  const base = { today: '2026-12-30', now: wednesday.toISOString(), orders: [], coverage: new Map(), products: [], reservations: [], checkout: { deliver: 0, quotes: 0 } };
  const visit = (starts_at, name) => ({ starts_at, name, phone: '+5493564000000', closed: false });
  const closed = { starts_at: '2026-12-30T22:00:00+00:00', name: null, phone: null, closed: true };
  assert.equal(buildHomeInbox({ ...base, visits: [closed] }).items.length, 0);
  const today = buildHomeInbox({ ...base, visits: [visit('2026-12-30T20:30:00+00:00', 'Ana'), closed, visit('2027-01-02T13:30:00+00:00', 'Beto')] }).items[0];
  assert.deepEqual([today.title, today.detail, today.tone], ['Abrir el local hoy: 1 turno', 'Ana, 17:30', 'warning']);
  assert.equal(buildHomeInbox({ ...base, visits: [visit('2027-01-02T13:30:00+00:00', 'Beto')] }).items[0].detail, 'Beto, sábado 2 de enero a las 10:30');
  assert.deepEqual(buildHomeInbox({ ...base, visits: null }).unavailable, ['turnos']);
});

test('the day before, the panel home asks to remind each visit once', () => {
  const inbox = (visits, now = wednesday) => buildHomeInbox({ today: '2026-12-30', now: now.toISOString(), orders: [], coverage: new Map(), products: [], reservations: [], checkout: { deliver: 0, quotes: 0 }, visits }).items.find(item => item.key === 'visit-reminders');
  const visit = (starts_at, name, reminded_at = null) => ({ starts_at, name, phone: '+5493564000000', closed: false, reminded_at });
  const item = inbox([visit('2026-12-30T22:00:00+00:00', 'Hoy'), visit('2026-12-31T20:30:00+00:00', 'Ana'), visit('2026-12-31T21:00:00+00:00', 'Beto', '2026-12-30T15:00:00+00:00'),
    { starts_at: '2026-12-31T22:00:00+00:00', name: null, phone: null, closed: true, reminded_at: null }, visit('2027-01-01T20:30:00+00:00', 'Pasado')]);
  assert.deepEqual([item.title, item.reminders.map(row => row.name)], ['Recordar 1 turno de mañana', ['Ana']]);
  assert.equal(inbox([visit('2026-12-31T21:00:00+00:00', 'Beto', '2026-12-30T15:00:00+00:00')]), undefined);
  assert.equal(decodeURIComponent(visitReminderUrl(visit('2026-12-31T20:30:00+00:00', 'Ana Prueba'))), 'https://wa.me/5493564000000?text=Hola Ana, te escribimos de SFSTORE. Te esperamos el jueves 31 de diciembre a las 17:30 en el showroom. Si no podés venir, avisanos por acá.');
});

test('the section sits between the banner and the benefits, and the store says it opens by appointment', () => {
  const home = read('app/page.tsx');
  assert.ok(home.indexOf('<HomeHeroSlider') < home.indexOf('<HomeVisits') && home.indexOf('<HomeVisits') < home.indexOf('{benefits.map'));
  assert.match(brand.hours, /con turno; sábados de 10:30 a 13 y de 17 a 21/);
  const actions = read('app/admin/turnos/actions.ts');
  assert.equal(actions.match(/export async function/g).length, actions.match(/await requireAdminActionSession\(\);/g).length);
  assert.match(read('services/showroom.ts'), /^import "server-only";/);
  assert.match(read('app/api/turnos/route.ts'), /assertCheckoutOrigin\(request\)/);
});

const runtimePath = process.env.SFSTORE_TEST_PGLITE_MODULE;
test('on the whole schema a time goes to one person and only the server sees who', { skip: !runtimePath }, async () => {
  const { fullSchemaDatabase } = await import('./fixtures/full-schema-pglite.mjs');
  const db = await fullSchemaDatabase(runtimePath);
  try {
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(db.query('select * from showroom_visits'), /permission denied/);
      await assert.rejects(db.query("select book_showroom_visit(now() + interval '1 day', 'Ana', '+5493564000000')"), /permission denied/);
      await db.exec('reset role');
    }
    await db.exec('set role service_role');
    const start = Date.now() + 86400000, slot = n => new Date(start + n * 1800000).toISOString(), phone = n => '+5493564' + String(n).padStart(6, '0');
    const book = async (n, who) => (await db.query('select book_showroom_visit($1, $2, $3) r', [slot(n), 'Persona ' + who, phone(who)])).rows[0].r;
    assert.equal(await book(0, 1), 'booked');
    assert.equal(await book(0, 1), 'booked', 'a retry does not book twice');
    assert.equal(await book(0, 2), 'taken');
    assert.equal(await book(1, 1), 'booked');
    assert.equal(await book(2, 1), 'limit');
    assert.equal(await book(-100, 3), 'taken', 'past');
    await db.query('insert into showroom_visits(starts_at, closed) values($1, true), ($2, true) on conflict (starts_at) do nothing', [slot(0), slot(3)]);
    assert.equal((await db.query('select name from showroom_visits where starts_at = $1', [slot(0)])).rows[0].name, 'Persona 1', 'closing never drops a visit');
    assert.equal(await book(3, 2), 'taken', 'closed');
    await db.query('update showroom_visits set reminded_at = now() where starts_at = $1 and not closed', [slot(0)]);
    await db.query('delete from showroom_visits where starts_at = $1 and not closed', [slot(0)]);
    assert.equal(await book(0, 2), 'booked', 'a cancelled time is offered again');
    assert.equal((await db.query('select reminded_at from showroom_visits where starts_at = $1', [slot(0)])).rows[0].reminded_at, null, 'the next person starts without a reminder');
    for (let n = 10; n < 18; n += 1) assert.equal(await book(n, n), 'booked');
    assert.equal(await book(20, 20), 'busy');
    await assert.rejects(db.query('insert into showroom_visits(starts_at, name, phone) values($1, $2, $3)', [slot(30), 'Ana', '356']), /showroom_visits_kind_check/);
    await db.exec('reset role');
  } finally { await db.close(); }
});
