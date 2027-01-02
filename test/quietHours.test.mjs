/**
 * What is said of the alerts on a holiday, and under a chat (lib/quietHours, lib/chatHours,
 * lib/urgentNight; Ofek, 2.1.2027). The same file in both products: the modules are the same too.
 * That a chat rings as the server does is in the website's test/chatHours.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { alertsBackTo, chatHours, chatNote, holidayStrip, metBefore } from '../.tsbuild/chatHours.mjs';
import { alertsBack, clockOf, dayNumber, daysAhead, holidayNow, momentWords, quietHours, ringsNow } from '../.tsbuild/quietHours.mjs';
import { nightRowKey, quietNoteKey, quietNoteText, quietWaitKey } from '../.tsbuild/urgentNight.mjs';
import { urgentReach } from '../.tsbuild/urgentReach.mjs';
import { dictionary } from '../scripts/shared-texts.mjs';

const web = fileURLToPath(new URL('../src/lib', import.meta.url));
const words = await dictionary(existsSync(web) ? web : fileURLToPath(new URL('../lib', import.meta.url)));
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];
const he = words.he;

/** 'day.month hour[:minute]' of 2027, on Israel's wall clock. */
const at = (s) => { const [d, mo, h, m = 0] = s.split(/[. :]/).map(Number); return new Date(2027, mo - 1, d, h, m); };
// Passover is on Thursday the 22nd of April; Shavuot on Friday the 11th of June; Rosh Hashana on Saturday the 2nd and Sunday the 3rd of October.
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const sets = (days, start, end, more = {}) => ({ availabilitySet: true, availability: Object.fromEntries(days.map((d) => [d, { active: true, start, end }])), ...more });
const EVER = sets(DAYS, 6, 23, { pushOffHours: true });   // at any hour she could set, and the switch

test('a holiday is quiet as Shabbat is, from its eve at 16:00 to 20:00 on it, and in it nobody is rung whatever she set', () => {
  for (const [when, silent, quiet] of [
    ['21.4 15:59', false, false], ['21.4 16', true, true], ['21.4 23', true, true], ['22.4 3', true, true], ['22.4 12', true, true], ['22.4 19:59', true, true],
    ['22.4 20', false, true], ['23.4 7:59', false, true], ['23.4 8', false, false], ['20.4 16', false, false],
    ['1.10 15:59', false, false], ['2.10 20', true, true], ['3.10 12', true, true], ['3.10 20', false, true], ['4.10 8', false, false],
  ]) {
    assert.deepEqual([holidayNow(at(when)), quietHours(at(when))], [silent, quiet], when);
    if (silent) for (const job of [undefined, '2027-04-22', '2027-04-23', '2027-10-03']) assert.equal(ringsNow(EVER, at(when), job), false, when);
  }
  // Right before it and right after it, by her hours as ever.
  assert.deepEqual(['21.4 15:59', '22.4 20', '22.4 22:59', '22.4 23'].map((when) => ringsNow(EVER, at(when))), [true, true, true, false]);
  const slot = { dateStr: '2027-04-22', startTime: '18:00', hours: 2, maxPrice: 0, services: [] };
  assert.deepEqual(['21.4 15', '21.4 17'].map((when) => urgentReach(EVER, 1, slot, at(when))), ['ring', 'board'], 'on her board all the same');
});

test('when the alerts come back: at 08:00 of the next day that is neither a Saturday nor a holiday', () => {
  const back = (when) => { const m = alertsBack(at(when)); return [m.day - dayNumber(at(when)), m.hour]; };
  assert.deepEqual(['21.4 16', '22.4 12', '10.6 17', '11.6 9', '1.10 16', '2.10 12', '3.10 12'].map(back), [[2, 8], [1, 8], [3, 8], [2, 8], [3, 8], [2, 8], [1, 8]]);
  assert.deepEqual([daysAhead('2027-04-22', at('21.4 23')), daysAhead('2027-04-20', at('21.4 0')), daysAhead('מחר', at('21.4 0'))], [1, -1, NaN]);
});

