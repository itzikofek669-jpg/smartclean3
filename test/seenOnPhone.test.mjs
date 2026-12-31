// What two people saw on the phone and on the site on 31.12.2026, and no test had: the
// price row at large text, the night note over the form, the words that offered a button
// that was not there, and the language window to a screen reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';
import { priceChips } from '../.tsbuild/orderMemory.mjs';
import { cut } from './miniReact.mjs';
import { elements, keyboard, loadLib, mount, screenPart, windowParts, wordsOf } from './drawn.mjs';
import * as statusPill from '../.tsbuild/statusPill.mjs';
import { unansweredPast } from '../.tsbuild/bookingTabs.mjs';
import { settleWords } from '../.tsbuild/settleWords.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const home = read('app/home.tsx');
const he = translations.he;
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];

test('the amounts: one row at the usual size on every phone, and more than one, whole, when the text is large', () => {
  const { priceChipBox } = loadLib('lib/buttonStyles.ts', {});
  /** How many stand in each line, as flex wraps them: by the basis, kept between the least and the most. */
  const lines = (room, scale, chips) => {
    const box = priceChipBox(scale), each = Math.max(box.minWidth, 0), out = [];
    assert.deepEqual([box.flexGrow, box.flexBasis], [1, 0], 'they share the line');
    let n = 0, used = 0;
    for (let i = 0; i < chips; i++) {
      const w = each + (n ? 4 : 0);
      if (n && used + w > room) { out.push(n); n = 0; used = 0; }
      used += n ? w : each; n++;
    }
    return [...out, n];
  };
  assert.equal(priceChips(80).length, 7);
  for (const phone of [320, 360, 375, 390, 440]) assert.deepEqual(lines(phone - 32, 1, 7), [7], `${phone}`);
  // The app's own largest text, and iPhone's: never more in a line than there is room for.
  for (const [phone, scale, as] of [[375, 1.3, [7]], [320, 1.3, [6, 1]], [390, 2, [5, 2]], [440, 3.1, [4, 3]], [402, 3.1, [3, 3, 1]]]) {
    const each = lines(phone - 32, scale, 7);
    assert.deepEqual(each, as, `${phone} ${scale}`);
    for (const n of each) assert.ok(n * priceChipBox(scale).minWidth + (n - 1) * 4 <= phone - 32, `${phone} ${scale}: ${each}`);
    // "₪150" in the heaviest weight, 12 points: about 2.4 of them wide.
    assert.ok(priceChipBox(scale).minWidth >= 12 * scale * 2.4 + 3, `${scale}`);
  }
  // Both forms that have the row.
  const rows = [...home.matchAll(/<View style=\{\{ ([^\n]*?) \}\}>\n\s*\{priceChips\((\w+)\)\.map\(p => \(\n[\s\S]*?style=\{\{ ([^,]*),/g)].map((m) => [m[2], /flexDirection: 'row-reverse', flexWrap: 'wrap'/.test(m[1]), m[3]]);
  assert.deepEqual(rows, ['budget', 'urgentMaxPrice'].map((x) => [x, true, '...priceChipBox(textScale * PixelRatio.getFontScale())']));
});

// The size of a text follows the client's, and the height of its line does not (lib/LanguageContext T):
// the price on every card lost the top of its digits (31.12.2026).
test('no text has a line lower than its letters are at the app\'s largest size', () => {
  const low = [];
  for (const dir of ['app', 'lib']) for (const f of fs.readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })) {
    if (!f.endsWith('.tsx')) continue;
    for (const [style] of read(`${dir}/${f}`).matchAll(/\{[^{}]*\}/g)) {
      const of = (k) => Number(style.match(new RegExp(`\\b${k}: ([\\d.]+)`))?.[1]);
      if (of('lineHeight') < of('fontSize') * 1.25) low.push(`${f}: ${style}`);
    }
  }
  assert.deepEqual(low, []);
  assert.match(home, /pricePillNum: \{[^}]*fontSize: 16 \}/);
});

test('the day, the start and the length: their boxes stand on one line, also where a long label is drawn smaller', () => {
  // French at large text: "Combien d'heures" is drawn smaller to fit, and its box stood 7 points over the other two.
  const rows = [...home.matchAll(/<View style=\{\{ ([^\n]*?) \}\}>\n\s*<View style=\{\{ flex: 1\.[23], gap: 6 \}\}>/g)].map((m) => m[1]);
  assert.deepEqual(rows, Array(2).fill("flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 8"));
});

// Android's Back shuts the keyboard, and the field is still the one in hand: the list stayed over the
// floor, the flat and the whole address, and "book" was pressed over them (31.12.2026).
test('the addresses offered under the field go with the keyboard, and one still on its way does not open them again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let keys, answer;
  const src = cut(home, 'function AddressAutocomplete(', '\n}\n', 'the field');
  const rig = mount((hooks) => {
    keys = keyboard(hooks);
    return screenPart(src, 'AddressAutocomplete', { ...hooks, Keyboard: keys.Keyboard, useAppColors: () => ({}), createS: () => ({}), StyleSheet: { create: (x) => x }, trNow: (k) => he[k], View: 'View', T: 'T', TextInput: 'TextInput', TouchableOpacity: 'TouchableOpacity', suggestAddresses: () => new Promise((go) => { answer = go; }) });
  }, { value: '', onChange() {} }).draw();
  const some = async () => { answer([{ main: 'ויצמן 5', secondary: 'חולון' }]); for (let n = 0; n < 9; n++) await null; rig.draw(); };
  const type = () => { rig.all().find((e) => e.type === 'TextInput').props.onChangeText('ויצמן 5'); t.mock.timers.tick(500); };
  keys.comes(); type(); await some();
  assert.ok(rig.says('ויצמן 5'));
  keys.goes(); rig.draw();
  assert.ok(!rig.says('ויצמן 5'));
  keys.comes(); type(); keys.goes(); await some();
  assert.ok(!rig.says('ויצמן 5'), 'its answer came after');
  // And typed again, it is there.
  keys.comes(); type(); await some();
  assert.ok(rig.says('ויצמן 5'));
  rig.leave();
});

test('at night, the note scrolls with the urgent form: over the button it left a sixth of the screen at large text', () => {
  const form = cut(home, '<AppWindow visible={urgentOpen} onRequestClose={closeUrgentSheet} color={C.bluePale}>', '\n      </AppWindow>', 'the window');
  const note = form.indexOf('{!!urgentNight && (');
  assert.ok(note > 0 && form.indexOf('{!!urgentNight && (', note + 1) < 0, 'once');
  assert.ok(note > form.indexOf('value={urgentHours}') && note < form.indexOf('priceChips('), 'under the hour it goes by');
  assert.ok(note < form.indexOf('</ScrollView>'));
});

test('while his request waits, nothing offers to send one to everybody: the row for it is not there', () => {
  const draw = (over) => {
    const src = `const it = <View>${cut(home, '{whenOn && whenPick && whenLate && (', '\n      )}\n', 'late')}${cut(home, "{whenOn && whenPick && !whenLate && !visitorChecking && filtered.length === 0", '\n      )}\n', 'nobody')}</View>;`;
    return screenPart(src, 'it', { View: 'View', T: 'T', C: {}, tw: he, trNow: (k) => he[k], whenOn: true, whenPick: { ymd: '2027-01-05' }, whenHour: 10, hhOf: String, MAX_BOOKING_HOUR: 20, whenDayPhrase: () => 'מחר', visitorChecking: false, filtered: [], visitor: false, pub: { loaded: false }, cleanersLoad: 'ready', ALL_CLEANERS: [1], whenReasons: [], emptyReasonsBox: () => null, urgentWaitShown: false, whenLate: false, ...over });
  };
  const says = (over) => [...elements(draw(over))].filter((e) => e.type === 'T').map(wordsOf);
  assert.equal(says({}).at(-1), he.whenNobodySub);
  assert.equal(says({ urgentWaitShown: true }).at(-1), he.whenNobodySubWait);
  assert.deepEqual(says({ whenLate: true }), [he.whenLateOnly.replace('{last}', '20')]);
  assert.deepEqual(says({ whenLate: true, urgentWaitShown: true }), [he.whenNobodySubWait]);
  const seen = new Set(LANGS.map((L) => translations[L].whenNobodySubWait));
  assert.equal(seen.size, LANGS.length, 'in every language, its own');
});

/** A window of languages, open, drawn from its screen's lines. */
const languages = {
  'app/home.tsx': (picked) => {
    const w = mount((hooks) => screenPart(cut(home, 'function LangFab(', '\n}\n', 'the button'), 'LangFab', {
      ...hooks, View: 'View', T: 'T', TouchableOpacity: 'TouchableOpacity', Modal: 'Modal', MaterialIcons: 'MaterialIcons', StyleSheet: { absoluteFill: 'fill' }, useAppColors: () => ({}), useSafeAreaInsets: () => ({ bottom: 0 }), rtlRows: (x) => x, createLangSheetS: () => ({}),
      LANGS: LANGS.map((code) => ({ code, nativeName: code, flag: '' })), useLanguage: () => ({ t: he, lang: 'he', setLang: (l) => picked.push(l), isRTL: true }), trNow: (k) => he[k],
    }), { onOpenChange() {} });
    w.all().find((e) => e.type === 'TouchableOpacity').props.onPress();
    w.draw();
    return { all: () => w.all(), open: () => { w.draw(); return w.all().find((e) => e.type === 'Modal').props.visible; } };
  },
  'app/login.tsx': (picked) => {
    let open = true;
    const src = cut(read('app/login.tsx'), '<Modal visible={showLangMenu}', '</Modal>', 'the window');
    const draw = () => screenPart(`const it = ${src};`, 'it', {
      View: 'View', T: 'T', TouchableOpacity: 'TouchableOpacity', Modal: 'Modal', StyleSheet: { absoluteFill: 'fill' }, s: {}, t: he, lang: 'he', showLangMenu: open, setShowLangMenu: (x) => { open = x; }, trNow: (k) => he[k],
      LANGS: LANGS.map((code) => ({ code, nativeName: code, flag: '' })), setLang: (l) => picked.push(l),
    });
    return { all: () => [...elements(draw())], open: () => open };
  },
};
for (const [file, make] of Object.entries(languages)) test(`${file}: the language window, to a screen reader: each language by itself, and a way out`, () => {
  const picked = [];
  const w = make(picked);
  const window_ = w.all().find((e) => e.type === 'Modal');
  const buttons = [...elements(window_.props.children)].filter((e) => e.props.onPress);
  // A button with others inside it is one item to VoiceOver: all seven names, and none to pick.
  for (const b of buttons) assert.ok(![...elements(b.props.children)].some((e) => e.props.onPress), 'no button is inside another');
  const [away, ...rows] = buttons;
  assert.deepEqual([away.props.accessibilityRole, away.props.accessibilityLabel], ['button', he.closeBtn]);
  assert.deepEqual(rows.map((r) => [r.props.accessibilityRole, r.props.accessibilityLabel, r.props.accessibilityState.checked]), LANGS.map((L) => ['radio', L, L === 'he']));
  rows[2].props.onPress();
  assert.deepEqual([picked, w.open()], [['ru'], false]);
});

// ── At 360 points on an Android (31.12.2026) ─────────────────────────────────
test('previous orders: a request nobody answered in time says so, as in the history; the pill and the button leave the name its room', () => {
  const now = new Date(2027, 0, 5, 12, 0);
  const job = (id, status, bookingDate, more) => ({ id, cleanerId: 'c1', cleanerName: 'נועם חדש', status, bookingDate, startTime: '10:00', hours: 3, serviceType: '', address: '', ...more });
  const w = mount((hooks) => screenPart(cut(home, 'function QuickRebookModal(', '\n}\n', 'the window'), 'QuickRebookModal', {
    ...hooks, ...windowParts, ...statusPill, unansweredPast, settleWords, View: 'View', T: 'T', ScrollView: 'ScrollView', TouchableOpacity: 'TouchableOpacity', ActivityIndicator: 'ActivityIndicator', HeaderButton: 'HeaderButton', StatePill: 'StatePill',
    useLanguage: () => ({ t: he, isRTL: true }), useAppColors: () => ({}), createS: () => ({}), useSafeAreaInsets: () => ({ bottom: 0 }), useNow: () => now.getTime(), rebookableBookings: (x) => x, trLang: () => 'he', trNow: (k) => he[k],
    isRtlNow: () => true, formatJobDate: String, addressText: String, bookingAmount: () => 0, BTN: {}, BTN_SM: {},
  }), { visible: true, onClose() {}, bookingsState: 'ready', allCleaners: [], cleanersReady: true, onBook() {}, onHistory() {}, myBookings: [
    job('b1', 'pending', '2027-01-05'), job('b2', 'pending', '2027-01-06'), job('b3', 'confirmed', '2027-01-04'), job('b4', 'done', '2027-01-03'), job('b5', 'confirmed', '2027-01-04', { noShow: true }),
  ] });
  const pills = w.all().filter((e) => e.type === 'StatePill').map((e) => [e.props.status, e.props.words]);
  assert.deepEqual(pills.slice(0, 4), [['expired', he.reqExpired], ['pending', he.pendingStatus], ['confirmed', settleWords('he').over], ['done', he.doneStatus]]);
  // The one child of a row that both grows and shrinks has no width of its own to Yoga
  // (CalculateLayout.cpp, singleFlexChild): the row never wrapped, and the name got what was left.
  const rows = w.all().filter((e) => e.type === 'View' && [e.props.children].flat().some((k) => k?.type === 'T' && wordsOf(k) === 'נועם חדש'));
  assert.equal(rows.length, 5);
  for (const row of rows) {
    const [name, rest] = [row.props.children].flat();
    assert.equal(row.props.style.flexWrap, 'wrap');
    assert.deepEqual([name.props.style.flexGrow, name.props.style.flexShrink, name.props.style.flexBasis, name.props.style.maxWidth], [1, undefined, undefined, '100%'], 'as wide as it is, never wider than the card');
    assert.deepEqual([rest.props.style.flexWrap, rest.props.style.maxWidth], ['wrap', '100%'], 'the long answer and the button one under the other');
  }
  w.leave?.();
});

test('the calendar\'s heading: the month between its two buttons, and over them where the three have no room', () => {
  const heading = (lang, textScale, width, fontScale = 1) => {
    const t = translations[lang];
    const w = mount((hooks) => screenPart(`${cut(home, 'const CAL_LOCALES', '\n\n', 'the names')}\n${cut(home, 'function CalendarPicker(', '\n}\n', 'the calendar')}`, 'CalendarPicker', {
      ...hooks, View: 'View', T: 'T', Modal: 'Modal', TouchableOpacity: 'TouchableOpacity', israelNow: () => new Date(2027, 0, 5), useLanguage: () => ({ t, lang, isRTL: false, textScale }), trNow: (k) => t[k],
      useWindowDimensions: () => ({ width, height: 780 }), PixelRatio: { getFontScale: () => fontScale }, BTN: {}, TEXT: {},
    }), { visible: true, value: new Date(2027, 8, 5), onChange() {}, onClose() {} });
    const row = w.all().find((e) => e.type === 'View' && [e.props.children].flat().some((k) => k?.props?.accessibilityLabel === t.a11yPrev));
    const kids = [row.props.children].flat().filter(Boolean);
    w.leave?.();
    return { order: kids.map((k) => (k.type === 'T' ? 'month' : wordsOf(k))), month: kids.find((k) => k.type === 'T'), wraps: row.props.style.flexWrap, words: wordsOf(kids.find((k) => k.type === 'T')) };
  };
  for (const lang of LANGS) {
    const { a11yPrev: prev, a11yNext: next } = translations[lang];
    const usual = heading(lang, 1, 360);
    assert.deepEqual(usual.order, [prev, 'month', next], lang);
    // What is left between them, and on two lines there: it was as wide as its words.
    assert.deepEqual([usual.month.props.style.flex, usual.month.props.style.textAlign], [1, 'center'], lang);
    for (const [scale, width, font] of [[1.3, 360, 1], [1.15, 390, 1], [1, 360, 1.3], [1, 320, 1]]) {
      const large = heading(lang, scale, width, font);
      assert.deepEqual([large.order, large.month.props.style.width, large.month.props.style.flex, large.wraps], [['month', prev, next], '100%', undefined, 'wrap'], `${lang} ${scale} ${width} ${font}`);
    }
  }
  assert.match(heading('fr', 1.3, 360).words, /septembre 2027/);
});

test('a visitor picks a day: the language button is not over the line under the card, and is back when the day is let go', () => {
  const button = (visitor, whenOn) => [...elements(screenPart(`const it = <View>{${/\{(visitor &&[^\n]*<LangFab [^\n>]*\/>)\}\n/.exec(home)[1]}}</View>;`, 'it', { View: 'View', LangFab: 'LangFab', setPartWindowUp: null, visitor, whenOn }))].some((e) => e.type === 'LangFab');
  assert.deepEqual([button(true, false), button(true, true), button(false, false)], [true, false, false]);
  // The language is in the visitor's own menu.
  const menu = home.slice(home.indexOf('onProviders(); }}'), home.indexOf('ds.langList'));
  assert.ok(menu.includes('{t.drawerLanguage}'));
});
