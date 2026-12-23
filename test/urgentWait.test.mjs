// The client's urgent request that is still waiting for a provider (Ofek,
// 23.12.2026): shown under "פעילות" in his bookings too, as the first row, and
// not only as the waiting line under the home screen's "when" card. One
// condition and one title for both (lib/urgentWait), the same as the website's
// (its lib/whenCard, and test/whenCard.test.mjs there).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import {
  urgentWaitOf, urgentWaitTitle, urgentDayPhrase, urgentWaitAskStands, URGENT_WAIT_ASK_MS,
} from '../.tsbuild/urgentWait.mjs';
import { isUrgentRequestLive } from '../.tsbuild/urgentRequest.mjs';
import translations from '../.tsbuild/translations.mjs';

const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE_REPO ?? path.resolve(APP, '..', 'A-M-Clean');
const crossRepo = { skip: fs.existsSync(path.join(SITE, 'package.json')) ? false : `website repo not found at ${SITE}` };
const read = (p) => fs.readFileSync(path.join(APP, p), 'utf8');
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];

// Every clock here is local, as the screens' own is.
const at = (y, m, d, h, mi = 0) => new Date(y, m - 1, d, h, mi);
const iso = (d) => d.toISOString();
const MON = at(2026, 12, 21, 9);           // Monday 21.12.2026, 09:00
const TODAY = '2026-12-21';
const TOMORROW = '2026-12-22';
/** Asked on Monday morning for tomorrow at 12:00; it lapses at its hour. */
const WAIT = { id: 'w1', dateStr: TOMORROW, startTime: '12:00', createdAt: iso(at(2026, 12, 21, 8)), expiresAt: iso(at(2026, 12, 22, 12)) };

// ── The condition ───────────────────────────────────────────────────────────

test('the request that is out: live — its expiry and its hour both ahead — else none', () => {
  assert.equal(urgentWaitOf([], MON), null);
  assert.equal(urgentWaitOf([WAIT], MON)?.id, 'w1');
  // Up to its hour, and not a minute longer.
  assert.equal(urgentWaitOf([WAIT], at(2026, 12, 22, 11, 59))?.id, 'w1');
  assert.equal(urgentWaitOf([WAIT], at(2026, 12, 22, 12, 0)), null);
  // Its expiry has passed, or cannot be read: nobody can say it is still wanted.
  assert.equal(urgentWaitOf([{ ...WAIT, expiresAt: iso(at(2026, 12, 21, 8, 59)) }], MON), null);
  assert.equal(urgentWaitOf([{ ...WAIT, expiresAt: undefined }], MON), null);
  assert.equal(urgentWaitOf([{ ...WAIT, expiresAt: 'soon' }], MON), null);
  // Handed back by a provider after its hour: a fresh expiry, but the hour has gone.
  assert.equal(urgentWaitOf([{ ...WAIT, dateStr: TODAY, startTime: '08:00', expiresAt: iso(at(2026, 12, 21, 10)) }], MON), null);
  // An hour that cannot be read does not hide a request whose expiry is ahead.
  assert.equal(urgentWaitOf([{ ...WAIT, dateStr: undefined, startTime: undefined }], MON)?.id, 'w1');
});

test('it is the home screen\'s own condition: whatever is live, and nothing that is not', () => {
  const cases = [
    WAIT,
    { ...WAIT, id: 'gone', expiresAt: iso(at(2026, 12, 21, 8, 59)) },
    { ...WAIT, id: 'past', dateStr: TODAY, startTime: '08:00', expiresAt: iso(at(2026, 12, 21, 10)) },
    { ...WAIT, id: 'unbounded', expiresAt: null },
    { ...WAIT, id: 'today', dateStr: TODAY, startTime: '18:00', expiresAt: iso(at(2026, 12, 21, 11)) },
  ];
  for (const r of cases) {
    for (const now of [MON, at(2026, 12, 21, 11, 0), at(2026, 12, 22, 12, 0)]) {
      assert.equal(!!urgentWaitOf([r], now), isUrgentRequestLive(r, now), `${r.id} at ${now.toISOString()}`);
    }
  }
});

