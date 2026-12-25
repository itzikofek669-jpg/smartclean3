// One event for a cleaning, on its time (Ofek, 24.12.2026): a visit of a regular
// cleaning was given another time, the diary showed the new one, and the phone's
// calendar held both — 12:00–14:00 and 13:30–15:30 on Sunday 31.1.2027.
//
// Each way there was to it, walked through with the code of build 259 (commit
// 931a96a), ends here with one event; and what is not this cleaning's stays. The
// phone and its calendar: test/calendarPhone.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { readBookingMoves, extractPushData } from '../.tsbuild/calendarPush.mjs';
import translations from '../.tsbuild/translations.mjs';
import { phone, start, wake, settled, load, delivered, clock } from './calendarPhone.mjs';
import { cut } from './miniReact.mjs';
import { onEveryClock } from './clocks.mjs';

const ADDR = 'הרצל 5, חריש';
const TITLE = 'ניקיון משרדים + ניקוי חדר מדרגות — יצחק';
/** Four Sundays of one regular cleaning, 12:00–14:00. P its provider, C its client. */
const series = (over = {}) => ['2027-01-17', '2027-01-24', '2027-01-31', '2027-02-07'].map((bookingDate, i) => ({
  id: `h1-s${i + 1}`, status: 'confirmed', bookingDate, startTime: '12:00', hours: 2, serviceType: 'ניקיון משרדים + ניקוי חדר מדרגות',
  cleanerId: 'P', clientUid: 'C', cleanerName: 'יצחק', clientName: 'יצחק', seriesId: 'h1', ...over,
}));
const STAMP = '2026-12-24T04:00:00.000Z';
/** …and the third of them moved to 13:30. The server of before 24.12.2026 did not say where from. */
const moved = (rows = series(), over = { movedFromDate: '2027-01-31', movedFromTime: '12:00' }) =>
  rows.map((r) => (r.id === 'h1-s3' ? { ...r, startTime: '13:30', rescheduledAt: STAMP, ...over } : r));
const addresses = Object.fromEntries(['h1-s1', 'h1-s2', 'h1-s3', 'h1-s4', 'x1', 'x2'].map((id) => [id, ADDR]));
const o = { addresses };

const time = (r) => { const start = new Date(`${r.bookingDate}T${r.startTime}:00`).getTime(); return { start, end: start + r.hours * 3600e3 }; };
/** What the website's file or Google link put there, until 24.12.2026: no booking in its notes. */
const web = (r, over = {}) => ({ title: TITLE, location: ADDR, notes: 'A&M Clean', ...time(r), ...over });
const tagged = (r, over = {}) => web(r, { notes: `A&M Clean\n#${r.id}`, ...over });
/** The phone as build 259 left it: its events, and what it kept of them. */
const from259 = (p, uid, rows, over = {}) => rows.map((r) => {
  const id = p.put(web(r, over[r.id]));
  const [a, z] = [new Date(time(r).start).toISOString(), new Date(time(r).end).toISOString()];
  p.kept[`cal_evt_${uid}_${r.id}`] = id;
  p.kept[`cal_evt_${uid}_${r.id}_at`] = `${a}|${z}`;
  return id;
});
const line = (r, title = TITLE) => { const end = String(Number(r.startTime.slice(0, 2)) + r.hours).padStart(2, '0'); return `${r.bookingDate} ${r.startTime}-${end}${r.startTime.slice(2)} ${title}`; };
const lines = (rows) => rows.map((r) => line(r)).sort();
/** One event for each of these, on its time, with its alarm, its title and its place. */
const eachOnce = (p, rows, say) => {
  assert.deepEqual(p.seen(), lines(rows), say);
  for (const e of p.events.values()) assert.deepEqual([e.location, e.alarms.map((a) => a.relativeOffset)], [ADDR, [-60]], say);
};
const others = (p, ids) => ids.map((id) => ({ ...p.events.get(id) }));

// 25.12.2026: on a phone set to New York the event of a cleaning of 12:00 stood at
// 19:00 in Israel. One written so is put right by itself, once, at the next opening.
test('the event is at the hour in Israel, on a phone set to any clock; one that is not is put right once', () => onEveryClock(async (tz) => {
  const wants = series().map((r) => Date.parse(`${r.bookingDate}T10:00:00Z`));   // 12:00 in winter
  const starts = (p) => [...p.events.values()].map((e) => e.start).sort((a, b) => a - b);
  const p = phone();
  await start(p, 'C', o).listen().hear(series());
  assert.deepEqual(starts(p), wants, tz);
  // As the version of before left it: by the phone's own clock.
  const q = phone();
  from259(q, 'C', series());
  await start(q, 'C', o).listen().hear(series());
  assert.deepEqual([starts(q), q.events.size], [wants, 4], `${tz}: the same four, on their hour`);
  const done = q.updates.length;
  await start(q, 'C', o).listen().hear(series());
  assert.equal(q.updates.length, done, `${tz}: and left alone after`);
}));

for (const os of ['android', 'ios']) {
  for (const [who, uid] of [['its provider', 'P'], ['its client', 'C']]) {
    test(`moved, on the phone of ${who} (${os}): the event goes along, and keeps its alarm, title and place`, async () => {
      // With the app open.
      const p = phone({ os });
      const a = start(p, uid, o).listen();
      await a.hear(series());
      eachOnce(p, series());
      assert.deepEqual([...p.events.values()].map((e) => e.notes), series().map((r) => `A&M Clean\n#${r.id}`), 'each names its booking');
      const id = p.kept[`cal_evt_${uid}_h1-s3`];
      await a.hear(moved());
      eachOnce(p, moved());
      assert.equal(p.kept[`cal_evt_${uid}_h1-s3`], id, 'the same event, not another');
      // Approved on the website while the app was closed: seen to at the next start.
      const q = phone({ os });
      await start(q, uid, o).listen().hear(series());
      await start(q, uid, o).listen().hear(moved());
      eachOnce(q, moved());
      // Moved once more, and back.
      const again = moved().map((r) => (r.id === 'h1-s3' ? { ...r, bookingDate: '2027-02-02', rescheduledAt: '2026-12-25T04:00:00.000Z', movedFromTime: '13:30' } : r));
      await start(q, uid, o).listen().hear(again);
      eachOnce(q, again);
      const back = series().map((r) => (r.id === 'h1-s3' ? { ...r, rescheduledAt: '2026-12-26T04:00:00.000Z', movedFromDate: '2027-02-02', movedFromTime: '13:30' } : r));
      await start(q, uid, o).listen().hear(back);
      eachOnce(q, back);
      assert.deepEqual([p.errors, q.errors], [[], []]);
    });
  }

  test(`what its owner wrote on the event and the alarms they set stay through a move (${os})`, async () => {
    const p = phone({ os });
    const a = start(p, 'P', o).listen();
    await a.hear(series());
    const e = p.events.get(p.kept['cal_evt_P_h1-s3']);
    Object.assign(e, { title: 'משרדים, הכניסה מהחניה', notes: `${e.notes}\nקוד 1234`, alarms: [{ relativeOffset: -1440, method: 'alert' }, { relativeOffset: -30, method: 'alert' }] });
    const quiet = p.events.get(p.kept['cal_evt_P_h1-s4']);
    quiet.alarms = [];
    const both = moved().map((r) => (r.id === 'h1-s4' ? { ...r, startTime: '13:30', rescheduledAt: STAMP } : r));
    await a.hear(both);
    const now = p.events.get(e.id);
    assert.deepEqual([now.title, now.location, now.notes, now.alarms.map((x) => x.relativeOffset)], ['משרדים, הכניסה מהחניה', ADDR, 'A&M Clean\n#h1-s3\nקוד 1234', [-1440, -30]]);
    assert.deepEqual(p.events.get(quiet.id).alarms, [], 'an alarm its owner took off does not come back');
    assert.equal(p.seen().filter((x) => x.includes(' 13:30-15:30 ')).length, 2);
  });

  test(`his phone as it is (${os}): the app's event on 13:30, another on 12:00 the same day — one is left`, async () => {
    // What build 259 left: the event it moved, with no alarm now (and on an
    // iPhone no title and no place), and one nobody knows of on the old hour.
    const p = phone({ os });
    const blank = os === 'ios' ? { title: '', location: '', notes: '' } : {};
    const ids = from259(p, 'P', moved(), { 'h1-s3': { alarms: [], ...blank } });
    p.put(web(series()[2]));
    // The server of before the change: no word of where it was moved from.
    await start(p, 'P', o).listen().hear(moved(series(), {}));
    eachOnce(p, moved());
    assert.ok(p.events.has(ids[2]), 'the app\'s own is the one that stays');
    assert.deepEqual(p.errors, []);
    // Nothing more to do at the next start.
    p.updates.length = 0; p.calls = {};
    await start(p, 'P', o).listen().hear(moved(series(), {}));
    eachOnce(p, moved());
    assert.deepEqual([p.updates, p.calls.create, p.calls.delete], [[], undefined, undefined]);
  });

  test(`the opposite (${os}): the app's event stayed on 12:00 though its record says 13:30, and another stands on 13:30`, async () => {
    const p = phone({ os });
    from259(p, 'P', moved(), { 'h1-s3': time(series()[2]) });
    p.put(web(moved()[2]));
    await start(p, 'P', o).listen().hear(moved(series(), {}));
    eachOnce(p, moved());
    // With no other: its own is put right.
    const q = phone({ os });
    from259(q, 'P', moved(), { 'h1-s3': time(series()[2]) });
    await start(q, 'P', o).listen().hear(moved(series(), {}));
    eachOnce(q, moved());
  });

  test(`put in from the website too (${os}), one visit or all of them, before the move and after it`, async () => {
    for (const make of [web, tagged]) {
      for (const rows of [[series()[2]], series()]) {
        const p = phone({ os });
        await start(p, 'P', o).listen().hear(series());
        rows.forEach((r) => p.put(make(r)));
        // Moved with the app open, its calendar already looked at in this run.
        const a = start(p, 'P', o).listen();
        rows.forEach((r) => p.put(make(r)));
        await a.hear(moved());
        eachOnce(p, moved());
      }
    }
    // On the new time, by hand, before the app was opened.
    const p = phone({ os });
    await start(p, 'P', o).listen().hear(series());
    p.put(web(moved()[2]));
    await start(p, 'P', o).listen().hear(moved());
    eachOnce(p, moved());
    // To another day: the server says which slot it left.
    const q = phone({ os });
    await start(q, 'P', o).listen().hear(series());
    q.put(web(series()[2]));
    const away = moved().map((r) => (r.id === 'h1-s3' ? { ...r, bookingDate: '2027-02-02' } : r));
    await start(q, 'P', o).listen().hear(away);
    eachOnce(q, away);
  });

  test(`calendar access given late (${os}): the website's event is taken over, not doubled, and the one on the old hour goes`, async () => {
    const p = phone({ os });
    p.access = 'denied';
    const a = start(p, 'C', o).listen();
    await a.hear(series());
    p.put(web(series()[2])); p.put(web(series()[3])); p.put(tagged(series()[1])); p.put(tagged(series()[0], { alarms: [] }));
    await a.hear(moved());
    p.access = 'granted';
    await a.back(); await settled(60);
    eachOnce(p, moved());
    assert.deepEqual(p.errors, []);
  });

  test(`the app was deleted and installed again (${os}): the events of the earlier one are taken over`, async () => {
    for (const rows of [series(), moved()]) {
      const p = phone({ os });
      from259(p, 'P', series());
      p.kept = {};
      const a = start(p, 'P', o).listen();
      await a.hear(rows);
      eachOnce(p, rows);
      await a.hear(moved());
      eachOnce(p, moved());
    }
  });
}

