// Two jobs are never approved over the same hours (1.1.2027, lib/herHours): what makes a
// job hers reads her own document in the same transaction, and writes the hours on it.
// Here on a stand-in of the database that does what Firestore does with two at once: the
// one that lost is run again. Against the real rules, on the emulator, in the website's
// test/rules.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as bookingActions from '../.tsbuild/bookingActions.mjs';
import * as workDiary from '../.tsbuild/workDiary.mjs';
import { hoursLib } from './drawn.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.resolve(APP, '../A-M-Clean');
const DAY = '2027-03-10', NEXT = '2027-03-11';
const job = (id, startTime, o = {}) => ({ id, cleanerId: 'p', status: 'pending', origin: 'direct', bookingDate: DAY, startTime, hours: 2, ...o });
const hours = (slots) => (slots ?? []).map((x) => `${x.date} ${x.s}-${x.e}${x.p ? ' p' : ''}`);

/** A database of documents with versions; `meet`: called inside a transaction, between what it read and what it writes. */
async function base(docs = {}, { meet = async () => {}, refuse = '' } = {}) {
  const S = new Map(Object.entries(docs).map(([k, v]) => [k, { v: 1, d: v }]));
  const runs = [];
  const api = {
    doc: (_db, ...p) => ({ path: p.join('/') }), collection: (_db, ...p) => p.join('/'), query: (c, ...w) => ({ c, w }), where: (f, _op, v) => [f, v],
    getDocs: async (q) => api.getDocsFromServer(q),
    getDocsFromServer: async (q) => {
      const { c, w = [] } = typeof q === 'string' ? { c: q } : q;
      if (refuse && c.includes(refuse)) throw Object.assign(new Error('x'), { code: refuse === 'diary' ? 'permission-denied' : 'unavailable' });
      const rows = [...S].filter(([p, x]) => x.d && p.startsWith(`${c}/`) && !p.slice(c.length + 1).includes('/') && w.every(([f, v]) => x.d[f] === v));
      return { docs: rows.map(([p, x]) => ({ id: p.split('/').pop(), data: () => structuredClone(x.d) })) };
    },
  };
  const transaction = async (name, fn) => {
    for (let n = 0; n < 5; n++) {
      const seen = new Map(), writes = [];
      const out = await fn({
        get: async (r) => { const x = S.get(r.path); seen.set(r.path, x?.v ?? 0); return { exists: () => !!x, data: () => x && structuredClone(x.d) }; },
        update: (r, d) => writes.push([r.path, d]),
      });
      await meet(name, n);
      runs.push(`${name}${n}`);
      if ([...seen].some(([p, v]) => (S.get(p)?.v ?? 0) !== v)) continue;
      // As Firestore: a write that changes nothing leaves the document's version as it was.
      for (const [p, d] of writes) { const was = S.get(p), now = { ...was?.d, ...d }; S.set(p, { v: (was?.v ?? 0) + (isDeepStrictEqual(was?.d, now) ? 0 : 1), d: now }); }
      return out;
    }
    throw Object.assign(new Error('x'), { code: 'aborted' });
  };
  const lib = await hoursLib(api);
  /** As every approval does it: the booking read, the hours taken, both written. */
  const approve = (j) => transaction(j.id, async (tx) => {
    const ref = { path: `bookings/${j.id}` };
    const live = (await tx.get(ref)).data();
    const write = await lib.takeHours(tx, 'p', { ...live, id: j.id });
    tx.update(ref, { status: 'confirmed' });
    write();
    return 'approved';
  }).catch((e) => e.why ?? e.code ?? e.message);
  return { S, runs, lib, approve, her: () => S.get('users/p').d, status: (id) => S.get(`bookings/${id}`).d.status };
}
const rows = (...jobs) => Object.fromEntries(jobs.map(({ id, ...d }) => [`bookings/${id}`, d]));

test('two approvals at once: the second is run again, refused as "she has work then", and leaves no hour of its own', async () => {
  const a = job('a', '10:00'), b = job('b', '11:00');
  // Each waits until the other has read all it reads: nothing but the database tells them apart.
  let here = 0, both;
  const gate = new Promise((ok) => { both = ok; });
  const x = await base({ 'users/p': { busySlots: [], pendingSlots: [bookingActions.busySlotOf(a), bookingActions.busySlotOf(b)] }, ...rows(a, b) },
    { meet: async (_w, n) => { if (n === 0) { if (++here === 2) both(); await gate; } } });
  const said = await Promise.all([x.approve(a), x.approve(b)]);
  assert.deepEqual([...said].sort(), ['approved', 'booked']);
  const [won, lost] = said[0] === 'approved' ? [a, b] : [b, a];
  assert.deepEqual([x.status(won.id), x.status(lost.id)], ['confirmed', 'pending']);
  assert.deepEqual(x.her().busySlots, [bookingActions.busySlotOf(won)], 'the one that was approved, and nothing of the other');
  assert.deepEqual(x.her().pendingSlots, [bookingActions.busySlotOf(lost)], 'whose hour still waits, as it did');
  assert.equal(x.runs.length, 2, 'two reached the write, and the one that lost was refused as it ran again');
});

