// Her switch "זמין" took a provider off every day: with another day chosen she was not in the
// list, and with none her button was dead. The owner, 24.12.2026: it says whether she is available
// now, so off it counts for today alone (1.1.2027). Home's own lines; the form of an order is in
// test/orderForms, its rule in test/orderFacts. The website: its test/settleWindows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';
import { addDays, todayYmd } from '../.tsbuild/workDiary.mjs';
import { busySlotOf } from '../.tsbuild/bookingActions.mjs';
import { cut } from './miniReact.mjs';
import { mount, screenPart, windowParts, wordsOf } from './drawn.mjs';

const home = fs.readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
const he = translations.he;
const lib = {};
for (const f of fs.readdirSync(new URL('../.tsbuild', import.meta.url))) if (/^(?!translations)\w+\.mjs$/.test(f)) Object.assign(lib, await import(`../.tsbuild/${f}`));
const TODAY = todayYmd(), TOMORROW = addDays(TODAY, 1), DAY = 24 * 60;

/** A provider as home keeps her at `at`, from her document. */
const { toCleaner, liveCleaner } = screenPart([cut(home, 'function toCleaner(', '\n}\n', 'her record'), cut(home, 'function liveCleaner(', '\n}\n', 'her record now')].join('\n'), '{ toCleaner, liveCleaner }', { ...lib, trNow: (k) => he[k], resolvePhoto: () => '' });
/** A job of hers tomorrow. */
const held = (h, hours) => busySlotOf({ bookingDate: TOMORROW, startTime: `${h}:00`, hours });
const DOC = { role: 'cleaner', name: 'דנה', city: 'חיפה', price: 80, types: ['ניקיון רגיל'], payment: ['cash'] };
const live = (more = {}, at = new Date()) => liveCleaner(toCleaner({ id: 'p1', data: () => ({ ...DOC, ...more }) }), at);

test('her openings on the card: with the switch off, those after today alone', () => {
  // Today's to the end of the day, whatever the hour the test runs at.
  const freeSlots = [{ id: 'f0', date: TODAY, s: 0, e: DAY }, { id: 'f1', date: TOMORROW, s: 600, e: 720 }, { id: 'f2', date: addDays(TODAY, 3), s: 600, e: 720 }];
  const shown = (o) => live({ freeSlots, ...o }).freeActive.map((f) => f.id);
  const on = shown({});
  assert.deepEqual(on.slice(-2), ['f1', 'f2']);
  assert.deepEqual(shown({ available: false }), ['f1', 'f2']);
  assert.deepEqual(shown({ available: false, busySlots: [held(10, 2)] }), ['f2'], 'taken is taken');
  const off = live({ available: false });
  assert.deepEqual([off.available, off.availableFlag, off.busyNow, off.onShift], [false, false, false, false]);
});

const quiet = new Proxy({}, { get: () => ({}) });
const drawn = (name, props) => mount((hooks) => screenPart(cut(home, `function ${name}(`, '\n}\n', name), name, {
  ...windowParts, ...lib, ...hooks, React: { ...hooks, memo: (x) => x }, useAvatar: () => null, trNow: (k) => he[k], trLang: () => 'he', cityNameOf: (c) => c.city, cityOf: (_t, x) => x, freeDayLabel: () => 'מחר', freeWhen: () => 'מחר', servicesAsked: () => [],
  useLanguage: () => ({ t: he, lang: 'he', isRTL: true, flipSide: true, highContrast: false, textScale: 1 }), useAppColors: () => quiet, createS: () => new Proxy({}, { get: (_o, k) => ({ name: k }) }), rtlRows: (x) => x, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
  TEXT: quiet, HC: quiet, FREE_TEAL: '', FREE_TEAL_BG: '', FREE_TEAL_TEXT: '', NO_TYPES: [], db: {}, collection: () => ({}), getDocs: async () => ({ empty: true, docs: [], metadata: {} }), fetchPortfolio: async () => [], addressText: () => '', shownRating: () => '', newestReviews: (x) => x, CleanerTraitsSection: 'CleanerTraitsSection',
  ...Object.fromEntries(['View', 'T', 'TouchableOpacity', 'LinearGradient', 'Image', 'ServiceInfoBtn', 'ScrollView', 'HeaderButton', 'Stars', 'ReviewsModal', 'Modal', 'SafeAreaView', 'MaterialIcons'].map((x) => [x, x])),
}), props);
const button = (it, ...words) => it.all().find((e) => e.type === 'TouchableOpacity' && words.includes(wordsOf(e.props.children)));

test('no day chosen: she is not available now, and her button is the one of a provider who is off shift now', () => {
  const week = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { active: false, start: 8, end: 16 }]));
  const off = live({ available: false }), shift = live({ availability: week, availabilitySet: true });
  assert.deepEqual([shift.available, shift.onShift], [true, false]);
  const nothing = () => {};
  const seen = (cleaner) => {
    const booked = [];
    const card = drawn('CleanerCardInner', { cleaner, isSel: true, onSelect: nothing, onBook: (c) => booked.push(c.id), onChat: nothing, onProfile: nothing }).draw();
    const b = button(card, he.bookBtnShort, he.notAvailBtn), { onPress: _1, ...of } = b.props;
    b.props.onPress();
    const page = drawn('CleanerProfile', { cleaner, visible: true, visitor: false, onClose: nothing, onBook: (c) => booked.push(c.id), onChat: nothing }).draw();
    const f = button(page, he.bookLaterBtn, he.bookNowBtn, he.notAvailBtn), { onPress: _2, ...foot } = f.props;
    const badge = page.texts().find((x) => [he.availNow, he.notAvailNow].includes(x));
    f.props.onPress();
    card.leave(); page.leave();
    return { card: [wordsOf(b.props.children), !!b.props.disabled, JSON.stringify(of)], page: [wordsOf(f.props.children), !!f.props.disabled, JSON.stringify(foot)], booked, badge };
  };
  const hers = seen(off);
  assert.deepEqual([hers.card.slice(0, 2), hers.page.slice(0, 2), hers.booked], [[he.bookBtnShort, false], [he.bookLaterBtn, false], ['p1', 'p1']]);
  assert.deepEqual([hers.card, hers.page], [seen(shift).card, seen(shift).page]);
  assert.equal(hers.badge, he.notAvailNow);
  // As a visitor has her, from the server's list.
  const visited = seen(lib.toAppCleaner({ id: 'p1', name: 'דנה ל.', town: 'חיפה', services: ['ניקיון רגיל'], price: 80, on: false, onShift: false }));
  assert.deepEqual([visited.card.slice(0, 2), visited.page.slice(0, 2), visited.booked, visited.badge], [[he.bookBtnShort, false], [he.bookLaterBtn, false], ['p1', 'p1'], he.notAvailNow]);
});

test('a day chosen: not in the list for today, and for another day by her hours and what she holds', () => {
  const free = (her, ymd, hour = 10) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return screenPart(cut(home, '  const whenFreeVerdict = (', '\n  };\n', 'free then'), 'whenFreeVerdict', { ...lib, visitor: false, whenPick: { ymd }, whenDay: new Date(y, m - 1, d), whenHour: hour, whenS0: hour * 60, whenLen: 2, whenTodayYmd: TODAY })(her);
  };
  const off = live({ available: false });
  assert.deepEqual([free(off, TODAY), free(live(), TODAY), free(off, TOMORROW), free(live(), TOMORROW)], [null, 'unset', 'unset', 'unset']);
  assert.equal(free(live({ available: false, busySlots: [held(11, 1)] }), TOMORROW), null);
});
