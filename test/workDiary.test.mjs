// lib/workDiary — the cleaner's private jobs: their visits, their busy hours,
// the agenda next to her app jobs, and the bounds the rules hold them to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cut } from './miniReact.mjs';
import { elements, screenPart, wordsOf } from './drawn.mjs';
import { pinDirection, setTrLang } from '../.tsbuild/trNow.mjs';
import { blocksAhead, diaryVisits, diaryBusySlots, diaryAgenda, diaryEntryProblem, addDays, prunedSkip, DIARY_DAYS_PUBLISHED, DIARY_BLOCK_NAME,
  minutesOfTime, timeOfMinutes, weekdayOf, weekStartOf, monthSpanOf, monthGridOf, diaryLanes, diaryGaps, diaryCoveredMinutes, diaryBlocksFromRows, rowsFollowingDate,
  DIARY_NOTE_MAX, diaryNote, diarySpan, everyDate, slotsThatFit, SLOTS_MAX } from '../.tsbuild/workDiary.mjs';

const base = { id: 'e1', clientName: 'משפחת כהן', date: '2026-11-24', startTime: '09:00', hours: 3, price: 270, repeat: 'weekly' };

test('a weekly job repeats every 7 days from its first date, and skipped dates are off', () => {
  const v = diaryVisits([base], '2026-11-18', 21);
  assert.deepEqual(v.map((x) => x.date), ['2026-11-24', '2026-12-01', '2026-12-08']);
  const skipped = diaryVisits([{ ...base, skip: ['2026-12-01'] }], '2026-11-18', 21);
  assert.deepEqual(skipped.map((x) => x.date), ['2026-11-24', '2026-12-08']);
});

test('a series that began before the window joins it on its own weekday; biweekly keeps its rhythm', () => {
  // Started 3 Nov (a Tuesday): from 18 Nov the next weekly visit is 24 Nov.
  assert.deepEqual(diaryVisits([{ ...base, date: '2026-11-03' }], '2026-11-18', 8).map((x) => x.date), ['2026-11-24']);
  // Biweekly from 3 Nov: 17 Nov, 1 Dec, 15 Dec — 17 Nov is before the window.
  assert.deepEqual(diaryVisits([{ ...base, date: '2026-11-03', repeat: 'biweekly' }], '2026-11-18', 28).map((x) => x.date),
    ['2026-12-01', '2026-12-15']);
  // Across the turn of the month and the year.
  assert.deepEqual(diaryVisits([{ ...base, date: '2026-12-29' }], '2026-12-28', 15).map((x) => x.date), ['2026-12-29', '2027-01-05']);
});

test('a one-time job shows once, inside the window only', () => {
  const once = { ...base, repeat: 'once' };
  assert.equal(diaryVisits([once], '2026-11-18', 14).length, 1);
  assert.equal(diaryVisits([once], '2026-11-25', 14).length, 0);   // already past
  assert.equal(diaryVisits([once], '2026-11-01', 10).length, 0);   // beyond the window
});

test('entries that break the bounds are left out, not half-shown', () => {
  assert.equal(diaryVisits([{ ...base, date: '2026-02-30' }], '2026-01-01', 400).length, 0);
  assert.equal(diaryVisits([{ ...base, hours: 20 }], '2026-11-18', 14).length, 0);
  assert.equal(diaryVisits([null, undefined], '2026-11-18', 14).length, 0);
});

test('busy slots have the shape a booking slot has, and stop at the published horizon', () => {
  const all = diaryBusySlots([base], '2026-11-18');
  // After them one more, which says it comes again each week (1.1.2027).
  const slots = all.filter((s) => !s.every), [last, ...more] = all.filter((s) => s.every);
  assert.deepEqual([slots.length, more.length, last.every, last.date, last.p, last.s], [8, 0, 7, addDays(slots.at(-1).date, 7), 1, 9 * 60]);
  // The booking slot's shape, plus `p`: not a booking's hour, so the notify
  // Worker never frees it on a cancellation.
  assert.deepEqual(Object.keys(slots[0]).sort(), ['date', 'e', 'from', 'p', 's', 'until']);
  assert.equal(slots[0].p, 1);
  assert.equal(slots[0].date, '2026-11-24');
  assert.equal(slots[0].s, 9 * 60);
  assert.equal(slots[0].e, 12 * 60);
  assert.ok(Date.parse(slots[0].until) - Date.parse(slots[0].from) === 3 * 3600000);
  assert.ok(slots.every((s) => s.date < addDays('2026-11-18', DIARY_DAYS_PUBLISHED)));
});

