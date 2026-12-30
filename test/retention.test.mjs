// lib/retention — the offer to book the same cleaner again, and the admin
// screens' count of client–cleaner pairs that came back or stopped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canOrderAgain, canPostAgain, nobodyTook, putUpAgain, shouldOfferRebook, pairRetention, repeatRate, levelsNightLine, GONE_AFTER_DAYS } from '../.tsbuild/retention.mjs';

const done = { id: 'b1', status: 'done', clientUid: 'c1', cleanerId: 'k1', bookingDate: '2026-11-10', startTime: '09:00' };

test('book her again is offered after a good rating only', () => {
  assert.equal(shouldOfferRebook(done, 5, [done]), true);
  assert.equal(shouldOfferRebook(done, 4, [done]), true);
  assert.equal(shouldOfferRebook(done, 3, [done]), false);
  assert.equal(shouldOfferRebook(done, 0, [done]), false);
  assert.equal(shouldOfferRebook(done, undefined, [done]), false);
});

test('not while something is already booked with her, nor for a job that is not done', () => {
  const now = new Date('2026-11-18T12:00:00');
  for (const status of ['pending', 'confirmed', 'onway', 'active']) {
    const next = { id: 'b2', status, clientUid: 'c1', cleanerId: 'k1', bookingDate: '2026-11-25', startTime: '09:00' };
    assert.equal(shouldOfferRebook(done, 5, [done, next], now), false, status);
  }
  // A request or a confirmed visit whose hour has gone is not a next visit;
  // one under way is, whatever its date.
  const past = { id: 'b6', clientUid: 'c1', cleanerId: 'k1', bookingDate: '2026-11-01', startTime: '09:00' };
  assert.equal(shouldOfferRebook(done, 5, [done, { ...past, status: 'pending' }], now), true);
  assert.equal(shouldOfferRebook(done, 5, [done, { ...past, status: 'confirmed' }], now), true);
  assert.equal(shouldOfferRebook(done, 5, [done, { ...past, status: 'active' }], now), false);
  // No date at all: nothing says it is over, so it still counts.
  assert.equal(shouldOfferRebook(done, 5, [done, { id: 'b7', status: 'confirmed', cleanerId: 'k1' }], now), false);
  // Something with ANOTHER cleaner, or a cancelled one with her, does not count.
  assert.equal(shouldOfferRebook(done, 5, [done, { id: 'b3', status: 'confirmed', cleanerId: 'k2' }]), true);
  assert.equal(shouldOfferRebook(done, 5, [done, { id: 'b4', status: 'cancelled', cleanerId: 'k1' }]), true);
  // An older document naming her as cleanerUid is the same cleaner.
  assert.equal(shouldOfferRebook(done, 5, [done, { id: 'b5', status: 'pending', cleanerUid: 'k1' }]), false);
  // The current field wins over the old one.
  assert.equal(shouldOfferRebook(done, 5, [done, { id: 'b8', status: 'pending', cleanerId: 'k2', cleanerUid: 'k1' }]), true);
  assert.equal(shouldOfferRebook({ ...done, status: 'active' }, 5, []), false);
  assert.equal(shouldOfferRebook({ ...done, cleanerId: '' }, 5, []), false);
  assert.equal(shouldOfferRebook(null, 5, []), false);
});

