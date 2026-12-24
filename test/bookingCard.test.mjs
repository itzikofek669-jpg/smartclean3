// The booking card says the same and looks the same in the app and on the website
// (24.12.2026): the words are the app's, the colours the website's (.status-pill in
// its global.css).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as statusPill from '../.tsbuild/statusPill.mjs';
import { sidePhotosOf } from '../.tsbuild/jobPhotoRoom.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as bookingActions from '../.tsbuild/bookingActions.mjs';
import * as payWays from '../.tsbuild/payWays.mjs';
import * as amounts from '../.tsbuild/bookingAmount.mjs';
import { unansweredPast } from '../.tsbuild/bookingTabs.mjs';
import * as jobBanner from '../.tsbuild/jobBanner.mjs';
import { settleWords } from '../.tsbuild/settleWords.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { elements, loadLib, parts, screenPart, wordsOf } from './drawn.mjs';

const { statusColors, statusLabel } = statusPill;
const buttons = loadLib('lib/buttonStyles.ts', {});

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];
const profile = read('app/profile.tsx');

/** status: the word's key, the pill, the words on it. */
const PILLS = {
  pending: ['pendingStatus', '#FEF3C7', '#92400E'],
  confirmed: ['confirmedStatus', '#DBEAFE', '#1E40AF'],
  onway: ['onwayStatus', '#FFEDD5', '#9A3412'],
  active: ['activeStatus', '#D1FAE5', '#065F46'],
  done: ['doneStatus', '#DCFCE7', '#166534'],
  cancelled: ['cancelledStatus', '#FEE2E2', '#991B1B'],
  expired: ['statusExpired', '#FEE2E2', '#991B1B'],
};

test('the state of a booking: one word and one pair of colours, in seven languages', () => {
  for (const [st, [key, bg, text]] of Object.entries(PILLS)) {
    assert.deepEqual(statusColors(st), { bg, text }, st);
    for (const L of LANGS) {
      assert.ok(translations[L][key], `${L}.${key}`);
      assert.equal(statusLabel(st, translations[L]), translations[L][key], `${L} ${st}`);
    }
  }
  assert.deepEqual(['pending', 'confirmed', 'onway', 'active', 'done'].map((st) => statusLabel(st, translations.he)), ['ממתין', 'אושרה', 'בדרך', 'בתהליך', 'בוצע']);
  assert.deepEqual([statusLabel('handled', translations.he), statusColors('handled')], ['handled', statusColors('pending')], 'one it does not know');
});

test('…which can be read: at least 6 to 1', () => {
  const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((n, x, i) => n + x * [0.2126, 0.7152, 0.0722][i], 0);
  for (const st of Object.keys(PILLS)) {
    const { bg, text } = statusColors(st);
    assert.ok((light(bg) + 0.05) / (light(text) + 0.05) >= 6, st);
  }
});

// ── The card itself, drawn from the screen's own lines ──────────────────────
const NOW = new Date('2026-12-28T09:00:00Z');   // 11:00 in Israel
const { StatePill } = loadLib('lib/StatePill.tsx', { react: {}, 'react-native': parts(), './LanguageContext': { T: 'T' }, './statusPill': statusPill });
const C = screenPart(cut(read('lib/LanguageContext.tsx'), 'const NORMAL_COLORS: AppColors = {', '};\n', 'the colours'), 'NORMAL_COLORS', {});
const styles = screenPart([
  cut(profile, 'function createS(c: AppColors) {', '\n}\n', 'the styles'),
  cut(read('lib/LanguageContext.tsx'), 'function rtlRows<', '\n}\n', 'the rows'),
  cut(profile, 'const s = rtlRows(createS(C)', ';\n', 'the rows that turn over'),
].join('\n'), 's', { StyleSheet: { create: (x) => x }, ...buttons, C, isRTL: true, CHAT_FIELD_RADIUS: 20, CHAT_BTN: {} });
const DRAW = `${cut(profile, 'const cardActions = [', '\n    </TouchableOpacity>\n  );\n', 'the buttons')}\n${cut(profile, 'const renderBookingCard = (', '\n  };\n', 'the card')}`;