test('the agenda puts app jobs and private visits side by side, by day and time, with separate totals', () => {
  const app = [
    { id: 'b1', status: 'confirmed', bookingDate: '2026-11-24', startTime: '13:00', hours: 2, total: 180, clientName: 'דנה', addrCity: 'תל אביב' },
    { id: 'b2', status: 'pending', bookingDate: '2026-11-20', startTime: '10:00', hours: 3, total: 270, clientName: 'רון' },
    { id: 'b3', status: 'cancelled', bookingDate: '2026-11-21', startTime: '10:00', hours: 3, total: 270 },   // not in a diary
    { id: 'b4', status: 'done', bookingDate: '2026-11-19', startTime: '08:00', hours: 2, total: 180, actualTotal: 1 },
  ];
  const a = diaryAgenda(app, [base], '2026-11-18', 7);
  assert.deepEqual(a.days.map((d) => d.date), ['2026-11-19', '2026-11-20', '2026-11-24']);
  assert.deepEqual(a.days[2].items.map((i) => i.kind), ['private', 'app']);   // 09:00 before 13:00
  assert.deepEqual(a.app, { count: 3, hours: 7, money: 180 + 270 + 180 });   // the done one at the agreed ₪180
  assert.deepEqual(a.private, { count: 1, hours: 3, money: 270 });
});

test('the form is told which field is wrong, with the same bounds as the rules', () => {
  assert.equal(diaryEntryProblem(base), null);
  // A block of hours (9.12.2026) needs no client: only when, how long, how often.
  assert.equal(diaryEntryProblem({ date: '2026-11-24', startTime: '09:00', hours: 3, repeat: 'once' }), null);
  assert.equal(diaryEntryProblem({ ...base, clientName: '  ' }), null);
  assert.equal(diaryEntryProblem({ ...base, clientName: 'x'.repeat(81) }), 'text');
  assert.equal(diaryEntryProblem(null), 'date');
});

test('a block is published as busy and read with no name, the dash name included (9.12.2026)', () => {
  const block = { id: 'k1', clientName: DIARY_BLOCK_NAME, date: '2026-11-24', startTime: '09:00', hours: 3, repeat: 'once' };
  const bare = { id: 'k2', date: '2026-11-25', startTime: '10:00', hours: 2, repeat: 'once' };
  const visits = diaryVisits([block, bare], '2026-11-24', 7);
  assert.deepEqual(visits.map(v => [v.entryId, v.clientName]), [['k1', ''], ['k2', '']]);
  assert.equal(diaryBusySlots([block, bare], '2026-11-24').length, 2);
  // A private job from before then keeps its client's name.
  assert.equal(diaryVisits([{ ...base, date: '2026-11-24' }], '2026-11-24', 1)[0].clientName, 'משפחת כהן');
  assert.equal(diaryEntryProblem({ ...base, date: '24/11/2026' }), 'date');
  assert.equal(diaryEntryProblem({ ...base, startTime: '25:00' }), 'time');
  assert.equal(diaryEntryProblem({ ...base, hours: 0 }), 'hours');
  assert.equal(diaryEntryProblem({ ...base, hours: 12.5 }), 'hours');
  assert.equal(diaryEntryProblem({ ...base, price: -1 }), 'price');
  assert.equal(diaryEntryProblem({ ...base, price: null }), null);
  assert.equal(diaryEntryProblem({ ...base, repeat: 'daily' }), 'repeat');
  assert.equal(diaryEntryProblem({ ...base, notes: 'x'.repeat(501) }), 'text');
  // Over by midnight.
  assert.equal(diaryEntryProblem({ ...base, startTime: '22:00', hours: 2 }), null);
  assert.equal(diaryEntryProblem({ ...base, startTime: '22:30', hours: 2 }), 'end');
  assert.equal(diaryEntryProblem({ ...base, startTime: '23:30', hours: 12 }), 'end');
});

test('skipped dates: past ones are dropped, the new one is added once', () => {
  assert.deepEqual(prunedSkip(['2026-10-01', '2026-11-25', '2026-11-20'], '2026-11-18', '2026-12-02'), ['2026-11-20', '2026-11-25', '2026-12-02']);
  assert.deepEqual(prunedSkip(['2026-11-25'], '2026-11-18', '2026-11-25'), ['2026-11-25']);
  assert.deepEqual(prunedSkip(undefined, '2026-11-18'), []);
});

