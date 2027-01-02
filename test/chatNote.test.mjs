// Until when a message rings the other side, over the writing line of a chat (lib/ChatNote),
// and the strip of a holiday on the home screen (lib/HolidayStrip): Ofek, 2.1.2027. Both are run
// as they are, with the rule, the words and the minute clock they have in the app; the
// strip's place is cut out of app/home.tsx and drawn. Where the note stands in each chat window
// is in chats.test.mjs and typingProfile.test.mjs, and the rule itself in quietHours.test.mjs.
// The website's are in its test/chats.test.mjs and test/settleWindows.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as chatHours from '../.tsbuild/chatHours.mjs';
import * as urgentRequest from '../.tsbuild/urgentRequest.mjs';
import translations from '../.tsbuild/translations.mjs';
import { onEveryClock } from './clocks.mjs';
import { contrast } from './contrast.mjs';
import { cut } from './miniReact.mjs';
import { elements, loadLib, mount, parts, screenPart } from './drawn.mjs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const he = translations.he;
const C = { textSub: '#3D6F94', white: '#FFFFFF', blueBorder: '#B5D4F4' };
/** Israel's wall clock, 'YYYY-MM-DDTHH:MM[:SS]': its summer begins in March and ends in October. */
const il = (s) => Date.parse(`${s.length > 16 ? s : `${s}:00`}+0${/^2027-(0[4-9]|10)/.test(s) ? 3 : 2}:00`);

/** One of the two on a phone that says `now`: `minutes` go by, or the phone was put away and is taken out at `later`. */
function onPhone(ctx, now, make, props) {
  ctx.mock.timers.reset();
  ctx.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: il(now) });
  const fronts = new Set();
  const AppState = { addEventListener: (_e, fn) => { fronts.add(fn); return { remove: () => fronts.delete(fn) }; } };
  const rig = mount((hooks) => make(hooks, loadLib('lib/useNow.ts', { react: hooks, 'react-native': { AppState } })), props);
  const said = () => rig.texts().join(' ');
  /** Drawn again only when it asked for it. */
  const itself = () => { if (rig.dirty) rig.draw(); return said(); };
  return Object.assign(rig, {
    said,
    seconds: (n) => { ctx.mock.timers.tick(n * 1000); return itself(); },
    later: (to) => { ctx.mock.timers.setTime(il(to)); fronts.forEach((fn) => fn('active')); return itself(); },
  });
}
/** Before anything of a note is measured. (A part inside a part is drawn here anew each time; what is measured has a test of its own.) */
const UNMEASURED = { __esModule: true, default: {}, useRef: (current) => ({ current }), useState: (v) => [v, () => {}] };
const language = (lang = 'he', textScale = 1, screen = { width: 390, fontScale: 1 }) => {
  const words = { T: 'T', useAppColors: () => C, useLanguage: () => ({ t: translations[lang], textScale }) };
  return { './LanguageContext': words, './Sentences': loadLib('lib/Sentences.tsx', { react: UNMEASURED, 'react-native': new Proxy(parts(), { get: (all, name) => (name === 'useWindowDimensions' ? () => screen : all[name]) }), './LanguageContext': words }) };
};

/** The note. `told`: the client's bookings as the app has them, undefined while the server has not answered. */
function note(ctx, now, { told, toldTo = 'me', lang, scale, screen, ...props }) {
  let store;
  const rig = onPhone(ctx, now, (hooks, useNow) => {
    store = loadLib('lib/useCleaningsWith.ts', { react: hooks, './firebase': { auth: { currentUser: { uid: 'me' } } } });
    if (told) store.tellCleanings(toldTo, told);
    return loadLib('lib/ChatNote.tsx', {
      react: { __esModule: true, default: {}, memo: (f) => f, ...hooks }, ...language(lang, scale, screen), './chatHours': chatHours, './urgentRequest': urgentRequest, './useCleaningsWith': store, './useNow': useNow,
    }).ChatNote;
  }, { mine: 'client', side: null, otherUid: 'x', wrote: true, ...props });
  return Object.assign(rig, { tell: (rows, uid = 'me') => { store.tellCleanings(uid, rows); return rig.draw().said(); } });
}
const week = (days, start, end) => Object.fromEntries(days.map((d) => [d, { active: true, start, end }]));
const her = (days, start, end, more) => ({ role: 'cleaner', availabilitySet: true, availability: week(days, start, end), ...more });
const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu'];
const CLIENT = { role: 'client' };
const until = (h) => `אפשר לשלוח הודעות עם התראה עד ${h}`;
const waits = (when) => `עכשיו אין התראות על הודעות. הודעה שתישלח תגיע עם התראה ${when}`;
const feast = (when, other) => `חג, אין התראות עד ${when}. אפשר להגיב כאן, ${other} יראה כשייכנס לאתר`;