test('the phone\'s store did not answer as it was moved: no second event, and it goes along as soon as it answers', async () => {
  const p = phone();
  const a = start(p, 'P', o).listen();
  await a.hear(series());
  // For a moment: it is asked again.
  let no = 1;
  p.fault.read = (k) => k === 'cal_evt_P_h1-s3' && no-- > 0;
  await a.hear(moved());
  eachOnce(p, moved());
  // It says there is none, and the event names no booking: another is written, and the old one goes.
  const n = phone();
  from259(n, 'P', series());
  const c = start(n, 'P', o).listen();
  await c.hear(series());
  delete n.kept['cal_evt_P_h1-s3'];
  await c.hear(moved(series(), {}));
  eachOnce(n, moved());
  // For longer: at the next change of anything, or the next start.
  const q = phone();
  const b = start(q, 'P', o).listen();
  await b.hear(series());
  q.fault.read = (k) => k.startsWith('cal_evt_P_h1-s3');
  await b.hear(moved());
  eachOnce(q, series(), 'nothing written beside it');
  q.fault.read = () => false;
  await b.hear(moved());
  eachOnce(q, moved());
});

test('asked again after the store failed, an older time does not come after the newer one', async () => {
  const p = phone();
  await start(p, 'P', o).listen().hear(series());
  const { lib } = start(p, 'P', o);
  const at = (r) => ({ ...r, address: ADDR });
  const [first, second] = [moved()[2], { ...moved()[2], startTime: '16:00', rescheduledAt: undefined }];
  let no = 1;
  p.fault.read = (k) => k === 'cal_evt_P_h1-s3' && no-- > 0;
  const results = await Promise.all([lib.addBookingToCalendar(at(first), { role: 'cleaner' }), lib.addBookingToCalendar(at(second), { role: 'cleaner' })]);
  assert.deepEqual(results, ['later', 'moved']);
  assert.deepEqual(p.seen().filter((x) => x.startsWith('2027-01-31')), [line(second)]);
  assert.equal(lib.calendarSyncMessage('later') + lib.calendarSyncMessage('moved'), '', 'nothing to tell anybody');
});

test('the phone\'s store did not keep the event\'s number: known in this run, and found by its notes in the next', async () => {
  const p = phone();
  p.fault.write = (k) => k === 'cal_evt_P_h1-s3';
  const a = start(p, 'P', o).listen();
  await a.hear(series());
  await a.hear(moved());
  eachOnce(p, moved());
  await start(p, 'P', o).listen().hear(moved());
  eachOnce(p, moved());
});

test('the calendar did not answer: nothing is taken for deleted, and nothing is doubled', async () => {
  const p = phone();
  await start(p, 'P', o).listen().hear(series());
  p.fault.get = () => true;
  await start(p, 'P', o).listen().hear(moved());
  eachOnce(p, series());
  p.fault.get = () => false;
  await start(p, 'P', o).listen().hear(moved());
  eachOnce(p, moved());
});

test('an update that did nothing: the event is written anew on the new time, and the old one is out', async () => {
  for (const fault of ['stay', 'update']) {
    const p = phone();
    const a = start(p, 'P', o).listen();
    await a.hear(series());
    const id = p.kept['cal_evt_P_h1-s3'];
    p.fault[fault] = (x) => x === id;
    await a.hear(moved());
    eachOnce(p, moved(), fault);
    // One that cannot be taken out either: no second one beside it, and it is tried again.
    const q = phone();
    const b = start(q, 'P', o).listen();
    await b.hear(series());
    q.fault[fault] = () => true; q.fault.remove = () => true;
    await b.hear(moved());
    eachOnce(q, series(), fault);
    q.fault[fault] = () => false; q.fault.remove = () => false;
    await start(q, 'P', o).listen().hear(moved());
    eachOnce(q, moved(), fault);
  }
});

test('its address was on the way as it was moved: the old time is not written after the new one', async () => {
  const p = phone();
  let go; const held = new Promise((r) => { go = r; });
  let first = true;
  const a = start(p, 'P', { ...o, slow: (b) => { if (b.id !== 'h1-s3' || !first) return null; first = false; return held; } }).listen();
  await a.hear(series());
  await a.hear(moved());
  go(); await settled(60);
  eachOnce(p, moved());
  // Called off meanwhile: not written at all.
  const q = phone();
  let free; const wait = new Promise((r) => { free = r; });
  const b = start(q, 'P', { ...o, slow: (x) => (x.id === 'h1-s3' ? wait : null) }).listen();
  await b.hear(series());
  const off = series().map((r) => (r.id === 'h1-s3' ? { ...r, status: 'cancelled', cancelledFrom: 'confirmed' } : r));
  await b.hear(off);
  free(); await settled(60);
  eachOnce(q, series().filter((r) => r.id !== 'h1-s3'));
  assert.equal(q.calls.create, 3);
  // The account left meanwhile: nothing is written for nobody.
  const u = phone();
  let on; const hold = new Promise((r) => { on = r; });
  const c = start(u, 'P', { ...o, slow: () => hold }).listen();
  await c.hear(series());
  c.signIn(null);
  on(); await settled(60);
  assert.deepEqual([u.seen(), u.kept.cal_uids], [[], undefined]);
  // Longer now, by what its address was waited for: as long as it is.
  const w = phone();
  let ok; const until = new Promise((r) => { ok = r; });
  let once = true;
  const d = start(w, 'P', { ...o, slow: () => { if (!once) return null; once = false; return until; } }).listen();
  const [short, long] = [[series()[2]], [{ ...series()[2], hours: 3 }]];
  await d.hear(short); await d.hear(long);
  ok(); await settled(60);
  eachOnce(w, long);
  // Brought in with no address: it is asked for, and by then there is a later one.
  const v = phone();
  let yes; const asked = new Promise((r) => { yes = r; });
  let one = true;
  const { lib } = start(v, 'P', { ...o, slow: () => { if (!one) return null; one = false; return asked; } });
  const older = lib.addBookingToCalendar(series()[2], { role: 'cleaner' });
  await settled();
  await lib.addBookingToCalendar({ ...series()[2], startTime: '13:30' }, { role: 'cleaner' });
  yes();
  assert.equal(await older, 'later');
  eachOnce(v, [moved()[2]]);
  // A screen's copy of before the move.
  await a.lib.addBookingToCalendar({ ...series()[2], address: ADDR }, { role: 'cleaner' });
  eachOnce(p, moved());
});

