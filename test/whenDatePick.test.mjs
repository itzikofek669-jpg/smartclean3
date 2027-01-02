// The "when" card and "ניקיון בזמן שלך" as changed on 22.12.2026 (Ofek, from
// the mockups): a calendar day opens the post form at once (lib/whenDatePick),
// the form starts with the day and the hours and shows the service types open,
// its waiting jobs are called what they are, and the past-bookings band shows
// only with something to book again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { bringUp, datePickStart, DATE_PICK_HOUR, DATE_PICK_HOURS } from '../.tsbuild/whenDatePick.mjs';
import { formHours } from '../.tsbuild/rooms.mjs';
import { formServices } from '../.tsbuild/orderMemory.mjs';
import { busyWindowsOn, workingHoursVerdict } from '../.tsbuild/cleanerTraits.mjs';
import { offOn } from '../.tsbuild/orderFacts.mjs';
import * as urgentRequest from '../.tsbuild/urgentRequest.mjs';

const home = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
const between = (from, to) => {
  const a = home.indexOf(from);
  assert.ok(a >= 0, `found: ${from}`);
  const b = home.indexOf(to, a + from.length);
  assert.ok(b > a, `found after it: ${to}`);
  return home.slice(a, b);
};

test('a calendar day opens on 10:00 for two hours, moved into the day', () => {
  assert.equal(DATE_PICK_HOUR, 10);
  assert.equal(DATE_PICK_HOURS, 2);
  // Any other day: the board's 06:00–20:00.
  assert.deepEqual(datePickStart({ lo: 6, hi: 20 }), { h: 10, n: 2 });
  // Today is the same 10:00, moved into what is left of it — as the website's
  // calendarPostStart does (22.12.2026: the app opened early today on its first
  // hour, 09:00 at 07:40, where the website said 10:00).
  assert.deepEqual(datePickStart({ lo: 9, hi: 20 }), { h: 10, n: 2 }, 'early today: 10:00, as on the website');
  assert.deepEqual(datePickStart({ lo: 8, hi: 20 }), { h: 10, n: 2 });
  assert.deepEqual(datePickStart({ lo: 10, hi: 20 }), { h: 10, n: 2 });
  assert.deepEqual(datePickStart({ lo: 15, hi: 20 }), { h: 15, n: 2 }, 'past 10:00: the first hour still open');
  assert.deepEqual(datePickStart({ lo: 20, hi: 20 }), { h: 20, n: 2 }, 'the last start of the day');
  // A range that ends before 10:00 (not one the card makes, but the rule holds).
  assert.deepEqual(datePickStart({ lo: 6, hi: 9 }), { h: 9, n: 2 });
  for (let lo = 6; lo <= 20; lo++) {
    const { h, n } = datePickStart({ lo, hi: 20 });
    assert.equal(h, Math.max(lo, 10), `10:00 or the first open hour after it (${lo})`);
    assert.ok(h >= lo && h <= 20, `start inside the range (${lo})`);
    assert.ok(n >= 1 && h + n <= 22, `ends by 22:00 (${lo})`);
  }
});

test('a length of the client\'s own (the rooms pressed last) starts at the same hour and still ends by midnight', () => {
  assert.deepEqual(datePickStart({ lo: 7, hi: 20 }, 5), { h: 10, n: 5 });
  assert.deepEqual(datePickStart({ lo: 20, hi: 20 }, 5), { h: 20, n: 4 });
  assert.deepEqual(datePickStart({ lo: 14, hi: 20 }, 4), { h: 14, n: 4 });
  // Half hours are not cut in the middle, and never less than one.
  assert.equal(datePickStart({ lo: 22, hi: 22 }, 5).n, 2);
  assert.ok(datePickStart({ lo: 23, hi: 23 }, 5).n >= 1);
});