test('each side reads about the other: a client by day, a provider by the hours she set', (ctx) => {
  // A Tuesday, a Friday and a Saturday in January.
  const provider = { mine: 'cleaner', side: CLIENT };
  for (const [now, says] of [
    ['2027-01-05T12:00', until('20:00')], ['2027-01-05T07:30', waits('היום ב-08:00')], ['2027-01-05T21:00', waits('מחר ב-08:00')],
    ['2027-01-08T12:00', until('16:00')], ['2027-01-08T17:00', waits('ביום ראשון ב-08:00')], ['2027-01-09T12:00', waits('מחר ב-08:00')],
  ]) assert.equal(note(ctx, now, provider).said(), says, now);
  for (const [now, side, says] of [
    ['2027-01-05T12:00', her(WEEK, 9, 18), until('18:00')], ['2027-01-05T19:00', her(WEEK, 9, 18), waits('מחר ב-09:00')],
    ['2027-01-05T12:00', her(WEEK, 9.5, 23), until('23:00')], ['2027-01-05T21:30', her(WEEK, 9, 23), until('23:00')],
    ['2027-01-05T19:00', her(WEEK, 9, 18, { pushOffHours: true }), until('21:00')],
    ['2027-01-05T12:00', { role: 'cleaner' }, until('20:00')], ['2027-01-05T12:00', her([], 9, 18), 'עכשיו אין התראות על הודעות.'],
  ]) assert.equal(note(ctx, now, { side }).said(), says, `${now} ${JSON.stringify(side)}`);
});

test('nothing is said before both accounts are read, and in no chat but of a client with a provider', (ctx) => {
  for (const [why, props] of [
    ['the other side is not read', { side: null }], ['nor is this one', { mine: null, side: CLIENT }],
    ['two clients', { side: CLIENT }], ['two providers', { mine: 'cleaner', side: her(WEEK, 9, 18) }],
    ['the management', { mine: 'cleaner', side: { role: 'admin' } }], ['the management, to a client', { side: { role: 'admin' } }], ['an account with no role', { mine: 'cleaner', side: {} }],
  ]) {
    const n = note(ctx, '2027-01-05T12:00', props);
    assert.deepEqual([n.said(), n.all().length], ['', 0], why);
  }
  // It comes as the account is read.
  const n = note(ctx, '2027-01-05T12:00', {});
  assert.equal(n.set({ side: her(WEEK, 9, 18) }).said(), until('18:00'));
});

test('the weekend turns on a cleaning of the two: nothing until the bookings are told, and then by hers alone', (ctx) => {
  const side = her([...WEEK, 'fri', 'sat'], 9, 22);
  const friday = '2027-01-08T17:00';
  const job = (more) => ({ cleanerId: 'x', bookingDate: '2027-01-09', startTime: '10:00', status: 'confirmed', ...more });
  const n = note(ctx, friday, { side });
  assert.equal(n.said(), '', 'the server has not answered');
  assert.equal(n.tell([job()], 'another'), '', 'another account\'s, signed in on this phone before');
  assert.equal(n.tell([]), waits('ביום ראשון ב-09:00'));
  assert.equal(n.tell([job({ cleanerId: 'y' }), job({ status: 'cancelled' }), job({ bookingDate: '2027-01-12' })]), waits('ביום ראשון ב-09:00'), 'another provider\'s, one that is off, and one of next week');
  assert.equal(n.tell([job()]), until('22:00'));
  n.leave();
  // Known before the chat was opened; and one that does not turn on them waits for nothing.
  assert.equal(note(ctx, friday, { side, told: [job()] }).said(), until('22:00'));
  assert.equal(note(ctx, friday, { side: her(WEEK, 9, 18) }).said(), waits('ביום ראשון ב-09:00'));
  assert.equal(note(ctx, friday, { side, told: [job()], otherUid: '' }).said(), '', 'nobody is named');
});