// ── The diary as a calendar (Ofek, 12.12.2026): day on a line of hours, week, month ──

test('the week in the profile: a day\'s jobs by their hour, not in the order they were booked in (24.12.2026)', () => {
  const profile = readFileSync(new URL('../app/profile.tsx', import.meta.url), 'utf8');
  const lines = cut(profile, 'const dayBks = weekBookings.filter(', '?? \'\')));\n', 'the jobs of a day');
  const at = (id, bookingDate, startTime) => ({ id, bookingDate, startTime });
  const weekBookings = [at('late', '2026-12-28', '14:00'), at('other', '2026-12-29', '07:00'), at('none', '2026-12-28'), at('early', '2026-12-28', '08:00')];
  const dayOfBooking = screenPart(`${cut(profile, 'function dateOnly(', '\n}\n', 'a day')} ${cut(profile, 'const dayOfBooking =', ';\n', 'the day of a booking')}`, 'dayOfBooking', {});
  assert.deepEqual(screenPart(lines, 'dayBks', { weekBookings, dayOfBooking, dayDate: new Date('2026-12-28T00:00:00') }).map((b) => b.id), ['none', 'early', 'late']);
});

test('calendar dates: weekday, the Sunday a week starts on, a month and its grid', () => {
  assert.equal(weekdayOf('2026-12-10'), 4);
  assert.equal(weekdayOf('2026-12-13'), 0);
  assert.equal(weekStartOf('2026-12-10'), '2026-12-06');
  assert.equal(weekStartOf('2026-12-06'), '2026-12-06');
  assert.deepEqual(monthSpanOf('2026-12-10'), { from: '2026-12-01', days: 31 });
  assert.deepEqual(monthSpanOf('2028-02-03'), { from: '2028-02-01', days: 29 });
  const g = monthGridOf('2026-12-10');
  assert.equal(g.length, 5);
  assert.deepEqual(g[0], ['', '', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  assert.deepEqual(g[4], ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '', '']);
  assert.ok(g.every((row) => row.length === 7));
  assert.equal(minutesOfTime('08:30'), 510);
  assert.equal(timeOfMinutes(1440), '24:00');
  assert.equal(timeOfMinutes(570), '09:30');
});

test('a day on a line of hours: overlapping items side by side, free time between them', () => {
  assert.deepEqual(
    diaryLanes([{ startTime: '08:00', hours: 3 }, { startTime: '09:00', hours: 1 }, { startTime: '12:00', hours: 2 }, { startTime: '10:00', hours: 2 }]),
    [{ lane: 0, lanes: 2 }, { lane: 1, lanes: 2 }, { lane: 0, lanes: 1 }, { lane: 1, lanes: 2 }],
  );
  // One ends as the next starts: one column, not two.
  assert.deepEqual(diaryLanes([{ startTime: '08:00', hours: 1 }, { startTime: '09:00', hours: 1 }]), [{ lane: 0, lanes: 1 }, { lane: 0, lanes: 1 }]);
  assert.deepEqual(
    diaryGaps([{ startTime: '08:00', hours: 3 }, { startTime: '12:30', hours: 2 }, { startTime: '16:00', hours: 2 }], 480, 1200),
    [{ s: 660, e: 750 }, { s: 870, e: 960 }, { s: 1080, e: 1200 }],
  );
  assert.deepEqual(diaryGaps([], 480, 1200), [{ s: 480, e: 1200 }]);
  // Today: no free time offered before now.
  assert.deepEqual(diaryGaps([{ startTime: '08:00', hours: 1 }], 600, 1200), [{ s: 600, e: 1200 }]);
  // Under an hour is not offered.
  assert.deepEqual(diaryGaps([{ startTime: '08:00', hours: 1 }, { startTime: '09:30', hours: 1 }], 480, 630), []);
  // Something after the range: the free time before it stays.
  assert.deepEqual(diaryGaps([{ startTime: '21:00', hours: 1 }], 480, 1200), [{ s: 480, e: 1200 }]);
  assert.deepEqual(diaryGaps([{ startTime: '20:00', hours: 1 }, { startTime: '09:00', hours: 1 }], 480, 1200), [{ s: 480, e: 540 }, { s: 600, e: 1200 }]);
});

test('hours blocked count an overlap once', () => {
  assert.equal(diaryCoveredMinutes([]), 0);
  assert.equal(diaryCoveredMinutes([{ startTime: '08:00', hours: 3 }, { startTime: '09:00', hours: 3 }]), 240);
  assert.equal(diaryCoveredMinutes([{ startTime: '14:00', hours: 1 }, { startTime: '08:00', hours: 2 }]), 180);
  assert.equal(diaryCoveredMinutes([{ startTime: '08:00', hours: 4 }, { startTime: '09:00', hours: 1 }]), 240);
  assert.equal(diaryCoveredMinutes([{ startTime: '08:00', hours: 1 }, { startTime: '09:00', hours: 1 }]), 120);
});

test('several blocks at once: each row on each of its days, no cap on how many', () => {
  const r = diaryBlocksFromRows([{ days: [0, 2], start: '08:00', end: '11:00' }, { days: [4], start: '16:00', end: '19:00' }], '2026-12-10', 'weekly');
  assert.equal(r.problem, null);
  assert.deepEqual(r.entries.map((e) => `${e.date} ${e.startTime} ${e.hours} ${e.repeat}`),
    ['2026-12-10 16:00 3 weekly', '2026-12-13 08:00 3 weekly', '2026-12-15 08:00 3 weekly']);
  for (const e of r.entries) assert.equal(diaryEntryProblem(e), null);
  assert.deepEqual(diaryBlocksFromRows([{ days: [], start: '08:00', end: '11:00' }], '2026-12-10', 'once'), { entries: [], problem: 'days', row: 0 });
  assert.deepEqual(diaryBlocksFromRows([{ days: [1], start: '08:00', end: '09:00' }, { days: [1], start: '11:00', end: '10:00' }], '2026-12-10', 'once'), { entries: [], problem: 'order', row: 1 });
  assert.equal(diaryBlocksFromRows([{ days: [1], start: '06:00', end: '19:00' }], '2026-12-10', 'once').problem, 'hours');
  assert.equal(diaryBlocksFromRows([{ days: [1], start: '20:00', end: '24:00' }], '2026-12-10', 'once').problem, null);
  // The same block twice is saved once.
  assert.equal(diaryBlocksFromRows([{ days: [1, 1], start: '08:00', end: '09:00' }, { days: [1], start: '08:00', end: '09:00' }], '2026-12-10', 'once').entries.length, 1);
  // "למה רק 3? ואם למישהו יש יותר?" — 42 blocks in one save.
  const rows = Array.from({ length: 6 }, (_, i) => ({ days: [0, 1, 2, 3, 4, 5, 6], start: `${String(6 + i * 3).padStart(2, '0')}:00`, end: `${String(8 + i * 3).padStart(2, '0')}:00` }));
  const many = diaryBlocksFromRows(rows, '2026-12-10', 'weekly');
  assert.equal(many.problem, null);
  assert.equal(many.entries.length, 42);
});

test('the form date moves: a row still on the old weekday goes with it', () => {
  // Opened on Saturday 12.12, stepped to Tuesday 15.12: the block is for Tuesday, not the next Saturday.
  const rows = rowsFollowingDate([{ days: [6], start: '09:00', end: '12:00' }], '2026-12-12', '2026-12-15');
  assert.deepEqual(rows[0].days, [2]);
  assert.equal(diaryBlocksFromRows(rows, '2026-12-15', 'once').entries[0].date, '2026-12-15');
  // Days she picked otherwise stay.
  assert.deepEqual(rowsFollowingDate([{ days: [1, 3], start: '09:00', end: '12:00' }, { days: [4], start: '09:00', end: '12:00' }, { days: [], start: '09:00', end: '12:00' }], '2026-12-12', '2026-12-15').map((r) => r.days), [[1, 3], [4], []]);
  assert.deepEqual(rowsFollowingDate([{ days: [6], start: '09:00', end: '12:00' }], '2026-12-12', 'nonsense')[0].days, [6]);
});

// The line above a provider's active bookings (20.12.2026). Keren's own day: a
// weekly block 09:00–12:00 on Sundays.
test('the blocks still ahead this week: the nearest, and how many after it', () => {
  const keren = { id: 'k', date: '2026-12-06', startTime: '09:00', hours: 3, repeat: 'weekly', clientName: '' };
  const tue = { id: 't', date: '2026-12-22', startTime: '14:00', hours: 1, repeat: 'once' };
  const at = (d, h, m = 0) => new Date(2026, 11, d, h, m);
  const of = (r) => r && [r.next.entryId, r.next.date, r.more];
  assert.deepEqual(of(blocksAhead([tue, keren], at(20, 8))), ['k', '2026-12-20', 1]);
  // Under way is still blocked; over is not, to the minute.
  assert.deepEqual(of(blocksAhead([tue, keren], at(20, 11, 59))), ['k', '2026-12-20', 1]);
  assert.deepEqual(of(blocksAhead([tue, keren], at(20, 12, 0))), ['t', '2026-12-22', 0]);
  // Today and six days on: never the same weekday twice.
  assert.equal(blocksAhead([keren], at(20, 12, 0)), null);
  assert.deepEqual(of(blocksAhead([keren], at(21, 0))), ['k', '2026-12-27', 0]);
  // A week called off, no blocks at all, a broken entry.
  assert.equal(blocksAhead([{ ...keren, skip: ['2026-12-20'] }], at(20, 8)), null);
  assert.equal(blocksAhead([], at(20, 8)), null);
  assert.equal(blocksAhead([null, { id: 'x', date: 'soon' }], at(20, 8)), null);
  // A private job written before 9.12 holds her hours just the same.
  assert.deepEqual(of(blocksAhead([{ ...keren, clientName: 'דנה' }], at(20, 8))), ['k', '2026-12-20', 0]);
});

test('the blocked-hours line has its words in every language', () => {
  const src = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  for (const [key, hole] of [['blockedLine', '{when}'], ['blockedMore', '{n}'], ['blockedToDiary', '']]) {
    const row = new RegExp(`^  ${key}: \\{(.*)\\},$`, 'm').exec(src)?.[1] ?? '';
    for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
      const text = new RegExp(`\\b${L}: '([^']+)'`).exec(row)?.[1];
      assert.ok(text && text.includes(hole), `${key}.${L}`);
    }
  }
});