test('two accounts on one phone: each keeps its own event, and both go to the new time', async () => {
  for (const [first, second] of [['C', 'P'], ['P', 'C']]) {
    const p = phone();
    from259(p, first, series()); from259(p, second, series());
    const [mine, theirs] = [p.kept[`cal_evt_${second}_h1-s3`], p.kept[`cal_evt_${first}_h1-s3`]];
    // Moved while the first is signed out.
    await start(p, second, o).listen().hear(moved());
    const twice = lines([...moved(), ...moved()]);
    assert.deepEqual(p.seen(), twice);
    assert.ok(p.events.has(mine) && p.events.has(theirs), 'nobody\'s event was taken out');
    assert.deepEqual([...p.events.values()].map((e) => e.alarms.length), Array(8).fill(1));
    // The first signs in: nothing more happens to either.
    await start(p, first, o).listen().hear(moved());
    assert.deepEqual(p.seen(), twice);
    // Build 259 moved one's event and left the other's: seen to as either signs in.
    const r = phone();
    from259(r, first, series()); from259(r, second, moved());
    await start(r, second, o).listen().hear(moved(series(), {}));
    assert.deepEqual(r.seen(), twice);
    // Signed in one after the other in one run of the app.
    const q = phone();
    const a = start(q, first, o).listen();
    await a.hear(series());
    a.signIn(second); await a.hear(series());
    await a.hear(moved());
    a.signIn(first); await a.hear(moved());
    assert.deepEqual(q.seen(), twice);
    assert.deepEqual([...p.errors, ...q.errors], []);
  }
});

test('another phone writes in the same Google calendar: one is left, and each phone takes it for its own', async () => {
  const p = phone();
  await start(p, 'P', o).listen().hear(series());
  const here = p.kept;
  p.kept = {};
  const kept = p.events.size;
  await start(p, 'P', o).listen().hear(series());
  assert.equal(p.events.size, kept, 'the other phone takes over what is there');
  const there = p.kept;
  // Written on both before either saw the other's.
  const twin = p.put(tagged(series()[2]));
  there['cal_evt_P_h1-s3'] = twin;
  await start(p, 'P', o).listen().hear(moved());
  eachOnce(p, moved());
  p.kept = here;
  await start(p, 'P', o).listen().hear(moved());
  eachOnce(p, moved());
});

test('the phone read its calendar anew, and numbers mean other events now: nobody\'s dentist is moved or taken out', async () => {
  for (const status of ['confirmed', 'cancelled']) {
    for (const write of [(p) => from259(p, 'P', series()), (p) => start(p, 'P', o).listen().hear(series())]) {
      const p = phone();
      await write(p);
      // The same events under new numbers; one old number is a dentist's, others another visit's.
      const all = [...p.events.values()];
      const n = Object.fromEntries(series().map((r) => [r.id, p.kept[`cal_evt_P_${r.id}`]]));
      p.events.clear();
      const free = [n['h1-s2'], n['h1-s4']];
      const dentist = { calendarId: 'c1', title: 'רופא שיניים', location: 'חיפה', notes: '', start: time(series()[2]).start + 3 * 86400e3, end: time(series()[2]).end + 3 * 86400e3, alarms: [{ relativeOffset: -120, method: 'alert' }] };
      p.events.set(n['h1-s3'], { id: n['h1-s3'], ...dentist });
      all.forEach(({ id: _, ...e }, i) => { const id = free[i - 2]; if (id) p.events.set(id, { ...e, id }); else p.put(e); });
      const rows = status === 'confirmed' ? moved() : series().map((r) => (r.id === 'h1-s3' ? { ...r, status, cancelledFrom: 'confirmed' } : r));
      const a = start(p, 'P', o).listen();
      if (status === 'cancelled') await a.hear(series());
      await a.hear(rows);
      assert.deepEqual(others(p, [n['h1-s3']]), [{ id: n['h1-s3'], ...dentist }]);
      p.events.delete(n['h1-s3']);
      eachOnce(p, rows.filter((r) => r.status === 'confirmed'));
    }
  }
});

test('the number of a visit means another visit\'s event by now: neither is taken for the other', async () => {
  for (const write of [(p) => from259(p, 'P', series()), (p) => start(p, 'P', o).listen().hear(series())]) {
    const p = phone();
    await write(p);
    const [a, b] = ['h1-s3', 'h1-s4'].map((id) => p.kept[`cal_evt_P_${id}`]);
    const [x, y] = [p.events.get(a), p.events.get(b)];
    p.events.set(a, { ...y, id: a }); p.events.set(b, { ...x, id: b });
    await start(p, 'P', o).listen().hear(moved());
    await start(p, 'P', o).listen().hear(moved());
    eachOnce(p, moved());
  }
  // …and its own is not there any more.
  const p = phone();
  await start(p, 'P', o).listen().hear(series());
  p.events.delete(p.kept['cal_evt_P_h1-s3']);
  p.kept['cal_evt_P_h1-s3'] = p.kept['cal_evt_P_h1-s4'];
  await start(p, 'P', o).listen().hear(moved());
  eachOnce(p, moved());
  // Asked straight away, before the listeners have seen to each: somebody else's event is no one's own.
  const q = phone();
  from259(q, 'P', moved());
  const id = q.kept['cal_evt_P_h1-s3'];
  Object.assign(q.events.get(id), { title: 'רופא שיניים', notes: '', location: '', start: time(series()[2]).start + 86400e3, end: time(series()[2]).end + 86400e3 });
  const dentist = others(q, [id]);
  q.put(web(series()[2]));
  await start(q, 'P', o).lib.tidyCalendar('P', moved().map((r) => ({ ...r, address: ADDR })));
  assert.deepEqual(others(q, [id]), dentist);
  q.events.delete(id);
  eachOnce(q, moved());
});

test('its own is in a calendar its owner hid: not decided, both stay', async () => {
  const p = phone();
  await start(p, 'P', o).listen().hear(series());
  p.calendars.push({ ...p.calendars[0], id: 'c2', isPrimary: false });
  p.put(tagged(series()[2], { calendarId: 'c2' }));
  p.calendars[0].isVisible = false;
  const own = p.kept['cal_evt_P_h1-s3'];
  await start(p, 'P', o).listen().hear(series());
  assert.deepEqual([p.events.size, p.kept['cal_evt_P_h1-s3']], [5, own]);
});

test('one its owner deleted stays deleted, through a move too; one they dragged stays there until the cleaning is moved', async () => {
  const p = phone();
  await start(p, 'P', o).listen().hear(series());
  const none = series().filter((r) => r.id !== 'h1-s3');
  p.events.delete(p.kept['cal_evt_P_h1-s3']);
  await start(p, 'P', o).listen().hear(series());
  eachOnce(p, series(), 'swept away by an earlier build, for all the app knows: written again, once');
  p.events.delete(p.kept['cal_evt_P_h1-s3']);
  await start(p, 'P', o).listen().hear(series());
  eachOnce(p, none);
  const a = start(p, 'P', o).listen();
  await a.hear(moved());
  eachOnce(p, none);
  await wake(p, { type: 'booking_confirmed', bookingId: 'h1-s3', moved: 'h1-s3 2027-01-31', startTime: '15:00', uid: 'P' });
  eachOnce(p, none);

  const q = phone();
  await start(q, 'P', o).listen().hear(series());
  const e = q.events.get(q.kept['cal_evt_P_h1-s3']);
  e.start -= 3600e3; e.end -= 3600e3;
  const dragged = series().map((r) => (r.id === 'h1-s3' ? { ...r, startTime: '11:00' } : r));
  for (let i = 0; i < 2; i++) { await start(q, 'P', o).listen().hear(series()); eachOnce(q, dragged); }
  await start(q, 'P', o).listen().hear(moved());
  eachOnce(q, moved());
  // After it was moved, just the same.
  e.start -= 3600e3; e.end -= 3600e3;
  q.updates.length = 0;
  await start(q, 'P', o).listen().hear(moved(series(), {}));
  assert.deepEqual([q.updates, e.start], [[], time(moved()[2]).start - 3600e3]);
});

