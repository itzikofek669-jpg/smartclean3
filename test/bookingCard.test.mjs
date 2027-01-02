// The booking card says the same and looks the same in the app and on the website
// (24.12.2026): the words are the app's, the colours the website's (.status-pill in
// its global.css).
import { TEXT } from '../.tsbuild/textColors.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as statusPill from '../.tsbuild/statusPill.mjs';
import { sidePhotosOf } from '../.tsbuild/jobPhotoRoom.mjs';
import * as statusChange from '../.tsbuild/statusChange.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as bookingActions from '../.tsbuild/bookingActions.mjs';
import * as bookingOrigin from '../.tsbuild/bookingOrigin.mjs';
import * as rescheduleOneOff from '../.tsbuild/rescheduleOneOff.mjs';
import * as payWays from '../.tsbuild/payWays.mjs';
import * as amounts from '../.tsbuild/bookingAmount.mjs';
import { bookingTabs, unansweredPast } from '../.tsbuild/bookingTabs.mjs';
import { canOrderAgain, canPostAgain, nobodyTook, putUpAgain } from '../.tsbuild/retention.mjs';
import * as jobBanner from '../.tsbuild/jobBanner.mjs';
import * as afterJob from '../.tsbuild/afterJob.mjs';
import { settleWords } from '../.tsbuild/settleWords.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { elements, loadLib, mount, parts, screenPart, wordsOf } from './drawn.mjs';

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