// ── A block's own line (Ofek, 21.12.2026): "שורה קטנה שיכול לכתוב מה יש לו
// באותה חסימה רק הוא רואה את זה". It titles the block in her diary, nowhere else.

test('a row\'s line reaches every block of that row, trimmed; no line, no notes field', () => {
  const r = diaryBlocksFromRows([
    { days: [0, 2], start: '08:00', end: '11:00', note: '  ניקיון אצל משפחת כהן, נתניה  ' },
    { days: [4], start: '16:00', end: '19:00' },
    { days: [5], start: '09:00', end: '10:00', note: '' },
    { days: [6], start: '09:00', end: '10:00', note: ' \n\t ' },
  ], '2026-12-10', 'weekly');
  assert.equal(r.problem, null);
  const by = Object.fromEntries(r.entries.map((e) => [e.date, e]));
  assert.equal(by['2026-12-13'].notes, 'ניקיון אצל משפחת כהן, נתניה');
  assert.equal(by['2026-12-15'].notes, 'ניקיון אצל משפחת כהן, נתניה');
  // Blank or only spaces: no field at all, not an empty one.
  for (const d of ['2026-12-10', '2026-12-11', '2026-12-12']) assert.ok(!('notes' in by[d]), d);
  for (const e of r.entries) assert.equal(diaryEntryProblem(e), null);
  // The same block from two rows is saved once, with the first row's line.
  const twice = diaryBlocksFromRows([{ days: [1], start: '08:00', end: '09:00', note: 'ראשונה' }, { days: [1], start: '08:00', end: '09:00', note: 'שנייה' }], '2026-12-10', 'once');
  assert.deepEqual(twice.entries.map((e) => e.notes), ['ראשונה']);
  // "+ הוספת חסימה נוספת" after a date move: the row keeps its line.
  assert.equal(rowsFollowingDate([{ days: [6], start: '09:00', end: '12:00', note: 'x' }], '2026-12-12', '2026-12-15')[0].note, 'x');
});

