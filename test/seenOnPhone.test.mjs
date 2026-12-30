// What two people saw on the phone and on the site on 31.12.2026, and no test had: the
// price row at large text, the night note over the form, the words that offered a button
// that was not there, and the language window to a screen reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';
import { priceChips } from '../.tsbuild/orderMemory.mjs';
import { cut } from './miniReact.mjs';
import { elements, loadLib, mount, screenPart, wordsOf } from './drawn.mjs';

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
    const w = mount((hooks) => screenPart(cut(home, 'function LangFab() {', '\n}\n', 'the button'), 'LangFab', {
      ...hooks, View: 'View', T: 'T', TouchableOpacity: 'TouchableOpacity', Modal: 'Modal', MaterialIcons: 'MaterialIcons', StyleSheet: { absoluteFill: 'fill' }, useAppColors: () => ({}), useSafeAreaInsets: () => ({ bottom: 0 }), rtlRows: (x) => x, createLangSheetS: () => ({}),
      LANGS: LANGS.map((code) => ({ code, nativeName: code, flag: '' })), useLanguage: () => ({ t: he, lang: 'he', setLang: (l) => picked.push(l), isRTL: true }), trNow: (k) => he[k],
    }), {});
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