test('what is not this cleaning\'s stays: other people\'s events, other cleanings, and one that may be another\'s', async () => {
  const at = (startTime, over = {}, day = '2027-01-31') => web({ bookingDate: day, startTime, hours: 2 }, over);
  const p = phone();
  await start(p, 'P', o).listen().hear(series());
  const stay = [
    at('12:00', { title: 'רופא שיניים', notes: '', location: '' }),
    at('12:00', { notes: '' }), // reads the same, and is nobody's of ours
    at('12:00', { notes: 'A&M Clean\nלהביא מפתח' }), // its owner wrote on it
    at('12:00', { title: 'ניקיון חלונות — יצחק' }), // another cleaning
    at('12:00', { title: 'ניקיון משרדים + ניקוי חדר מדרגות — דנה' }), // somebody else's
    at('12:00', { location: 'ויצמן 3, חדרה' }), // another place
    at('12:00', { notes: 'A&M Clean\n#zz9' }), // names another booking
    at('12:00', {}, '2027-02-01'), // another day, and no slot this cleaning is known to have had
    at('12:00', {}, '2027-01-10'),
  ].map((e) => p.put(e));
  const before = others(p, stay);
  await start(p, 'P', o).listen().hear(moved());
  await start(p, 'P', o).listen().hear(moved());
  assert.deepEqual(others(p, stay), before);
  stay.forEach((id) => p.events.delete(id));
  eachOnce(p, moved());

  // Another booking of this person begins where the event stands, whatever became of it so far.
  for (const status of ['pending', 'confirmed', 'done']) {
    const q = phone();
    await start(q, 'P', o).listen().hear(series());
    const id = q.put(at('12:00'));
    await start(q, 'P', o).listen().hear([...moved(), { ...series()[2], id: 'x1', clientUid: 'D', status }]);
    assert.ok(q.events.has(id), status);
    assert.equal(q.seen().filter((x) => x === line(series()[2])).length, 1, `${status}: that booking's own from now on, not a second`);
  }
  // Not moved: what else stands on its day is not looked into.
  const r = phone();
  await start(r, 'P', o).listen().hear(series());
  const id = r.put(at('16:00'));
  await start(r, 'P', o).listen().hear(series());
  assert.ok(r.events.has(id));
});

test('two cleanings of one client on one day, both moved: each keeps its event', async () => {
  const morning = { ...series()[2], id: 'x1', startTime: '08:00' };
  const noon = series()[2];
  const p = phone();
  from259(p, 'P', [morning, noon]);
  // The morning one takes the other's old hour, and the other the afternoon.
  const rows = [
    { ...morning, startTime: '12:00', rescheduledAt: STAMP, movedFromDate: '2027-01-31', movedFromTime: '08:00' },
    { ...noon, startTime: '16:00', rescheduledAt: STAMP, movedFromDate: '2027-01-31', movedFromTime: '12:00' },
  ];
  const ids = [p.kept['cal_evt_P_x1'], p.kept['cal_evt_P_h1-s3']];
  for (let i = 0; i < 2; i++) {
    await start(p, 'P', o).listen().hear(rows);
    eachOnce(p, rows);
    assert.deepEqual([p.kept['cal_evt_P_x1'], p.kept['cal_evt_P_h1-s3']], ids);
  }
  // The morning one's own was deleted by hand; one from the website stands on the old hour of the other.
  // It is taken for one of the two, once. The server of then did not say where from.
  const q = phone();
  rows.forEach((r) => { delete r.movedFromDate; delete r.movedFromTime; });
  from259(q, 'P', rows);
  q.events.delete(q.kept.cal_evt_P_x1); q.kept.cal_evt_P_x1_again = '1';
  q.put(web({ ...noon, startTime: '10:00' }));
  await start(q, 'P', o).listen().hear(rows);
  eachOnce(q, rows);
});

test('nothing is taken out before both lists have come from the server', async () => {
  // P is also a client: his own booking begins at the hour the other was moved from.
  const own = { ...series()[2], id: 'x1', cleanerId: 'Q', clientUid: 'P' };
  for (const cached of [false, true]) {
    const p = phone();
    await start(p, 'P', o).listen().hear(series());
    const id = p.put(web(own));
    const a = start(p, 'P', o).listen();
    if (cached) await a.hear([...moved(), own], { cache: true });
    await a.hear([...moved(), own], { only: ['cleanerId'] });
    assert.ok(p.events.has(id), 'one list says nothing of the other');
    await a.hear([...moved(), own], { only: ['clientUid'] });
    assert.ok(p.events.has(id));
    assert.equal(p.events.size, 5);
  }
});

test('called off: every event that names it goes, the website\'s too, with the app open or at the next start', async () => {
  const off = series().map((r) => (r.id === 'h1-s3' ? { ...r, status: 'cancelled', cancelledFrom: 'confirmed' } : r));
  const rest = series().filter((r) => r.id !== 'h1-s3');
  const p = phone();
  const a = start(p, 'P', o).listen();
  await a.hear(series());
  // As a calendar on the web keeps the notes.
  p.put(tagged(series()[2], { notes: 'A&amp;M Clean<br>#h1-s3' })); p.put(tagged(series()[2], time(moved()[2])));
  await a.hear(off);
  eachOnce(p, rest);
  // Closed, and no event of the app's own: only what the website put there.
  const q = phone();
  await start(q, 'P', o).listen().hear(rest);
  q.put(tagged(series()[2]));
  await start(q, 'P', o).listen().hear(off);
  eachOnce(q, rest);
  // The push, while the app is closed.
  const r = phone();
  await start(r, 'P', o).listen().hear(series());
  r.put(tagged(series()[2]));
  await wake(r, { type: 'booking_cancelled', bookingId: 'h1-s3', uid: 'P' });
  eachOnce(r, rest);
  assert.equal(r.kept['cal_evt_P_h1-s3'], undefined);
  // An old one from the website beside its own, and another cleaning at that hour.
  const t = phone();
  from259(t, 'P', series());
  t.put(web(series()[2]));
  const stays = [t.put(web(series()[2], { title: 'ניקיון חלונות — דנה' })), t.put(web(series()[2], { location: 'חיפה' })), t.put(web(series()[2], { notes: '' }))];
  await wake(t, { type: 'booking_cancelled', bookingId: 'h1-s3', uid: 'P' });
  stays.forEach((id) => assert.ok(t.events.delete(id)));
  eachOnce(t, rest);
  // The other account of the phone: gone when it is called off, there when it was only given back.
  for (const [row, left] of [[off[2], 0], [{ ...series()[2], status: 'pending', cleanerId: '' }, 1]]) {
    const s = phone();
    await start(s, 'C', o).listen().hear([series()[2]]);
    const b = start(s, 'P', o);
    await b.lib.addBookingToCalendar({ ...series()[2], address: ADDR }, { role: 'cleaner' });
    assert.equal(s.events.size, 2);
    await b.lib.removeBookingFromCalendar('h1-s3', row, { sweep: true });
    assert.equal(s.events.size, left);
  }
});

const push = (rows, over = {}) => ({ type: 'booking_confirmed', bookingId: rows[0].id, moved: rows.map((r) => `${r.id} ${r.bookingDate}`).join(','), startTime: rows[0].startTime, uid: 'P', ...over });

/** Two phones over one set of events: each with its own store, and the calendars it is shown. */
const phones = (os, ...each) => {
  const p = phone({ os });
  return [p, ...each.map((calendars) => {
    const x = { kept: {}, calendars };
    /** Its app started, for this person. */
    x.start = async (uid, rows) => { p.kept = x.kept; p.calendars = x.calendars; await start(p, uid, o).listen().hear(rows); };
    /** What stands in this calendar. */
    x.in = (id) => [...p.events.values()].filter((e) => e.calendarId === id).map((e) => { const d = new Date(e.start); return `${d.getDate()}.${d.getMonth() + 1} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} ${e.title}`; }).sort();
    return x;
  })];
};
const google = (id, owner, account = owner, more = {}) => ({ id, allowsModifications: true, isVisible: true, isPrimary: owner === account, ownerAccount: owner, source: { type: 'com.google', name: account }, ...more });
/** An iPhone's says nothing of whose it is. */
const apple = (id, type = 'caldav') => ({ id, title: id, allowsModifications: true, type, source: { id: `s-${id}`, name: 'iCloud', type } });

test('her calendar is shared with him, to edit: his phone leaves her app\'s event alone, and each has its own', async () => {
  for (const [who, other] of [['C', 'C'], ['C', 'P']]) {
    for (const os of ['android', 'ios']) {
      const [p, a, b] = os === 'android'
        ? phones(os, [google('c1', 'a@gmail.com')], [google('c2', 'b@gmail.com'), google('c1', 'a@gmail.com', 'b@gmail.com')])
        : phones(os, [apple('c1')], [apple('c2'), apple('c1')]);
      await a.start(who, [series()[2]]);
      // On his phone before hers came over, and after.
      const hers = [...p.events.values()];
      p.events.clear();
      await b.start(other, [series()[2]]);
      hers.forEach((e) => p.events.set(e.id, e));
      const both = (at) => { for (const id of ['c1', 'c2']) assert.deepEqual(a.in(id), [`31.1 ${at} ${TITLE}`], `${who}/${other} ${os} ${id}`); };
      for (let i = 0; i < 3; i++) { await b.start(other, [series()[2]]); await a.start(who, [series()[2]]); both('12:00'); }
      // Moved: each phone sees to its own, whichever is opened first.
      for (let i = 0; i < 2; i++) { await b.start(other, [moved()[2]]); assert.equal(b.in('c1').length, 1); await a.start(who, [moved()[2]]); both('13:30'); }
      // Installed on his phone only now: hers is not taken for his.
      b.kept = {}; [...p.events.values()].filter((e) => e.calendarId === 'c2').forEach((e) => p.events.delete(e.id));
      await b.start(other, [moved()[2]]);
      both('13:30');
    }
  }
});