test('a block\'s line is cut at 80, never through an emoji', () => {
  assert.equal(DIARY_NOTE_MAX, 80);
  const long = diaryBlocksFromRows([{ days: [1], start: '08:00', end: '09:00', note: 'א'.repeat(120) }], '2026-12-10', 'once');
  assert.equal(long.entries[0].notes, 'א'.repeat(80));
  assert.equal(diaryNote('x'.repeat(80)), 'x'.repeat(80));
  assert.equal(diaryNote(`  ${'x'.repeat(80)}  `), 'x'.repeat(80));
  // An emoji is two UTF-16 units; one that straddles the cap goes whole.
  assert.equal(diaryNote('x'.repeat(79) + '🧹yy'), 'x'.repeat(79));
  assert.equal(diaryNote('x'.repeat(78) + '🧹yy'), 'x'.repeat(78) + '🧹');
  assert.equal(diaryNote(undefined), '');
  // The rules' bound stays 500: an entry from before 9.12 with longer notes is
  // still read, and its hours still published.
  const old = { ...base, date: '2026-11-24', notes: 'n'.repeat(300) };
  assert.equal(diaryEntryProblem(old), null);
  assert.equal(diaryBusySlots([old], '2026-11-24', 1).filter((s) => !s.every).length, 1);
});