test('it follows the clock: on the minute, over a holiday and out of it, and when the phone is taken out again', (ctx) => {
  const n = note(ctx, '2027-01-05T19:59:30', { mine: 'cleaner', side: CLIENT });
  assert.deepEqual([n.said(), n.seconds(29), n.seconds(1)], [until('20:00'), until('20:00'), waits('מחר ב-08:00')]);
  assert.equal(n.later('2027-01-06T08:10'), until('20:00'));
  n.leave();
  // Passover, on a Thursday: for both, from its eve at 16:00 to 20:00 on it, whatever hours she set.
  const EVER = her([...WEEK, 'fri', 'sat'], 6, 23, { pushOffHours: true });
  // (Hers of that very evening stand once it is over.)
  for (const [who, back, after] of [
    [{ mine: 'cleaner', side: CLIENT }, 'יום שישי ב-08:00', waits('מחר ב-08:00')],
    [{ side: EVER }, 'מחר ב-20:00', until('23:00')],
  ]) {
    const x = note(ctx, '2027-04-21T15:59:30', who);
    assert.deepEqual([x.said(), x.seconds(30)], [until('16:00'), feast(back, who.mine ? 'הלקוח' : 'המנקה')]);
    x.leave();
    const y = note(ctx, '2027-04-22T19:59:30', who);
    assert.match(y.said(), /^חג, אין התראות עד /);
    assert.equal(y.seconds(30), after, 'it is over');
    y.leave();
  }
});

test('by Israel\'s clock, whatever the phone\'s', async (ctx) => {
  await onEveryClock(() => {
    assert.equal(note(ctx, '2027-01-05T12:00', { side: her(WEEK, 9, 18) }).said(), until('18:00'));
    assert.equal(note(ctx, '2027-04-22T12:00', { mine: 'cleaner', side: CLIENT }).said(), feast('מחר ב-08:00', 'הלקוח'));
  });
});

test('its look: small, muted and centred in the white bar, a sentence to a line where one line is too short, and its room kept under "recording"', (ctx) => {
  const look = (props) => note(ctx, '2027-01-05T21:00', { mine: 'cleaner', side: CLIENT, ...props }).all().filter((e) => e.type === 'View' || e.type === 'T').map((e) => e.props);
  const [box, ...lines] = look({});
  assert.deepEqual(lines.map((l) => l.children), ['עכשיו אין התראות על הודעות.', 'הודעה שתישלח תגיע עם התראה מחר ב-08:00']);
  assert.deepEqual([box.style.flexDirection, box.style.flexWrap, box.style.justifyContent, box.style.opacity, box.style.flexShrink], ['row-reverse', 'wrap', 'center', 1, 0]);
  assert.deepEqual([box.style.backgroundColor, box.style.marginBottom, box.style.zIndex], [C.white, -1, 1], 'the white of the writing line, over its border');
  assert.equal(box.accessibilityLabel, waits('מחר ב-08:00'), 'read aloud as one');
  for (const { style: s, ...l } of lines) {
    assert.deepEqual([s.fontSize >= 9 && s.fontSize <= 12, s.textAlign, s.color, l.numberOfLines], [true, 'center', C.textSub, undefined], 'and whole, however long');
    assert.ok(contrast(s.color, box.style.backgroundColor) >= 4.5);
    assert.ok(l.maxFontSizeMultiplier <= 1.3, 'at a phone\'s largest letters the writing line would go under the keyboard');
  }
  assert.ok(Math.abs(look({ scale: 1.3 })[1].style.lineHeight - lines[0].style.lineHeight * 1.3) < 0.01, 'T makes the letters larger, and the line goes along');
  const [over] = look({ covered: true, shrinks: true });
  assert.deepEqual({ ...over.style, opacity: 1, flexShrink: 0 }, box.style, 'nothing moves when a recording starts');
  assert.deepEqual([over.style.opacity, over.style.flexShrink, over.accessibilityElementsHidden, over.importantForAccessibility], [0, 1, true, 'no-hide-descendants']);
});