/** One who works from eight on every day but a Saturday: her alerts come back with everybody's. */
const EIGHT = { availabilitySet: true, availability: Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri'].map((d) => [d, { active: true, start: 8, end: 16 }])) };
test('the strip of the home screen: in the silence alone, with when the alerts come back', () => {
  const says = (until, other) => `חג, אין התראות עד ${until}. אפשר להגיב כאן, ${other} יראה כשייכנס לאתר`;
  for (const [when, until] of [
    ['21.4 15:59', null], ['21.4 16', 'יום שישי ב-08:00'], ['22.4 12', 'מחר ב-08:00'], ['22.4 20', null], ['23.4 3', null],
    ['10.6 17', 'יום ראשון ב-08:00'], ['1.10 16', 'יום שני ב-08:00'], ['5.1 21', null], ['9.1 12', null],
  ]) for (const [who, other] of [['client', 'המנקה'], [EIGHT, 'הלקוח']]) assert.equal(holidayStrip(at(when), who, he), until && says(until, other), `${who} ${when}`);
});

test('the note of a form, and of a request that waits, on a holiday: whoever it is for, and a Saturday\'s too', () => {
  const on = (dateStr) => ({ dateStr, startTime: '11:00' });
  for (const her of [undefined, null, {}, EVER]) for (const day of ['2027-04-22', '2027-04-23', '2027-04-24', '']) assert.equal(quietNoteKey(on(day), at('21.4 17'), her), 'quietNoteHoliday');
  // A Friday that is the eve of one: the alerts about that Saturday, which go out on any other, do not.
  assert.deepEqual([quietNoteKey(on('2027-10-16'), at('15.10 17')), quietNoteKey(on('2027-01-09'), at('8.1 17'))], ['quietNoteHoliday', null]);
  assert.deepEqual([quietNoteKey(on('2027-04-23'), at('22.4 20')), quietNoteKey(on('2027-04-23'), at('22.4 20'), EVER), quietNoteKey(on('2027-04-25'), at('23.4 9'))], ['quietNoteJob', null, null]);
  const say = (key, when, her) => quietNoteText(key, he, at(when), her);
  const HOLIDAY = 'חג, אין התראות עד מחר ב-08:00. ';
  assert.deepEqual([say('quietNoteHoliday', '22.4 12', {}), say('quietNoteHoliday', '22.4 12', null), say('quietNoteHoliday', '22.4 12')], [`${HOLIDAY}הבקשה תחכה ברשימה`, `${HOLIDAY}הבקשה תחכה ברשימה`, `${HOLIDAY}הבקשה מופיעה בלוח`]);
  // "Nobody was rung, for it is the quiet hours", as a request is sent: the holiday, when it is one.
  assert.deepEqual([say('quietNoteJob', '22.4 12'), say('quietNoteJob', '20.4 21'), say('quietNoteOrder', '20.4 21', {})], [`${HOLIDAY}הבקשה מופיעה בלוח`, he.quietNoteJob, he.quietNoteOrder]);
  // The row of the card at night: "the others from 08:00" is not so on a holiday.
  const row = (when) => nightRowKey({ dateStr: '2027-04-23', startTime: '11:00' }, at(when));
  assert.deepEqual(['20.4 21', '21.4 21', '22.4 3', '22.4 12', '22.4 21'].map(row), ['whenUrgentRowQuiet', null, null, null, 'whenUrgentRowQuiet']);
});

test('the card of a request that waits, across a holiday: until the morning after it', () => {
  // Sent on the eve at 17:00 in Israel, in summer, for the Sunday after.
  const sent = { createdAt: '2027-04-21T14:00:00.000Z', dateStr: '2027-04-25', startTime: '10:00' };
  const on = (r, iso) => quietWaitKey(r, new Date(iso));
  assert.deepEqual(['2027-04-21T14:00:05.000Z', '2027-04-22T05:00:00.000Z', '2027-04-22T16:59:00.000Z', '2027-04-22T17:00:00.000Z', '2027-04-23T04:59:00.000Z', '2027-04-23T05:00:00.000Z'].map((iso) => on(sent, iso)),
    ['quietNoteHoliday', 'quietNoteHoliday', 'quietNoteHoliday', 'quietNoteJob', 'quietNoteJob', null]);
  // Sent by day on the eve: whoever it suits was rung, and nothing is said of it when the holiday comes in.
  assert.equal(on({ ...sent, createdAt: '2027-04-21T10:00:00.000Z' }, '2027-04-21T14:00:00.000Z'), null);
});

test('under the chat: until when a message rings the other side, when it will, or that it is a holiday', () => {
  const says = (when, who, cleanings = []) => chatNote(at(when), who, cleanings, he);
  const until = (t) => `אפשר לשלוח הודעות עם התראה עד ${t}`;
  const next = (when) => `עכשיו אין התראות על הודעות. הודעה שתישלח תגיע עם התראה ${when}`;
  const holiday = (t, other = 'המנקה') => `חג, אין התראות עד ${t}. אפשר להגיב כאן, ${other} יראה כשייכנס לאתר`;
  const five = DAYS.slice(0, 5);
  const [plain, late, early, weekends] = [sets(five, 9, 18), sets(five, 9, 23), sets(five, 6, 14), sets([...five, 'fri', 'sat'], 9, 21)];
  // In January: Tuesday the 5th, Friday the 8th, Sunday the 10th.
  for (const [when, who, note] of [
    ['5.1 12', 'client', until('20:00')], ['8.1 12', 'client', until('16:00')], ['5.1 22:15', 'client', next('מחר ב-08:00')], ['6.1 3', 'client', next('היום ב-08:00')], ['8.1 17', 'client', next('ביום ראשון ב-08:00')],
    ['5.1 12', plain, until('18:00')], ['5.1 18', plain, next('מחר ב-09:00')], ['6.1 3', plain, next('היום ב-09:00')], ['7.1 19', plain, next('ביום ראשון ב-09:00')],
    ['5.1 22', late, until('23:00')], ['6.1 6', early, until('14:00')], ['5.1 20:30', { ...plain, pushOffHours: true }, until('21:00')], ['5.1 7', { ...plain, pushOffHours: true }, next('היום ב-08:00')],
    ['5.1 12', {}, until('20:00')], ['5.1 21', {}, next('מחר ב-08:00')],
    ['8.1 17', weekends, next('ביום ראשון ב-09:00')],
    ['5.1 12', sets([], 0, 0), he.chatQuietNow],
    ['21.4 12', 'client', until('16:00')], ['21.4 12', late, until('16:00')], ['21.4 17', 'client', holiday('יום שישי ב-08:00', 'הלקוח')], ['22.4 12', 'client', holiday('מחר ב-08:00', 'הלקוח')],
    ['22.4 12', late, holiday('היום ב-20:00')], ['22.4 12', plain, holiday('יום ראשון ב-09:00')], ['22.4 21', late, until('23:00')], ['22.4 21', 'client', next('מחר ב-08:00')],
    ['22.4 12', sets([], 0, 0), he.chatQuietNow],
  ]) assert.equal(says(when, who), note, `${when} ${JSON.stringify(who)}`);
  // On the weekend she hears, in her hours, from those she has a cleaning with then, and from nobody else.
  const job = (bookingDate, status = 'confirmed') => [{ bookingDate, startTime: '11:00', hours: 3, status }];
  assert.deepEqual([says('8.1 17', weekends, job('2027-01-10')), says('9.1 12', weekends, job('2027-01-09', 'pending')), says('9.1 12', weekends, job('2027-01-08')), says('9.1 12', weekends, job('2027-01-09', 'cancelled'))],
    [until('21:00'), until('21:00'), next('מחר ב-09:00'), next('מחר ב-09:00')]);
  // No cleaning that cannot be read counts, and none breaks it.
  for (const bad of [{}, { bookingDate: 'x', startTime: '11:00', status: 'pending' }, { bookingDate: '2027-01-09', status: 'pending' }, { bookingDate: '2027-01-09', startTime: '31:00', status: 'pending' }]) assert.equal(says('9.1 12', weekends, [bad]), next('מחר ב-09:00'));
});

test('under the chat nothing is said while it is not known: her profile, or on the weekend their cleanings', () => {
  for (const who of [null, undefined]) for (const when of ['5.1 12', '22.4 12']) assert.equal(chatNote(at(when), who, [], he), null);
  const weekends = sets(DAYS, 9, 21), plain = sets(DAYS.slice(0, 5), 9, 18);
  // (Asked on a Tuesday evening, one who works on Saturdays is rung on the Wednesday whatever they have with each other.)
  for (const [when, who, known] of [['8.1 12', weekends, false], ['8.1 17', weekends, false], ['9.1 12', weekends, false], ['5.1 12', weekends, true], ['5.1 22', weekends, true], ['8.1 17', plain, true], ['9.1 12', {}, true], ['5.1 22', sets(['sat'], 9, 14), false], ['9.1 12', 'client', true]]) {
    for (const unread of [null, undefined]) assert.equal(chatHours(at(when), who, unread) !== null, known, `${when} ${JSON.stringify(who)}`);
  }
});

test('the words of all of it are there in the seven languages, each with its slot, and a moment is said whole', () => {
  const slots = { quietNoteHoliday: '{until}', quietNoteHolidayJob: '{until}', holidayClient: '{until}', holidayProvider: '{until}', chatRingsUntil: '{time}', chatQuietNow: '', chatQuietNext: '{when}', momentToday: '{time}', momentTomorrow: '{time}' };
  const whole = (l, said, what) => {
    assert.ok(said.trim() && !/[{}]|undefined/.test(said), `${l} ${what}: ${said}`);
    if (l !== 'he') assert.doesNotMatch(said, /[\u0590-\u05FF]/, `${l} ${what} is in Hebrew`);
  };
  for (const l of LANGS) {
    const t = words[l];
    for (const [key, has] of Object.entries(slots)) assert.equal((t[key].match(/\{\w+\}/g) ?? []).join(''), has, `${l}.${key}`);
    for (const key of ['momentOn', 'momentUntil']) {
      assert.deepEqual([t[key].length, new Set(t[key]).size, t[key].every((x) => x.split('{time}').length === 2)], [7, 7, true], `${l}.${key}`);
      // The day of the week is the one the dictionary has elsewhere, whatever its case.
      for (const [d, x] of t[key].entries()) assert.ok(x.toLowerCase().replace(/’/g, "'").includes(t.dayNames[d].toLowerCase().slice(0, 4)), `${l}.${key}: ${x}`);
    }
    for (const when of ['21.4 17', '22.4 12', '10.6 17', '1.10 17']) {
      for (const who of ['client', {}]) whole(l, holidayStrip(at(when), who, t), 'the strip');
      for (const her of [undefined, {}]) whole(l, quietNoteText('quietNoteHoliday', t, at(when), her), 'the note');
    }
    for (const when of ['5.1 12', '5.1 21', '6.1 3', '8.1 17', '22.4 12']) whole(l, chatNote(at(when), 'client', [], t), when);
  }
  const say = (l, m, until) => momentWords({ day: dayNumber(at('5.1 12')) + m, hour: 9.5 }, at('5.1 12'), words[l], until);
  assert.deepEqual([say('he', 0), say('he', 1), say('he', 4), say('he', 4, true), say('he', 5), say('he', 5, true)], ['היום ב-09:30', 'מחר ב-09:30', 'בשבת ב-09:30', 'שבת ב-09:30', 'ביום ראשון ב-09:30', 'יום ראשון ב-09:30']);
  assert.deepEqual([say('en', 5), say('en', 5, true), say('ru', 5, true), say('uk', 3)], ['on Sunday at 09:30', 'Sunday at 09:30', 'в воскресенье в 09:30', 'у п’ятницю о 09:30']);
  assert.deepEqual([8, 9.5, 20, 23.75].map(clockOf), ['08:00', '09:30', '20:00', '23:45']);
});