test('of several, the newest that is live; the list handed in is not reordered', () => {
  const older = { ...WAIT, id: 'old', createdAt: iso(at(2026, 12, 21, 7)) };
  const newest = { ...WAIT, id: 'new', createdAt: iso(at(2026, 12, 21, 8, 30)) };
  const newestButGone = { ...WAIT, id: 'gone', createdAt: iso(at(2026, 12, 21, 8, 45)), expiresAt: iso(at(2026, 12, 21, 8, 50)) };
  const list = [older, newestButGone, WAIT, newest];
  assert.equal(urgentWaitOf(list, MON)?.id, 'new');
  assert.deepEqual(list.map((r) => r.id), ['old', 'gone', 'w1', 'new']);
  // One with no time of sending sorts last, and still counts when it is the only one.
  assert.equal(urgentWaitOf([{ ...WAIT, id: 'undated', createdAt: undefined }, older], MON)?.id, 'old');
  assert.equal(urgentWaitOf([{ ...WAIT, id: 'undated', createdAt: undefined }], MON)?.id, 'undated');
  // The request comes back as it was handed in, with whatever else it carries.
  const full = { ...WAIT, total: 240, hours: 3 };
  assert.equal(urgentWaitOf([full], MON), full);
});

// ── The title ───────────────────────────────────────────────────────────────

test('it is called by its own day and hour, in the waiting line\'s words', () => {
  const { he, en } = translations;
  assert.equal(urgentWaitTitle(WAIT, MON, he), 'ניקיון דחוף, מחר ב-12:00');
  assert.equal(urgentWaitTitle({ dateStr: TODAY, startTime: '18:00' }, MON, he), 'ניקיון דחוף, היום ב-18:00');
  assert.equal(urgentWaitTitle({ dateStr: '2026-12-24', startTime: '07:00' }, MON, he), 'ניקיון דחוף, ביום ה׳ 24/12 ב-07:00');
  assert.equal(urgentWaitTitle(WAIT, MON, en), 'Urgent cleaning, tomorrow at 12:00');
  // The day is the request's against the clock handed in: the next morning "מחר" has become "היום".
  assert.equal(urgentWaitTitle(WAIT, at(2026, 12, 22, 9), he), 'ניקיון דחוף, היום ב-12:00');
  // No day or no hour to read: the urgent form's plain name.
  for (const w of [null, undefined, {}, { dateStr: TOMORROW }, { startTime: '12:00' }, { dateStr: '', startTime: '' }]) {
    assert.equal(urgentWaitTitle(w, MON, he), 'ניקיון דחוף');
    assert.equal(urgentWaitTitle(w, MON, en), 'Urgent cleaning');
  }
  // Before the language has loaded: the Hebrew, as everywhere on the card.
  assert.equal(urgentWaitTitle(WAIT, MON, {}), 'ניקיון דחוף, מחר ב-12:00');
  // The day alone, as the "when" card says it; the last day of a month has a tomorrow.
  assert.equal(urgentDayPhrase('2027-01-01', at(2026, 12, 31, 23, 30), he), 'מחר');
  assert.equal(urgentDayPhrase('2026-12-27', MON, he), 'ביום א׳ 27/12');
});

test('the row\'s three texts exist in all seven languages, with their day and hour', () => {
  for (const L of LANGS) {
    const t = translations[L];
    assert.ok(t, L);
    for (const k of ['whenUrgentWait', 'whenUrgentWaitSub', 'whenUrgentWaitBtn', 'helpUrgentTitle', 'whenDayToday', 'whenDayTomorrow', 'whenDayOn']) {
      assert.equal(typeof t[k], 'string', `${L}.${k}`);
      assert.ok(t[k].trim().length > 0, `${L}.${k}`);
    }
    assert.match(t.whenUrgentWait, /\{day\}/, L);
    assert.match(t.whenUrgentWait, /\{at\}/, L);
    assert.equal(t.dayNamesShort.length, 7, L);
    // Filled in, nothing of the template is left.
    const title = urgentWaitTitle({ dateStr: '2026-12-24', startTime: '07:00' }, MON, t);
    assert.doesNotMatch(title, /[{}]/, `${L}: ${title}`);
    assert.ok(title.includes('07:00') && title.includes('24/12'), `${L}: ${title}`);
  }
  // Only Hebrew is the language of the fallbacks written in the screens.
  assert.equal(translations.he.whenUrgentWaitSub, 'הבקשה ממתינה לאישור נותן שירות');
  assert.equal(translations.he.whenUrgentWaitBtn, 'עריכה או ביטול');
});

// ── The row's button: the ask for the urgent window ─────────────────────────

test('the ask for the urgent window stands for a short while, and never by itself', () => {
  const T0 = 1_766_480_000_000;
  assert.equal(urgentWaitAskStands(0, T0), false, 'nothing was asked');
  assert.equal(urgentWaitAskStands(T0, T0), true);
  assert.equal(urgentWaitAskStands(T0, T0 + 3000), true, 'the request came back three seconds later');
  assert.equal(urgentWaitAskStands(T0, T0 + URGENT_WAIT_ASK_MS - 1), true);
  // A request sent from that screen minutes later does not open the window on its own.
  assert.equal(urgentWaitAskStands(T0, T0 + URGENT_WAIT_ASK_MS), false);
  assert.equal(urgentWaitAskStands(T0, T0 + 5 * 60_000), false);
  // A clock moved back in between: not acted on.
  assert.equal(urgentWaitAskStands(T0, T0 - 1), false);
  assert.ok(URGENT_WAIT_ASK_MS >= 10_000 && URGENT_WAIT_ASK_MS <= 60_000, 'long enough for a slow line, short enough to be the same visit');
});