test('a block is titled by its line; an older entry by its name and line; empty for the screen\'s own word', () => {
  const titleOf = (e) => diaryAgenda([], [e], '2026-12-20', 7).days[0].items[0];
  const block = { id: 'n1', clientName: DIARY_BLOCK_NAME, date: '2026-12-21', startTime: '09:00', hours: 3, repeat: 'once' };
  // A new block with its line, and without one.
  assert.equal(titleOf({ ...block, notes: 'ניקיון אצל משפחת כהן, נתניה' }).title, 'ניקיון אצל משפחת כהן, נתניה');
  assert.equal(titleOf(block).title, '');
  assert.equal(titleOf({ ...block, notes: '   ' }).title, '');
  // From before 9.12: a client's name alone, and a name with notes.
  assert.equal(titleOf({ ...block, clientName: 'דנה' }).title, 'דנה');
  assert.equal(titleOf({ ...block, clientName: 'דנה', notes: 'קומה 3, בלי מעלית' }).title, 'דנה · קומה 3, בלי מעלית');
  // Old notes over several lines read as one.
  assert.equal(titleOf({ ...block, clientName: 'דנה', notes: 'קומה 3\nבלי מעלית ' }).title, 'דנה · קומה 3 בלי מעלית');
  // Still a private item, its visit as it was.
  const it = titleOf({ ...block, notes: 'x' });
  assert.equal(it.kind, 'private');
  assert.equal(it.visit.notes, 'x');
  // App jobs keep their client's name as the title.
  const a = diaryAgenda([{ id: 'b', status: 'confirmed', bookingDate: '2026-12-21', startTime: '13:00', hours: 2, clientName: 'רון' }], [], '2026-12-20', 7);
  assert.equal(a.days[0].items[0].title, 'רון');
});

test('the busy hours a client sees never carry a block\'s line', () => {
  const secret = 'ניקיון אצל משפחת כהן, נתניה';
  const r = diaryBlocksFromRows([{ days: [0, 1, 2], start: '08:00', end: '11:00', note: secret }], '2026-12-20', 'weekly');
  const entries = r.entries.map((e, i) => ({ ...e, id: `s${i}`, clientName: DIARY_BLOCK_NAME }));
  const slots = diaryBusySlots([...entries, { ...base, date: '2026-12-22', notes: secret }], '2026-12-20');
  assert.ok(slots.length > 0);
  for (const s of slots) assert.deepEqual(Object.keys(s).sort(), ['date', 'e', ...(s.every ? ['every'] : []), 'from', 'p', 's', 'until']);
  const json = JSON.stringify(slots);
  assert.ok(!json.includes(secret) && !json.includes('נתניה') && !json.includes('משפחת כהן'));
});

test('the diary\'s form: a line in every block, in every language, hers alone', () => {
  const dict = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  const words = dict.slice(dict.indexOf('const DIARY_NOTE_TEXT'), dict.indexOf('for (const L of Object.keys(DIARY_NOTE_TEXT))'));
  assert.ok(dict.includes('for (const L of Object.keys(DIARY_NOTE_TEXT)) Object.assign((translations as any)[L], DIARY_NOTE_TEXT[L]);'), 'wired');
  for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
    const m = new RegExp(`\\n  ${L}: \\{ diaryNoteLabel: '([^']+)', diaryNotePlaceholder: '([^']+)' \\},`).exec(words);
    assert.ok(m, `${L}: both words`);
    // The lock is drawn by the screen, not written into the words.
    assert.ok(!m[1].includes('🔒') && m[2].length < DIARY_NOTE_MAX, L);
  }
  assert.ok(words.includes("he: { diaryNoteLabel: 'מה יש לך בחסימה הזאת?', diaryNotePlaceholder: 'לדוגמה: ניקיון אצל משפחת כהן, נתניה' }"));

  const screen = readFileSync(new URL('../app/diary.tsx', import.meta.url), 'utf8');
  // One line, capped at DIARY_NOTE_MAX — or at an older entry's longer notes,
  // so opening one never cuts them.
  assert.match(screen, /const noteCap = Math\.max\(DIARY_NOTE_MAX, form\?\.noteWas\.length \?\? 0\);/);
  assert.match(screen, /maxLength=\{noteCap\}/);
  // "+ הוספת חסימה נוספת": the last row's hours, with no line of its own.
  assert.match(screen, /\{ \.\.\.f\.rows\[f\.rows\.length - 1\], days: \[\], note: '' \}/);
  // An edit writes the line only once she changed it.
  assert.match(screen, /const notes = note === form\.noteWas \? \{\} : \{ notes: /);
  // The week names a block by its line, the day as well, each with its own word when there is none.
  assert.match(screen, /it\.kind === 'private' \? \(it\.title \|\| \(tt\.diaryBlockLabel \?\? 'חסום'\)\)/);
  assert.match(screen, /it\.kind === 'private' \? \(it\.title \|\| \(tt\.diaryPrivateTitle \?\? 'עבודה פרטית'\)\)/);
  // Never into a log: logError is given the error alone.
  for (const m of screen.matchAll(/logError\(([^)]*)\)/g)) assert.ok(!/note/i.test(m[1]), m[0]);
});