const job = (over = {}) => ({
  id: 'b1', clientUid: 'c1', cleanerId: 'p1', clientName: 'אבי', cleanerName: 'דנה', status: 'confirmed', bookingDate: '2026-12-28', startTime: '10:00',
  hours: 3, rooms: '3', total: 240, payment: 'bit', paymentStatus: 'pending', serviceType: 'חלונות', address: 'הרצל 5, נתניה', createdAt: '2026-12-20T10:00:00Z', ...over,
});
/** `forCleaner`, `compact` (the history) and the language, as the screen draws it. */
function card(b, { forCleaner = false, compact = false, lang = 'he' } = {}) {
  const tr = { ...translations.he, ...translations[lang] };
  const nothing = () => {};
  const tree = screenPart(DRAW, 'renderBookingCard', {
    s: styles, C, t: tr, lang, isRTL: ['he', 'ar'].includes(lang), nowMs: +NOW, uid: 'p1', StatePill, statusLabel, hoursOver: statusPill.hoursOver, sidePhotosOf, T: 'T', ExtensionStrip: 'ExtensionStrip', OneOffMove: 'OneOffMove', Image: 'Image',
    View: 'View', TouchableOpacity: 'TouchableOpacity', ScrollView: 'ScrollView', LOCALE_MAP: { he: 'he-IL', ru: 'ru-RU' }, SERVICE_DETAIL: {}, flashId: '', calAccess: 'off', replacing: '',
    ...bookingSlot, ...payWays, ...jobBanner, ...amounts, unansweredPast: (x) => unansweredPast(x, NOW), settleWords, awaitsMyApproval: (x, me) => bookingActions.awaitsMyApproval(x, me, NOW), canReplace: () => false,
    pastAndOver: () => false, myWays: ['bit'], myPay: null, roomsTagOf: () => '3 חדרים', trLang: () => lang, isRtlNow: () => lang === 'he', addressText: (a) => a, cityOf: (_t, c) => c || '',
    trNow: (k) => tr[k] ?? k, formatDate: () => '20/12/2026', formatTime: (x) => x, calcDuration: () => '3:00', formatJobDate: () => '28/12/2026', dateOnly: (d) => new Date(d),
    navigationQuery: () => '', serviceLinesFor: () => [], canChatWithCleaner: () => true, gotMoneyLabel: () => 'got', jobDayText: () => '', overSheet: nothing,
  })(b, forCleaner, compact);
  const all = [...elements(tree)];
  const buttons_ = all.filter((e) => e.type === 'TouchableOpacity').map((e) => ({ words: wordsOf(e.props.children), style: Object.assign({}, ...[e.props.style].flat(9).filter(Boolean)) }));
  return { all, says: all.filter((e) => e.type === 'T').map((e) => wordsOf(e)), buttons: buttons_, words: buttons_.map((x) => x.words) };
}
/** The row that holds `words`, and what its children say, in their order. */
const rowOf = (c, words) => {
  const kids = (e) => [e.props.children].flat(9).filter((k) => k && typeof k === 'object');
  const row = c.all.filter((e) => e.type === 'View' && wordsOf(e) !== words && kids(e).some((k) => wordsIn(k) === words)).at(-1);
  assert.ok(row, words);
  return { ...Object.assign({}, ...[row.props.style].flat(9)), says: kids(row).map(wordsIn) };
};
const wordsIn = (k) => (typeof k.type === 'function' ? wordsOf(k.type(k.props)) : wordsOf(k));
const he = translations.he;

test('one pill, in one shape, on the card, in the history, in the details window and in the list of past bookings', () => {
  const pill = StatePill({ status: 'done', words: 'בוצע' });
  assert.deepEqual(pill.props.style, { backgroundColor: '#DCFCE7', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, flexShrink: 0 });
  assert.deepEqual({ ...pill.props.children.props.style }, { fontSize: 11.5, fontWeight: '800', color: '#166534', textAlign: 'center' });
  // "No answer in time" is a sentence: it may take two lines.
  assert.deepEqual([StatePill({ status: 'expired', words: 'x', said: true }).props.style].map((x) => [x.borderRadius, x.flexShrink]), [[12, 1]]);
  for (const f of ['app/profile.tsx', 'app/home.tsx']) assert.doesNotMatch(read(f), /statusColors/, `${f}: no colours of its own`);
  assert.equal(profile.match(/<StatePill status=/g).length, 6, 'the card, its history, its details window, and the money');
  assert.equal(read('app/home.tsx').match(/<StatePill status=/g).length, 1);
  for (const compact of [false, true]) {
    const pills = (b) => card(b, { compact }).all.filter((e) => e.type === StatePill).map((e) => e.props);
    assert.deepEqual(pills(job({ status: 'done', paymentStatus: 'paid', finishedAt: NOW.toISOString() })).map((p) => [p.status, p.words]), [['done', 'בוצע'], ['done', settleWords('he').paid]]);
    const late = pills(job({ status: 'expired', bookingDate: '2026-12-20' }))[0];
    assert.deepEqual([late.status, late.words, late.said], ['expired', he.reqExpired, true]);
  }
});