// ── The two screens read through it ─────────────────────────────────────────

test('the client\'s bookings: the waiting request is the first row of "פעילות", and counted', () => {
  const profile = read('app/profile.tsx');
  // His own open requests, read only once the role is known (the listener the
  // screen already had), and of them the one that is out — a client's alone.
  assert.match(profile, /if \(!uid \|\| !userRole\) return;/);
  assert.match(profile, /userRole === 'cleaner' \? open : query\(open, where\('clientUid', '==', uid\)\)/);
  assert.match(profile, /const urgentWait = userRole === 'client' \? urgentWaitOf\(urgentRequests, new Date\(nowMs\)\) : null;/);
  // Under "פעילות" only, and counted in its tab whichever tab is showing.
  assert.match(profile, /const waitRow = bookingsTab === 'active' && !!urgentWait;/);
  assert.match(profile, /label: \(t as any\)\.activeTabLabel,\s+count: grouped\.shown\.length \+ \(urgentWait \? 1 : 0\) \}/);
  assert.match(profile, /label: \(t as any\)\.historyTabLabel, count: history\.length \}/);
  // The row: the line's own three texts.
  const from = profile.indexOf('{waitRow && urgentWait && (');
  assert.ok(from > 0, 'the row is drawn');
  const row = profile.slice(from, profile.indexOf("{state === 'loading' ? (", from));
  assert.match(row, /\{urgentWaitTitle\(urgentWait, new Date\(nowMs\), t as any\)\}/);
  assert.match(row, /\{\(t as any\)\.whenUrgentWaitSub \?\? 'הבקשה ממתינה לאישור נותן שירות'\}/);
  assert.match(row, /\(t as any\)\.whenUrgentWaitBtn \?\? 'עריכה או ביטול',/);
  // A booking card of this list, in the waiting line's purple: the list's own
  // frame, radius and 4-wide side strip, and one small button of the list's.
  assert.match(row, /style=\{\[s\.bookingCard, \{ borderEndWidth: 4, borderEndColor: '#7C3AED', borderRadius: 16, padding: 14, gap: 10, backgroundColor: '#F5F3FF', borderColor: '#DDD6FE' \}\]\}/);
  assert.match(row, /fontSize: 15, fontWeight: '900', color: '#5B21B6'/);
  assert.match(row, /fontSize: 12, fontWeight: '600', color: '#6D28D9'/);
  assert.match(row, /\{cardBtn\(\s*\(t as any\)\.whenUrgentWaitBtn[\s\S]{0,200}\{ backgroundColor: '#7C3AED' \}, \{ color: '#fff' \},\s*\)\}/);
  // …at the end of the buttons' row, where the home screen's line has its button.
  assert.match(row, /<View style=\{\[cardActions, \{ justifyContent: 'flex-end' \}\]\}>/);
  // Only the button is pressed, not the card; no name, price, status or chat on it.
  assert.doesNotMatch(row, /TouchableOpacity|bookingAvatar|₪|getStatusLabel|openBookingChat/);
  // First: above the bookings, and above their spinner while they load.
  assert.ok(from < profile.indexOf('showing.map(b => ('), 'the row is drawn before the bookings');
  // With it on the list, "no active cleanings" is not said.
  assert.match(profile, /bookingsTab === 'active' \? \(\s*\/\/ With the waiting request on the list it is not empty\.\s*waitRow \? null : \(\s*<View style=\{s\.emptyBox\}>\s*<T style=\{s\.emptyText\}>\{t\.noActiveCleanings\}<\/T>/);
  // Its button leads to the home screen, which opens the request there.
  assert.match(row, /\(\) => router\.replace\(\{ pathname: '\/home', params: \{ urgentWait: '1' \} \}\),/);
});