test('the rooms and the hours: a form keeps what was pressed in it, and every reset goes back to "nothing pressed"', () => {
  // `undefined` is "nothing said yet": the rooms pressed last are lit, with their
  // hours. A reset to `null` or to 2 would say "none" or "two hours" instead.
  const said = {
    setPickedRooms: ['undefined', 'r'],
    setPickedHours: null, setUrgentRooms: ['undefined', 'r', 'roomsOf(sent?.rooms) ?? (edit ? null : undefined)'], setUrgentHours: null,
  };
  for (const [set, allowed] of Object.entries(said)) {
    const calls = [...home.matchAll(new RegExp(`\\b${set}\\(((?:[^()]|\\([^()]*\\))*)\\)`, 'g'))].map((m) => m[1].trim());
    assert.ok(calls.filter((c) => c === 'undefined').length >= 1, `${set}: reset to nothing pressed`);
    for (const c of calls) {
      assert.ok(!['null', '2', '0', 'FORM_HOURS', ''].includes(c), `${set}(${c})`);
      if (allowed) assert.ok(allowed.includes(c), `${set}(${c})`);
    }
  }
  // After the send, the close, the cancel of a waiting request and "found".
  assert.equal(home.split('setPickedHours(undefined); setPickedRooms(undefined);').length - 1, 2);
  assert.match(home, /const resetUrgentChoices = \(\) => \{ setUrgentServiceTypes\(undefined\); setUrgentMaxPrice\(undefined\); setUrgentRooms\(undefined\); setUrgentAddress\(undefined\); \};/);
  assert.match(home, /setUrgentHours\(undefined\); setUrgentRooms\(undefined\);/);
  // The "when" card as well, once what was chosen on it has gone out.
  assert.match(home, /setWhenPick\(null\); setWhenLen\(null\);\n/);
  assert.match(home, /onPosted=\{edited => \{ if \(!edited\) \{ setWhenPick\(null\); setWhenLen\(null\); \}/);
  // …and every press is kept, in the three forms.
  assert.equal([...home.matchAll(/<RoomsRow [^\n]*rememberRooms\(r\);/g)].length, 3);
  assert.equal(home.split('<RoomsRow ').length - 1, 3);
});

test('the day on the card is let go once it has passed, also in an app left open overnight (31.12.2026)', () => {
  const js = ts.transpileModule(`function card(nowMs, whenPick, whenHour) { let pick = whenPick, hour = whenHour; const setWhenPick = (x) => { pick = x; }, setWhenHour = (x) => { hour = x; };
    ${between('const whenNow = israelNow(', '// Past the last start of a direct booking')} return [pick?.ymd ?? null, hour, whenOn]; }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const ymdOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const card = new Function('israelNow', 'ymdOf', 'urgentFirstSlot', 'URGENT_FIRST_START_HOUR', 'URGENT_LAST_START_HOUR', 'BOARD_FIRST_HOUR', 'MAX_BOOKING_HOUR', 'C', `${js} return card;`)(
    (d) => d, ymdOf, urgentRequest.urgentFirstSlot, 7, 22, 6, 20, {});
  const at = (day, h, m = 0) => new Date(2027, 0, day, h, m).getTime();
  assert.deepEqual(card(at(5, 9), { urgent: true, ymd: '2027-01-05' }, 14), ['2027-01-05', 14, true]);
  assert.deepEqual(card(at(6, 0, 1), { urgent: true, ymd: '2027-01-05' }, 14), [null, 14, false], 'let go as it is seen');
  assert.deepEqual(card(at(6, 0, 1), { urgent: true, ymd: '2027-01-06' }, 14), ['2027-01-06', 14, true], 'tomorrow is today now, the same day');
  // What is drawn is on the minute, and again as the app comes back.
  assert.match(home, /const nowMs = useNow\(\);/);
});

test('"תאריך אחר" opens the post form on its day and leaves the card at rest', () => {
  const cal = between('<CalendarPicker\n        key={whenCalOpen', 'onClose={() => setWhenCalOpen(false)}');
  assert.ok(!cal.includes('setWhenPick({ urgent: false'), 'the card is not turned on for a calendar day');
  assert.ok(!home.includes('setWhenPick({ urgent: false'), 'nowhere');
  assert.match(cal, /const range = whenRangeOf\(\{ urgent: false, ymd \}\);/, 'the day\'s own board range');
  assert.match(cal, /setWhenPick\(null\);/, 'a today or tomorrow chosen before is let go');
  // The hour only: the length is the form's own — the rooms pressed last, or two hours (23.12.2026).
  assert.match(cal, /openPostJobAt\(\{ ymd, h: datePickStart\(range\)\.h, seq: Date\.now\(\) \}\)/);
  assert.match(cal, /else openNewPostJob\(\);/, 'a day no longer open: the form without a preset');
  assert.match(cal, /openInTurn\(\(\) => \{/, 'once the calendar has faded (iOS drops a sheet presented over a leaving modal)');
  // No blue row and no chosen date chip any more: the send row is the urgent one.
  assert.ok(!home.includes('whenIsDateChip'), 'the date chip is never chosen');
  assert.match(home, /\{whenOn && whenPick && whenUrgent && !urgentWaitShown && \(/);
  assert.ok(!home.includes("tw.whenPostRow ??"), 'the blue "post" row is gone');
});

test('the "when" card is a filled blue card with white chips', () => {
  const card = between('const whenCard = myRole !== \'client\' && !visitor ? null : (', '{/* What the header buttons used to lead back to');
  assert.match(card, /<LinearGradient colors=\{\['#2E7CC4', '#185FA5'\]\}/);
  assert.match(card, /<MaterialIcons name="calendar-month"/, 'a calendar before the title');
  assert.match(card, /accessibilityElementsHidden importantForAccessibility="no-hide-descendants"/, 'and hidden from screen readers');
  assert.match(card, /fontSize: 18, fontWeight: '900', color: '#fff'/, 'the title white and bigger');
  // Readable in high contrast too: nothing in the card takes a C.* colour,
  // which turns black there (the steppers keep their own white boxes).
  assert.ok(!/C\.(textDark|textSub|blueBorder|grayBorder|grayBg|blue)\b/.test(card), 'no palette colour on the blue');
  const chips = between('const whenChipStyle = ', 'const whenIsTodayChip');
  assert.match(chips, /backgroundColor: on \? '#7C3AED' : off \? 'rgba\(255,255,255,0\.55\)' : '#FFFFFF'/);
  assert.match(chips, /color: on \? '#fff' : off \? TEXT\.grey : rest/);
  assert.ok(!/C\./.test(chips), 'fixed colours only');
  assert.match(card, /whenChipText\(whenIsTodayChip, !whenTodayUrgentOpen, '#7C3AED'\)/, 'today purple');
  assert.match(card, /whenChipText\(whenIsTomorrowChip, false, '#7C3AED'\)/, 'tomorrow purple');
  assert.match(card, /whenChipText\(false, false, '#185FA5'\)\}>\{tw\.whenOtherDate \?\? 'תאריך אחר'\}/, 'another date blue');
});

test('the past-bookings band shows only with something to book again, once loaded', () => {
  assert.match(home, /const hasRebookable = React\.useMemo\(\n\s+\(\) => bookingsState !== 'loading' && hadACleaning\(againBookings\) && rebookableBookings\(againBookings, new Set\(\)\)\.length > 0,/,
    'the same list the rebook window opens on');
  assert.match(home, /\{!whenOn && myRole === 'client' && hasRebookable \? \(/);
  const band = between("{!whenOn && myRole === 'client' && hasRebookable ? (", ') : null}');
  assert.match(band, /backgroundColor: '#FFFFFF'/, 'white, so the blue card leads');
  assert.ok(!band.includes('LinearGradient'), 'no longer a blue gradient');
});

test('"ניקיון בזמן שלך" starts with the day and the hours, with the service types open', () => {
  const form = between('function PostJobModal(', '\nfunction ');
  assert.match(form, /const \[svcOpen, setSvcOpen\] {3}= useState\(true\);/, 'open by default');
  assert.match(form, /if \(visible\) \{ setWantsAnother\(false\); setSvcOpen\(true\); \}/, 'and on every opening');
  assert.ok(!form.includes('setSvcOpen(false)'), 'not folded away after posting');
  const body = form.slice(form.indexOf('<ScrollView ref={formScrollRef}'));
  const day = body.indexOf("(t as any).dateLabel ?? 'תאריך'");
  const jobs = body.indexOf('{!ej && (openJobs?.length ?? 0) > 0 && (');
  const svc = body.indexOf("(t as any).serviceTypeLabel ?? 'סוג ניקיון'");
  const rooms = body.indexOf('roomsApply(types) && <RoomsRow');
  const recur = body.indexOf('<RecurBox value={jobRecurring}');
  assert.ok(day > 0 && jobs > 0 && svc > 0 && rooms > 0 && recur > 0, 'all found');
  assert.ok(day < jobs && jobs < svc && svc < rooms && rooms < recur, 'day → waiting jobs → service types → rooms → frequency');
  assert.match(body, /\(t as any\)\.whenStartLbl \?\? 'שעת התחלה'/, 'the card\'s words for the start');
  assert.match(body, /\(t as any\)\.whenLenLbl \?\? 'כמה שעות'/, 'and for the length');
  assert.ok(!body.includes("(t as any).timeLabel ?? 'שעה'"), 'not the bare "שעה"');
});

test('the form\'s waiting jobs are called what they are, not "past bookings"', () => {
  const form = between('function PostJobModal(', '\nfunction ');
  assert.ok(!form.includes('prevBookingsShort'), '"הזמנות קודמות (N)" is gone');
  assert.match(form, /openJobs!\.length === 1\n\s+\? \(\(t as any\)\.whenJobsWaitOne \?\? 'עבודה שפרסמת ממתינה לנותן שירות'\)/);
  assert.match(form, /String\(\(t as any\)\.whenJobsWaitMany \?\? '\{n\} עבודות שפרסמת ממתינות'\)\.replace\('\{n\}', String\(openJobs!\.length\)\)/);
});

test('the texts the change uses are in all seven languages', () => {
  const tr = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  for (const k of ['whenJobsWaitOne', 'whenJobsWaitMany', 'whenStartLbl', 'whenLenLbl', 'whenOtherDate', 'whenTitle', 'whenToAll', 'whenPickSelf', 'whenPickHow']) {
    assert.equal((tr.match(new RegExp(`\\b${k}: '`, 'g')) ?? []).length, 7, k);
  }
});

test('one provider at the time on the card: the length is of the kinds her form opens on, while she is free for all of it', () => {
  // His last order was windows, two hours; her form opens on a regular cleaning of four rooms (30.12.2026).
  const REGULAR = 'ניקיון רגיל', GLASS = 'חלונות';
  const src = `${between('const whenFreeVerdict = (', '\n  };\n')}\n  };\n${between('const bookAtChosen = (', '\n  };\n')}\n  };\nreturn bookAtChosen;`;
  const js = ts.transpileModule(src.replace(/return bookAtChosen;$/, ''), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const book = (her, { picked = null, hour = 10, kinds = [GLASS], rooms = '4' } = {}) => {
    let slot;
    const env = {
      datePickStart, formHours, formServices, workingHoursVerdict, busyWindowsOn, offOn, whenTodayYmd: '2027-01-04', visitor: false, homeRooms: rooms, lastKinds: kinds, whenHour: hour, whenS0: hour * 60, whenLenPicked: picked, whenLen: formHours(picked, rooms, formServices(undefined, kinds)),
      whenPick: { ymd: '2027-01-05' }, whenDay: new Date(2027, 0, 5), setPrebookData: () => {}, setBooking: () => {}, setBookingPreset: (x) => { slot = x; },
    };
    new Function('env', `with (env) { ${js} return bookAtChosen; }`)(env)({ available: true, availabilitySet: false, types: [REGULAR], ...her });
    assert.deepEqual([slot.date, slot.s, slot.exact], ['2027-01-05', hour * 60, true]);
    return (slot.e - slot.s) / 60;
  };
  const four = formHours(undefined, '4', [REGULAR]), windows = formHours(undefined, '4', [GLASS]);
  assert.ok(four > windows);
  assert.equal(book({}), four);
  assert.equal(book({ types: [REGULAR, GLASS] }), windows, 'she does his windows: as on the card');
  assert.equal(book({}, { picked: 3 }), 3, 'picked on the card: his own');
  // She has a cleaning after what the card asked of her: no longer than that.
  assert.equal(book({ busySlots: [{ date: '2027-01-05', s: 12 * 60 + 30, e: 15 * 60 }] }), windows);
  assert.equal(book({}, { hour: 20, rooms: '5+' }), 4, 'not past midnight');
});

// 1.1.2027: in large letters, on a small phone or under the banner of a cleaning, the purple row was below the screen.
test('a day is chosen: the list goes up by what is missing of the purple row, and stays when all of it is seen', () => {
  const at = (y, height) => ({ measureInWindow: (say) => say(0, y, 360, height) });
  const moved = (row, list, scrolled = 0) => { const out = []; bringUp(row, list, scrolled, (to) => out.push(to)); return out; };
  const list = at(200, 500); // it ends at 700
  assert.deepEqual(moved(at(760, 80), list), [150], 'below the screen');
  assert.deepEqual(moved(at(660, 80), list, 40), [90], 'its foot alone, in a list that was scrolled');
  assert.deepEqual(moved(at(600, 80), list), [], 'seen whole');
  assert.deepEqual([moved(null, list), moved(at(760, 80), null), moved(at(0, 0), list), moved(at(760, 80), at(0, 0))], [[], [], [], []], 'not on the screen, or not drawn yet');
  // Home asks for it when a day is chosen, of the row and the list themselves.
  const ask = between('const urgentRowRef = ', '[whenDayOn]);');
  assert.match(ask, /whenDayOn = whenOn \? whenPick\.ymd : ''/);
  assert.match(ask, /bringUp\(urgentRowRef\.current, flatListRef\.current\?\.getNativeScrollRef\(\)/);
  assert.match(between('{whenOn && whenPick && whenUrgent && !urgentWaitShown && (', 'onPress='), /ref=\{urgentRowRef\}/);
  assert.match(home, /onScroll=\{\(e\) => \{ listScrolled\.current = e\.nativeEvent\.contentOffset\.y; \}\}/);
});

// Ofek, 2.1.2027: "I want the words of 'want to choose a cleaner yourself' in the middle".
test('the two lines above the list are in the middle', () => {
  for (const k of ['whenPickSelf', 'whenPickHow']) assert.match(home, new RegExp(`textAlign: 'center' \\}\\}>\\{tw\\.${k} `), k);
});