// 30.12.2026: "order again" on the cards of the history, as on one nobody answered.
test('"order again" on a card: over, or called off; not where another button says what to do', () => {
  const now = new Date('2026-11-10T14:00:00');
  const can = (o, mine = []) => canOrderAgain({ ...done, hours: 3, ...o }, mine, now);
  const ahead = { bookingDate: '2026-11-25' };
  assert.equal(can({}), true);
  assert.equal(can({ cleanerRating: 1 }), true, 'he decides, and is not asked');
  for (const status of ['confirmed', 'onway', 'active']) assert.equal(can({ status }), true, `${status}, and its hours have gone by`);
  for (const status of ['confirmed', 'onway', 'active']) assert.equal(can({ status, startTime: '13:00' }), false, `${status}, still running`);
  assert.equal(can({ status: 'confirmed', ...ahead }), false);
  for (const status of ['pending', 'expired']) for (const o of [{}, ahead]) assert.equal(can({ status, ...o }), false, `${status}: its card has its own`);
  assert.equal(can({ clientNoShowAt: 'x' }), false, 'never took place');
  assert.equal(can({ cleanerId: '' }), false, 'nobody to order from');
  assert.equal(canOrderAgain(null, [], now), false);
  // Called off by himself: at once.
  assert.equal(can({ status: 'cancelled', cancelledBy: 'client', ...ahead }), true);
  // By her or by the management: somebody else for that hour comes first, until it has gone.
  for (const cancelledBy of ['cleaner', 'admin']) assert.deepEqual([can({ status: 'cancelled', cancelledBy, ...ahead }), can({ status: 'cancelled', cancelledBy })], [false, true], cancelledBy);
  // It is up again ("find me somebody else"): not beside that one.
  const copy = { id: 'b1-r', repostedFrom: 'b1', status: 'pending', ...ahead };
  const off = { status: 'cancelled', cancelledBy: 'client', ...ahead };
  assert.deepEqual([can(off, [copy]), can(off, [{ ...copy, status: 'cancelled' }]), can(off, [{ ...copy, repostedFrom: 'b9' }, null]), can({ ...off, bookingDate: done.bookingDate }, [copy])], [false, true, true, true]);
});

test('"post it again" on a card, of one the provider or the management called off, once and while its hour is ahead', () => {
  const now = new Date('2026-12-30T12:00:00');
  const off = { id: 'b1', status: 'cancelled', cancelledBy: 'cleaner', clientUid: 'c1', cleanerId: 'k1', origin: 'open', bookingDate: '2027-01-05', startTime: '09:00' };
  const may = (o = {}, mine = []) => canPostAgain({ ...off, ...o }, [{ ...off, ...o }, ...mine], now);
  assert.deepEqual([may(), may({ cancelledBy: 'admin' }), may({ origin: 'direct' })], [true, true, true]);
  for (const o of [{ cancelledBy: 'client' }, { cancelledBy: undefined }, { bookingDate: '2026-12-20' }, { status: 'expired' }, { status: 'pending' }, { origin: 'urgent' }, { bookingDate: '' }]) assert.equal(may(o), false, JSON.stringify(o));
  assert.equal(canPostAgain(undefined, [], now), false);
  // Its copy is up, was taken, or was given up in turn: that one's card has it now. He called the copy off himself: here again.
  const copy = { id: 'b1-r', repostedFrom: 'b1', status: 'pending' };
  for (const o of [{}, { status: 'confirmed' }, { status: 'cancelled', cancelledBy: 'cleaner' }]) assert.equal(may({}, [{ ...copy, ...o }]), false, JSON.stringify(o));
  assert.equal(may({}, [{ ...copy, status: 'cancelled', cancelledBy: 'client' }]), true);
  assert.equal(may({}, [{ ...copy, repostedFrom: 'other' }, null]), true);
  // Never two buttons on one card (canOrderAgain).
  for (const o of [{}, { bookingDate: '2026-12-20' }, { cancelledBy: 'client' }]) assert.ok(!(may(o) && canOrderAgain({ ...off, ...o }, [], now)), JSON.stringify(o));
});