test('two at once, where the first one\'s very hour still stood in her document: one of them alone', async () => {
  // Of a cleaning just called off. Her approval changed nothing there, so the other was not looked at again (1.1.2027).
  const a = job('a', '10:00'), b = job('b', '11:00');
  const x = await base({ 'users/p': { busySlots: [bookingActions.busySlotOf(a)] }, ...rows(a, b) },
    { meet: async (who, n) => { if (who === 'b' && n === 0) assert.equal(await x.approve(a), 'approved'); } });
  assert.equal(await x.approve(b), 'booked');
  assert.deepEqual([x.status('a'), x.status('b')], ['confirmed', 'pending']);
});

test('two at once at hours that do not meet: both are approved, and both hours are hers', async () => {
  const a = job('a', '08:00'), b = job('b', '12:00');
  let here = 0, both;
  const gate = new Promise((ok) => { both = ok; });
  const x = await base({ 'users/p': {}, ...rows(a, b) }, { meet: async (_w, n) => { if (n === 0) { if (++here === 2) both(); await gate; } } });
  assert.deepEqual(await Promise.all([x.approve(a), x.approve(b)]), ['approved', 'approved']);
  assert.deepEqual(hours(x.her().busySlots), [`${DAY} 480-600`, `${DAY} 720-840`]);
});

test('what stands in the way of an approval, and what does not', async () => {
  const a = job('a', '10:00');
  const on = async (docs = {}, j = a, how = {}) => (await base({ 'users/p': {}, ...rows(j), ...docs }, how)).approve(j);
  const other = (o) => rows(job('b', '11:00', { clientUid: 'z', ...o }));
  assert.equal(await on(), 'approved');
  assert.equal(await on(other({ status: 'confirmed' })), 'booked');
  assert.equal(await on(other({ status: 'active' })), 'booked');
  // A request she has not answered does not: taking this one turns it down (24.12.2026).
  assert.equal(await on(other({ status: 'pending' })), 'approved');
  assert.equal(await on({ ...other({ status: 'pending' }), 'users/p': { pendingSlots: [{ date: DAY, s: 660, e: 780 }] } }), 'approved');
  assert.equal(await on(other({ status: 'confirmed', startTime: '12:00' })), 'approved', 'one right after the other');
  // With the hour she has asked to add to the job before it.
  assert.equal(await on(other({ status: 'active', startTime: '08:00', extRequest: { hours: 1, total: 1, at: new Date().toISOString() } })), 'booked');
  // Of the evening before, past midnight.
  assert.equal(await on(rows(job('b', '23:00', { status: 'confirmed', bookingDate: DAY, hours: 4 })), job('a', '01:00', { bookingDate: NEXT })), 'booked');
  // Hours on her document that no booking of hers has: of a cleaning called off a moment ago. They are hers again.
  assert.equal(await on({ 'users/p': { busySlots: [{ date: DAY, s: 660, e: 720 }] } }), 'approved');
  // Hours she closed herself after the request came, near and far, once and every week.
  for (const d of [{ date: DAY, repeat: 'once' }, { date: '2026-12-02', repeat: 'weekly' }]) {
    assert.equal(await on({ 'users/p/diary/x': { startTime: '11:00', hours: 1, ...d } }), 'blocked', d.repeat);
  }
  assert.equal(await on({ 'users/p/diary/x': { startTime: '11:00', hours: 1, date: '2026-12-02', repeat: 'weekly', skip: [DAY] } }), 'approved', 'off on that day');
  // It could not be looked at: nothing is approved. No connection is said as that.
  assert.equal(await on({}, a, { refuse: 'diary' }), 'unknown');
  assert.equal(await on({}, a, { refuse: 'bookings' }), 'unavailable');
});