test('one that may be somebody else\'s goes to the new time and stays; it goes when the cleaning is called off', async () => {
  const off = [{ ...moved()[2], status: 'cancelled', cancelledFrom: 'confirmed' }];
  // Put in from the website: into a second account's calendar, a group's, and on an iPhone any but the app's own.
  for (const [os, mine, far] of [
    ['android', google('c1', 'me@gmail.com'), google('c2', 'work@corp.com')],
    ['android', google('c1', 'me@gmail.com'), google('c2', 'abc@group.calendar.google.com', 'me@gmail.com')],
    ['ios', apple('c1'), apple('c2')],
  ]) {
    for (const make of [web, tagged]) {
      const [p, x] = phones(os, [mine, far]);
      await x.start('P', [series()[2]]);
      const id = p.put(make(series()[2], { calendarId: 'c2' }));
      await x.start('P', [series()[2]]);
      assert.deepEqual([x.in('c1'), x.in('c2')], [[`31.1 12:00 ${TITLE}`], [`31.1 12:00 ${TITLE}`]], 'left as it is');
      await x.start('P', [moved()[2]]);
      assert.deepEqual([x.in('c1'), x.in('c2')], [[`31.1 13:30 ${TITLE}`], [`31.1 13:30 ${TITLE}`]]);
      assert.ok(p.events.has(id));
      assert.deepEqual(p.events.get(id).alarms.map((e) => e.relativeOffset), [-60]);
      // Dragged there by whoever owns it: left.
      Object.assign(p.events.get(id), time({ ...series()[2], startTime: '10:00' }));
      await x.start('P', [moved()[2]]);
      assert.deepEqual(x.in('c2'), [`31.1 10:00 ${TITLE}`]);
      await x.start('P', off);
      assert.equal(p.events.size, 0);
    }
  }
  // One on this phone only (Samsung's own, an iPhone's "on my iPhone"), and another of the same owner: as its own.
  for (const [os, mine, near] of [
    ['android', google('c1', 'me@gmail.com'), { id: 'c2', allowsModifications: true, isVisible: true, ownerAccount: 'My calendar', source: { type: 'LOCAL', name: 'My calendar', isLocalAccount: true } }],
    ['android', google('c1', 'me@gmail.com'), google('c2', 'me@gmail.com', 'me@gmail.com', { isPrimary: false })],
    ['ios', apple('c1'), apple('c2', 'local')],
  ]) {
    const [p, x] = phones(os, [mine, near]);
    await x.start('P', series());
    p.put(web(series()[2], { calendarId: 'c2' }));
    await x.start('P', moved());
    eachOnce(p, moved());
  }
});

test('one that may be somebody else\'s, further: only a cleaning called off takes it out, and never one that names none', async () => {
  const own = [google('c1', 'me@gmail.com'), google('c2', 'work@corp.com')];
  const row = series()[2];
  const off = { ...row, status: 'cancelled', cancelledFrom: 'confirmed' };
  const set = async (calendars = own) => {
    const [p, x] = phones('android', calendars);
    await x.start('P', [row]);
    const [named, nameless] = [p.put(tagged(row, { calendarId: 'c2' })), p.put(web(row, { calendarId: 'c2' }))];
    return { p, x, left: () => [named, nameless].map((id) => p.events.has(id)) };
  };
  // Given back: its own goes, hers may still be on.
  const a = await set();
  await start(a.p, 'P', o).lib.removeBookingFromCalendar(row.id, { ...row, status: 'pending', cleanerId: '' }, { sweep: true });
  assert.deepEqual([a.x.in('c1'), a.left()], [[], [true, true]]);
  // Called off with the app open, at the next start, and by the push.
  const b = await set();
  await start(b.p, 'P', o).lib.removeBookingFromCalendar(row.id, off, { sweep: true });
  assert.deepEqual([b.x.in('c1'), b.left()], [[], [false, true]]);
  const c = await set();
  await c.x.start('P', [off]);
  assert.deepEqual([c.x.in('c1'), c.left()], [[], [false, true]]);
  // …and one put there after it was moved.
  await c.x.start('P', [moved()[2]]);
  c.p.put(web(moved()[2], { calendarId: 'c2' }));
  await c.x.start('P', [{ ...moved()[2], status: 'cancelled', cancelledFrom: 'confirmed' }]);
  assert.deepEqual([c.x.in('c1'), c.x.in('c2')], [[], [`31.1 13:30 ${TITLE}`]]);
  const d = await set();
  await wake(d.p, { type: 'booking_cancelled', bookingId: row.id, uid: 'P' });
  assert.deepEqual([d.x.in('c1'), d.left()], [[], [false, true]]);
  // The push of a move: its own goes along, and nothing is taken out.
  const e = await set();
  await wake(e.p, push([moved()[2]]));
  assert.deepEqual([e.x.in('c1'), e.left()], [[`31.1 13:30 ${TITLE}`], [true, true]]);
  // The account's own under another spelling is not somebody else's.
  const f = await set([google('c1', 'me@gmail.com'), google('c2', 'me.2@googlemail.com', 'me2@gmail.com', { isPrimary: true })]);
  await f.x.start('P', [moved()[2]]);
  assert.deepEqual(f.x.in('c2'), [`31.1 13:30 ${TITLE}`, `31.1 13:30 ${TITLE}`]);
  // An iPhone whose owner writes in another calendar since: where its own stands, one is left.
  const [q, y] = phones('ios', [apple('c2'), apple('c1')]);
  await y.start('P', [row]);
  q.put(tagged(row, { calendarId: 'c2' }));
  y.calendars = [apple('c1'), apple('c2')];
  await y.start('P', [row]);
  assert.deepEqual([y.in('c1'), y.in('c2')], [[], [`31.1 12:00 ${TITLE}`]]);
});

test('his phone as it is, and that visit is called off: nothing of it is left, whichever build hears of it first', async () => {
  for (const os of ['android', 'ios']) {
    for (const from of [{}, undefined]) {
      const off = moved(series(), from).map((r) => (r.id === 'h1-s3' ? { ...r, status: 'cancelled', cancelledFrom: 'confirmed' } : r));
      const rest = series().filter((r) => r.id !== 'h1-s3');
      const his = () => { const p = phone({ os }); from259(p, 'P', moved(), { 'h1-s3': { alarms: [] } }); p.put(web(series()[2])); return p; };
      // The app opened after it was called off.
      const p = his();
      await start(p, 'P', o).listen().hear(off);
      eachOnce(p, rest, `${os} ${JSON.stringify(from)}`);
      assert.ok(!Object.keys(p.kept).some((k) => k.includes('h1-s3')), 'nothing kept of it');
      // Told by the push, with the app closed: its own goes now, the other at the next start.
      const q = his();
      await wake(q, { type: 'booking_cancelled', bookingId: 'h1-s3', uid: 'P' });
      assert.equal(q.seen().filter((x) => x.startsWith('2027-01-31')).length, 1);
      await start(q, 'P', o).listen().hear(off);
      eachOnce(q, rest);
      assert.deepEqual([p.errors, q.errors], [[], []]);
      // What is not surely its own stays: another booking begins there, another place, another cleaning's number.
      const r = his();
      const free = [r.put(web(series()[2], { location: 'ויצמן 3, חדרה' })), r.put(web(series()[2], { title: 'ניקיון חלונות — דנה' })), r.put(web({ ...series()[2], bookingDate: '2027-02-01' }))];
      await start(r, 'P', o).listen().hear(off);
      free.forEach((id) => assert.ok(r.events.delete(id)));
      eachOnce(r, rest);
      const t = his();
      const later = { ...series()[2], id: 'x1' };
      await start(t, 'P', o).listen().hear([...off, later]);
      eachOnce(t, [...rest, later], 'booked again for that hour: one, and it is that one\'s');
      // An hour longer since it was put in from the website: not moved, and its own all the same.
      const v = phone({ os });
      from259(v, 'P', series().map((x) => (x.id === 'h1-s3' ? { ...x, hours: 3 } : x)));
      v.put(web(series()[2]));
      await start(v, 'P', o).listen().hear(series().map((x) => (x.id === 'h1-s3' ? { ...x, hours: 3, status: 'cancelled', cancelledFrom: 'confirmed' } : x)));
      eachOnce(v, rest);
      // Never approved: it had no event.
      const u = his();
      await start(u, 'P', o).listen().hear(off.map((x) => (x.id === 'h1-s3' ? { ...x, cancelledFrom: 'pending' } : x)));
      assert.ok(u.seen().some((x) => x.startsWith('2027-01-31 12:00')));
    }
  }
});

test('called off, and the hour it had left is another account\'s of this phone by now: hers stays', async () => {
  // Both book the same provider for the same home. Hers was written by build 259, and seen since by this one.
  const p = phone();
  const [his, hers] = [{ ...moved()[2], clientUid: 'C' }, { ...series()[2], id: 'x1', clientUid: 'C2' }];
  const [id] = from259(p, 'C2', [hers]);
  await start(p, 'C2', o).listen().hear([hers]);
  from259(p, 'C', [his]);
  await start(p, 'C', o).listen().hear([{ ...his, status: 'cancelled', cancelledFrom: 'confirmed' }]);
  assert.deepEqual([...p.events.keys()], [id]);
});