// 1.1.2027: on two lines a name broke in the middle of a word, in a column of 37 points.
test('the week: a name keeps its words whole, the first and the rest of it, each on a line that ends in "…" when it has no room; other words wrap as they did', () => {
  const screen = readFileSync(new URL('../app/diary.tsx', import.meta.url), 'utf8');
  const lines = cut(screen, 'const text = { fontSize: 9,', 'const ownWay = !!name && pinDirection(it.title) === it.title;\n', 'how a name is taken apart');
  const jsx = cut(screen, '{name ? (\n', 'numberOfLines={2}>{label}</T>}', 'what the column shows');
  const shown = (it, label) => {
    const all = [...elements(screenPart(`${lines}\nconst x = <>${jsx}</>;`, 'x', { it, label, look: { fg: 'ink' }, pinDirection, T: 'T', View: 'View' }))];
    const row = all.find((e) => e.type === 'View')?.props.style;
    return { texts: all.filter((e) => e.type === 'T').map((e) => [wordsOf(e), e.props.numberOfLines]), row: row && [row.flexDirection, row.justifyContent, row.flexWrap] };
  };
  const own = ['row-reverse', 'flex-start', 'wrap'], other = ['row', 'flex-end', 'wrap'];
  setTrLang('he');
  assert.deepEqual(shown({ kind: 'app', status: 'confirmed', title: 'אלכסנדרה בן דוד' }), { texts: [['אלכסנדרה', 1], ['בן דוד', 1]], row: own });
  assert.deepEqual(shown({ kind: 'app', status: 'done', title: 'Konstantinos' }), { texts: [['Konstantinos', 1]], row: other });
  assert.deepEqual(shown({ kind: 'private', title: 'משפחת כהן' }), { texts: [['משפחת', 1], ['כהן', 1]], row: own });
  setTrLang('ru');
  assert.deepEqual(shown({ kind: 'app', status: 'confirmed', title: 'Иван Петров' }).row, own, 'the whole page is turned round there');
  assert.deepEqual(shown({ kind: 'app', status: 'confirmed', title: 'שרה לוי' }).row, other);
  setTrLang('he');
  for (const [it, label] of [[{ kind: 'app', status: 'pending', title: 'שרה לוי' }, 'לאישור'], [{ kind: 'free', title: '' }, 'פנוי'], [{ kind: 'private', title: '' }, 'חסום']]) {
    assert.deepEqual(shown(it, label), { texts: [[label, 2]], row: undefined });
  }
});