test('on one line: a little smaller where it is a little too long, and never in letters nobody reads', (ctx) => {
  // Ofek, 2.1.2027: "תראה לי שיהיה בשורה אחת".
  const size = (now, screen, more = {}) => note(ctx, now, { mine: 'cleaner', side: CLIENT, screen, ...more }).all().find((e) => e.type === 'T').props.style.fontSize;
  for (const width of [360, 375, 390, 412]) { const s = size('2027-04-22T12:00', { width, fontScale: 1 }); assert.ok(s >= 9 && s < 12, `${width}: ${s}`); }
  assert.equal(size('2027-01-05T12:00', { width: 360, fontScale: 1 }), 12, 'a short one is as it was');
  assert.equal(size('2027-04-22T12:00', { width: 1024, fontScale: 1 }), 12);
  // Larger letters asked for on the phone, or in the app: two lines, in those.
  assert.equal(size('2027-04-22T12:00', { width: 390, fontScale: 1.3 }), 12);
  assert.equal(size('2027-04-22T12:00', { width: 390, fontScale: 1 }, { scale: 1.3 }), 12);
  assert.equal(size('2027-04-22T12:00', { width: 390, fontScale: 1 }, { lang: 'ru' }), 12);
});

test('on one line by the letters this phone has: once they are drawn they are measured, and it settles', () => {
  const shown = (size, scale) => (scale === 1 ? size : Math.round(size * scale));
  const text = feast('מחר ב-08:00', 'המנקה'), [one, two] = text.split(/(?<=\.) /);
  // `em`: how wide a letter is beside its height; a sentence is never wider than the screen. T rounds the
  // size where the app's text is larger, and some phones' letters are wider when they are small (`more`).
  for (const [em, width, scale, fontScale, lines] of [[0.45, 412, 1, 1, 1], [0.52, 412, 1, 1, 1], [0.56, 412, 1, 1, 1], [0.52, 360, 1, 1, 1], [0.45, 390, 1, 1, 1], [0.66, 360, 1, 1, 2], [0.52, 390, 1.3, 1, 2], [0.52, 390, 1, 1.3, 2], [0.52, 800, 1.3, 1.3, 1]]) {
    const rig = mount((hooks) => loadLib('lib/Sentences.tsx', { react: { __esModule: true, default: {}, ...hooks },
      'react-native': { View: 'View', useWindowDimensions: () => ({ width, fontScale }) }, './LanguageContext': { T: 'T', useLanguage: () => ({ textScale: scale }) } }).Sentences, { text, size: 13, letters: {}, style: {} }).draw();
    const wide = (e) => Math.min(width - 16, e.props.children.length * em * shown(e.props.style.fontSize, scale) * fontScale);
    const ts = () => rig.all().filter((e) => e.type === 'T');
    for (let n = 0; n < 6; n++) { ts().forEach((e) => e.props.onLayout({ nativeEvent: { layout: { width: wide(e) } } })); if (!rig.dirty) break; rig.draw(); assert.ok(n < 4, 'it settles'); }
    assert.deepEqual(ts().map((e) => e.props.children), [one, two]);
    const size = ts()[0].props.style.fontSize, fits = ts().reduce((sum, e) => sum + wide(e), 0) + 4 <= width - 16;
    assert.deepEqual([fits, size >= 9 && size <= 13], [lines === 1, true], `${em} ${width} ${scale} ${fontScale}: ${size}`);
    if (lines === 2) assert.equal(size, 13, 'two lines are in its own size');
  }
  // Whatever the phone, the text and the sizes: a few times at the most, and then it stands.
  let most = 0;
  for (const words of [text, feast('יום שישי ב-08:00', 'הלקוח'), waits('היום ב-08:00'), until('20:00')]) for (const size of [12, 13]) for (const width of [360, 375, 393, 402, 412, 430, 440]) for (const scale of [1, 1.15, 1.3]) for (const fontScale of [1, 1.118, 1.3]) for (const em of [0.44, 0.48, 0.52, 0.57]) for (const more of [0, 0.05]) {
    const rig = mount((hooks) => loadLib('lib/Sentences.tsx', { react: { __esModule: true, default: {}, ...hooks },
      'react-native': { View: 'View', useWindowDimensions: () => ({ width, fontScale }) }, './LanguageContext': { T: 'T', useLanguage: () => ({ textScale: scale }) } }).Sentences, { text: words, size, letters: {}, style: {} }).draw();
    const wide = (e) => Math.min(width - 16, e.props.children.length * em * (1 + (more * (size - e.props.style.fontSize)) / 4) * shown(e.props.style.fontSize, scale) * fontScale);
    let n = 0;
    for (;; n++) {
      assert.ok(n < 12, `${words} ${width} ${scale} ${fontScale} ${em} ${more}: it goes on`);
      const was = rig.all().find((e) => e.type === 'T').props.style.fontSize;
      rig.all().filter((e) => e.type === 'T').forEach((e) => e.props.onLayout({ nativeEvent: { layout: { width: wide(e) } } }));
      if (rig.dirty) rig.draw();
      if (rig.all().find((e) => e.type === 'T').props.style.fontSize === was) break;
    }
    most = Math.max(most, n);
  }
  assert.ok(most <= 6, `${most} times`);
  // One that got onto its line stays on it: a hair wider there than it was measured, it went back to two.
  const narrow = mount((hooks) => loadLib('lib/Sentences.tsx', { react: { __esModule: true, default: {}, ...hooks },
    'react-native': { View: 'View', useWindowDimensions: () => ({ width: 375, fontScale: 1 }) }, './LanguageContext': { T: 'T', useLanguage: () => ({ textScale: 1 }) } }).Sentences, { text, size: 13, letters: {}, style: {} }).draw();
  const size = () => narrow.all().find((e) => e.type === 'T').props.style.fontSize;
  const lay = (em) => { narrow.all().filter((e) => e.type === 'T').forEach((e) => e.props.onLayout({ nativeEvent: { layout: { width: e.props.children.length * em * size() } } })); if (narrow.dirty) narrow.draw(); };
  lay(0.558);
  const was = size();
  assert.ok(was >= 9 && was < 9.4, String(was));
  lay(0.5583);
  assert.equal(size(), was);
});