test('the hour goes on her document as her own page writes it, and every other one stays as it was', async () => {
  const { slotsWithJob } = (await base()).lib;
  const a = job('a', '10:00'), slot = bookingActions.busySlotOf(a);
  assert.deepEqual(Object.keys(slot).sort(), ['date', 'e', 'from', 's', 'until']);
  const old = { from: '2027-03-09T08:00:00.000Z', until: '2027-03-09T10:00:00.000Z' };
  const block = { date: '2027-04-01', s: 600, e: 720, from: 'x', until: 'y', p: 1, every: 7 };
  const before = { date: '2027-03-09', s: 900, e: 960 };
  assert.deepEqual(slotsWithJob({ busySlots: [before, old, block], pendingSlots: [slot, { ...slot, s: 1 }] }, a), {
    busySlots: [before, slot, old, block], pendingSlots: [{ ...slot, s: 1 }],
  });
  assert.deepEqual(slotsWithJob({ busySlots: [slot] }, a), { busySlots: [slot] }, 'there already: once');
  assert.deepEqual(slotsWithJob({}, a), { busySlots: [slot] });
  // Full: the furthest block gives way, and not a job (firestore.rules takes a thousand).
  const many = Array.from({ length: 1000 }, (_, i) => ({ date: workDiary.addDays('2027-03-11', i), s: 600, e: 660, p: 1 }));
  const full = slotsWithJob({ busySlots: many }, a).busySlots;
  assert.deepEqual([full.length, full[0], full.at(-1)], [1000, slot, many[998]]);
});

test('every press that gives her an approved job takes the hours with it, in both products', { skip: !fs.existsSync(SITE) && 'the website is not beside the app' }, () => {
  const app = (f) => fs.readFileSync(path.join(APP, f), 'utf8'), site = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
  const code = (s) => s.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  const count = (s, re) => (code(s).match(re) ?? []).length;
  const files = (root, dirs) => dirs.flatMap((d) => fs.readdirSync(path.join(root, d)).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));
  // Wherever a job is written as approved: the page, the chat, an urgent request, the board…
  const taken = (read, list) => Object.fromEntries(list.map((f) => [f, count(read(f), /\btakeHours\(tx,/g)]).filter(([, n]) => n));
  assert.deepEqual(taken(app, files(APP, ['app', 'lib'])), { 'app/messages.tsx': 1, 'app/profile.tsx': 2, 'lib/takeBoardJob.ts': 1 });
  assert.deepEqual(taken(site, files(SITE, ['src/lib', 'src/components', 'src/pages', 'src/hooks'])), { 'src/lib/cleanerActions.ts': 3 });
  // …and nowhere without it. What is left puts her own job back a step, at the hours it holds.
  const approvals = [...files(APP, ['app', 'lib']).map((f) => code(app(f))), code(site('src/lib/cleanerActions.ts'))]
    .flatMap((t) => [...t.matchAll(/(?:toStatus\(b|press\(\{ \.\.\.b, id: b\.id! \}), \{ status: 'confirmed' \}[\s\S]*?(?=\n\s*(?:if|\.catch|const|await))/g)].map(([x]) => x));
  assert.equal(approvals.length, 3, 'the page and the chat of the app, and the page of the website');
  for (const x of approvals) assert.match(x, /takeHours\(tx,/, x);
  // More time is hers from the moment she asks, and hours she closes are closed: both are written
  // on her document too, so an approval under way is run again (2.1.2027).
  for (const more of [app('lib/jobExtension.ts'), site('src/lib/jobExtension.ts')]) {
    const t = code(more), ask = t.slice(t.indexOf('export async function requestExtension'), t.indexOf('export async function withdrawExtension'));
    assert.match(ask, /await tx\.get\(hers\)[\s\S]*?await nextJobInTheWay\([\s\S]*?tx\.update\(ref, \{ extRequest: req,[\s\S]*?tx\.update\(hers, \{ hoursAt: Date\.now\(\) \}\)/, 'her document, her bookings, and both writes');
  }
  for (const diary of [app('app/diary.tsx'), site('src/pages/Diary.tsx')]) {
    assert.equal(count(diary, /closingHours\(batch, uid\);\s*await sendOrSay\(batch\.commit\(\)/g), 2, 'a new block and one that moved');
    assert.doesNotMatch(code(diary), /updateDoc\(doc\(db, 'users', uid, 'diary', form\.id\), \{ \.\.\.entry/);
  }
  // Her yes to another time is the server's to write (worker/notify.js reschedule_answer).
  for (const s of [app('lib/SeriesUI.tsx'), site('src/components/SeriesUI.tsx')]) {
    assert.match(s, /notify\(\{ event: 'reschedule_answer', bookingId: (?:visit\.id|String\(visit\.id\)), ok,/);
    assert.doesNotMatch(code(s), /rescheduledAt:|bookingDate: r\.date/);
  }
});