test('moved twice and more before the app knew of it: the website\'s event is found by its number, wherever it stands', async () => {
  const twice = (bookingDate, startTime, movedFromDate) => [{ ...series()[2], bookingDate, startTime, rescheduledAt: STAMP, movedFromDate, movedFromTime: '12:00' }];
  // Put in on 17.1, then on 24.1, and it is on 31.1 now; and the other way, to an earlier day each time.
  for (const [was, rows] of [['2027-01-17', twice('2027-01-31', '12:00', '2027-01-24')], ['2027-03-07', twice('2027-01-24', '12:00', '2027-02-14')]]) {
    const p = phone();
    p.put(tagged({ ...series()[2], bookingDate: was }));
    await start(p, 'P', o).listen().hear(rows);
    eachOnce(p, rows, was);
    // …and called off before the app heard of it at all.
    const q = phone();
    q.put(tagged({ ...series()[2], bookingDate: was }));
    await start(q, 'P', o).listen().hear([{ ...rows[0], status: 'cancelled', cancelledFrom: 'confirmed' }]);
    assert.equal(q.events.size, 0, was);
  }
});

test('put in from the website in a language where it names the service otherwise: known all the same', async () => {
  for (const [title, serviceType] of [
    ['تنظيف المكاتب — יצחק', 'ניקיון משרדים'],
    ['تنظيف المكاتب + النوافذ — יצחק', 'ניקיון משרדים + חלונות'],
    ['खिड़की सफाई — יצחק', 'חלונות'],
    ['ניקוי רגיל + Windows — יצחק', 'ניקוי רגיל + חלונות'],
    ['Организация гардероба — יצחק', 'סידורי בגדים וארונות'],
    // The app's own names of before 24.12.2026, and today's.
    ['Clothes & Wardrobe — יצחק', 'סידורי בגדים וארונות'],
    ['Склад и чердак + Окна — יצחק', 'מחסן ועליית גג + חלונות'],
    ['Кладовая и чердак + Окна — יצחק', 'מחסן ועליית גג + חלונות'],
    ['Nettoyage bureaux — יצחק', 'ניקיון משרדים'],
    ['खिड़कियां + फर्श — יצחק', 'חלונות + ריצוף'],
    ['Мийка авто — יצחק', 'שטיפת רכב'],
  ]) {
    const [was, now] = [series({ serviceType })[2], moved(series({ serviceType }))[2]];
    const p = phone();
    await start(p, 'P', o).listen().hear([was]);
    p.put(web(was, { title }));
    // Another service of the same person stays.
    const other = p.put(web(was, { title: 'تنظيف الزجاج — יצחק' }));
    await start(p, 'P', o).listen().hear([now]);
    assert.ok(p.events.delete(other), title);
    assert.equal(p.events.size, 1, title);
    assert.deepEqual([...p.events.values()].map((e) => e.start), [time(now).start]);
  }
});

test('a service whose name was changed: every name it had, here or on the website, is still known beside today\'s', async () => {
  const code = fs.readFileSync(new URL('../lib/calendarSync.ts', import.meta.url), 'utf8');
  const names = new Function(`${cut(code, 'const OLD_NAMES', '\n};', 'the names').replace(/: Record<string, Record<string, string\[\]>>/, '')}; return OLD_NAMES;`)();
  assert.deepEqual(Object.keys(names).sort(), Object.keys(translations).filter((L) => L !== 'he').sort());
  for (const [L, list] of Object.entries(names)) for (const [k, old] of Object.entries(list)) {
    // One of a service there is.
    assert.ok(k in translations[L].types, `${L} ${k}`);
    for (const name of [translations[L].types[k], ...old]) {
      const [was, now] = [series({ serviceType: k })[2], moved(series({ serviceType: k }))[2]];
      const p = phone();
      p.put(web(was, { title: `${name} — יצחק` }));
      // The same service at somebody else's, and another service of his: not this cleaning's.
      const others = [p.put(web(was, { title: `${name} — דנה` })), p.put(web(was, { title: `${name}! — יצחק` }))];
      await start(p, 'P', o).listen().hear([now]);
      for (const id of others) assert.ok(p.events.delete(id), `${L} ${name}`);
      assert.deepEqual([...p.events.values()].map((e) => e.start), [time(now).start], `${L} ${name}`);
    }
  }
});

test('somebody who gave no name: the word kept for that is no name, and the events that carry it are known', async () => {
  for (const [uid, word, field] of [['P', 'לקוח', 'clientName'], ['C', 'נותן שירות', 'cleanerName']]) for (const kept of [word, '']) {
    const [was, now] = [series({ [field]: kept })[2], moved(series({ [field]: kept }))[2]];
    const bare = TITLE.split(' — ')[0];
    // A new one is written without it.
    const p = phone();
    await start(p, uid, o).listen().hear([was]);
    assert.deepEqual(p.seen(), [line(was, bare)]);
    // One of an earlier installation carries it, and goes along.
    for (const title of [`${bare} — ${word}`, bare]) {
      const q = phone();
      q.put(web(was, { title }));
      await start(q, uid, o).listen().hear([now]);
      assert.equal(q.events.size, 1, title);
      assert.deepEqual([...q.events.values()].map((e) => e.start), [time(now).start], title);
    }
  }
});

test('its owner wrote on it, and the service has another name since: still this cleaning\'s, by its title', async () => {
  const [was, now] = [series({ serviceType: 'שטיפת רכב' })[2], moved(series({ serviceType: 'שטיפת רכב' }))[2]];
  const p = phone();
  const [id] = from259(p, 'P', [was], { 'h1-s3': { title: 'Мийка авто — יצחק', notes: 'код 1234', start: time(was).start + 1800e3, end: time(was).end + 1800e3 } });
  await start(p, 'P', o).listen().hear([now]);
  assert.deepEqual([...p.events.values()].map((e) => [e.id, e.start, e.notes]), [[id, time(now).start, 'код 1234']]);
});

test('the server says which hour it left: another hour of that day is not its own, whatever stands there', async () => {
  // The other account of the home, not signed in on this phone: the same provider, the same address.
  const p = phone();
  await start(p, 'C', o).listen().hear([series()[2]]);
  const hers = p.put(web({ ...series()[2], startTime: '08:00' }));
  const before = others(p, [hers]);
  const now = { ...moved()[2], startTime: '16:00' };
  for (let i = 0; i < 2; i++) await start(p, 'C', o).listen().hear([now]);
  assert.deepEqual(others(p, [hers]), before);
  p.events.delete(hers);
  eachOnce(p, [now]);
});

test('an iPhone\'s event that build 259 left with no words, moved again by the push before the app was opened: whole again at the start', async () => {
  const p = phone({ os: 'ios' });
  from259(p, 'P', [moved()[2]], { 'h1-s3': { title: '', location: '', notes: '', alarms: [] } });
  const now = { ...moved()[2], startTime: '16:00', movedFromTime: '13:30' };
  await wake(p, push([now]));
  assert.deepEqual([...p.events.values()].map((e) => [e.start, e.title]), [[time(now).start, '']], 'the push does not know its title');
  await start(p, 'P', o).listen().hear([now]);
  eachOnce(p, [now]);
  p.updates.length = 0;
  await start(p, 'P', o).listen().hear([now]);
  assert.deepEqual(p.updates, []);
});

test('the store refused to keep where the event was put: that is not read as where it is', async () => {
  const [short, long] = [[series()[2]], [{ ...series()[2], hours: 3 }]];
  const p = phone();
  const a = start(p, 'P', o).listen();
  await a.hear(short);
  p.fault.write = (k) => k.endsWith('_at');
  await a.hear(long);
  p.fault.write = () => false;
  eachOnce(p, long);
  await a.hear(short);
  eachOnce(p, short);
  // In another run too.
  p.fault.write = (k) => k.endsWith('_at');
  await start(p, 'P', o).listen().hear(long);
  p.fault.write = () => false;
  await start(p, 'P', o).listen().hear(short);
  eachOnce(p, short);
});

test('taken out by the app to be written anew, and that failed: written at the next start, though it was written anew once before', async () => {
  for (const again of [undefined, '1']) {
    const p = phone();
    await start(p, 'P', o).listen().hear(series());
    if (again) p.kept['cal_evt_P_h1-s3_again'] = again;
    const { calendars } = p;
    p.fault.stay = () => true;
    p.calendars = [];
    await start(p, 'P', o).listen().hear(moved());
    assert.ok(!p.seen().some((x) => x.startsWith('2027-01-31')));
    p.fault.stay = () => false;
    p.calendars = calendars;
    await start(p, 'P', o).listen().hear(moved());
    eachOnce(p, moved());
    // One its owner takes out after that stays out.
    p.events.delete(p.kept['cal_evt_P_h1-s3']);
    await start(p, 'P', o).listen().hear(moved());
    eachOnce(p, moved().filter((r) => r.id !== 'h1-s3'));
  }
  // It could not be taken out either: what is known of it stays.
  const q = phone();
  await start(q, 'P', o).listen().hear(series());
  q.kept['cal_evt_P_h1-s3_again'] = '1';
  q.fault.stay = () => true; q.fault.remove = () => true;
  await start(q, 'P', o).listen().hear(moved());
  assert.equal(q.kept['cal_evt_P_h1-s3_again'], '1');
});

