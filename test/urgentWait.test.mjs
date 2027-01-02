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
import ts from 'typescript';
import {
  urgentWaitOf, urgentWaitsOf, urgentWaitTitle, urgentDayPhrase, urgentWaitAskStands, URGENT_WAIT_ASK_MS,
  askUrgentWait, takeUrgentWaitAsk,
} from '../.tsbuild/urgentWait.mjs';
import { isUrgentRequestLive } from '../.tsbuild/urgentRequest.mjs';
import { tellUrgentNews, takeUrgentNews, onUrgentNews, URGENT_NEWS_MS } from '../.tsbuild/urgentNews.mjs';
import { cut, miniReact } from './miniReact.mjs';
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

test('of several, the nearest hour first, and only those that are live; the list handed in is not reordered', () => {
  const evening = { ...WAIT, id: 'evening', startTime: '20:00', createdAt: iso(at(2026, 12, 21, 8, 30)), expiresAt: iso(at(2026, 12, 22, 20)) };
  const today = { ...WAIT, id: 'today', dateStr: TODAY, startTime: '18:00', createdAt: iso(at(2026, 12, 21, 7)), expiresAt: iso(at(2026, 12, 21, 18)) };
  const gone = { ...WAIT, id: 'gone', dateStr: TODAY, startTime: '10:00', expiresAt: iso(at(2026, 12, 21, 8, 50)) };
  const noHour = { ...WAIT, id: 'no-hour', dateStr: undefined };
  const list = [noHour, evening, gone, WAIT, today];
  assert.deepEqual(urgentWaitsOf(list, MON).map((r) => r.id), ['today', 'w1', 'evening', 'no-hour']);
  assert.deepEqual(list.map((r) => r.id), ['no-hour', 'evening', 'gone', 'w1', 'today']);
  // The home screen's line is the nearest; a row's button asks for its own, and finds nothing once it is over.
  assert.equal(urgentWaitOf(list, MON)?.id, 'today');
  assert.equal(urgentWaitOf(list, MON, 'evening')?.id, 'evening');
  assert.equal(urgentWaitOf(list, MON, 'gone'), null);
  // Its hour has come: the next one.
  assert.equal(urgentWaitOf(list, at(2026, 12, 21, 18))?.id, 'w1');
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

// The row goes back to the home screen that is already there (review
// 23.12.2026). The ask does not travel as a route parameter any more: it is
// left in lib/urgentWait, with its time, for the home screen in front to take.
test('the ask is handed over once: whoever takes it leaves none behind', () => {
  const T0 = 1_766_480_000_000;
  assert.equal(takeUrgentWaitAsk(T0), null, 'nothing was asked');
  askUrgentWait(T0, 'w1');
  assert.deepEqual(takeUrgentWaitAsk(T0 + 40), { at: T0, id: 'w1' }, 'the home screen that comes to the front takes it, with its time and which request it was');
  // Taken: a second home screen, or the same one focused again, finds nothing.
  assert.equal(takeUrgentWaitAsk(T0 + 41), null);
  assert.equal(takeUrgentWaitAsk(T0 + 5000), null);
  // One that nobody came for in time is not acted on — and is gone all the
  // same, so it cannot open the window on some later return to the home screen.
  askUrgentWait(T0, 'w1');
  assert.equal(takeUrgentWaitAsk(T0 + URGENT_WAIT_ASK_MS), null, 'too old');
  assert.equal(takeUrgentWaitAsk(T0 + 1), null, 'and not kept for a clock that reads earlier');
  // A clock moved back in between: not acted on, and gone.
  askUrgentWait(T0, 'w1');
  assert.equal(takeUrgentWaitAsk(T0 - 1), null);
  assert.equal(takeUrgentWaitAsk(T0), null);
  // Two presses before anybody took it are one ask: the later one.
  askUrgentWait(T0, 'w1');
  askUrgentWait(T0 + 300, 'w2');
  assert.deepEqual(takeUrgentWaitAsk(T0 + 400), { at: T0 + 300, id: 'w2' });
  assert.equal(takeUrgentWaitAsk(T0 + 401), null);
  // What is handed over is what the limit is counted from: it still stands
  // just under the limit from the press, and not at it.
  askUrgentWait(T0, 'w1');
  const { at } = takeUrgentWaitAsk(T0 + 10);
  assert.equal(urgentWaitAskStands(at, T0 + URGENT_WAIT_ASK_MS - 1), true);
  assert.equal(urgentWaitAskStands(at, T0 + URGENT_WAIT_ASK_MS), false);
});

// ── The two screens read through it ─────────────────────────────────────────

test('the client\'s bookings: the waiting request is the first row of "פעילות", and counted', () => {
  const profile = read('app/profile.tsx');
  // His own open requests, read only once the role is known (the listener the
  // screen already had), and of them the one that is out — a client's alone.
  assert.match(profile, /if \(!uid \|\| !userRole\) return;/);
  assert.match(profile, /userRole === 'cleaner' \? open : query\(open, where\('clientUid', '==', uid\)\)/);
  assert.match(profile, /const urgentWaits = userRole === 'client' \? urgentWaitsOf\(urgentRequests, new Date\(nowMs\)\) : \[\];/);
  // Under "פעילות" only, and counted in its tab whichever tab is showing.
  assert.match(profile, /const waitRows = bookingsTab === 'active' \? urgentWaits : \[\];/);
  assert.match(profile, /label: \(t as any\)\.activeTabLabel,\s+count: grouped\.shown\.length \+ urgentWaits\.length \}/);
  assert.match(profile, /label: \(t as any\)\.historyTabLabel, count: history\.length \}/);
  // The row: the line's own three texts.
  const from = profile.indexOf('{waitRows.map(w => (');
  assert.ok(from > 0, 'the row is drawn');
  const spinner = profile.indexOf("{none && state === 'wait' ? (", from);
  assert.ok(spinner > from, 'the row is drawn before the spinner');
  const row = profile.slice(from, spinner);
  assert.match(row, /\{urgentWaitTitle\(w, israelNow\(new Date\(nowMs\)\), t as any\)\}/);
  assert.match(row, /\{\(t as any\)\.whenUrgentWaitSub \?\? 'הבקשה ממתינה לאישור נותן שירות'\}/);
  assert.match(row, /\(t as any\)\.whenUrgentWaitBtn \?\? 'עריכה או ביטול',/);
  // A booking card of this list, in the waiting line's purple: the list's own
  // frame, radius and 4-wide side strip, and one small button of the list's.
  assert.match(row, /style=\{\[s\.bookingCard, \{ borderEndWidth: 4, borderEndColor: '#7C3AED', borderRadius: 16, padding: 14, gap: 10, backgroundColor: '#F5F3FF', borderColor: '#DDD6FE' \}\]\}/);
  assert.match(row, /fontSize: 15, fontWeight: '900', color: '#5B21B6'/);
  assert.match(row, /fontSize: 12, fontWeight: '600', color: '#6D28D9'/);
  assert.match(row, /\{cardBtn\(\s*\(t as any\)\.whenUrgentWaitBtn[\s\S]{0,320}\{ backgroundColor: '#7C3AED', width: 'auto', minWidth: '48\.5%', paddingHorizontal: 14 \}, \{ color: '#fff' \},\s*\)\}/);
  // …at the end of the buttons' row, where the home screen's line has its button.
  assert.match(row, /<View style=\{\[cardActions, \{ justifyContent: 'flex-end' \}\]\}>/);
  // Only the button is pressed, not the card; no name, price, status or chat on it.
  assert.doesNotMatch(row, /TouchableOpacity|bookingAvatar|₪|getStatusLabel|openBookingChat/);
  // First: above the bookings, and above their spinner while they load.
  assert.ok(from < profile.indexOf('showing.map(b => ('), 'the row is drawn before the bookings');
  // With it on the list, "no active cleanings" is not said.
  assert.match(profile, /bookingsTab === 'active' \? \(\s*\/\/ With the waiting request on the list it is not empty\.\s*waitRows\.length \? null : \(\s*<View style=\{s\.emptyBox\}>\s*<T style=\{s\.emptyText\}>\{t\.noActiveCleanings\}<\/T>/);
  // Its button leads back to the home screen, which opens the request there.
  assert.match(row, /\{cardBtn\(\s*\(t as any\)\.whenUrgentWaitBtn \?\? 'עריכה או ביטול',\s*\(\) => openUrgentWait\(w\.id\),\s*(?:\/\/[^\n]*\s*)?\{ backgroundColor: '#7C3AED', width: 'auto'/);
  assert.doesNotMatch(row, /router\./, 'the row navigates only through openUrgentWait');
});

// Review 23.12.2026: the button used router.replace, which put a SECOND home
// screen over the one already mounted — that one kept what it knew of the
// request and all its listeners, and on iOS a swipe back returned to it.
test('the row\'s button goes back to the home screen that is there, and never opens another', () => {
  const profile = read('app/profile.tsx');
  const from = profile.indexOf('const openUrgentWait = (id: string) => {');
  assert.ok(from > 0, 'the button\'s action');
  const fn = profile.slice(from, profile.indexOf('\n  };', from));
  // Back to the home screen underneath, wherever the bookings were opened
  // from; with none underneath, the installed router puts one in this
  // screen's place (expo-router dismissTo → the stack's POP_TO).
  assert.match(fn, /router\.dismissTo\('\/home'\);/);
  assert.equal((fn.match(/router\./g) ?? []).length, 1, 'one navigation call');
  assert.doesNotMatch(fn, /router\.(replace|push|navigate)\b/, 'nothing that mounts a home screen over the one that is there');
  // The ask is left before the screen goes, for the home screen to take.
  assert.ok(fn.indexOf('askUrgentWait(Date.now(), id);') > 0);
  assert.ok(fn.indexOf('askUrgentWait(Date.now(), id);') < fn.indexOf("router.dismissTo('/home');"), 'asked first, then back');
  // One press: a second one while the screen slides away would leave an ask
  // behind that nobody is coming to take.
  assert.match(fn, /if \(urgentWaitAsked\.current\) return;\s*urgentWaitAsked\.current = true;\s*askUrgentWait\(Date\.now\(\), id\);/);
  assert.match(profile, /const urgentWaitAsked = useRef\(false\);/);
  // Nowhere in the screen does the urgent window travel as a route parameter
  // any more, and nothing else leaves an ask.
  assert.doesNotMatch(profile, /urgentWait: '1'/);
  assert.doesNotMatch(profile, /pathname: '\/home', params: \{ urgentWait/);
  assert.equal(profile.split('askUrgentWait(').length - 1, 1);
  assert.equal(profile.split('openUrgentWait').length - 1, 3, 'declared, named in the row\'s comment, and pressed by the row alone');
  // What the stack does with it, in the router this build ships: the nearest
  // 'home' under the screen in front is returned to; only when there is none
  // is a new one made, in place of the screen in front.
  const stack = fs.readFileSync(path.join(APP, 'node_modules/expo-router/build/react-navigation/routers/StackRouter.js'), 'utf8');
  const popTo = stack.slice(stack.indexOf("case 'POP_TO': {"), stack.indexOf("case 'GO_BACK':"));
  assert.match(popTo, /for \(let i = currentIndex; i >= 0; i--\) \{\s*if \(state\.routes\[i\]\.name === action\.payload\.name\) \{\s*index = i;\s*break;/);
  assert.match(popTo, /if \(index === -1\) \{[\s\S]*?const routes = state\.routes\.slice\(0, currentIndex\)\.concat\(route\);/);
  assert.match(popTo, /routes: \[\s*\.\.\.state\.routes\.slice\(0, index\),/);
  const router = fs.readFileSync(path.join(APP, 'node_modules/expo-router/build/global-state/router.js'), 'utf8');
  assert.match(router, /function dismissTo\(href, options\) \{\s*return linkTo\(\(0, href_1\.resolveHref\)\(href\), \{ \.\.\.options, event: 'POP_TO' \}\);/);
});

test('the home screen: the same request, the same words, and the row\'s button opens it', () => {
  const home = read('app/home.tsx');
  // The request that is out is read in one place — when the screen mounts, and
  // again when the row asks — and picked by the same function as the row's.
  assert.match(home, /const readUrgentWait = \(uid: string, id = ''\) =>\s*getDocs\(query\(collection\(db, 'urgentRequests'\), where\('clientUid', '==', uid\), where\('status', '==', 'open'\)\)\)\s*\.then\(snap => urgentWaitOf\(snap\.docs\.map\(d => \(\{ \.\.\.shapeJob\(d\.data\(\) as any\), id: d\.id \}\)\), new Date\(\), id\)\);/);
  assert.equal(home.split("collection(db, 'urgentRequests'), where('clientUid', '==', uid), where('status', '==', 'open')").length - 1, 1, 'one query for it');
  assert.equal(home.split('readUrgentWait(uid').length - 1, 2, 'on mount and when the window closes, and when the row asks');
  // The waiting line shows while it is out, under the same title as the row.
  assert.match(home, /const urgentWaitShown = urgentWaiting && !!urgentRequestId;/);
  assert.match(home, /const urgentWaitName = urgentWaitTitle\(urgentWaitShown && urgentWaitSlot\?\.id === urgentRequestId \? urgentWaitSlot : null, whenNow, tw\);/);
  assert.match(home, /\{urgentWaitShown && \(\s*<TouchableOpacity activeOpacity=\{0\.85\} accessibilityRole="button" onPress=\{\(\) => setUrgentOpen\(true\)\}/);
  assert.match(home, /color: '#5B21B6', textAlign: 'right' \}\}>\{urgentWaitName\}<\/T>/);

  // ── The row's button (review 23.12.2026) ──
  // Nothing of it arrives as a route parameter any more, and no ref keeps it.
  assert.match(home, /const navParams = useLocalSearchParams<\{ editJobId\?: string \}>\(\);/);
  assert.doesNotMatch(home, /navParams\?\.urgentWait|urgentWait\?: string|setParams\(\{ urgentWait|urgentWaitAskedAt/);
  // The ask is taken when this screen comes to the front — in one place, once
  // (lib/urgentWait), and a visitor's home takes it and opens nothing. It is
  // state, so that the window queue sees it.
  assert.match(home, /import \{[^}]*\burgentWaitAskStands, takeUrgentWaitAsk, URGENT_WAIT_ASK_MS\b[^}]*\} from '\.\.\/lib\/urgentWait';/);
  assert.match(home, /const \[urgentAsk, setUrgentAsk\] = useState<\{ at: number; id: string; read: boolean \} \| null>\(null\);\s*useFocusEffect\(useCallback\(\(\) => \{\s*const ask = takeUrgentWaitAsk\(Date\.now\(\)\);\s*(?:\/\/[^\n]*\n\s*)*if \(ask && !visitor\) setUrgentAsk\(\{ \.\.\.ask, read: false \}\);\s*\}, \[visitor\]\)\);/);
  assert.equal(home.split('takeUrgentWaitAsk(').length - 1, 1, 'taken in one place');
  assert.doesNotMatch(home, /askUrgentWait\(/, 'the home screen takes the ask; only the row leaves one');
  // Not for ever: whatever it waits for, it is let go at the limit, counted
  // from the press.
  assert.match(home, /useEffect\(\(\) => \{\s*if \(!urgentAsk\) return;\s*const tm = setTimeout\(\(\) => setUrgentAsk\(null\), Math\.max\(0, urgentAsk\.at \+ URGENT_WAIT_ASK_MS - Date\.now\(\)\)\);\s*return \(\) => clearTimeout\(tm\);\s*\}, \[urgentAsk\]\);/);

  // The request is read again before anything opens: this screen has been
  // mounted a while, and what it knows of the request may be old.
  const readFrom = home.indexOf("if (!urgentAsk || urgentAsk.read || myRole !== 'client') return;");
  const readEnd = home.indexOf('}, [urgentAsk, myRole]);', readFrom);
  assert.ok(readFrom > 0 && readEnd > readFrom, 'the read runs for each ask, once the role is known');
  const again = home.slice(readFrom, readEnd);
  // …for this ask alone: an answer that comes back for an older one changes nothing.
  assert.match(again, /const at = urgentAsk\.at;\s*let alive = true;/);
  assert.match(again, /const settle = \(stands: boolean\) => setUrgentAsk\(a => \(a\?\.at !== at \? a : stands \? \{ \.\.\.a, read: true \} : null\)\);/);
  // One is out: shown and listened to anew. None is, or the screen is ahead of
  // the read (sending, the window already open, on ✏️ too): the ask is let go.
  assert.match(again, /readUrgentWait\(uid, urgentAsk\.id\)\s*\.then\(live => \{\s*if \(!alive\) return;\s*if \(urgentSendingNow\.current \|\| urgentSheetOpen\.current \|\| !live\) \{ settle\(false\); return; \}\s*setUrgentRequestId\(live\.id\);\s*setUrgentWaiting\(true\);\s*watchUrgentRequest\(live\.id\);\s*settle\(true\);\s*\}\)/);
  // The read failed: the ask stands on what the screen already knows.
  assert.match(again, /\.catch\(err => \{ logError\('home:urgentRestore', err\); if \(alive\) settle\(true\); \}\);\s*return \(\) => \{ alive = false; \};/);
  assert.doesNotMatch(again, /setUrgentOpen/, 'the read opens nothing itself');

  // The window opens through the window queue, never beside it. The ask is a
  // window of the queue from the moment it is taken — the first in line, so
  // the review, "book again" and the help wait behind it. Behind it alone: the
  // two others a client presses for, rating and paying (23.12.2026)…
  const queue = home.indexOf('const { shown: shownWindow, up: windowUp, onShow: windowShown } = useWindowQueue([');
  assert.ok(queue > 0);
  assert.match(home.slice(queue, queue + 1200), /useWindowQueue\(\[\s*(?:\/\/[^\n]*\n\s*)*\['urgentWait', !!urgentAsk\],\s*(?:\/\/[^\n]*\n\s*)*\['jobForm', !!jobForm\],\s*(?:\/\/[^\n]*\n\s*)*\['review', !!rateAsked && !!pendingReviewBooking\],\s*\['pay', !!payFor\],\s*\['urgent', !!urgentPopupReq && !screenCovered\],/);
  assert.equal(home.split("['urgentWait',").length - 1, 1);
  // …with no Modal of its own: its turn is what opens the urgent window.
  assert.doesNotMatch(home, /visible=\{shownWindow === 'urgentWait'\}/);
  const turnFrom = home.indexOf("if (shownWindow !== 'urgentWait' || !urgentAsk) return;");
  const turnEnd = home.indexOf('}, [shownWindow, urgentAsk, urgentWaiting, urgentRequestId, otherSheetUp, homeFocused, screenCovered, windowShown]);', turnFrom);
  assert.ok(turnFrom > queue && turnEnd > turnFrom, 'below the queue, which it reads');
  const turn = home.slice(turnFrom, turnEnd);
  // It reports its turn (a window that does not is hidden and asked for
  // again), and keeps it while the request is still being read.
  assert.match(turn, /^if \(shownWindow !== 'urgentWait' \|\| !urgentAsk\) return;\s*(?:\/\/[^\n]*\n\s*)*windowShown\('urgentWait'\);\s*if \(!urgentAsk\.read\) return;/);
  // Only on a request that is out, with no other sheet of home up, home in
  // front and no gate over it.
  assert.match(turn, /const opens = urgentWaiting && !!urgentRequestId && !otherSheetUp && homeFocused && !screenCovered;/);
  // Used up once, whether it opens or not — and it opens only while it still
  // stands, once the screen it came from has slid away.
  assert.match(turn, /const at = urgentAsk\.at;\s*const tm = setTimeout\(\(\) => \{\s*setUrgentAsk\(null\);\s*if \(opens && urgentWaitAskStands\(at, Date\.now\(\)\)\) setUrgentOpen\(true\);\s*\}, opens \? Math\.max\(0, at \+ SHEET_EXIT_MS - Date\.now\(\)\) : 0\);\s*return \(\) => clearTimeout\(tm\);/);
  assert.equal((turn.match(/setUrgentOpen\(/g) ?? []).length, 1);
  // The only places that open the window: this turn; two presses on home (the
  // waiting line, and the "when" card's urgent button); and the press a
  // visitor made before signing in, carried out once he is in (actOnIntent).
  assert.equal(home.split('setUrgentOpen(true)').length - 1, 4);
  assert.doesNotMatch(home, /Promise\.resolve\(\)\.then\(\(\) => setUrgentOpen\(true\)\)/);
  // Nothing is read before it is declared (the screen's hooks run in order):
  // the ask, the read and the other sheets come before the queue, the turn after.
  const declared = home.indexOf('const [urgentAsk, setUrgentAsk] = useState');
  assert.ok(declared > 0 && declared < readFrom && readEnd < queue);
  assert.ok(home.indexOf("const readUrgentWait = (uid: string, id = '') =>") < readFrom);
  assert.ok(home.indexOf('const urgentSheetOpen = useRef(false);') > 0);
  const sheets = home.indexOf('const otherSheetUp = ');
  assert.ok(sheets > 0 && sheets < queue);
  assert.match(home.slice(sheets, sheets + 300), /\|\| freeSheetOpen \|\| quickRebookOpen \|\| urgentOpen \|\| reportOpen/, 'the urgent window, open, holds the queue\'s other windows');
});

// ── The mechanism, run ──────────────────────────────────────────────────────
// Reading the lines above says what is written; whether the window then opens
// in its turn is a matter of the order things happen in. So the home screen's
// own lines — its window queue (useWindowQueue), the ask, the read and the
// ask's turn — are cut out of app/home.tsx and run as they are, on a clock of
// the test's own, with the rest of the screen stood in for: a few hooks, the
// read of the request, and iOS's rule for windows (a Modal presented while
// another is up, or still sliding away, or while a screen is still sliding
// away, is refused for good — review 23.12.2026, and the queue's own comment).

const T0 = 1_766_480_000_000;
const MODAL_EXIT_MS = 400;   // a Modal going away still counts as up to iOS
const SCREEN_EXIT_MS = 400;  // …and so does a screen sliding away

/**
 * A home screen, as far as the row's button goes. `knows`: the request this
 * screen already shows as waiting (null: none). Mounted in front unless
 * `mount: false` (then `mount()`), as a client whose role is known.
 */
/** Who hears of the pushes: the last home screen drawn, as only one is in front. */
const hearing = new Set();
function homeRig({ role = 'client', visitor = false, knows = null, mount = true } = {}) {
  const home = read('app/home.tsx');
  const P = { role, visitor, knows, focused: true, covered: false, review: false, drawer: false, watched: [], reads: [], cameForElse: { current: false } };
  const clock = { now: T0, seq: 0, timers: [] };
  const setTimeout_ = (fn, ms = 0) => { const id = ++clock.seq; clock.timers.push({ id, at: clock.now + Math.max(0, Number(ms) || 0), fn }); return id; };
  const clearTimeout_ = (id) => { clock.timers = clock.timers.filter((t) => t.id !== id); };
  // The read of the request, answered when the test says so.
  P.read = (id) => {
    const r = { done: false, id };
    P.reads.push(r);
    return { then(ok) { r.ok = ok; return { catch(bad) { r.bad = bad; } }; } };
  };
  const R = miniReact();
  const useFocusEffect = (cb) => R.hooks.useEffect(() => (P.focused ? cb() : undefined), [cb, P.focused]);
  const src = `
    ${cut(home, 'const WINDOW_RETRY_MS = 1500;', '\n  return { shown, up: shown !== null && onScreen === shown ? shown : null, onShow };\n}', 'the window queue')}
    function Home() {
      const visitor = P.visitor, myRole = P.role, screenCovered = P.covered;
      ${cut(home, 'const [homeFocused, setHomeFocused] = useState(true);', '}, []));', 'home in front')}
      const [urgentOpen, setUrgentOpen] = useState(false);
      const [urgentWaiting, setUrgentWaiting] = useState(!!P.knows);
      const [urgentRequestId, setUrgentRequestId] = useState(P.knows);
      const urgentSendingNow = useRef(false), urgentSheetOpen = useRef(false);
      useEffect(() => { urgentSheetOpen.current = urgentOpen; }, [urgentOpen]);
      const watchUrgentRequest = (id) => { P.watched.push(id); };
      const readUrgentWait = (uid, id) => P.read(id);
      ${cut(home, 'const [urgentAsk, setUrgentAsk] = useState<{ at: number; id: string; read: boolean } | null>(null);', '}, [urgentAsk]);', 'the ask')}
      ${cut(home, "useEffect(() => {\n    if (!urgentAsk || urgentAsk.read || myRole !== 'client') return;", '}, [urgentAsk, myRole]);', 'the read')}
      const jobForm = null, nextSheet = null, extensionWaits = false, urgentPopupReq = null, newBookingModal = null, confirmedPopup = null, cancelledPopup = null, cancelledBack = false, seriesBack = false, rebookOffer = null, boardHelpOpen = false;
      const booking = null, profile = null, chatWith = null, a11yOpen = false, filterVisible = false, freeSheetOpen = false,
        quickRebookOpen = false, reportOpen = false, postJobOpen = false, whenCalOpen = false, enlargedPhoto = null, guestAsk = null, partWindowUp = false;
      const showMandatoryReview = P.review, drawer = P.drawer;
      const rateAsked = false, pendingReviewBooking = null, payFor = null;
      ${cut(home, 'const otherSheetUp = ', ';', 'home\'s other sheets')}
      ${cut(home, 'const { shown: shownWindow, up: windowUp, onShow: windowShown } = useWindowQueue([', '}, [shownWindow, urgentAsk, urgentWaiting, urgentRequestId, otherSheetUp, homeFocused, screenCovered, windowShown]);', 'the queue and the ask\'s turn')}
      return { urgentStill, urgentEnded, shownWindow, windowsBusy: shownWindow !== null || !!urgentAsk, windowShown, urgentAsk, urgentOpen, setUrgentOpen, urgentWaiting, setUrgentWaiting, urgentRequestId, urgentSendingNow };
    }
    return Home;`;
  const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  const env = {
    P, ...R.hooks, useFocusEffect, setTimeout: setTimeout_, clearTimeout: clearTimeout_, Date: { now: () => clock.now },
    auth: { currentUser: { uid: 'client-1' } }, logError: () => {}, wasAnnounced: () => false,
    takeUrgentWaitAsk, urgentWaitAskStands, URGENT_WAIT_ASK_MS,
    takeUrgentNews, onUrgentNews: (fn) => { hearing.forEach((stop) => stop()); const stop = onUrgentNews(fn); hearing.add(stop); return () => { stop(); hearing.delete(stop); }; },
    cameForElse: P.cameForElse, flatListRef: { current: null },
    SHEET_EXIT_MS: Number(home.match(/\nconst SHEET_EXIT_MS = (\d+);\n/)?.[1]),
  };
  assert.ok(env.SHEET_EXIT_MS >= SCREEN_EXIT_MS, 'a sheet\'s exit is waited out in full');
  const Home = new Function(...Object.keys(env), js)(...Object.values(env));

  // What is on screen, by iOS's rule. `events`: [ms since T0, what, which].
  const up = new Set();
  const refused = new Set();
  const events = [];
  let lastGone = -Infinity;
  let lastSlide = -Infinity;
  const present = (out) => {
    const want = new Set();
    if (out.shownWindow && out.shownWindow !== 'urgentWait') want.add(out.shownWindow);
    if (out.urgentOpen) want.add('urgent window');
    for (const n of [...up]) if (!want.has(n)) { up.delete(n); lastGone = clock.now; events.push([clock.now - T0, 'gone', n]); }
    for (const n of [...refused]) if (!want.has(n)) refused.delete(n);
    let reported = false;
    for (const n of want) {
      if (up.has(n) || refused.has(n)) continue;
      if (up.size > 0 || clock.now - lastGone < MODAL_EXIT_MS || clock.now - lastSlide < SCREEN_EXIT_MS) {
        refused.add(n);
        events.push([clock.now - T0, 'refused', n]);
        continue;
      }
      up.add(n);
      events.push([clock.now - T0, 'up', n]);
      // The queue's windows report when they are on screen (their Modal's onShow).
      if (n !== 'urgent window') { out.windowShown(n); reported = true; }
    }
    return reported;
  };
  let out = null;
  const settle = () => {
    for (let n = 0; ; n++) {
      assert.ok(n < 50, 'the screen settles');
      out = R.flush(Home);
      if (!present(out)) return;
    }
  };
  const rig = {
    get out() { return out; },
    events,
    reads: P.reads,
    watched: P.watched,
    get now() { return clock.now; },
    get onScreen() { return [...up]; },
    get refusals() { return events.filter((e) => e[1] === 'refused'); },
    mount() { lastSlide = clock.now; settle(); },
    /** Time passes: each timer in its turn, the screen drawn after each. */
    wait(ms) {
      const end = clock.now + ms;
      for (let n = 0; ; n++) {
        assert.ok(n < 5000, 'the timers settle');
        const due = clock.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        clock.now = Math.max(clock.now, due.at);
        clearTimeout_(due.id);
        due.fn();
        settle();
      }
      clock.now = end;
    },
    set(props) { Object.assign(P, props); settle(); },
    act(fn) { fn(out); settle(); },
    /** Another screen is pushed over home (the profile). */
    leave() { P.focused = false; lastSlide = clock.now; settle(); },
    /** "עריכה או ביטול" on the row: the ask is left, as app/profile.tsx leaves it. */
    press(id = 'req-1') { askUrgentWait(clock.now, id); },
    /** A push about the request was tapped (app/_layout.tsx). */
    push(kind) { tellUrgentNews(kind, clock.now); settle(); },
    cameForElse: P.cameForElse,
    /** …and home is the screen in front again, while the other slides away. */
    comeBack() { P.focused = true; lastSlide = clock.now; settle(); },
    /** The read of the request answers: the one that is out, or null. */
    answer(live, i = P.reads.length - 1) { const r = P.reads[i]; assert.ok(r && !r.done, 'a read is under way'); r.done = true; r.ok(live); settle(); },
    fail(i = P.reads.length - 1) { const r = P.reads[i]; assert.ok(r && !r.done, 'a read is under way'); r.done = true; r.bad(new Error('offline')); settle(); },
  };
  // No ask left by another test.
  takeUrgentWaitAsk(T0); takeUrgentNews(T0);
  if (mount) rig.mount();
  return rig;
}
const upAt = (rig, name) => rig.events.find((e) => e[1] === 'up' && e[2] === name)?.[0];

test('run: back on the home screen that is there, the request is read again and the window opens in its turn — once', () => {
  const rig = homeRig({ knows: 'r1' });
  rig.wait(60_000);
  rig.leave();                       // the profile, opened from the header
  rig.wait(45_000);
  const pressed = rig.now - T0;
  rig.press('r1');
  rig.comeBack();
  // Taken at once, by this screen — and nothing is left for another.
  assert.deepEqual(rig.out.urgentAsk, { at: T0 + pressed, id: 'r1', read: false });
  assert.equal(takeUrgentWaitAsk(rig.now), null);
  assert.equal(rig.reads.length, 1, 'the request is read again');
  assert.equal(rig.reads[0].id, 'r1', 'the one whose row it was');
  assert.equal(rig.out.urgentOpen, false, 'nothing opens before the read and the turn');
  rig.wait(120);
  rig.answer({ id: 'r1' });
  assert.equal(rig.out.urgentOpen, false, 'the profile is still sliding away');
  rig.wait(2000);
  assert.equal(rig.out.urgentOpen, true);
  assert.deepEqual(rig.onScreen, ['urgent window']);
  assert.deepEqual(rig.refusals, []);
  assert.ok(upAt(rig, 'urgent window') - pressed >= SCREEN_EXIT_MS, 'not while the profile slides away');
  assert.ok(upAt(rig, 'urgent window') - pressed <= 1000, 'and not long after');
  assert.deepEqual(rig.watched, ['r1'], 'listened to anew');
  assert.equal(rig.out.urgentAsk, null, 'used up');
  // Closed: it never opens again by itself — not at the limit, not later, and
  // not when the screen comes to the front again.
  rig.act((o) => o.setUrgentOpen(false));
  rig.wait(URGENT_WAIT_ASK_MS * 3);
  rig.leave();
  rig.wait(5000);
  rig.comeBack();
  rig.wait(URGENT_WAIT_ASK_MS * 3);
  assert.equal(rig.out.urgentOpen, false);
  assert.equal(rig.reads.length, 1);
  assert.equal(rig.events.filter((e) => e[1] === 'up').length, 1);
});

test('run: a request this screen never heard of is the one that opens; one that has gone opens nothing', () => {
  // Sent from the website since this screen mounted: the row shows it (a
  // listener of its own), and this screen learns of it from the read.
  const unheard = homeRig();
  unheard.leave();
  unheard.wait(3000);
  unheard.press();
  unheard.comeBack();
  // On a slow line: the ask keeps its turn for as long as the read takes (it
  // reports its turn — a window that does not is hidden and asked for again),
  // and the window opens the moment the request is back.
  unheard.wait(2100);
  assert.equal(unheard.out.shownWindow, 'urgentWait');
  assert.equal(unheard.out.urgentOpen, false);
  unheard.answer({ id: 'r9' });
  unheard.wait(1);
  assert.equal(unheard.out.urgentOpen, true);
  unheard.wait(2000);
  assert.equal(unheard.out.urgentRequestId, 'r9');
  assert.equal(unheard.out.urgentWaiting, true);
  assert.deepEqual(unheard.watched, ['r9']);
  assert.deepEqual(unheard.refusals, []);

  // Taken or cancelled between the press and the arrival: nothing opens, and
  // nothing is left set — the queue's own windows go on as before.
  const gone = homeRig({ knows: 'r1' });
  gone.leave();
  gone.wait(3000);
  gone.press();
  gone.comeBack();
  gone.wait(300);
  gone.answer(null);
  assert.equal(gone.out.urgentAsk, null, 'let go at once');
  gone.wait(URGENT_WAIT_ASK_MS * 2);
  assert.equal(gone.out.urgentOpen, false);
  assert.deepEqual(gone.onScreen, []);
  assert.equal(gone.out.windowsBusy, false, 'no window is waited for');
  gone.set({ review: true });
  gone.wait(2000);
  assert.deepEqual(gone.onScreen, ['review'], 'the review shows as it always did');
  assert.deepEqual(gone.refusals, []);
});

test('run: a window that opens by itself never meets the urgent window (review 23.12.2026)', () => {
  // The fault as it was found: with no home screen underneath, the row's
  // button mounts one — and the review of a finished job opens by itself on
  // a home screen that mounts, a moment before the request is back.
  const fresh = homeRig({ role: null, mount: false });
  fresh.press();
  fresh.mount();
  fresh.wait(150);
  fresh.set({ review: true });       // the bookings answered first
  fresh.wait(400);
  assert.deepEqual(fresh.onScreen, [], 'the review waits behind the ask');
  fresh.set({ role: 'client' });     // the role is known: the request is read
  assert.equal(fresh.reads.length, 1);
  fresh.wait(250);
  fresh.answer({ id: 'r1' });
  fresh.wait(3000);
  assert.deepEqual(fresh.onScreen, ['urgent window']);
  assert.ok(upAt(fresh, 'urgent window') >= SCREEN_EXIT_MS);
  // The review is still due, and waits for as long as the request is being looked at.
  fresh.wait(10_000);
  assert.deepEqual(fresh.onScreen, ['urgent window']);
  assert.deepEqual(fresh.refusals, []);
  fresh.act((o) => o.setUrgentOpen(false));
  fresh.wait(3000);
  assert.deepEqual(fresh.onScreen, ['review'], 'and shows once it is closed');
  assert.deepEqual(fresh.refusals, []);
  assert.deepEqual(fresh.events.map((e) => `${e[1]} ${e[2]}`), ['up urgent window', 'gone urgent window', 'up review']);

  // The same arrival with everything back at once (the role and the request
  // from the phone's own store): still not before the screen it took the
  // place of has slid away.
  const quick = homeRig({ mount: false });
  quick.press();
  quick.mount();
  quick.wait(60);
  quick.answer({ id: 'r1' });
  assert.equal(quick.out.urgentOpen, false);
  quick.wait(3000);
  assert.deepEqual(quick.onScreen, ['urgent window']);
  assert.ok(upAt(quick, 'urgent window') >= SCREEN_EXIT_MS);
  assert.deepEqual(quick.refusals, []);

  // A window of the queue already on screen when the ask arrives: the urgent
  // window waits for it to go, and for the beat after it.
  const busy = homeRig({ knows: 'r1' });
  busy.wait(5000);
  busy.set({ review: true });
  busy.wait(2000);
  assert.deepEqual(busy.onScreen, ['review']);
  busy.leave();                      // a notification opened the bookings over it
  busy.wait(1000);
  busy.press();
  busy.comeBack();
  busy.answer({ id: 'r1' });
  busy.wait(6000);
  assert.deepEqual(busy.onScreen, ['review'], 'not over the review');
  assert.equal(busy.out.urgentOpen, false, 'and no state is set that nothing shows');
  busy.set({ review: false });       // "later"
  const closed = busy.now - T0;
  busy.wait(3000);
  assert.deepEqual(busy.onScreen, ['urgent window']);
  assert.ok(upAt(busy, 'urgent window') - closed >= MODAL_EXIT_MS);
  assert.deepEqual(busy.refusals, []);

  // …and when it stays up past the limit, the ask is gone: closing it then
  // opens nothing.
  const late = homeRig({ knows: 'r1' });
  late.wait(5000);
  late.set({ review: true });
  late.wait(2000);
  late.leave();
  late.wait(1000);
  late.press();
  late.comeBack();
  late.answer({ id: 'r1' });
  late.wait(URGENT_WAIT_ASK_MS);
  assert.equal(late.out.urgentAsk, null);
  late.set({ review: false });
  late.wait(60_000);
  assert.equal(late.out.urgentOpen, false);
  assert.deepEqual(late.onScreen, []);
  assert.equal(late.out.windowsBusy, false);
});

test('run: the ask never outlives its limit, and never holds the screen\'s other windows for good', () => {
  // The read never answers.
  const slow = homeRig({ knows: 'r1' });
  slow.leave();
  slow.wait(2000);
  slow.press();
  slow.comeBack();
  slow.set({ review: true });
  slow.wait(URGENT_WAIT_ASK_MS - 1);
  assert.ok(slow.out.urgentAsk, 'still asked, a moment before the limit');
  assert.deepEqual(slow.onScreen, [], 'and the review waits behind it');
  slow.wait(1);
  assert.equal(slow.out.urgentAsk, null, 'let go at the limit, counted from the press');
  slow.answer({ id: 'r1' });          // an answer that comes too late
  slow.wait(60_000);
  assert.equal(slow.out.urgentOpen, false);
  assert.deepEqual(slow.onScreen, ['review'], 'the review got its turn');
  assert.deepEqual(slow.refusals, []);

  // The role never arrives (no line): the same.
  const noRole = homeRig({ role: null, mount: false });
  noRole.press();
  noRole.mount();
  noRole.wait(URGENT_WAIT_ASK_MS);
  assert.equal(noRole.out.urgentAsk, null);
  assert.equal(noRole.reads.length, 0);
  noRole.wait(1000);
  assert.equal(noRole.out.windowsBusy, false);

  // A gate over home (lib/screenCover) for the whole time: nothing opens
  // under it, and nothing after it has gone.
  const gated = homeRig({ knows: 'r1' });
  gated.leave();
  gated.press();
  gated.set({ covered: true });
  gated.comeBack();
  gated.answer({ id: 'r1' });
  gated.wait(URGENT_WAIT_ASK_MS);
  gated.set({ covered: false });
  gated.wait(60_000);
  assert.equal(gated.out.urgentOpen, false);

  // Pressed, and nobody came to the home screen in time: the next arrival
  // finds no ask (lib/urgentWait), reads nothing and opens nothing.
  const away = homeRig({ knows: 'r1' });
  away.leave();
  away.press();
  away.wait(URGENT_WAIT_ASK_MS);
  away.comeBack();
  away.wait(60_000);
  assert.equal(away.out.urgentAsk, null);
  assert.equal(away.reads.length, 0);
  assert.equal(away.out.urgentOpen, false);
  assert.equal(takeUrgentWaitAsk(away.now), null, 'and none is left standing');
});

test('run: the screen is ahead of the ask, the read fails, or it is not a client\'s home', () => {
  // He pressed the waiting line on home before the read answered: the window
  // is open already, and the ask adds nothing — one window, opened once.
  const ahead = homeRig({ knows: 'r1' });
  ahead.leave();
  ahead.press();
  ahead.comeBack();
  ahead.wait(1200);
  ahead.act((o) => o.setUrgentOpen(true));
  ahead.answer({ id: 'r1' });
  assert.equal(ahead.out.urgentAsk, null);
  ahead.wait(60_000);
  assert.deepEqual(ahead.onScreen, ['urgent window']);
  assert.deepEqual(ahead.watched, [], 'the listener he has is left alone');
  assert.equal(ahead.events.filter((e) => e[1] === 'up').length, 1);
  assert.deepEqual(ahead.refusals, []);

  // Another sheet of home was opened meanwhile (the menu): not over it, and
  // not later by itself once it has closed.
  const menu = homeRig({ knows: 'r1' });
  menu.leave();
  menu.press();
  menu.comeBack();
  menu.wait(1200);
  menu.set({ drawer: true });
  menu.answer({ id: 'r1' });
  menu.wait(3000);
  assert.equal(menu.out.urgentOpen, false);
  menu.set({ drawer: false });
  menu.wait(60_000);
  assert.equal(menu.out.urgentOpen, false);
  assert.equal(menu.out.urgentAsk, null);

  // A request being sent when the read answers: let go.
  const mid = homeRig({ knows: 'r1' });
  mid.leave();
  mid.press();
  mid.comeBack();
  mid.act((o) => { o.urgentSendingNow.current = true; });
  mid.answer({ id: 'r1' });
  mid.wait(60_000);
  assert.equal(mid.out.urgentOpen, false);
  assert.deepEqual(mid.watched, []);

  // The read failed: the ask stands on what this screen already knows, as a
  // press on its own waiting line would — and opens nothing when it knows of none.
  const offline = homeRig({ knows: 'r1' });
  offline.leave();
  offline.press();
  offline.comeBack();
  offline.fail();
  offline.wait(3000);
  assert.deepEqual(offline.onScreen, ['urgent window']);
  const blind = homeRig();
  blind.leave();
  blind.press();
  blind.comeBack();
  blind.fail();
  blind.wait(60_000);
  assert.equal(blind.out.urgentOpen, false);
  assert.equal(blind.out.urgentAsk, null);

  // A visitor's home ('/') takes the ask off and does nothing with it.
  const visitor = homeRig({ role: null, visitor: true, mount: false });
  visitor.press();
  visitor.mount();
  assert.equal(visitor.out.urgentAsk, null);
  assert.equal(takeUrgentWaitAsk(visitor.now), null);
  visitor.wait(60_000);
  assert.equal(visitor.reads.length, 0);
  assert.equal(visitor.out.urgentOpen, false);

  // Two presses, two visits to the bookings: each ask is its own, and an
  // answer to the first read says nothing about the second.
  const twice = homeRig({ knows: 'r1' });
  twice.leave();
  twice.press();
  twice.comeBack();
  twice.wait(100);
  twice.leave();
  twice.wait(100);
  twice.press();
  twice.comeBack();
  assert.equal(twice.reads.length, 2);
  twice.answer(null, 0);              // the first read, late: for an ask that is gone
  assert.ok(twice.out.urgentAsk && !twice.out.urgentAsk.read, 'the second ask still waits for its own read');
  twice.answer({ id: 'r1' }, 1);
  twice.wait(3000);
  assert.deepEqual(twice.onScreen, ['urgent window']);
  assert.equal(twice.events.filter((e) => e[1] === 'up').length, 1);
  assert.deepEqual(twice.refusals, []);
});

// ── The two pushes about a request nobody has taken (24.12.2026) ─────────────
test('run: "nobody has taken it yet" opens the waiting card, and it says so', () => {
  const rig = homeRig({ knows: 'r1' });
  rig.push('wait');
  assert.equal(rig.out.urgentStill, true);
  assert.equal(rig.cameForElse.current, true, 'the rating window does not open by itself on top');
  rig.answer({ id: 'r1' });
  rig.wait(3000);
  assert.deepEqual(rig.onScreen, ['urgent window']);
  assert.equal(rig.out.urgentEnded, false);
  // Taken or withdrawn on the way here: nothing opens.
  const gone = homeRig();
  gone.push('wait');
  gone.answer(null);
  gone.wait(3000);
  assert.equal(gone.out.urgentOpen, false);
});

test('run: "its hour came" says it on the "when" card, and opens no window; from another screen too, once', () => {
  const rig = homeRig();
  rig.leave();
  rig.push('end');
  assert.equal(rig.out.urgentEnded, false, 'home is not in front');
  rig.comeBack();
  assert.equal(rig.out.urgentEnded, true);
  rig.wait(3000);
  assert.equal(rig.out.urgentOpen, false);
  assert.equal(rig.reads.length, 0);
  assert.equal(takeUrgentNews(rig.now), '', 'taken once');
  // A provider's home, or one whose role is not known yet, leaves it standing.
  rig.leave();
  const early = homeRig({ role: null });
  early.push('end');
  assert.equal(early.out.urgentEnded, false);
  early.set({ role: 'client' });
  assert.equal(early.out.urgentEnded, true);
  // An ask of long ago is no longer wanted.
  tellUrgentNews('end', T0);
  assert.equal(takeUrgentNews(T0 + URGENT_NEWS_MS), '');
});

test('the home screen: the words of both, and the end of a request it was watching', () => {
  const home = read('app/home.tsx');
  assert.match(home, /\{urgentStill && \(\s*<T [^\n]*\{trNow\('urgentStillNobody'\)\}<\/T>/);
  const box = cut(home, '{urgentEnded && !urgentWaitShown && (', '\n        </View>\n      )}', 'the end');
  assert.match(box, /trNow\('urgentNobody'\)/);
  assert.match(box, /setUrgentEnded\(false\);[\s\S]{0,400}setWhenPick\(\{ urgent: true, ymd: whenTodayUrgentOpen \? whenTodayYmd : whenTomorrowYmd \}\);\s*\}\}>\s*<T [^\n]*\{trNow\('urgentPickHour'\)\}/);
  for (const k of ['urgentStillNobody', 'urgentNobody', 'urgentPickHour', 'urgentBackOut', 'urgentMyRequest']) {
    for (const L of LANGS) assert.ok(translations[L][k], `${k} in ${L}`);
  }
  // Watched, and run as it is: ended by its time, not by the client.
  const watch = (last, { edit = null, ends = Date.now() - 1000 } = {}) => {
    const log = [];
    let heard;
    const set = (k) => (v) => log.push([k, v]);
    const env = {
      urgentUnsubRef: { current: null }, urgentExpiryTimer: { current: null }, urgentSheetOpen: { current: false }, urgentEditBusy: { current: false }, urgentEdit: { current: edit }, urgentSendingNow: { current: false },
      setTimeout: () => 1, clearTimeout: () => {}, db: {}, doc: () => 'ref', logError: () => {}, auth: { currentUser: { uid: 'c1' } },
      onSnapshot: (_r, ok, bad) => { heard = { ok, bad }; return () => {}; }, expiryOf: () => ends, slotOf: () => null,
      lastUrgentRef: { current: null }, getDoc: async () => ({ data: () => ({ address: 'x' }) }), urgentDetailsRef: (id) => id,
      setUrgentWaitSlot: () => {}, setUrgentFoundName: () => {}, setUrgentFoundUid: () => {}, resetUrgentChoices: () => {}, urgentTimeDefaults: () => {}, removeUrgentRequest: async () => {}, setUrgentEditing: () => {}, setUrgentPhotos: () => {}, setUrgentNotes: () => {}, t: {},
      // With no send of his it is not his own doing, and here nothing is in its place.
      findUrgentSent: (e) => { log.push(['open', 'looked for']); if (!e.press) e.heard(); },
      setUrgentWaiting: set('waiting'), setUrgentRequestId: set('id'), setUrgentStill: set('still'), setUrgentEnded: set('ended'), setUrgentOpen: set('open'),
    };
    const js = ts.transpileModule(`${cut(home, 'const watchUrgentRequest = (id: string) => {', '\n    urgentUnsubRef.current = unsub;\n  };', 'the watch')} return watchUrgentRequest;`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
    new Function(...Object.keys(env), js)(...Object.values(env))('r1');
    env.urgentUnsubRef.current = env.urgentUnsubRef.current ?? (() => {});
    heard.ok({ exists: () => true, data: () => ({ status: 'open' }) });
    last(heard);
    return log.filter(([k]) => k === 'ended' || k === 'open').map(([k, v]) => `${k}:${v}`);
  };
  const doc_ = (d) => ({ exists: () => !!d, data: () => d });
  assert.deepEqual(watch((h) => h.ok(doc_(null))), ['ended:true', 'open:false'], 'deleted once its time was up');
  assert.deepEqual(watch((h) => h.ok(doc_({ status: 'expired' }))), ['ended:true', 'open:false']);
  // Its hour is days ahead: he called it off on the website, or booked a provider in its place.
  const ahead = { ends: Date.now() + 3 * 86400000 };
  assert.deepEqual(watch((h) => h.ok(doc_({ status: 'expired' })), ahead), [], '"no provider took it" was said to whoever called it off');
  assert.deepEqual(watch((h) => h.ok(doc_(null)), ahead), []);
  assert.deepEqual(watch((h) => h.bad({ code: 'permission-denied' })), ['ended:true', 'open:false'], 'gone reads as refused');
  assert.deepEqual(watch((h) => h.ok(doc_({ status: 'cancelled' }))), [], 'called off by the client');
  assert.deepEqual(watch((h) => h.ok(doc_({ status: 'taken' }))), [], 'taken');
  // The form ✏️ has up stays, with the card under it, once it is known that his other phone has put nothing in its place; a send of his own that had no answer may be what ended it.
  assert.deepEqual(watch((h) => h.ok(doc_(null)), { edit: { id: 'r1', press: '', open: true } }), ['open:looked for', 'ended:true']);
  assert.deepEqual(watch((h) => h.ok(doc_(null)), { edit: { id: 'r1', press: 'x', open: true } }), ['open:looked for']);
});

test('the website picks and names the request the same way', crossRepo, () => {
  const site = fs.readFileSync(path.join(SITE, 'src/lib/whenCard.ts'), 'utf8');
  const app = read('lib/urgentWait.ts');
  // The pick: live, the nearest hour first, or the one asked for.
  const fn = (src, name) => src.slice(src.indexOf(`export function ${name}<`), src.indexOf('\n}', src.indexOf(`export function ${name}<`))).replace(/<[RT]\b/g, '<X').replace(/\b[RT](?=\)|\[|\s\|)/g, 'X');
  for (const name of ['urgentWaitsOf', 'urgentWaitOf']) {
    assert.ok(fn(app, name).length > 100, name);
    assert.equal(fn(site, name), fn(app, name), name);
  }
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
  // The colours as they are without high contrast.
  const css = fs.readFileSync(path.join(SITE, 'src/styles/global.css'), 'utf8').replace(/var\(--k-\w+, (#\w+)\)/g, '$1');
  assert.match(css, /\.booking-card\.bk-rich\.bk-urgent-wait \{ background: #F5F3FF; border-color: #DDD6FE; border-inline-start-color: #7C3AED; \}/);
  assert.match(css, /\.bk-urgent-wait \.bk-who b \{ font-size: 15px; font-weight: 900; line-height: 1\.3; color: #5B21B6; \}/);
  assert.match(css, /\.bk-urgent-wait \.bk-who small \{ font-size: 12px; font-weight: 600; color: #6D28D9; \}/);
  assert.match(css, /\.btn\.btn-urgent-wait \{ background: #7C3AED; \}/);
  const bookings = fs.readFileSync(path.join(SITE, 'src/components/ClientBookings.tsx'), 'utf8');
  assert.match(bookings, /const waitRows = tab === 'active' \? urgentWaits : \[\];/);
  assert.match(bookings, /const activeCount = active\.length \+ urgentWaits\.length;/);
});
