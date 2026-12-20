// lib/workDiary — the cleaner's private jobs: their visits, their busy hours,
// the agenda next to her app jobs, and the bounds the rules hold them to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blocksAhead, diaryVisits, diaryBusySlots, diaryAgenda, diaryEntryProblem, addDays, prunedSkip, DIARY_DAYS_PUBLISHED, DIARY_BLOCK_NAME,
  minutesOfTime, timeOfMinutes, weekdayOf, weekStartOf, monthSpanOf, monthGridOf, diaryLanes, diaryGaps, diaryCoveredMinutes, diaryBlocksFromRows, rowsFollowingDate } from '../.tsbuild/workDiary.mjs';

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
  const slots = diaryBusySlots([base], '2026-11-18');
  assert.ok(slots.length >= 7 && slots.length <= 8);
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