// 24.12.2026: a job nobody pressed "done" on read "approved" or "in progress" for days,
// under a band of the home screen that said its hours had gone by.
test('its hours have gone by and nobody closed it: the pill says so, everywhere', () => {
  const words = Object.fromEntries(LANGS.map((L) => [L, settleWords(L).over]));
  for (const status of ['confirmed', 'onway', 'active']) for (const over of [{ startTime: '06:00' }, { bookingDate: '2026-12-26' }]) {
    for (const forCleaner of [false, true]) for (const compact of [false, true]) {
      const [pill] = card(job({ status, ...over }), { forCleaner, compact }).all.filter((e) => e.type === StatePill).map((e) => e.props);
      assert.deepEqual([pill.words, pill.said], [words.he, true], `${status} ${JSON.stringify(over)} ${forCleaner} ${compact}`);
    }
  }
  assert.equal(new Set(Object.values(words)).size, LANGS.length, 'in the reader\'s language');
  // Still running, not begun, or closed: its state as ever.
  assert.equal(statusPill.hoursOver(job({ status: 'active' }), NOW), false);
  assert.equal(statusPill.hoursOver(job({ startTime: '15:00' }), NOW), false);
  assert.equal(statusPill.hoursOver(job({ status: 'done', startTime: '06:00' }), NOW), false);
  for (const status of ['pending', 'cancelled']) assert.equal(statusPill.hoursOver(job({ status, startTime: '06:00' }), NOW), false, status);
  assert.match(profile, /words=\{late \? settleWords\(lang\)\.over : statusLabel\(b\.status, t\)\} said=\{late\}/, 'the details window');
  assert.match(read('app/home.tsx'), /<StatePill status=\{b\.status\} words=\{hoursOver\(b, now\) \? settleWords\(trLang\(\)\)\.over : statusLabel\(b\.status, t\)\} said=\{hoursOver\(b, now\)\} \/>/, 'the list of past bookings');
});

test('photos before and after: only pictures kept on the booking are drawn, never an address', () => {
  const img = (n) => `data:image/jpeg;base64,${n}`;
  const drawn = (b, forCleaner = false) => {
    const c = card(job({ status: 'done', bookingDate: '2026-12-27', ...b }), { forCleaner });
    return { uris: c.all.filter((e) => e.type === 'Image').map((e) => e.props.source.uri), words: c.words, title: c.says.includes(he.photosTitle) };
  };
  const both = drawn({ beforePhotos: [img(1), 'https://elsewhere.example/x.jpg'], afterPhotos: [img(2), img(3)] });
  assert.deepEqual(both.uris, [img(1), img(2), img(3)]);
  assert.ok(both.words.includes(`${he.viewPhotos} (3)`), both.words.join(' | '));
  assert.deepEqual([drawn({ beforePhotos: ['https://elsewhere.example/x.jpg'] }).title, drawn({ afterPhotos: 'x' }).uris], [false, []], 'nothing to show: no heading');
  assert.equal(drawn({}, true).title, true, 'hers has it, to add from');
});

test('the chips: hours, rooms, payment, regular, and the state last, white and round as on the website', () => {
  for (const [recurring, seriesId, words] of [['weekly', '', he.recurBadgeWeekly], ['monthly', '', he.recurBadgeMonthly], ['weekly', 's1', he.serBadge]]) {
    const c = card(job({ recurring, seriesId }));
    const row = rowOf(c, words);
    assert.deepEqual(row.says, ['3 שעות', '3 חדרים', he.payBit, words, 'אושרה']);
    assert.equal(row.flexDirection, 'row-reverse');
    const chip = (w) => Object.assign({}, ...[c.all.filter((e) => e.type === 'View' && wordsOf(e) === w).at(-1).props.style].flat(9));
    const { backgroundColor, borderColor, ...shape } = chip('3 שעות');
    assert.deepEqual([backgroundColor, borderColor, shape], ['#FFFFFF', '#B5D4F4', { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1.5 }]);
    assert.deepEqual([chip(words).backgroundColor, chip(words).borderColor], ['#E6F1FB', '#185FA5']);
  }
});