test('in every language, and with no slot left open', (ctx) => {
  for (const lang of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
    const say = (now, props) => note(ctx, now, { lang, ...props }).said();
    const all = [
      say('2027-01-05T12:00', { side: her(WEEK, 9, 18) }), say('2027-01-05T21:00', { mine: 'cleaner', side: CLIENT }), say('2027-01-08T17:00', { mine: 'cleaner', side: CLIENT }),
      say('2027-01-05T12:00', { side: her([], 9, 18) }), say('2027-04-22T12:00', { side: her(WEEK, 9, 18) }), strip(ctx, '2027-04-22T12:00', lang).said(),
    ];
    assert.equal(new Set(all).size, 6, lang);
    for (const x of all) assert.ok(x && !/[{}]|undefined/.test(x), `${lang}: ${x}`);
  }
});

// ── The strip of the home screen ─────────────────────────────────────────────

const strip = (ctx, now, lang, scale, who = 'client') => onPhone(ctx, now, (hooks, useNow) => loadLib('lib/HolidayStrip.tsx', {
  react: { __esModule: true, default: {} }, ...language(lang, scale), './chatHours': chatHours, './urgentRequest': urgentRequest, './useNow': useNow,
}).HolidayStrip, { who });

test('the strip: from the eve at 16:00 to 20:00 on the holiday, by itself, and with nothing to press', (ctx) => {
  const says = (when, other = 'המנקה') => `חג, אין התראות עד ${when}. אפשר להגיב כאן, ${other} יראה כשייכנס לאתר`;
  assert.deepEqual([her([...WEEK, 'fri'], 8, 16), her(WEEK, 9, 18), {}].map((who) => strip(ctx, '2027-04-22T12:00', 'he', 1, who).said()),
    ['מחר ב-08:00', 'יום ראשון ב-09:00', 'מחר ב-08:00'].map((when) => says(when, 'הלקוח')), 'a provider reads about the client, and when a line to her rings again');
  const s = strip(ctx, '2027-04-21T15:59:30');
  assert.deepEqual([s.all().length, s.seconds(30), s.later('2027-04-22T12:00'), s.later('2027-04-22T19:59:30')], [0, says('יום שישי ב-08:00'), says('מחר ב-08:00'), says('מחר ב-08:00')]);
  assert.equal(s.all().some((e) => e.props.onPress), false);
  const [box, words] = s.all().filter((e) => e.type === 'View' || e.type === 'T').map((e) => e.props);
  assert.deepEqual([words.style.textAlign, box.accessibilityLiveRegion], ['center', 'polite']);
  // The same blue as the note of the forms.
  for (const c of [box.style.backgroundColor, box.style.borderColor, words.style.color]) assert.ok(read('lib/QuietNote.tsx').includes(`'${c}'`), c);
  assert.ok(contrast(words.style.color, box.style.backgroundColor) >= 4.5);
  assert.deepEqual([s.seconds(30), s.all().length], ['', 0], 'and it goes');
  // Two days of it, and a Saturday in between; no Saturday and no night of its own.
  assert.deepEqual(['2027-10-01T16:00', '2027-10-02T21:00', '2027-06-10T17:00', '2027-01-09T12:00', '2027-01-05T22:00'].map((now) => strip(ctx, now).said()),
    [says('יום שני ב-08:00'), says('יום שני ב-08:00'), says('יום ראשון ב-08:00'), '', '']);
});