test('a provider with hundreds of visits ahead: nothing is written again at a start that changed nothing', async () => {
  const many = Array.from({ length: 240 }, (_, i) => ({
    ...series()[0], id: `Ab3dEf6hIj9lMn2pQr5t-s${i}`, clientUid: `K${i}`, bookingDate: new Date(Date.UTC(2027, 0, 3 + Math.floor(i / 3))).toISOString().slice(0, 10), startTime: ['08:00', '12:00', '16:00'][i % 3],
  }));
  const some = { addresses: Object.fromEntries(many.map((r) => [r.id, ADDR])) };
  const p = phone();
  await start(p, 'P', some).listen().hear(many); await settled(4000);
  assert.equal(p.events.size, 240);
  const list = () => Object.keys(p.kept).filter((k) => k.startsWith('cal_idx_P')).map((k) => p.kept[k]);
  assert.deepEqual(list().flatMap((x) => JSON.parse(x)).sort(), many.map((r) => r.id).sort(), 'every one of them is on it');
  assert.ok(list().every((x) => x.length < 2000));
  const written = () => p.writes.splice(0).filter((k) => k.startsWith('cal_'));
  written();
  await start(p, 'P', some).listen().hear(many); await settled(4000);
  assert.deepEqual(written(), []);
  // The first week is over, and one was called off: they leave the list, the rest is as it was.
  const now = clock.now;
  clock.now = new Date(2027, 0, 10, 7, 0).getTime();
  const rows = many.map((r, i) => (i === 200 ? { ...r, status: 'cancelled', cancelledFrom: 'confirmed' } : r));
  try {
    await start(p, 'P', some).listen().hear(rows); await settled(4000);
    assert.deepEqual(list().flatMap((x) => JSON.parse(x)).sort(), rows.filter((r) => r.status === 'confirmed' && r.bookingDate >= '2027-01-10').map((r) => r.id).sort());
    written();
    await start(p, 'P', some).listen().hear(rows); await settled(4000);
    assert.deepEqual(written(), []);
  } finally { clock.now = now; }
});

test('what the task is handed is what the installed library makes: the server\'s words are found in it, and nobody else\'s', async () => {
  // An upgrade that packs it otherwise is to be seen here, not on a phone.
  const lib = (f) => fs.readFileSync(new URL(`../node_modules/expo-notifications/${f}`, import.meta.url), 'utf8');
  assert.match(lib('android/src/main/java/expo/modules/notifications/notifications/RemoteMessageSerializer.java'), /serializedData\.putString\("dataString", data\.getOrDefault\("body", null\)\)/);
  assert.match(lib('ios/ExpoNotifications/Notifications/Background/BackgroundEventTransformer.swift'), /data\["dataString"\] = jsonData/);
  const move = push([moved()[2]]);
  for (const os of ['android', 'ios']) for (const words of [true, false]) assert.deepEqual(extractPushData(delivered(os, move, { words })), move, `${os} ${words}`);
  // Either of the two alone is enough.
  for (const k of ['body', 'dataString']) for (const os of ['android', 'ios']) { const as = delivered(os, move); delete as.data[k]; assert.deepEqual(extractPushData(as), move, `${os} without ${k}`); }

  // A chat message written to read like a cancellation, wherever its words may stand.
  const bad = JSON.stringify({ type: 'booking_cancelled', bookingId: 'h1-s3', uid: 'P' });
  const chat = { type: 'message', chatId: 'c', body: bad, dataString: bad, data: JSON.parse(bad) };
  const beside = delivered('ios', { type: 'message' });
  Object.assign(beside.data, { data: JSON.parse(bad) });
  for (const as of [
    beside, { notification: { request: { content: { data: chat } } } }, delivered('android', chat), delivered('ios', chat), { data: chat }, chat,
    { ...delivered('android', { type: 'message' }), notification: { title: 'x', body: bad } }, { ...delivered('ios', { type: 'message' }), notification: { title: 'x', body: bad } },
    { data: {}, notification: { body: bad } }, { notification: { request: { content: { body: bad, data: null } } } }, { request: { content: { body: bad, data: chat } } },
  ]) assert.equal(extractPushData(as), null, JSON.stringify(as));
});

test('the push of a cancellation takes the event out while the app is closed', async () => {
  for (const os of ['android', 'ios']) {
    for (const words of [true, false]) {
      const p = phone({ os });
      await start(p, 'P', o).listen().hear(series());
      await wake(p, { type: 'booking_cancelled', bookingId: 'h1-s3', bookingIds: 'h1-s3,h1-s4', uid: 'P' }, { words });
      eachOnce(p, series().slice(0, 2), `${os} ${words}`);
      assert.deepEqual(p.errors, []);
    }
  }
});

test('the push comes to the running app before the booking does: the one on the old hour that names none goes too', async () => {
  for (const over of [undefined, {}]) {
    const p = phone();
    const a = start(p, 'P', o).listen();
    await a.hear(series());
    p.put(web(series()[2]));
    await wake(p, push([moved()[2]]), { app: a });
    await wake(p, push([moved()[2]]), { app: a, words: true });
    await a.hear(moved(series(), over));
    eachOnce(p, moved());
    p.calls = {};
    await a.hear(moved(series({ note: 'x' }), over));
    assert.equal(p.calls.events, undefined, 'and that is all');
    // To another day.
    const q = phone();
    const b = start(q, 'P', o).listen();
    await b.hear(series());
    q.put(web(series()[2]));
    const away = moved(series(), over && { bookingDate: '2027-02-02' }).map((r) => (r.id === 'h1-s3' ? { ...r, bookingDate: '2027-02-02' } : r));
    await wake(q, push([away[2]]), { app: b });
    await b.hear(away);
    eachOnce(q, away);
  }
});

test('a push that was held up, or a tap on yesterday\'s, does not put the event back', async () => {
  const p = phone();
  const a = start(p, 'P', o).listen();
  await a.hear(series());
  await a.hear(moved());
  const later = moved().map((r) => (r.id === 'h1-s3' ? { ...r, startTime: '16:00', rescheduledAt: '2026-12-24T05:00:00.000Z', movedFromTime: '13:30' } : r));
  await a.hear(later);
  await wake(p, push([moved()[2]]), { app: a });
  eachOnce(p, later);
  // Moved back there an hour later, the app asleep behind another one: it goes.
  const now = clock.now;
  clock.now += 3600e3;
  try { await wake(p, push([moved()[2]]), { app: a }); } finally { clock.now = now; }
  eachOnce(p, moved());
  await start(p, 'P', o).listen().hear(later);
  // Android calls the task for a tap as well: the message as it is kept in the drawer.
  const tapped = { actionIdentifier: 'expo.modules.notifications.actions.DEFAULT', notification: { date: 1, request: { identifier: 'x', trigger: { type: 'push' }, content: { title: 't', body: 'b', data: null, dataString: JSON.stringify(push([moved()[2]])) } } } };
  await wake(p, null, { as: tapped });
  eachOnce(p, later);
});

test('the push of an approved move moves the event while the app is closed, alarm and all', async () => {
  for (const os of ['android', 'ios']) {
    const p = phone({ os });
    from259(p, 'P', series());
    p.put(tagged(series()[2]));
    await wake(p, push([moved()[2]]));
    eachOnce(p, moved());
    assert.deepEqual(p.errors, []);
    // Then the app is opened: nothing more to do.
    p.updates.length = 0;
    await start(p, 'P', o).listen().hear(moved());
    eachOnce(p, moved());
    assert.ok(!p.updates.includes(p.kept['cal_evt_P_h1-s3']));
  }
});

test('"from now on": thirty visits go along with one look in the calendar', async () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ ...series()[0], id: `h1-s${i}`, bookingDate: new Date(Date.UTC(2027, 0, 3 + 7 * i)).toISOString().slice(0, 10) }));
  const p = phone();
  await start(p, 'P', { addresses: Object.fromEntries(many.map((r) => [r.id, ADDR])) }).listen().hear(many);
  p.calls = {};
  const later = many.map((r) => ({ ...r, startTime: '15:00' }));
  await wake(p, push(later));
  eachOnce(p, later);
  assert.deepEqual([p.calls.calendars, p.calls.events, p.calls.update, p.calls.create], [1, 1, 30, undefined]);
});