test('a request that waits for her answer: "approve" in one green and "turn down" in a red outline, on the card, in the window and in the chat', () => {
  const c = card(job({ status: 'pending', startTime: '15:00' }), { forCleaner: true });
  assert.deepEqual(c.words, [he.chatWithClient, he.approveBookingBtn, he.rejectBtn]);
  assert.equal(c.buttons[1].style.backgroundColor, '#16A34A');
  assert.equal(c.buttons[2].style.borderColor, '#DC2626');
  for (const f of ['app/profile.tsx', 'app/messages.tsx']) {
    const greens = [...read(f).matchAll(/backgroundColor: (?:deciding \? '#9CA3AF' : )?'(#\w+)' \}\}\s*onPress=\{\(\) => (?:decide\(true\)|handleConfirmBooking\()/g)].map((m) => m[1]);
    assert.deepEqual(greens, ['#16A34A'], f);
  }
  for (const L of LANGS) assert.ok(translations[L].rejectBtn, L);
});

test('who may call a job off: the client until "on my way", the provider up to it', () => {
  const cancel = (status, forCleaner, over) => card(job({ status, ...over }), { forCleaner }).words.includes(he.cancelBookingBtn);
  const both = (forCleaner) => ['pending', 'confirmed', 'onway', 'active', 'done', 'cancelled'].filter((st) => cancel(st, forCleaner, { startTime: '15:00' }));
  assert.deepEqual(both(false), ['pending', 'confirmed']);
  assert.deepEqual(both(true), ['confirmed', 'onway'], 'a waiting one she turns down');
  assert.equal(cancel('confirmed', false, { startTime: '06:00' }), false, 'its hours are over');
  // …and what the question says: a job off the board goes back to it.
  // One she has not approved is turned down, not called off (24.12.2026).
  const { declineAsk } = loadLib('lib/declineAsk.ts', { './bookingActions': bookingActions });
  const asked = (role, b) => {
    let seen;
    screenPart(cut(profile, 'const handleCancelBooking = (b: any) => {', '\n  };\n', 'the cancel'), 'handleCancelBooking', {
      Alert: { alert: (title, msg, keys) => { seen = [title, msg, ...keys.map((k) => k.text)]; } }, t: he, userRole: role, declineAsk,
    })(b);
    return seen;
  };
  const board = job({ status: 'pending', origin: 'open' });
  const off = (msg) => [he.cancelConfirmTitle, msg, he.cancelKeepBooking, he.cancelConfirmBtn];
  const down = [he.rejectBtn, he.declineAskMsg, he.wordBack, he.rejectBtn];
  assert.deepEqual(asked('cleaner', board), off(he.releaseToBoardMsg));
  assert.deepEqual(asked('client', board), off(he.cancelConfirmMsg));
  assert.deepEqual(asked('client', job({ status: 'pending' })), off(he.cancelConfirmMsg));
  assert.deepEqual(asked('cleaner', job({ status: 'confirmed' })), off(he.cancelConfirmMsg));
  assert.deepEqual(asked('cleaner', job({ status: 'pending' })), down);
  for (const L of LANGS) assert.ok(translations[L].declineAskMsg && translations[L].wordBack, L);
  // …and so do the approval window and the strip in the chat.
  assert.match(profile, /const ask = declineAsk\(pendingConfirmBooking, t\);\s*Alert\.alert\(\s*ask\.title,\s*ask\.text,\s*\[\s*\{ text: ask\.keep, style: 'cancel' \},\s*\{ text: ask\.yes,/);
  assert.match(read('app/messages.tsx'), /const ask = declineAsk\(pendingBooking, t\);\s*Alert\.alert\(\s*ask\.title,\s*ask\.text,\s*\[\s*\{ text: ask\.keep, style: 'cancel' \},\s*\{ text: ask\.yes,/);
});

test('a job on the board that nobody took names nobody', () => {
  const open = job({ status: 'pending', open: true, cleanerId: '', cleanerName: '', startTime: '15:00' });
  assert.deepEqual(card(open).says.slice(0, 2), ['?', '—']);
  assert.ok(card(open, { compact: true }).says.includes(`${he.withCleanerLabel} —`));
  const nameless = card(job({ cleanerName: '' })).says;
  assert.deepEqual(nameless.slice(0, 2), [he.providerWord[0], he.providerWord], 'one who gave no name');
  assert.ok(profile.includes("{b.cleanerName || (b.cleanerId ? trNow('providerWord') : '—')}"), 'the details window');
});

test('the lines of the card: from the reading start, and in the website\'s order and sizes', () => {
  const over = { status: 'done', startedAt: '10:00', finishedAt: '13:00', cleanerRating: 5, bookingDate: '2026-12-27' };
  const c = card(job({ ...over, paymentStatus: 'paid' }));
  // Plain rows in the style sheet: rtlRows turns them over.
  assert.equal(rowOf(c, `${he.startedAtLabel}10:00`).flexDirection, 'row-reverse');
  assert.equal(rowOf(c, '★').flexDirection, 'row-reverse');
  const at = (x, words) => { const i = x.says.findIndex((w) => w.startsWith(words)); assert.ok(i >= 0, words); return i; };
  for (const compact of [false, true]) {
    const paid = card(job({ ...over, paymentStatus: 'paid' }), { compact });
    const [pill] = paid.all.filter((e) => e.type === StatePill && e.props.words === settleWords('he').paid);
    assert.ok(paid.all.indexOf(pill) < paid.all.findIndex((e) => wordsOf(e) === '★'), 'the money, then the stars');
    const said = card(job({ ...over, clientPaidAt: 'x', clientPaidWith: 'bit', clientPaidAmount: 240 }), { compact });
    assert.ok(at(said, settleWords('he').youPaid('bit')) < at(said, he.ratedLabel));
  }
  const two = job({ serviceType: 'חלונות + ניקיון רגיל', serviceTypes: ['חלונות', 'ניקיון רגיל'] });
  assert.ok(card(two, { compact: true }).says.includes(`${he.types['חלונות']} + ${he.types['ניקיון רגיל']}`));
  assert.match(read('app/home.tsx'), /String\(b\.serviceType\)\.split\(' \+ '\)\.filter\(Boolean\)\.map\(\(st: string\) => String\(t\.types\[st\] \|\| st\)\)\.join\(' \+ '\)/);
  const hers = card(job({ startTime: '15:00' }), { forCleaner: true });
  assert.deepEqual(hers.all.filter((e) => e.type === 'T' && e.props.adjustsFontSizeToFit).map((e) => e.props.style.fontSize), [9, 9, 9, 9, 9], 'the words under the steps');
  const calendar = hers.buttons.find((x) => x.words === he.calAddBtn).style;
  assert.deepEqual([calendar.minHeight, calendar.borderRadius], [40, 12]);
  const undo = card(job({ ...over, paymentStatus: 'paid', paidAt: NOW.toISOString() }), { forCleaner: true }).all.find((e) => e.type === 'T' && wordsOf(e) === settleWords('he').gotUndo);
  assert.deepEqual([undo?.props.style.fontSize, undo?.props.style.color], [13, '#185FA5']);
});

test('the card is drawn in every state, for both sides and in every language', () => {
  for (const lang of LANGS) for (const status of Object.keys(PILLS)) for (const forCleaner of [false, true]) for (const compact of [false, true]) {
    const c = card(job({ status }), { forCleaner, compact, lang });
    assert.ok(c.says.length > 4 && !c.says.some((w) => /undefined|NaN|\[object/.test(w)), `${lang} ${status}: ${c.says.join(' | ')}`);
  }
});

test('editing the profile asks in the words of signing up, as on the website', () => {
  const register = read('app/register.tsx');
  for (const key of ['suppliesCleaner', 'suppliesClient', 'bioPlaceholder']) {
    for (const src of [profile, register]) assert.match(src, new RegExp(`t\\.${key}\\b`), key);
    for (const L of LANGS) assert.ok(translations[L][key], `${L}.${key}`);
  }
  assert.doesNotMatch(profile, /suppliesYesShort|suppliesNoShort|editBioShortPlaceholder/);
});