test('the strip on the home screen: first under the header, of a client and of a provider; not to a visitor, to one who is blocked, or before it is known who', () => {
  const home = read('app/home.tsx');
  const body = cut(home, '<View style={[s.body, { paddingBottom: insets.bottom }]}>', '<View style={[s.mapWrap,', 'under the header').replace(/<View style=\{\[s\.mapWrap,$/, '<Map /></>)}</View>');
  const HOURS = { availability: week(WEEK, 9, 18), availabilitySet: true, pushOffHours: false };
  const all = (props) => [...elements(screenPart(`const Body = () => (${body});`, 'Body', {
    View: 'View', T: 'T', TouchableOpacity: 'TouchableOpacity', BlockedStrip: 'BlockedStrip', HolidayStrip: 'HolidayStrip', Map: 'Map',
    s: {}, insets: { bottom: 0 }, t: he, trNow: (k) => he[k], router: {}, blocked: false, visitor: false, myPlaceUnknown: true, myPriceMissing: false, myFreeDoc: HOURS, ...props,
  })())];
  const drawn = (props) => all(props).map((e) => e.type).filter((x) => ['HolidayStrip', 'TouchableOpacity', 'BlockedStrip', 'Map'].includes(x));
  assert.deepEqual(drawn({ myRole: 'client' }), ['HolidayStrip', 'Map']);
  assert.deepEqual(drawn({ myRole: 'cleaner' }), ['HolidayStrip', 'TouchableOpacity', 'Map'], 'and then what is missing in her profile');
  assert.deepEqual([{ myRole: 'client' }, { myRole: 'cleaner' }, { myRole: 'cleaner', myFreeDoc: null }].map((p) => all(p).find((e) => e.type === 'HolidayStrip').props.who), ['client', HOURS, {}], 'a provider by her own hours');
  assert.match(home, /setMyFreeDoc\(\{[^}]*pushOffHours: data\.pushOffHours \}\)/);
  assert.deepEqual(drawn({ myRole: null }), ['Map']);
  assert.deepEqual(drawn({ myRole: null, visitor: true }), ['Map']);
  for (const myRole of ['client', 'cleaner']) assert.deepEqual(drawn({ myRole, blocked: true }), ['BlockedStrip']);
  assert.equal(home.split('<HolidayStrip ').length, 2, 'once');
});