test('the home screen: the same request, the same words, and the row\'s button opens it', () => {
  const home = read('app/home.tsx');
  // The request that comes back to the screen is picked by the same function.
  assert.match(home, /getDocs\(query\(collection\(db, 'urgentRequests'\), where\('clientUid', '==', uid\), where\('status', '==', 'open'\)\)\)/);
  assert.match(home, /const live = urgentWaitOf\(snap\.docs\.map\(d => \(\{ id: d\.id, \.\.\.\(d\.data\(\) as any\) \}\)\), new Date\(\)\);/);
  // The waiting line shows while it is out, under the same title as the row.
  assert.match(home, /const urgentWaitShown = urgentWaiting && !!urgentRequestId;/);
  assert.match(home, /const urgentWaitName = urgentWaitTitle\(urgentWaitShown && urgentWaitSlot\?\.id === urgentRequestId \? urgentWaitSlot : null, whenNow, tw\);/);
  assert.match(home, /\{urgentWaitShown && \(\s*<TouchableOpacity activeOpacity=\{0\.85\} accessibilityRole="button" onPress=\{\(\) => setUrgentOpen\(true\)\}/);
  assert.match(home, /color: '#5B21B6', textAlign: 'right' \}\}>\{urgentWaitName\}<\/T>/);
  // The row's button arrives as a parameter, is taken off the address, and
  // opens the urgent window once the request is back — what the line opens.
  assert.match(home, /useLocalSearchParams<\{ editJobId\?: string; urgentWait\?: string \}>\(\)/);
  const from = home.indexOf('if (navParams?.urgentWait) {');
  assert.ok(from > 0);
  const end = home.indexOf('}, [navParams?.urgentWait, visitor, urgentWaiting, urgentRequestId, router]);', from);
  assert.ok(end > from, 'it runs again when the request comes back');
  const ask = home.slice(from, end);
  assert.match(ask, /router\.setParams\(\{ urgentWait: undefined \}\);/);
  assert.match(ask, /if \(!visitor\) urgentWaitAskedAt\.current = Date\.now\(\);/);
  assert.match(ask, /if \(!urgentWaitAskedAt\.current \|\| !\(urgentWaiting && urgentRequestId\)\) return;/);
  assert.match(ask, /const stands = urgentWaitAskStands\(urgentWaitAskedAt\.current, Date\.now\(\)\);\s*urgentWaitAskedAt\.current = 0;/);
  assert.match(ask, /if \(stands\) void Promise\.resolve\(\)\.then\(\(\) => setUrgentOpen\(true\)\);/);
  // Nothing out any more, or the read failed: the ask is dropped.
  assert.match(home, /if \(!live\) \{ urgentWaitAskedAt\.current = 0; return; \}/);
  assert.match(home, /\.catch\(err => \{ urgentWaitAskedAt\.current = 0; logError\('home:urgentRestore', err\); \}\);/);
});

test('the website picks and names the request the same way', crossRepo, () => {
  const site = fs.readFileSync(path.join(SITE, 'src/lib/whenCard.ts'), 'utf8');
  const app = read('lib/urgentWait.ts');
  // The pick: live, newest first.
  const pick = /\.filter\(\(r\) => isUrgentRequestLive\(r, now\)\)\s*\.sort\(\(a, b\) => String\(b\.createdAt \|\| ''\)\.localeCompare\(String\(a\.createdAt \|\| ''\)\)\)\[0\] \?\? null;/;
  assert.match(site, pick);
  assert.match(app, pick);
  // The title: the same template, the same fallbacks.
  const title = /String\(t\.whenUrgentWait \?\? 'ניקיון דחוף, \{day\} ב-\{at\}'\)\.replace\('\{day\}', \w+\(wait\.dateStr, now, t\)\)\.replace\('\{at\}', wait\.startTime\)\s*: \(t\.helpUrgentTitle \?\? 'ניקיון דחוף'\);/;
  assert.match(site, title);
  assert.match(app, title);
  for (const src of [site, app]) {
    assert.match(src, /return t\.whenDayToday \?\? 'היום';/);
    assert.match(src, /return t\.whenDayTomorrow \?\? 'מחר';/);
    assert.match(src, /String\(t\.whenDayOn \?\? 'ביום \{wd\}׳ \{dm\}'\)/);
  }
  // The website's row: the same colours and the same three texts.
  const css = fs.readFileSync(path.join(SITE, 'src/styles/global.css'), 'utf8');
  assert.match(css, /\.booking-card\.bk-rich\.bk-urgent-wait \{ background: #F5F3FF; border-color: #DDD6FE; border-inline-start-color: #7C3AED; \}/);
  assert.match(css, /\.bk-urgent-wait \.bk-who b \{ font-size: 15px; font-weight: 900; line-height: 1\.3; color: #5B21B6; \}/);
  assert.match(css, /\.bk-urgent-wait \.bk-who small \{ font-size: 12px; font-weight: 600; color: #6D28D9; \}/);
  assert.match(css, /\.btn\.btn-urgent-wait \{ background: #7C3AED; \}/);
  const bookings = fs.readFileSync(path.join(SITE, 'src/components/ClientBookings.tsx'), 'utf8');
  assert.match(bookings, /const waitRow = tab === 'active' && !!urgentWait;/);
  assert.match(bookings, /const activeCount = active\.length \+ \(urgentWait \? 1 : 0\);/);
});