test('a job nobody took, and what he put up of it again', () => {
  const now = new Date('2026-12-30T12:00:00');
  const none = { id: 'j1', status: 'expired', clientUid: 'c1', cleanerId: '', open: true, origin: 'open', bookingDate: '2026-12-28', startTime: '09:00' };
  assert.deepEqual([nobodyTook(none, now), nobodyTook({ ...none, status: 'pending' }, now)], [true, true], 'also before the server has closed it');
  for (const o of [{ cleanerId: 'k1' }, { status: 'pending', bookingDate: '2027-01-05' }, { status: 'cancelled' }, { status: 'done' }, { origin: 'urgent' }]) assert.equal(nobodyTook({ ...none, ...o }, now), false, JSON.stringify(o));
  assert.equal(nobodyTook(null, now), false);
  const up = (id, o = {}) => ({ ...none, id, againOf: 'j1', status: 'pending', bookingDate: '2027-01-05', createdAt: '2026-12-30T10:00:00Z', ...o });
  assert.equal(putUpAgain('j1', [none, null, up('j2'), up('j3', { createdAt: '2026-12-30T11:00:00Z' }), up('x', { againOf: 'j9' })]).id, 'j3', 'the last of them');
  // Called off by him, or the old copy of one he edited; one that a provider gave up is still that job.
  assert.equal(putUpAgain('j1', [up('j2', { status: 'cancelled', cancelledBy: 'client' }), up('j3', { status: 'cancelled' })]), undefined);
  assert.equal(putUpAgain('j1', [up('j2', { status: 'cancelled', cancelledBy: 'cleaner' })]).id, 'j2');
  assert.deepEqual([putUpAgain('', [up('j2', { againOf: '' })]), putUpAgain(undefined, [none])], [undefined, undefined]);
});

test('pairs: came back, stopped, stopped after a good rating, too early', () => {
  const now = new Date('2026-11-18T12:00:00');
  const old = '2026-09-01';                 // well over GONE_AFTER_DAYS ago
  const recent = '2026-11-10';
  const rows = [
    // c1+k1: two cleanings → came back
    { id: '1', status: 'done', clientUid: 'c1', cleanerId: 'k1', bookingDate: old, startTime: '09:00' },
    { id: '2', status: 'done', clientUid: 'c1', cleanerId: 'k1', bookingDate: recent, startTime: '09:00' },
    // c2+k1: one cleaning and the next one booked → came back
    { id: '3', status: 'done', clientUid: 'c2', cleanerId: 'k1', bookingDate: old },
    { id: '4', status: 'confirmed', clientUid: 'c2', cleanerId: 'k1', bookingDate: '2026-11-25' },
    // c3+k2: one cleaning long ago, rated 5 → stopped, after a good rating
    { id: '5', status: 'done', clientUid: 'c3', cleanerId: 'k2', bookingDate: old, cleanerRating: 5 },
    // c4+k2: one cleaning long ago, rated 2, and a cancelled one since → stopped
    { id: '6', status: 'done', clientUid: 'c4', cleanerId: 'k2', bookingDate: old, cleanerRating: 2 },
    { id: '7', status: 'cancelled', clientUid: 'c4', cleanerId: 'k2', bookingDate: recent },
    // c5+k3: one cleaning last week → too early
    { id: '8', status: 'done', clientUid: 'c5', cleanerId: 'k3', bookingDate: recent },
    // c6+k3: nothing finished yet → not a pair to count
    { id: '9', status: 'pending', clientUid: 'c6', cleanerId: 'k3', bookingDate: '2026-11-30' },
    // c7+k3: one cleaning long ago, then a request she never answered whose
    // hour went by → stopped, not "came back"
    { id: '11', status: 'done', clientUid: 'c7', cleanerId: 'k3', bookingDate: old },
    { id: '12', status: 'pending', clientUid: 'c7', cleanerId: 'k3', bookingDate: '2026-10-01', startTime: '10:00' },
    // c8+k3: one cleaning long ago, then a confirmed visit never closed → came back
    { id: '13', status: 'done', clientUid: 'c8', cleanerId: 'k3', bookingDate: old },
    { id: '14', status: 'confirmed', clientUid: 'c8', cleanerId: 'k3', bookingDate: '2026-10-01', startTime: '10:00' },
    // c9+k3: one that he says never took place is no first cleaning, and c3+k2: nor is it a second.
    { id: '15', status: 'done', clientUid: 'c9', cleanerId: 'k3', bookingDate: old, clientNoShowAt: 'x' },
    { id: '16', status: 'confirmed', clientUid: 'c3', cleanerId: 'k2', bookingDate: recent, clientNoShowAt: 'x' },
    // Unreadable rows are skipped.
    null, { id: '10', status: 'done', clientUid: '', cleanerId: 'k1' },
  ];
  const r = pairRetention(rows, now);
  assert.deepEqual(r, { pairs: 7, repeat: 3, gone: 3, goneHappy: 1, tooEarly: 1 });
  assert.equal(repeatRate(r), 50);
});