test('a job past midnight: its bar stops at the grid\'s last hour, and its time says the next day', () => {
  // 11:00 + 15 hours ends 02:00 the next day: drawn to 24:00, square at its foot.
  assert.deepEqual(diarySpan({ startTime: '11:00', hours: 15 }, 24 * 60), { s: 660, e: 1560, shown: 1440, cut: true, end: '02:00 +1' });
  // 20:00 + 12 (the latest a direct booking or a post may start, the longest it may be).
  assert.deepEqual(diarySpan({ startTime: '20:00', hours: 12 }), { s: 1200, e: 1920, shown: 1440, cut: true, end: '08:00 +1' });
  // Ending at midnight exactly is today's 24:00, not cut and not the next day.
  assert.deepEqual(diarySpan({ startTime: '18:00', hours: 6 }, 24 * 60), { s: 1080, e: 1440, shown: 1440, cut: false, end: '24:00' });
  // Within the day: as before, the grid's end changes nothing.
  assert.deepEqual(diarySpan({ startTime: '09:30', hours: 2.5 }, 20 * 60), { s: 570, e: 720, shown: 720, cut: false, end: '12:00' });
  // A grid that ends sooner stops the bar there too; never before it starts.
  assert.equal(diarySpan({ startTime: '19:00', hours: 3 }, 20 * 60).shown, 1200);
  assert.equal(diarySpan({ startTime: '21:00', hours: 1 }, 20 * 60).shown, 1260);
  // Two days on (a document written by hand): "+2".
  assert.equal(diarySpan({ startTime: '23:00', hours: 26 }).end, '01:00 +2');
  assert.deepEqual(diarySpan({ startTime: '10:00', hours: Number.NaN }), { s: 600, e: 600, shown: 600, cut: false, end: '10:00' });

  // Both screens draw the bar to `shown` and say `end` — no bar runs on below the grid.
  const app = readFileSync(new URL('../app/diary.tsx', import.meta.url), 'utf8');
  assert.equal((app.match(/diarySpan\(it, endH \* 60\)/g) || []).length, 2);
  assert.doesNotMatch(app, /top\(s \+ it\.hours \* 60\)/);
  assert.match(app, /\$\{it\.startTime\}–\$\{end\}/);
});

// 1.1.2027: a client could order hours she had blocked further than eight weeks ahead.
test('blocked hours are published however far they are, and a block that repeats without an entry for each date', () => {
  const today = '2027-01-01', one = (o) => diaryBusySlots([{ ...base, skip: undefined, repeat: 'once', ...o }], today);
  const days = (slots) => slots.map((s) => `${s.date}${s.every ? ` +${s.every}` : ''}`);
  for (const date of ['2027-03-12', '2027-09-09', '2028-12-31']) assert.deepEqual(days(one({ date })), [date]);
  assert.deepEqual(days(one({ date: '2026-12-30' })), [], 'over');
  // Every other week, from far ahead: the first date of it, and on from there.
  assert.deepEqual(days(one({ date: '2027-06-02', repeat: 'biweekly' })), ['2027-06-02 +14']);
  const weekly = one({ date: '2027-01-06', repeat: 'weekly' });
  assert.deepEqual([weekly.length, days(weekly).at(-2), days(weekly).at(-1)], [9, '2027-02-24', '2027-03-03 +7']);
  // A date she took off stays off, even past the eight weeks: written out until it has gone by.
  const off = days(one({ date: '2027-01-06', repeat: 'weekly', skip: ['2027-03-10'] }));
  assert.ok(off.includes('2027-03-03') && !off.some((d) => d.startsWith('2027-03-10')) && off.at(-1) === '2027-03-17 +7', String(off));
});

test('the list stays inside what the rules take: the furthest blocks give way, never a job', () => {
  const block = (i) => ({ date: addDays('2027-01-02', i), s: 600, e: 660, p: 1 }), jobs = [{ date: '2027-01-03', s: 1, e: 2 }, { date: '2040-01-01', s: 1, e: 2 }];
  const fits = slotsThatFit([jobs[0], ...Array.from({ length: 1005 }, (_, i) => block(i)), jobs[1]]);
  assert.equal(fits.length, SLOTS_MAX);
  assert.deepEqual([fits[0], fits.at(-1), fits.at(-2)], [jobs[0], jobs[1], block(997)]);
  const few = [block(1), jobs[0]];
  assert.equal(slotsThatFit(few), few);
  // Her own page and her phone both publish through it.
  for (const [f, re] of [['../app/home.tsx', /slotsThatFit\(\[\.\.\.own\.busy, \.\.\.diary\.slots\]/], ['../lib/herHours.ts', /slotsThatFit\(busy\)/]]) assert.match(readFileSync(new URL(f, import.meta.url), 'utf8'), re);
});

test('the dates of a repeating block written out, for a regular cleaning\'s many', () => {
  const [a, b] = [{ date: '2027-03-03', s: 540, e: 720, p: 1, every: 14 }, { date: '2027-01-05', s: 1, e: 2 }];
  const all = everyDate([a, b, null]);
  assert.deepEqual([all[0], all.at(-2), all.at(-1)], [a, b, null]);
  assert.deepEqual(all.slice(1, 3), [{ date: '2027-03-17', s: 540, e: 720, p: 1 }, { date: '2027-03-31', s: 540, e: 720, p: 1 }]);
  assert.ok(all.at(-3).date >= '2028-05-20', all.at(-3).date);
});