const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((n, x, i) => n + x * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
test('…which can be read: at least 6 to 1', () => {
  for (const st of Object.keys(PILLS)) {
    const { bg, text } = statusColors(st);
    assert.ok(contrast(bg, text) >= 6, st);
  }
});

// ── The card itself, drawn from the screen's own lines ──────────────────────
const NOW = new Date('2026-12-28T09:00:00Z');   // 11:00 in Israel
const { StatePill } = loadLib('lib/StatePill.tsx', { react: {}, 'react-native': parts(), './LanguageContext': { T: 'T' }, './statusPill': statusPill });
const C = screenPart(cut(read('lib/LanguageContext.tsx'), 'const NORMAL_COLORS: AppColors = {', '};\n', 'the colours'), 'NORMAL_COLORS', { TEXT });
const styles = screenPart([
  cut(profile, 'function createS(c: AppColors) {', '\n}\n', 'the styles'),
  cut(read('lib/LanguageContext.tsx'), 'function rtlRows<', '\n}\n', 'the rows'),
  cut(profile, 'const s = rtlRows(createS(C)', ';\n', 'the rows that turn over'),
].join('\n'), 's', { StyleSheet: { create: (x) => x }, ...buttons, C, TEXT, isRTL: true, CHAT_FIELD_RADIUS: 20, CHAT_BTN: {} });
const DRAW = `${cut(profile, 'const cardActions = [', '\n    </TouchableOpacity>\n  );\n', 'the buttons')}\n${cut(profile, 'const renderBookingCard = (', '\n  };\n', 'the card')}`;

const job = (over = {}) => ({
  id: 'b1', clientUid: 'c1', cleanerId: 'p1', clientName: 'אבי', cleanerName: 'דנה', status: 'confirmed', bookingDate: '2026-12-28', startTime: '10:00',
  hours: 3, rooms: '3', total: 240, payment: 'bit', paymentStatus: 'pending', serviceType: 'חלונות', address: 'הרצל 5, נתניה', createdAt: '2026-12-20T10:00:00Z', ...over,
});
/** `forCleaner`, `compact` (the history) and the language, as the screen draws it. */
function card(b, { forCleaner = false, compact = false, lang = 'he', blocked = false, highContrast = false, now = +NOW, again = false, known = again, others = [b], lists = {} } = {}) {
  const tr = { ...translations.he, ...translations[lang] };
  const nothing = () => {};
  const tree = screenPart(DRAW, 'renderBookingCard', {
    blocked, s: styles, C, t: tr, lang, highContrast, isRTL: ['he', 'ar'].includes(lang), nowMs: now, uid: 'p1', StatePill, statusLabel, hoursOver: statusPill.hoursOver, saidNoShow: statusPill.saidNoShow, sidePhotosOf, T: 'T', BookingPhotos: 'BookingPhotos', ProviderPhone: 'ProviderPhone', ClosedContacts: 'ClosedContacts', photosGo: afterJob.photosGo, openDay: afterJob.openDay, ExtensionStrip: 'ExtensionStrip', OneOffMove: 'OneOffMove', NoShowAsk: 'NoShowAsk', Image: 'Image',
    View: 'View', TouchableOpacity: 'TouchableOpacity', Pressable: 'Pressable', setActiveBookingDetail: (x) => { card.opened = x; }, ScrollView: 'ScrollView', LOCALE_MAP: { he: 'he-IL', ru: 'ru-RU' }, SERVICE_DESCRIPTIONS: lists, flashId: '', calAccess: 'off', replacing: '', reposting: '', bookings: others, canPostAgain, nobodyTook, putUpAgain, bookingOrigin: bookingOrigin.bookingOrigin, handleRepost: (x) => { card.did = ['repost', x.id]; }, rebookFrom: (x) => { card.did = ['the form', x.id]; }, declinedByCleaner: () => false,
    ...bookingSlot, ...payWays, ...jobBanner, ...amounts, unansweredPast: (x) => unansweredPast(x, NOW), settleWords, awaitsMyApproval: (x, me) => bookingActions.awaitsMyApproval(x, me, NOW), canReplace: (x) => x.replaceable === true,
    pastAndOver: () => false, myWays: ['bit'], myPay: null, roomsTagOf: () => '3 חדרים', trLang: () => lang, isRtlNow: () => lang === 'he', addressText: (a) => a, cityOf: (_t, c) => c || '',
    trNow: (k) => tr[k] ?? k, formatDate: () => '20/12/2026', formatTime: (x) => x, calcDuration: () => '3:00', formatJobDate: () => '28/12/2026', dateOnly: (d) => new Date(d),
    navigationQuery: () => '', serviceLinesFor: (k) => lists[k], canChatWithCleaner: () => true, behind: again ? [b] : [], bookable: new Set(known ? [b.cleanerId] : []), gotMoneyLabel: () => 'got', jobDayText: () => '', overSheet: nothing,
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
  assert.match(profile, /words=\{saidNoShow\(b\) \? settleWords\(lang\)\.didNotHappen : unansweredPast\(b\) \? trNow\('reqExpired'\) : late \? settleWords\(lang\)\.over : statusLabel\(b\.status, t\)\} said=\{late \|\| unansweredPast\(b\)\}/, 'the details window');
  assert.match(read('app/home.tsx'), /words=\{saidNoShow\(b\) \? settleWords\(trLang\(\)\)\.didNotHappen : unanswered \? trNow\('reqExpired'\) : hoursOver\(b, now\) \? settleWords\(trLang\(\)\)\.over : statusLabel\(b\.status, t\)\} said=\{unanswered \|\| hoursOver\(b, now\)\} \/>/, 'the list of past bookings');
});

// 24.12.2026: the client's "it did not take place" showed on nobody's card, and she was
// asked to say that she got the money for it.
test('the client said it did not take place: both cards say so; she can say that it did, and is not asked for the money', () => {
  const marked = (over) => job({ startTime: '06:00', clientNoShowAt: '2026-12-28T08:00:00Z', ...over });
  const w = settleWords('he');
  for (const status of ['confirmed', 'onway', 'done']) for (const compact of [false, true]) for (const forCleaner of [false, true]) {
    const c = card(marked({ status }), { forCleaner, compact });
    const [pill] = c.all.filter((e) => e.type === StatePill).map((e) => e.props);
    assert.deepEqual([pill.status, pill.words], ['noshow', 'לא התקיים'], `${status} ${compact} ${forCleaner}`);
    assert.equal(c.says.includes(w.noShowNote(status === 'done')), forCleaner, 'the line under it is hers');
    assert.equal(c.words.includes('got'), false, 'no "got the money"');
    assert.deepEqual([he.onWayBtn, he.startCleaningBtn, he.endCleaningBtn].map((x) => c.words.includes(x)), [false, false, forCleaner && status !== 'done']);
  }
  for (const L of LANGS) assert.ok(settleWords(L).noShowNote(false).includes(translations[L].endCleaningBtn), `${L}: the button by its own name`);
  // She closed it: the card of a finished job.
  const closed = card(marked({ status: 'done', finishedAt: '2026-12-28T08:30:00Z' }), { forCleaner: true });
  assert.equal(closed.all.find((e) => e.type === StatePill).props.words, 'בוצע');
  assert.ok(contrast('#E5E7EB', '#374151') >= 6 && statusColors('noshow').bg === '#E5E7EB');
});

test('"has not answered yet" is not said under another hour that was offered', () => {
  const ask = (reschedule) => card(job({ status: 'pending', replaceable: true, bookingDate: '2026-12-31', startTime: '10:00', reschedule })).says.includes(he.reqNoAnswer);
  assert.deepEqual([ask(undefined), ask({ key: 'q', by: 'cleaner' }), ask({ key: 'q', by: 'client' })], [true, false, true]);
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
  assert.equal(c.buttons[1].style.backgroundColor, '#047857');
  assert.equal(c.buttons[2].style.borderColor, '#DC2626');
  for (const f of ['app/profile.tsx', 'app/messages.tsx']) {
    const greens = [...read(f).matchAll(/backgroundColor: (?:deciding \? '#9CA3AF' : )?(C\.greenText|TEXT\.green)(?:, opacity: approvingId [^}]*)? \}\}\s*onPress=\{\(\) => (?:handleConfirmBooking\(|\{\s*(?:\/\/[^\n]*\s*)?const ask = approveAsk\()/g)].map((m) => m[1]);
    assert.equal(greens.length, 1, f);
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
  const { declineAsk } = loadLib('lib/declineAsk.ts', { './bookingActions': bookingActions, './bookingOrigin': bookingOrigin, './bookingSlot': bookingSlot, './rescheduleOneOff': rescheduleOneOff });
  const asked = (role, b) => {
    let seen;
    screenPart(cut(profile, 'const handleCancelBooking = (b: any) => {', '\n  };\n', 'the cancel'), 'handleCancelBooking', {
      Alert: { alert: (title, msg, keys) => { seen = [title, msg, ...keys.map((k) => k.text)]; } }, t: he, userRole: role, declineAsk, incomingBks: [], bookings: [], visitLabel: (d, h) => `${d} ${h}`,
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
  // One off the board that she approved goes back there too, and counts as a cancellation (24.12.2026).
  assert.deepEqual(asked('cleaner', { ...board, status: 'confirmed' }), off(he.cancelToBoardMsg));
  assert.deepEqual(asked('client', { ...board, status: 'confirmed' }), off(he.cancelConfirmMsg));
  assert.deepEqual(asked('cleaner', job({ status: 'pending' })), down);
  for (const L of LANGS) assert.ok(translations[L].declineAskMsg && translations[L].wordBack, L);
  // …and so do the approval window and the strip in the chat.
  assert.match(profile, /const ask = declineAsk\(pendingConfirmBooking, t\);\s*Alert\.alert\(\s*ask\.title,\s*ask\.text,\s*\[\s*\{ text: ask\.keep, style: 'cancel' \},\s*\{ text: ask\.yes,/);
  assert.match(read('app/messages.tsx'), /const ask = declineAsk\(pendingBooking, t\);\s*Alert\.alert\(\s*ask\.title,\s*ask\.text,\s*\[\s*\{ text: ask\.keep, style: 'cancel' \},\s*\{ text: ask\.yes,/);
});

test("a client's post that a provider has just taken is not called off from the list", async () => {
  const press = async (b, live) => {
    const said = [], wrote = [];
    let go;
    screenPart(cut(profile, 'const handleCancelBooking = (b: any) => {', '\n  };\n', 'the cancel'), 'handleCancelBooking', {
      declineAsk: loadLib('lib/declineAsk.ts', { './bookingActions': bookingActions, './bookingOrigin': bookingOrigin, './bookingSlot': bookingSlot, './rescheduleOneOff': rescheduleOneOff }).declineAsk,
      Alert: { alert: (title, body, keys) => { if (keys) go = keys[1].onPress; else said.push(body); } }, t: he, userRole: 'client', bookings: [], visitLabel: String, trNow: (k) => k, logError() {}, sayNotSaved: (e) => said.push(e.name),
      rejectionReleasesToBoard: () => false, rejectionUpdate: () => assert.fail('hers'), toStatus: (card_, write) => (now) => { if (now.status !== card_.status) throw Object.assign(new Error(), { name: 'BookingMovedError' }); return write; },
      changeBooking: async (_id, decide) => { const w = decide(live); if (w) wrote.push(w.status); return w ? 'written' : 'already'; },
      releaseUrgentRequest: async () => {}, notify() {}, setBookings() {}, setIncomingBks() {}, removeBookingFromCalendar: async () => {},
    })(b);
    await go();
    return [said, wrote];
  };
  const post = job({ status: 'pending', open: true, cleanerId: '' });
  for (const status of ['pending', 'confirmed']) assert.deepEqual(await press(post, { ...post, open: false, cleanerId: 'p9', status }), [[he.jobEditTakenMsg], []], status);
  assert.deepEqual(await press(post, post), [[], ['cancelled']]);
  // A request to one provider, approved while the question was open: still his to call off.
  const ask = job({ status: 'pending' });
  assert.deepEqual(await press(ask, { ...ask, status: 'confirmed' }), [[], ['cancelled']]);
});

test('a job on the board that nobody took says that it waits for one, and later names nobody', () => {
  const open = job({ status: 'pending', open: true, cleanerId: '', cleanerName: '', startTime: '15:00' });
  // An empty circle and words, as on the website: "?" and "—" said nothing (24.12.2026).
  assert.deepEqual(card(open).says.slice(0, 2), ['', he.waitsProvider]);
  for (const L of LANGS) assert.ok(translations[L].waitsProvider, L);
  for (const over of [{ status: 'cancelled' }, { status: 'expired' }, { startTime: '06:00' }]) assert.equal(card({ ...open, ...over }).says[1], '—', JSON.stringify(over));
  // …and in the history the line itself goes: it said "עם —" (31.12.2026).
  for (const over of [{ status: 'expired' }, { status: 'cancelled' }]) assert.ok(!card({ ...open, ...over }, { compact: true }).says.some((x) => x.startsWith(he.withCleanerLabel)), over.status);
  assert.ok(card(job({ status: 'expired', bookingDate: '2026-12-20' }), { compact: true }).says.includes(`${he.withCleanerLabel} דנה`));
  const nameless = card(job({ cleanerName: '' })).says;
  assert.deepEqual(nameless.slice(0, 2), [he.providerWord[0], he.providerWord], 'one who gave no name');
  assert.ok(profile.includes("{b.cleanerName || (b.cleanerId ? trNow('providerWord') : b.status === 'pending' && !unansweredPast(b) ? trNow('waitsProvider') : '—')}"), 'the details window');
});

// 1.1.2027: opened while it waited and left open past its hour, the window went on saying "waiting" over a card that said otherwise.
test('the details window of a request whose hour has passed says so, as its card does', () => {
  const src = `const pill = ${cut(profile, '<StatePill status={saidNoShow(b) ? \'noshow\' : unansweredPast(b)', ' />', 'the state in the window')};`;
  const pill = (b) => screenPart(src, 'pill', { b, late: statusPill.hoursOver(b, NOW), saidNoShow: statusPill.saidNoShow, statusLabel: statusPill.statusLabel, unansweredPast: (x) => unansweredPast(x, NOW), settleWords, lang: 'he', t: he, trNow: (k) => he[k], StatePill: 'StatePill' }).props;
  const waits = job({ status: 'pending', bookingDate: '2026-12-28', startTime: '15:00' });
  assert.deepEqual([pill(waits).status, pill(waits).words], ['pending', he.pendingStatus ?? statusPill.statusLabel('pending', he)]);
  const gone = pill({ ...waits, startTime: '10:00' });
  assert.deepEqual([gone.status, gone.words, gone.said], ['expired', he.reqExpired, true]);
});

// The price was the colour of the state's edge: a waiting job's was #B5D4F4 on white,
// 1.5 to 1, and its circle's white letter was on the same pale blue (24.12.2026).
test('the price can be read in every state, and the letter in a waiting job\'s circle', () => {
  const flat = (e) => Object.assign({}, ...[e.props.style].flat(9).filter(Boolean));
  for (const status of Object.keys(PILLS)) for (const forCleaner of [false, true]) {
    const { all } = card(job({ status, startTime: '15:00' }), { forCleaner });
    const price = all.find((e) => e.type === 'T' && wordsOf(e) === '₪240');
    assert.ok(contrast(flat(price).color, '#FFFFFF') >= 4.5, `${status}: the price, ${flat(price).color}`);
    // The circle: the parent of the first words on the card.
    const circle = all.find((e) => e.type === 'View' && e.props.children?.type === 'T' && flat(e.props.children).color === styles.bookingAvatarText.color && wordsOf(e).length === 1);
    if (status === 'pending') assert.ok(contrast(flat(circle).backgroundColor, styles.bookingAvatarText.color) >= 4.5, `the letter on ${flat(circle).backgroundColor}`);
  }
});

// The whole card was one button to VoiceOver: "cancel", "call" and the chat inside it
// could not be reached (24.12.2026). The wrapper is none, and its first line opens the details.
test('a screen reader opens the details from the card\'s first line, and reaches the buttons under it', () => {
  const b = job({ startTime: '15:00' });
  const { all } = card(b);
  const head = all.filter((e) => e.type === 'Pressable');
  assert.equal(head.length, 1);
  assert.deepEqual([head[0].props.accessible, head[0].props.accessibilityRole, head[0].props.accessibilityLabel], [true, 'button', `${he.bookingDetailsTitle}: דנה, ₪240`]);
  assert.ok(![...elements(head[0].props.children)].some((e) => e.props.onPress), 'no button is inside it');
  card.opened = null; head[0].props.onPress();
  assert.equal(card.opened, b);
  const open = card(job({ status: 'pending', cleanerId: '', cleanerName: '', startTime: '15:00' })).all.find((e) => e.type === 'Pressable');
  assert.equal(open.props.accessibilityLabel, `${he.bookingDetailsTitle}: ${he.waitsProvider}, ₪240`);
  // The provider's card opens nothing: a line of words, and no button.
  const hers = card(b, { forCleaner: true }).all.find((e) => e.type === 'Pressable').props;
  assert.deepEqual([hers.disabled, hers.accessible, hers.accessibilityRole], [true, false, undefined]);
  assert.match(profile, /<TouchableOpacity accessible=\{false\} onPress=\{\(\) => setActiveBookingDetail\(b\)\}/, 'its wrapper');
  // Reached one by one, a small photo has to say what it is too.
  const pic = 'data:image/jpeg;base64,AA';
  for (const compact of [false, true]) for (const forCleaner of [false, true]) {
    const drawn = card(job({ status: 'done', beforePhotos: [pic, pic], afterPhotos: [pic] }), { compact, forCleaner });
    const says = drawn.all.filter((e) => e.type === 'TouchableOpacity').map((e) => e.props.accessibilityLabel || wordsOf(e.props.children));
    assert.ok(says.every(Boolean), says.join(' | '));
    for (const name of [`${he.beforePhotosLabel} 2`, `${he.afterPhotosLabel} 1`]) assert.ok(says.includes(name), name);
  }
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

test('the client’s photos stay with whoever took the job: a board job’s at once, an urgent one’s at a press', async () => {
  const pic = (x) => `data:image/jpeg;base64,${x}`;
  const lib = { react: {}, 'react-native': parts(), 'react-native-safe-area-context': {}, 'expo-image': {}, './trNow': {}, './logError': {}, 'expo-image-picker': {}, 'expo-image-manipulator': {}, './jobPhotoRoom': {}, './LanguageContext': {}, './afterJob': {} };
  const photos = loadLib('lib/JobPhotos.tsx', lib);
  const said = [], read_ = [], opened = [];
  let answer;
  const draw = (b, props = {}) => mount((hooks) => loadLib('lib/BookingPhotos.tsx', {
    react: hooks, 'react-native': parts({ Alert: { alert: (_t, m) => said.push(m) } }), 'expo-image': parts(), './firebase': { db: {} }, './JobPhotos': photos, './statusChange': statusChange, './logError': { logError: () => {} },
    'firebase/firestore': { doc: (_db, ...p) => p.join('/'), getDoc: async (p) => { read_.push(p); return answer(); } },
    './trNow': { trNow: (k) => he[k] }, './buttonStyles': buttons, './HeaderButton': { __esModule: true, default: 'HeaderButton' }, './LanguageContext': { T: 'T', useAppColors: () => C, useLanguage: () => ({ t: he }) },
  }).BookingPhotos, { b, ...props });
  const pics = (x) => x.all().filter((e) => e.type === 'Image').map((e) => e.props.source.uri);
  const btn = he.viewPhotos;
  // On the job itself: drawn with the card, and what is not one of our pictures is left out.
  const board = draw(job({ photos: [pic('A'), 'https://elsewhere.test/x.jpg', pic('B')] }), { onOpen: (...a) => opened.push(a) });
  assert.deepEqual([pics(board), board.says(btn)], [[pic('A'), pic('B')], false]);
  board.press(`${btn} 2`);
  assert.deepEqual(opened, [[[pic('A'), pic('B')], 1]], 'in the screen’s own viewer');
  // On the urgent request: nothing is read until it is asked for, and then once.
  answer = () => ({ data: () => ({ photos: [pic('U')] }) });
  const urgent = draw(job({ urgentRequestId: 'r1', photoCount: 1 }));
  assert.deepEqual([pics(urgent), read_], [[], []]);
  urgent.press(btn); await urgent.answered();
  assert.deepEqual([pics(urgent), read_, urgent.says(btn)], [[pic('U')], ['urgentRequests/r1'], false]);
  // In a sheet it opens a viewer of its own.
  urgent.press(`${btn} 1`);
  assert.deepEqual([urgent.all().find((e) => e.type === 'Modal').props.visible, pics(urgent)], [true, [pic('U'), pic('U')]]);
  // None on it: no button. An older build did not say: asked, and the button goes when there are none, or it is not hers to read.
  assert.equal(draw(job({ urgentRequestId: 'r1', photoCount: 0 })).says(btn), false);
  assert.equal(draw(job()).says(btn), false);
  for (const none of [() => ({ data: () => undefined }), () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); }]) {
    answer = none;
    const old = draw(job({ urgentRequestId: 'r2' }));
    old.press(btn); await old.answered();
    assert.deepEqual([old.says(btn), pics(old), said], [false, [], []]);
  }
  // No line: said, and the button stays.
  answer = () => { throw Object.assign(new Error('x'), { code: 'unavailable' }); };
  const off = draw(job({ urgentRequestId: 'r3', photoCount: 2 }));
  off.press(btn); await off.answered();
  assert.deepEqual([off.says(btn), said], [true, [he.stNoNet]]);
  // On the card, on both sides, right under the notes; not in the history. And before she approves.
  for (const forCleaner of [true, false]) {
    const all = card(job({ notes: 'קומה 3' }), { forCleaner }).all;
    assert.equal(wordsOf(all[all.findIndex((e) => e.type === 'BookingPhotos') - 1]), 'קומה 3');
  }
  assert.equal(card(job(), { compact: true }).all.some((e) => e.type === 'BookingPhotos'), false);
  assert.match(profile, /<BookingPhotos key=\{pendingConfirmBooking\.id\} b=\{pendingConfirmBooking\} \/>/);
  assert.match(profile, /photos: jobPhotosOf\(req\.photos\), photoCount: jobPhotosOf\(req\.photos\)\.length,/);
});

// ── An account the management blocked (decision 33, 24.12.2026) ──────────────
test('a blocked account: no button of the card ends in a refusal; what it still may do is there', () => {
  const lost = (b, o) => { const [free, stopped] = [card(b, o).words, card(b, { ...o, blocked: true }).words]; assert.deepEqual(stopped.filter((w) => !free.includes(w)), []); return free.filter((w) => !stopped.includes(w)); };
  assert.deepEqual(lost(job({ status: 'pending', startTime: '15:00' }), { forCleaner: true }), [he.approveBookingBtn]);
  assert.deepEqual(lost(job({ status: 'done', startTime: '06:00' }), { compact: true }), [he.rateTitle]);
  assert.deepEqual(lost(job({ status: 'expired', bookingDate: '2026-12-26' }), { compact: true }), [he.recurRebookBtn]);
  for (const status of ['done', 'cancelled']) assert.ok(lost(job({ status, startTime: '06:00' }), { compact: true, again: true }).includes(he.recurRebookBtn), status);
  assert.deepEqual(lost(job({ status: 'pending', cleanerId: '', cleanerName: '', open: true, bookingDate: '2027-01-05' }), {}), [he.editJobBtn]);
  for (const forCleaner of [true, false]) assert.deepEqual(lost(job(), { forCleaner }), [], 'an approved job is finished, paid or called off as ever');
});

// ── "Order again" on what is behind him (30.12.2026) ─────────────────────────
test('"order again": quiet, beside what comes first, on one that is over and on one called off', () => {
  const look = (words, b, o) => { const x = card(b, o).buttons.find((y) => y.words === words); assert.ok(x, words); return [x.style.backgroundColor, x.style.borderWidth, x.style.borderColor]; };
  for (const compact of [true, false]) {
    const b = job({ status: 'done', startTime: '06:00', paymentStatus: 'pending' });
    const [plain, more] = [card(b, { compact }).words, card(b, { compact, again: true }).words];
    assert.deepEqual([more.filter((w) => w !== he.recurRebookBtn), more.filter((w) => w === he.recurRebookBtn).length, plain.includes(he.recurRebookBtn)], [plain, 1, false], 'nothing else on the card changes');
    assert.deepEqual(look(he.recurRebookBtn, b, { compact, again: true }), look(he.chatBtn, b, { compact }), 'as quiet as the chat');
    assert.ok(!card(b, { compact, again: true, known: false }).words.includes(he.recurRebookBtn), 'not known to be a provider still');
    assert.notEqual(look(he.rateTitle, b, { compact })[0], look(he.recurRebookBtn, b, { compact, again: true })[0]);
    const off = job({ status: 'cancelled', cancelledBy: 'client' });
    assert.deepEqual(card(off, { compact, again: true }).words.filter((w) => !card(off, { compact }).words.includes(w)), [he.recurRebookBtn]);
  }
  // One nobody answered keeps the one it has, and she has none on hers.
  const late = job({ status: 'expired', bookingDate: '2026-12-20' });
  assert.deepEqual(card(late, { compact: true, again: true }).words, card(late, { compact: true }).words);
  assert.ok(!card(job({ status: 'done', startTime: '06:00' }), { forCleaner: true, again: true }).words.includes(he.recurRebookBtn));
  // It leads where that one leads: the form, filled from this booking.
  assert.equal(profile.match(/cardBtn\(trNow\('recurRebookBtn'\), \(\) => rebookFrom\(b\), /g).length, 3, 'and that of a job nobody took');
});

test('"order again": asked of the cards on the list, by the screen\'s own lines', () => {
  const src = cut(profile, "const isDemo = (id: unknown) =>", "String(b.cleanerId)));\n", 'whose');
  const list = [job({ id: 'on', bookingDate: '2027-01-05' }), job({ id: 'over', status: 'done', startTime: '06:00' }), job({ id: 'demo', status: 'done', startTime: '06:00', cleanerId: '3' }), job({ id: 'bot', status: 'done', startTime: '06:00', cleanerId: 'bot_1' }),
    job({ id: 'off', status: 'cancelled', cancelledBy: 'client', cleanerId: 'p2' }), job({ id: 'late', status: 'expired', bookingDate: '2026-12-20' }), job({ id: 'board', status: 'cancelled', cleanerId: '' })];
  const of = (userRole, bookingsTab) => {
    let asked;
    const { behind, bookable } = screenPart(`${src}\nconst seen = { behind, bookable };`, 'seen', {
      userRole, bookings: list, bookingsTab, bookingTabs, canOrderAgain, nowMs: +new Date('2026-12-28T11:00:00'), pastAndOver: () => false, unansweredPast: () => false, useStillBookable: (ids) => { asked = ids; return new Set(ids); },
    });
    assert.equal(behind.every((b) => list.includes(b)), true, 'the very cards that are drawn');
    return [behind.map((b) => b.id), asked, bookable.size];
  };
  assert.deepEqual(of('client', 'history'), [['over', 'off'], ['p1', 'p2'], 2]);
  assert.deepEqual(of('client', 'active'), [[], [], 0]);
  assert.deepEqual(of('cleaner', 'history'), [[], [], 0], 'nobody is read for her');
});

test('whom he can still book: a provider as his list shows them, read once; one who left, was blocked or is not known is not', async () => {
  const HER = { role: 'cleaner', emailVerified: true };
  const users = { good: HER, old: { role: 'cleaner' }, client: { role: 'client' }, mail: { ...HER, emailVerified: false }, stopped: { ...HER, blocked: true }, hers: HER };
  const reads = [];
  let hidden = new Set();
  const w = mount((hooks) => {
    const { useStillBookable } = loadLib('lib/useStillBookable.ts', {
      react: hooks, './firebase': { db: {} }, './useBlocks': { useBlocks: () => ({ hidden }) },
      'firebase/firestore': { doc: (_d, ...p) => p.join('/'), getDoc: async (p) => { reads.push(p); if (p.endsWith('/lost')) throw new Error('offline'); return { data: () => users[p.split('/')[1]] }; } },
    });
    return ({ ids }) => ({ type: 'T', props: { children: [...useStillBookable(ids)].sort().join(' ') } });
  }, { ids: ['good', 'good', 'old', 'client', 'mail', 'stopped', 'gone', 'lost'] });
  assert.deepEqual(w.texts(), [''], 'not before the answer');
  await w.answered(); await w.answered();
  assert.deepEqual([w.texts(), reads.length], [['good old'], 7], 'each once');
  // Another list: only those not read yet.
  w.set({ ids: ['good', 'hers'] });
  await w.answered();
  assert.deepEqual([w.texts(), reads.length, reads.at(-1)], [['good hers old'], 8, 'users/hers']);
  // A block between the two of them, from either side, while he looks.
  hidden = new Set(['good']);
  assert.deepEqual(w.draw().texts(), ['hers old']);
  w.leave();
});

/** The strip's own hook and component, on a profile that answers when the test says. */
function strip() {
  const seen = []; const went = []; let user; let said;
  const hook = (React) => loadLib('lib/useBlocked.ts', {
    react: React, 'firebase/auth': { onAuthStateChanged: (_a, f) => { user = f; return () => {}; } },
    'firebase/firestore': { doc: (_d, ...p) => p.join('/'), onSnapshot: (ref, ok) => { seen.push(ref); said = (d) => ok({ data: () => d }); return () => { said = null; seen.push('off'); }; } },
    './firebase': { auth: {}, db: {} }, './logError': { logError() {} },
  }).useBlocked;
  const { BlockedStrip } = loadLib('lib/BlockedStrip.tsx', {
    react: {}, 'react-native': parts(), 'expo-router': { router: { push: (p) => went.push(p) } }, './LanguageContext': { T: 'T' }, './buttonStyles': buttons, './trNow': { trNow: (k) => he[k] },
  });
  const rig = mount((React) => { const useBlocked = hook(React); return () => (useBlocked() ? BlockedStrip({}) : null); }, {}).draw();
  return { rig, seen, went, user: (u) => { user(u); rig.draw(); }, said: (d) => { said(d); rig.draw(); } };
}
test('"the account is blocked": only once its own profile says so, at once, and support is a press away', () => {
  const it = strip();
  it.user({ uid: 'u1' });
  assert.deepEqual([it.seen, it.rig.texts()], [['users/u1'], []], 'nothing is guessed before the answer');
  it.said({ role: 'client', blocked: false });
  assert.deepEqual(it.rig.texts(), []);
  it.said({ role: 'client', blocked: true });
  assert.deepEqual(it.rig.texts(), ['החשבון חסום', he.blockedAdminSub, 'פנייה לתמיכה']);
  it.rig.press('פנייה לתמיכה');
  assert.deepEqual(it.went, ['/support']);
  it.said({ role: 'admin', blocked: true });
  assert.deepEqual(it.rig.texts(), []);
  it.said({ role: 'client', blocked: true });
  it.user(null);
  assert.deepEqual([it.seen, it.rig.texts()], [['users/u1', 'off'], []], 'signed out: the next account begins clean');
});

test('the screens of a blocked account: the strip in place of the home list and of where one writes', () => {
  const home = read('app/home.tsx');
  const body = home.slice(home.indexOf('{blocked ? <BlockedStrip /> : (<>'), home.indexOf('</>)}\n      </View>\n      {/* Not over the "when" card'));
  for (const part of ['<View style={[s.mapWrap, ', '<FlatList', 'myPriceMissing', 'myPlaceUnknown']) assert.ok(body.includes(part), part);
  assert.match(home, /\{!blocked && <View style=\{\{ zIndex: 999, elevation: 999 \}\}>/, 'the search');
  for (const open of ['postJobOpen', '!!booking', '!!profile', '!!chatWith', 'quickRebookOpen']) assert.ok(home.includes(`visible={${open} && !blocked}`), open);
  assert.match(profile, /<\/>\)\}\s*\{blocked && <BlockedStrip \/>\}\s*\{\/\*[^\n]*\*\/\}\s*<View style=\{PAGE_COL\}[^\n]*\s*\{!bookingsOnly && \(<>/, 'over "my bookings" too');
  assert.match(profile, /\{blocked \? <BlockedStrip onOpen=\{\(\) => setChatOpen\(false\)\} \/> : clientChat\.gone [^\n]* : <View style=\{\[s\.chatInputRow/);
  assert.match(read('app/messages.tsx'), /\) : blocked \? <BlockedStrip onOpen=\{onAside\} \/> : gone [^\n]* : \(<>\s*<ChatNote [^\n]*\n\s*<View style=\{cs\.inputRow\}>/);
  // Out of a chat that a card or a push opened: the way back it would take 0.35 seconds later took support off (31.12.2026).
  assert.match(read('app/messages.tsx'), /onAside=\{\(\) => \{ openedFromLink\.current = false; setActiveChatId\(''\); \}\}/);
  // What opens by itself on the home screen, and ends in a refusal, does not wait there for its turn.
  const calls = [];
  const set = (n) => (v) => calls.push([n, v]);
  const run = (blocked) => { calls.length = 0; new Function('useEffect', 'blocked', 'setUrgentPopupReq', 'setNewBookingModal', 'setRebookOffer', 'setPendingReviewBooking', 'setShowMandatoryReview', 'setRateAsked', 'setIsBlocked', 'urgentPopupReq', 'newBookingModal', 'rebookOffer', 'showMandatoryReview', 'rateAsked', 'isBlocked',
    cut(home, 'useEffect(() => {\n    if (!blocked) return;', 'isBlocked]);', 'the windows of a blocked account'))((f) => f(), blocked, ...['urgent', 'new', 'again', 'job', 'must', 'asked', 'review'].map(set)); return calls; };
  assert.deepEqual(run(false), []);
  assert.deepEqual(run(true), [['urgent', null], ['new', null], ['again', null], ['job', null], ['must', false], ['asked', false], ['review', false]]);
});

test('the stars a client gave: in high contrast the empty ones are outlines, and a screen reader says the number', () => {
  const stars = (highContrast) => {
    const c = card(job({ status: 'done', paymentStatus: 'paid', cleanerRating: 3 }), { highContrast });
    const row = c.all.find((e) => e.props.style === styles.ratedRow);
    assert.deepEqual([row.props.accessible, row.props.accessibilityLabel], [true, `${he.ratedLabel}: ★ 3`]);
    return [...elements(row)].filter((e) => e.type === 'T').map((e) => wordsOf(e)).filter((x) => /^[★☆]$/.test(x)).join('');
  };
  assert.equal(stars(true), '★★★☆☆');
  assert.equal(stars(false), '★★★★★');
});

// ── What closes three days after (Ofek, 24.12.2026) ─────────────────────────
test('the provider’s phone on the client’s card: only of an approved booking, three days after it, and while it is not paid', () => {
  const day = (n) => new Date(+NOW + n * 864e5).toISOString().slice(0, 10);
  const shown = (b, o) => card(b, o).all.filter((e) => e.type === 'ProviderPhone').map((e) => e.props.bookingId);
  const paid = { paymentStatus: 'paid' };
  for (const compact of [false, true]) {
    for (const status of ['confirmed', 'onway', 'active', 'done']) assert.deepEqual(shown(job({ status, ...paid }), { compact }), ['b1'], `${status} ${compact}`);
    for (const status of ['pending', 'cancelled', 'expired']) assert.deepEqual(shown(job({ status, ...paid }), { compact }), [], `${status} ${compact}`);
    assert.deepEqual(shown(job({ status: 'done', bookingDate: day(-3), ...paid }), { compact }), ['b1'], 'the third day after is open to its end');
    assert.deepEqual(shown(job({ status: 'done', bookingDate: day(-4), ...paid }), { compact }), [], 'and then it is not');
    assert.deepEqual(shown(job({ status: 'done', bookingDate: day(-4) }), { compact }), ['b1'], 'not paid yet: still there');
    // It is his button. Hers says what was closed.
    assert.deepEqual(shown(job({ status: 'confirmed' }), { compact, forCleaner: true }), []);
    const closed = (o) => card(job({ status: 'done', closedAt: 'x', address: '', addrCity: 'נתניה' }), { compact, ...o }).all.filter((e) => e.type === 'ClosedContacts');
    assert.deepEqual(closed({ forCleaner: true }).map((e) => [e.props.b.closedAt, !!e.props.phone]), [['x', compact]], 'her history has no other line for the number');
    assert.deepEqual(closed({}), []);
  }
});

// Ofek, 1.1.2027: the home screen's banner goes at the end of the job's day. What it
// offered from the next day on is here, on the job's own card.
test('behind him and not paid, not rated: both buttons are on its card in the history, closed by her or not, asked for or not', () => {
  const day = (n) => new Date(+NOW - n * 864e5).toISOString().slice(0, 10);
  const asks = { payAskedBy: 'p1', payAskedWith: 'bit', payAskedAt: '2026-12-27T14:00:00Z', payAskedAmount: 240 };
  // 29 days after it, on a clock of its own: nothing is asked about a job from before the banner (SETTLE_FROM).
  const at = [[1, +NOW], [4, +NOW], [29, +new Date('2027-01-25T09:00:00Z')]];
  for (const [n, now] of at) for (const closed of [{ status: 'done', finishedAt: '2026-12-27T13:00:00Z' }, { status: 'done' }, { status: 'confirmed' }, { status: 'active', startedAt: '2026-12-27T08:00:00Z' }]) for (const asked of [{}, asks]) {
    const b = job({ ...closed, ...asked, bookingDate: n === 29 ? '2026-12-27' : day(n) });
    const c = card(b, { compact: true, now });
    const say = `${n} ${JSON.stringify(closed)} ${!!asked.payAskedBy}: ${c.words.join(' | ')}`;
    assert.ok(c.words.includes(settleWords('he').pay(240)) && c.words.includes(he.rateTitle), say);
    assert.equal(c.all.filter((e) => e.type === 'NoShowAsk').length, closed.finishedAt || closed.startedAt ? 0 : 1, say);
  }
});

test('"did it not take place?" is on the client\'s card, in both tabs, and never on hers', () => {
  const over = job({ startTime: '06:00' });   // ended at 9:00, and nobody pressed anything
  const shown = (b, o) => card(b, o).all.filter((e) => e.type === 'NoShowAsk').map((e) => [e.props.b.id, e.props.lang]);
  for (const compact of [false, true]) {
    assert.deepEqual(shown(over, { compact }), [['b1', 'he']]);
    assert.deepEqual(shown(over, { compact, blocked: true }), [['b1', 'he']], 'as paying');
    assert.deepEqual(shown(over, { compact, forCleaner: true }), []);
    for (const o of [{}, { paymentStatus: 'paid' }, { cleanerRating: 5 }, { startedAt: '2026-12-28T04:00:00Z' }, { clientNoShowAt: 'x' }]) assert.deepEqual(shown(Object.keys(o).length ? { ...over, ...o } : job(), { compact }), [], JSON.stringify(o));
  }
});

test('before and after photos: none are added once they are deleted, and the card says that they go', () => {
  const at = Date.parse('2027-01-10T09:00:00Z');
  const drawn = (bookingDate, over = {}, forCleaner = true) => {
    const c = card(job({ status: 'done', bookingDate, paymentStatus: 'paid', ...over }), { forCleaner, now: at });
    return [c.words.some((w) => w.startsWith(he.beforePhotosLabel)), c.says.includes(he.jobPhotosDeleteNote)];
  };
  assert.deepEqual(drawn('2027-01-07'), [true, true], 'the third day after');
  assert.deepEqual(drawn('2027-01-06'), [false, false], 'nothing there, and nothing to add to');
  const pic = { beforePhotos: ['data:image/jpeg;base64,AA'] };
  // One a report keeps is still shown.
  assert.deepEqual(drawn('2027-01-06', pic), [false, true]);
  assert.deepEqual(drawn('2027-01-08', pic, false), [false, true], 'the client reads the line too');
  // A cleaning from before: as it was, and nothing is said of it.
  assert.deepEqual(drawn('2026-12-30', pic), [true, false]);
  assert.deepEqual(card(job({ status: 'done', bookingDate: '2026-12-10', ...pic }), { forCleaner: true }).says.includes(he.jobPhotosDeleteNote), false);
});

// ── What to do with one that was called off, or that nobody took (31.12.2026) ──
// The website's card has had it; the app offered it once, in the window over the home
// screen, and the same card later had no button at all.
test('called off by the provider or the management: post it again, or somebody else for that hour, and nothing beside it', () => {
  const off = (over = {}) => job({ status: 'cancelled', cancelledBy: 'cleaner', bookingDate: '2027-01-05', ...over });
  const board = { origin: 'open' }, direct = { origin: 'direct' };
  for (const compact of [true, false]) for (const cancelledBy of ['cleaner', 'admin']) for (const [from, words] of [[board, he.repostBtnShort], [direct, he.replaceBtn]]) {
    const b = off({ cancelledBy, ...from });
    const mine = card(b, { compact });
    assert.deepEqual(mine.words.filter((w) => w !== he.chatBtn), [words], `${cancelledBy} ${words}`);
    assert.equal(mine.buttons.find((x) => x.words === words).style.backgroundColor, C.blue, 'the one clear action');
    card.did = null;
    mine.all.find((e) => e.type === 'TouchableOpacity' && wordsOf(e.props.children) === words).props.onPress();
    assert.deepEqual(card.did, ['repost', 'b1']);
    assert.ok(!card(b, { compact, blocked: true }).words.includes(words), 'not where the press would be refused');
    assert.ok(!card(b, { compact, forCleaner: true }).words.includes(words), 'nor on hers');
    // Up again already: the new one's card goes on from there.
    assert.ok(!card(b, { compact, others: [b, job({ id: 'b2', repostedFrom: 'b1', status: 'pending' })] }).words.includes(words));
  }
  for (const over of [{ cancelledBy: 'client' }, { bookingDate: '2026-12-20' }, { cancelledBy: undefined }]) {
    const words = card(off({ ...board, ...over }), { compact: true }).words;
    assert.ok(!words.includes(he.repostBtnShort) && !words.includes(he.replaceBtn), JSON.stringify(over));
  }
  // In every language, and as the website writes them.
  for (const L of LANGS) assert.ok(translations[L].repostBtnShort && translations[L].replaceBtn, L);
});

test('a job nobody took: "order again" to the same job for another day, and no "cancel"', () => {
  const words = (b, o) => card(b, o).words.filter((w) => w !== he.chatBtn);   // whom he may write to is another line's (canChatWithCleaner)
  const none = (over = {}) => job({ status: 'expired', open: true, origin: 'open', cleanerId: '', cleanerName: '', bookingDate: '2026-12-26', ...over });
  for (const compact of [true, false]) for (const b of [none(), none({ status: 'pending', bookingDate: '2026-12-28', startTime: '06:00' })]) {
    const mine = card(b, { compact });
    assert.deepEqual(words(b, { compact }), [he.recurRebookBtn], `${b.status} ${compact}`);
    card.did = null;
    mine.all.find((e) => e.type === 'TouchableOpacity' && wordsOf(e.props.children) === he.recurRebookBtn).props.onPress();
    assert.deepEqual(card.did, ['the form', 'b1']);
    // Put up again: that one's card goes on from there; called off by him since, it is here again.
    const copy = none({ id: 'b2', againOf: 'b1', status: 'pending', bookingDate: '2027-01-05' });
    assert.deepEqual(words(b, { compact, others: [b, copy] }), []);
    assert.deepEqual(words(b, { compact, others: [b, { ...copy, status: 'cancelled', cancelledBy: 'client' }] }), [he.recurRebookBtn]);
    assert.deepEqual(words(b, { compact, blocked: true }), []);
  }
  // Still ahead: to change and to call off, as it was. An urgent request has its own way.
  assert.deepEqual(words(none({ status: 'pending', bookingDate: '2027-01-05' })), [he.editJobBtn, he.cancelBookingBtn]);
  assert.deepEqual(words(none({ urgentRequestId: 'u1', origin: 'urgent' }), { compact: true }), []);
  // Back to the home screen that is there, once, with the ask the push leaves (lib/jobNewsAsk).
  const goes = (b) => {
    const went = [];
    const go = screenPart(`const rebookAsked = useRef(false);\n${cut(profile, 'const rebookFrom = (b: any) => {', '\n  };\n', 'the way there')}`, 'rebookFrom', { useRef: (x) => ({ current: x }), askJob: (kind, id) => went.push([kind, id]), askRebook: (id) => went.push(['again', id]), router: { dismissTo: (x) => went.push(x) } });
    go(b); go(b);
    return went;
  };
  assert.deepEqual(goes(none()), [['own', 'b1'], '/home'], 'the form its alert opens');
  assert.deepEqual(goes(job()), [['again', 'b1'], '/home'], 'with a provider: to her, as before');
});

test('posting it again from the card: said as from the window, once, and asked first when it was never on the board', async () => {
  const run = (answer) => {
    const log = [];
    const src = `const repostSent = useRef(false);\n${cut(profile, 'const repostNow = async (b: any) => {', '\n  };\n', 'the post')}\n${cut(profile, 'const handleRepost = (b: any) => {', '\n  };\n', 'the ask')}`;
    const handleRepost = screenPart(src, 'handleRepost', {
      useRef: (x) => ({ current: x }), setReposting: (x) => log.push(`busy ${x}`), repostJob: async (b) => { log.push(`post ${b.id}`); if (answer instanceof Error) throw answer; return answer; }, bookingOrigin: bookingOrigin.bookingOrigin,
      setNote: (m) => log.push(m), trNow: (k) => k, clashText: (x) => `clash ${x.length}`, logError: () => {}, sayNotSaved: (_e, m) => log.push(m), t: { cancel: 'no' }, declinedByCleaner: (b) => b.declined === true,
      Alert: { alert: (h, m, bs) => { log.push(bs ? [h, m, bs.length] : m); run.yes = bs?.at(-1).onPress; } },
    });
    return { log, handleRepost };
  };
  const later = () => new Promise((r) => setTimeout(r, 2));
  for (const [answer, says] of [['posted', 'repostOkMsg'], ['server', 'repostOkMsg'], ['passed', 'pastTimeError'], [[{}, {}], 'clash 2'], [new Error('x'), 'repostErrMsg']]) {
    const x = run(answer);
    x.handleRepost({ id: 'b1', origin: 'open' }); x.handleRepost({ id: 'b1', origin: 'open' });
    await later();
    assert.deepEqual(x.log, ['busy b1', 'post b1', says, 'busy '], says);
  }
  for (const [b, why] of [[{ cancelledBy: 'admin' }, 'replaceExplain'], [{ cancelledBy: 'cleaner', declined: true }, 'bookingRejectedPopupReplace'], [{ cancelledBy: 'cleaner' }, 'bookingCancelledPopupReplace']]) {
    const x = run('posted');
    x.handleRepost({ id: 'b1', origin: 'direct', ...b });
    await later();
    assert.deepEqual(x.log, [['replaceBtn', why, 2]], 'nothing goes up before he said yes');
    run.yes(); await later();
    assert.deepEqual(x.log.slice(1), ['busy b1', 'post b1', 'replaceOkMsg', 'busy ']);
  }
});

test('two services on a card that goes on: each over its own list, and not all the names a second time', () => {
  const lists = { 'חלונות': ['מסילות'], 'ניקיון רגיל': ['רצפות', 'אבק'] };
  const of = (over, l = lists) => card(job({ startTime: '15:00', ...over }), { lists: l }).says.filter((x) => /חלונות|רגיל|מסילות|רצפות|אבק/.test(x));
  const both = { serviceTypes: ['חלונות', 'ניקיון רגיל'], serviceType: 'חלונות + ניקיון רגיל' };
  assert.deepEqual(of(both), ['חלונות, ניקיון רגיל', 'חלונות', 'מסילות', 'ניקיון רגיל', 'רצפות', 'אבק']);
  assert.deepEqual(of({ ...both, serviceTypes: undefined }), ['חלונות, ניקיון רגיל', 'חלונות', 'מסילות', 'ניקיון רגיל', 'רצפות', 'אבק'], 'an older one, of the line alone');
  assert.deepEqual(of({}), ['חלונות', 'מסילות'], 'one: named once');
  assert.deepEqual(of(both, {}), ['חלונות, ניקיון רגיל'], 'none has a list: named once');
});