test('the edge of "stopped" is GONE_AFTER_DAYS, and finishedAt wins over the booked day', () => {
  const now = new Date('2026-11-18T12:00:00Z');
  const day = 24 * 60 * 60 * 1000;
  const at = (days) => new Date(now.getTime() - days * day).toISOString();
  const one = (finishedAt) => [{ id: 'x', status: 'done', clientUid: 'c', cleanerId: 'k', bookingDate: '2020-01-01', finishedAt }];
  assert.equal(pairRetention(one(at(GONE_AFTER_DAYS + 1)), now).gone, 1);
  assert.equal(pairRetention(one(at(GONE_AFTER_DAYS - 1)), now).tooEarly, 1);
  // No date anywhere: cannot tell yet.
  assert.equal(pairRetention([{ status: 'done', clientUid: 'c', cleanerId: 'k' }], now).tooEarly, 1);
  assert.equal(repeatRate({ pairs: 0, repeat: 0, gone: 0, goneHappy: 0, tooEarly: 0 }), null);
});

test('the levels (Ofek, 28.11.2026; harder 23.12.2026): good reviews, average, cancellations, months, and the last 90 days', async () => {
  const { levelFromStats, cleanerLevel, levelProgress, levelRank, cancelPctOf, statsOf, LEVELS, GOOD_STARS } = await import('../.tsbuild/retention.mjs');
  const S = (o) => ({ good: 0, reviews: o.good ?? 0, rating: 0, reviews90: 0, rating90: null, jobs: 0, cancels: 0, months: 0, ...o });
  assert.equal(GOOD_STARS, 4);
  assert.deepEqual(LEVELS.bronze, { good: 30, rating: 4.5, cancelPct: 5, months: 0 });
  assert.deepEqual([LEVELS.silver.good, LEVELS.gold.good], [71, 151]);                 // "over 70", "over 150"
  assert.deepEqual(LEVELS.platinum, { good: 250, rating: 4.9, cancelPct: 2, months: 12 });
  assert.equal(levelFromStats(S({ good: 29, reviews: 60, rating: 5 })), null);         // rated, but not well enough often enough
  assert.equal(levelFromStats(S({ good: 30, rating: 4.5 })), 'bronze');
  assert.equal(levelFromStats(S({ good: 70, rating: 4.9, months: 12 })), 'bronze');
  assert.equal(levelFromStats(S({ good: 71, rating: 4.7, months: 2 })), 'bronze');      // silver wants 3 months
  assert.equal(levelFromStats(S({ good: 71, rating: 4.7, months: 3 })), 'silver');
  assert.equal(levelFromStats(S({ good: 150, rating: 4.9, months: 12 })), 'silver');
  assert.equal(levelFromStats(S({ good: 151, rating: 4.8, months: 6, jobs: 100, cancels: 3 })), 'gold');
  assert.equal(levelFromStats(S({ good: 151, rating: 4.8, months: 6, jobs: 100, cancels: 4 })), 'silver'); // 4% > gold's 3%
  assert.equal(levelFromStats(S({ good: 250, rating: 4.95, months: 12, jobs: 300, cancels: 6 })), 'platinum');
  // Kept only while the last 90 days hold up — once there are 5 reviews in them;
  // fewer, or none, take nothing away.
  assert.equal(levelFromStats(S({ good: 250, rating: 4.95, months: 12, reviews90: 8, rating90: 4.85 })), 'gold');
  assert.equal(levelFromStats(S({ good: 250, rating: 4.95, months: 12, reviews90: 5, rating90: 4.0 })), null);
  assert.equal(levelFromStats(S({ good: 250, rating: 4.95, months: 12, reviews90: 4, rating90: 3.0 })), 'platinum');
  assert.equal(levelFromStats(S({ good: 250, rating: 4.95, months: 12, reviews90: 0, rating90: null })), 'platinum');
  assert.equal(cancelPctOf({ jobs: 0, cancels: 0 }), 0);
  assert.equal(cancelPctOf({ jobs: 30, cancels: 1 }), 3.4);    // rounded up for the text: never reads as under a bar it is over
  assert.equal(cancelPctOf({ jobs: 100, cancels: 4 }), 4);
  assert.equal(cancelPctOf({ jobs: 99, cancels: 4 }), 4.1);
  // At the edge the counts decide, not a rounded share: 4 of 100 is silver's 4%, 4 of 99 is over it.
  assert.equal(levelFromStats(S({ good: 71, rating: 4.7, months: 3, jobs: 100, cancels: 4 })), 'silver');
  assert.equal(levelFromStats(S({ good: 71, rating: 4.7, months: 3, jobs: 99, cancels: 4 })), 'bronze');
  // And the average as stored, unrounded: 4.699 is not silver's 4.7.
  assert.equal(levelFromStats(S({ good: 103, rating: 4.699, months: 3 })), 'bronze');
  // A screen shows the level the server wrote — never one it works out, nor an unknown word.
  assert.equal(cleanerLevel({ rating: 5, reviewCount: 500 }), null);
  assert.equal(cleanerLevel({ level: 'gold' }), 'gold');
  assert.equal(cleanerLevel({ level: 'diamond' }), null);
  assert.equal(cleanerLevel(null), null);
  for (const id of ['bot_3', 'bot-ta-1', '12']) assert.equal(cleanerLevel({ id, level: 'platinum' }), null, id);
  assert.ok(levelRank('platinum') > levelRank('gold') && levelRank('gold') > levelRank('silver')
    && levelRank('silver') > levelRank('bronze') && levelRank('bronze') > levelRank(null));
  // What the next level still needs.
  const p0 = levelProgress({ rating: 4.9, reviewCount: 3 });             // not counted by the server yet
  assert.deepEqual([p0.level, p0.next, p0.missing, p0.counted], [null, 'bronze', { good: 27 }, false]);
  const p1 = levelProgress({ level: 'silver', levelStats: { good: 81, reviews: 90, rating: 4.75, reviews90: 5, rating90: 4.9, jobs: 50, cancels: 2, months: 4 } });
  assert.deepEqual(p1.missing, { good: 70, rating: 4.8, cancelPct: 3, months: 2 });
  // Counts from before the server kept `good`: her ratings stand in for it.
  assert.equal(statsOf({ levelStats: { reviews: 45, rating: 4.9 } }).good, 45);
  assert.equal(statsOf({ levelStats: { good: 0, reviews: 45, rating: 4.9 } }).good, 0);
  // Too few recent reviews: the overall average is the one that counts.
  const p2 = levelProgress({ level: 'bronze', levelStats: { good: 75, reviews: 77, rating: 4.9, reviews90: 2, rating90: 3, jobs: 50, cancels: 0, months: 4 } });
  assert.deepEqual(p2.missing, {});
  assert.equal(levelProgress({ level: 'platinum' }).next, null);
  // Nothing missing yet no level: the diary says it is on its way, never an empty list.
  const { levelNeedsText, levelExplain } = await import('../.tsbuild/retention.mjs');
  const t = levelNeedsText(p2, 'he');
  assert.equal(t.head, 'נראה שעמדת בכל התנאים לדרגת כסף. הדרגה מתעדכנת פעם ביום.');
  assert.deepEqual(t.lines, []);
  const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];
  for (const lang of LANGS) assert.ok(levelNeedsText(p2, lang).head.length > 20, lang);
  assert.deepEqual(levelNeedsText(levelProgress({ level: 'platinum' }), 'en').lines, []);
  // The owner's numbers, in every language: 30, over 70, over 150 — never 71, 151, nor the old 10/40/100.
  for (const lang of LANGS) {
    for (const [level, n] of [['bronze', 30], ['silver', 70], ['gold', 150], ['platinum', 250]]) {
      const text = levelExplain(level, lang);
      assert.match(text, new RegExp(`(^|\\D)${n}(\\D|$)`), `${lang} ${level}: ${text}`);
      assert.doesNotMatch(text, /(^|\D)(10|40|71|100|151)(\D|$)/, `${lang} ${level}: ${text}`);
    }
    assert.match(levelNeedsText(p1, lang).lines[0], /70/, lang);
  }
  assert.match(levelExplain('bronze', 'he'), /לפחות 30 ניקיונות/);
  assert.match(levelExplain('silver', 'he'), /מעל 70 ניקיונות/);
  // One left reads as one.
  const one = { level: null, levelStats: { good: 29, reviews: 29, rating: 5, reviews90: 0, rating90: null, jobs: 40, cancels: 0, months: 4 } };
  assert.deepEqual(levelNeedsText(levelProgress(one), 'he').lines, ['עוד ניקיון אחד עם ביקורת טובה']);
  assert.deepEqual(levelNeedsText(levelProgress(one), 'en').lines, ['1 more cleaning with a good review']);
  // …and so does one month ("עוד 1 חודשים", "1 more months").
  const month = (months) => ({ level: 'bronze', levelStats: { good: 71, reviews: 71, rating: 5, reviews90: 0, rating90: null, jobs: 80, cancels: 0, months } });
  const monthLine = (lang, months) => levelNeedsText(levelProgress(month(months)), lang).lines;
  for (const [lang, text] of Object.entries({
    he: 'עוד חודש אחד באפליקציה', en: '1 more month on the app', ar: 'شهر واحد آخر في التطبيق', hi: 'ऐप पर 1 और महीना',
    ru: 'ещё 1 мес. в приложении', fr: 'encore 1 mois sur l’application', uk: 'ще 1 міс. у застосунку',
  })) assert.deepEqual(monthLine(lang, 2), [text], lang);
  assert.deepEqual(monthLine('he', 1), ['עוד 2 חודשים באפליקציה']);
  assert.deepEqual(monthLine('en', 0), ['3 more months on the app']);
});