test('a push that says nothing of whose phone it is, or names another account, or finds no access or no answer, moves nothing', async () => {
  for (const [over, fault] of [[{ uid: undefined }], [{ uid: 'C' }], [{ uid: ' ' }], [{}, (p) => { p.access = 'denied'; }], [{}, (p) => { p.fault.read = () => true; }], [{}, (p) => { p.fault.get = () => true; }]]) {
    const p = phone();
    await start(p, 'P', o).listen().hear(series());
    fault?.(p);
    await wake(p, push([moved()[2]], over));
    eachOnce(p, series());
  }
  // The number is somebody else's event by now.
  const p = phone();
  const ids = from259(p, 'P', series());
  Object.assign(p.events.get(ids[2]), { title: 'רופא שיניים', notes: '', location: '', start: time(series()[2]).start + 86400e3, end: time(series()[2]).end + 86400e3 });
  const before = others(p, [ids[2]]);
  await wake(p, push([moved()[2]]));
  assert.deepEqual(others(p, [ids[2]]), before);
  // Dragged by hand after the app moved it: a push that comes late leaves it.
  const q = phone();
  const a = start(q, 'P', o).listen();
  await a.hear(series()); await a.hear(moved());
  const e = q.events.get(q.kept['cal_evt_P_h1-s3']);
  e.start += 1800e3; e.end += 1800e3;
  await wake(q, push([moved()[2]]));
  assert.deepEqual(q.seen()[2], line({ ...moved()[2], startTime: '14:00' }).replace('16:00', '16:00'));

  assert.deepEqual(readBookingMoves(push([moved()[2]])), [{ bookingId: 'h1-s3', bookingDate: '2027-01-31', startTime: '13:30', uid: 'P' }]);
  assert.deepEqual(readBookingMoves(push([moved()[2]], { uid: undefined })), [{ bookingId: 'h1-s3', bookingDate: '2027-01-31', startTime: '13:30' }]);
});

test('the push moves the event of the phone\'s other account along, and takes neither out', async () => {
  const p = phone();
  await start(p, 'C', o).listen().hear(series());
  await start(p, 'P', o).listen().hear(series());
  await wake(p, push([moved()[2]]));
  assert.deepEqual(p.seen(), lines([...moved(), ...moved()]));
});

test('one look in the calendar at each start, whatever the number of cleanings; none at a change that moved nothing', async () => {
  const p = phone();
  await start(p, 'P', o).listen().hear(series());
  p.calls = {}; p.updates.length = 0;
  const a = start(p, 'P', o).listen();
  await a.hear(series());
  assert.deepEqual([p.calls.calendars, p.calls.events, p.calls.get, p.updates], [1, 1, 4, []]);
  p.calls = {};
  await a.hear(series({ note: 'x' }));
  assert.deepEqual([p.calls.calendars, p.calls.events, p.calls.get, p.updates], [undefined, undefined, undefined, []]);
  await a.hear(moved());
  assert.equal(p.calls.events, 1);
  eachOnce(p, moved());
});

// ─── The website is told that the app keeps the calendar (pushTokens `calendar`) ───

/** lib/pushTokenStore over one document; `refuse`: rules that do not know a field. */
function tokens(p, doc, { refuse = () => false } = {}) {
  const s = { doc, writes: [], reads: 0 };
  const GONE = {};
  const write = (d) => { if (refuse(d)) throw new Error('permission-denied'); s.writes.push(d); s.doc = Object.fromEntries(Object.entries({ ...s.doc, ...d }).filter(([, v]) => v !== GONE)); };
  const snap = () => ({ exists: () => !!s.doc, data: () => s.doc });
  s.lib = load('lib/pushTokenStore.ts', {
    'firebase/firestore': {
      doc: () => 'ref', deleteField: () => GONE, getDoc: async () => { s.reads++; return snap(); },
      setDoc: async (_r, d, how) => { assert.deepEqual(how, { merge: true }); write(d); },
      runTransaction: async (_db, f) => f({ get: async () => snap(), update: (_r, d) => write(d), delete: () => { s.doc = undefined; } }),
    },
    'expo-secure-store': p.store, 'react-native': { Platform: { OS: 'android' } }, './firebase': { db: {} }, './logError': { logError: () => {} },
    './notifChannels': { alertsAreHeard: async () => true }, './within': { within: (_ms, w) => w },
  });
  return s;
}

test('the app says that it keeps the calendar, in a write of its own, and only when that changed', async () => {
  const p = phone();
  const s = tokens(p, { token: 'T', platform: 'android', webToken: 'W' });
  await s.lib.tellCalendar('P', false);
  await s.lib.tellCalendar('P', false);
  assert.deepEqual([s.writes, s.reads], [[], 1], 'never said yes here: looked at once, and nothing to take back');
  await s.lib.tellCalendar('P', true);
  await s.lib.tellCalendar('P', true);
  assert.deepEqual(s.writes, [{ calendar: true }], 'the token is not in it');
  await s.lib.tellCalendar('P', false);
  assert.deepEqual([s.writes.at(-1), s.doc], [{ calendar: false }, { token: 'T', platform: 'android', webToken: 'W', calendar: false }]);
  // Rules that do not know the field yet: said again the next time.
  let known = false;
  const old = tokens(phone(), { token: 'T' }, { refuse: (d) => 'calendar' in d && !known });
  await assert.rejects(old.lib.tellCalendar('P', true));
  known = true;
  await old.lib.tellCalendar('P', true);
  assert.equal(old.doc.calendar, true);
  // A second phone of the account, without access.
  const two = tokens(phone(), { token: 'T', platform: 'ios', calendar: true });
  await two.lib.tellCalendar('P', false);
  assert.equal(two.doc.calendar, true);
  // The app was removed and put in again, with no access now: what it said before
  // is taken back once, and another phone of this kind may say yes after that.
  for (const left of [{ token: 'T', platform: 'android', calendar: true }, { webToken: 'W', calendar: true }]) {
    const again = tokens(phone(), left);
    await again.lib.tellCalendar('P', false);
    assert.equal(again.doc.calendar, false);
    again.doc = { ...again.doc, calendar: true };
    await again.lib.tellCalendar('P', false);
    assert.equal(again.doc.calendar, true);
  }
});

test('signing out takes it off with the token; another phone\'s token, its word and the browser\'s stay', async () => {
  const after = async (doc, said, args) => { const p = phone(); if (said) p.kept.cal_said_P = '1'; const s = tokens(p, doc); await s.lib.clearPhoneToken('P', ...args); assert.equal(p.kept.cal_said_P, undefined); assert.equal(p.kept.push_tok_P, 'none'); return s.doc; };
  assert.equal(await after({ token: 'T', platform: 'android', calendar: true }, true, ['T']), undefined);
  assert.deepEqual(await after({ token: 'T', platform: 'android', calendar: true, webToken: 'W', webKind: 'phone' }, true, ['T']), { webToken: 'W', webKind: 'phone' });
  assert.deepEqual(await after({ token: 'other', platform: 'ios', calendar: true }, true, ['T']), { token: 'other', platform: 'ios' });
  assert.deepEqual(await after({ token: 'T', platform: 'android', calendar: true }, false, ['T']), { calendar: true }, 'said by another phone');
  assert.deepEqual(await after({ token: 'other', platform: 'ios', calendar: true }, false, ['T']), { token: 'other', platform: 'ios', calendar: true });
  // Alerts off here since, no token in hand.
  assert.equal(await after({ token: 'T', platform: 'android', calendar: false }, true, [undefined, 'android']), undefined);
  assert.equal(await after({ token: 'T', platform: 'android' }, false, ['T']), undefined, 'as before');
  assert.deepEqual(await after({ token: 'T', platform: 'android', webToken: 'W' }, false, ['T']), { webToken: 'W' });
});

test('told at sign-in, and at every change of access; not while signing up, and not with no calendar to write in', async () => {
  const code = fs.readFileSync(new URL('../app/_layout.tsx', import.meta.url), 'utf8');
  const js = ts.transpileModule(cut(code, 'const calendarOf =', '}, [calendarOf]);', 'the calendar told'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  const run = async (p, authUser, signingUp = false) => {
    const said = []; let stop;
    const app = start(p, authUser?.uid, o);
    const env = { signingUp, authUser, useEffect: (f) => { stop = f(); }, onCalendarKept: app.lib.onCalendarKept, tellCalendar: async (uid, on) => { said.push(`${uid} ${on}`); }, logError: (w, e) => p.errors.push(`${w}: ${e}`) };
    new Function(...Object.keys(env), js)(...Object.values(env));
    await settled();
    return { said, stop, back: app.back };
  };
  const p = phone();
  const t = await run(p, { uid: 'P' });
  assert.deepEqual(t.said, ['P true']);
  await t.back();
  assert.deepEqual(t.said, ['P true'], 'nothing changed');
  p.access = 'denied'; await t.back();
  p.access = 'granted'; await t.back();
  assert.deepEqual(t.said, ['P true', 'P false', 'P true']);
  t.stop(); p.access = 'denied'; await t.back();
  assert.equal(t.said.length, 3, 'not after the account is gone');
  assert.deepEqual((await run(phone(), null)).said, []);
  assert.deepEqual((await run(phone(), { uid: 'P' }, true)).said, []);
  const none = phone(); none.calendars = [];
  assert.deepEqual((await run(none, { uid: 'P' })).said, ['P false']);
  const off = phone(); off.access = 'undetermined';
  assert.deepEqual((await run(off, { uid: 'P' })).said, ['P false']);
});