test('the levels: how many were not counted these 36 hours, and none left out or guessed', async () => {
  // A night's run the server cut in the middle left no word of it, and the levels just stood still (24.12.2026).
  const now = Date.parse('2026-12-24T10:00:00Z');
  const her = (hours, role = 'cleaner') => ({ role, levelStats: { updatedAt: new Date(now - hours * 3600e3).toISOString() } });
  const of = (...users) => { const x = levelsNightLine(users, now); return x && [x.late, x.of]; };
  assert.deepEqual(of(her(8.5), her(8.5), her(1)), [0, 3], 'all of them last night');
  assert.deepEqual(of(her(8.5), her(48), her(8.5)), [1, 3], 'one profile that is not written');
  assert.deepEqual(of(her(48), her(56), her(37)), [3, 3], 'the run was cut');
  // One never counted is not late, nor is somebody who is no provider any more, nor a time that is none.
  assert.deepEqual(of(her(8.5), { role: 'cleaner' }, { role: 'cleaner', levelStats: null }, her(90, 'client'), { role: 'cleaner', levelStats: { updatedAt: 'x' } }), [0, 1]);
  assert.equal(of({ role: 'client' }), null, 'nobody counted yet: nothing is said');
  assert.match(levelsNightLine([her(48), her(1)], now).text, /1 מתוך 2/);
  // The tools of the management show it, red when somebody is late.
  assert.match(readFileSync(new URL('../app/admin.tsx', import.meta.url), 'utf8'), /levelsNight = levelsNightLine\(users,[\s\S]*levelsNight\.late > 0 && \{ color: C\.red \}\]\}>\{levelsNight\.text\}/);
});
