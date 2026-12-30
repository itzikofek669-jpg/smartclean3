// The lock of a provider nothing places, an old job's private half, and what the
// lists count (review of 24.12.2026). The app's own files, run on stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadLib, mount, parts, screenPart } from './drawn.mjs';
import { cut } from './miniReact.mjs';
import { cityFromAddress } from '../.tsbuild/cityFromAddress.mjs';
import { CITY_COORDS } from '../.tsbuild/jobUtils.mjs';
import { shapeDetails } from '../.tsbuild/docShape.mjs';
import * as detailsMove from '../.tsbuild/detailsMove.mjs';
import * as bookingActions from '../.tsbuild/bookingActions.mjs';
import * as statusChange from '../.tsbuild/statusChange.mjs';
import { adminFinds } from '../.tsbuild/adminBlock.mjs';
import { payWordKey } from '../.tsbuild/payWays.mjs';
import { onePerEnding } from '../.tsbuild/recurringSeries.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the lock leaves the profile open, and opens itself once an address gave her a place', async () => {
  let at = '/home'; const went = []; const covers = [];
  let user; let doc;                                   // what the account and its document answer
  const make = (hooks) => loadLib('lib/LocationGate.tsx', {
    react: { __esModule: true, default: {}, ...hooks }, './screenCover': { useCoverScreen: (_n, on) => covers.push(on) },
    'react-native': parts({ AppState: { addEventListener: () => ({ remove() {} }) }, Linking: { openSettings: async () => {} }, StyleSheet: { create: (x) => x, absoluteFillObject: {} } }),
    'expo-location': { getForegroundPermissionsAsync: async () => ({ status: 'denied' }), requestForegroundPermissionsAsync: async () => ({ status: 'denied', canAskAgain: true }) },
    'firebase/auth': { onAuthStateChanged: (_a, f) => { user = f; return () => {}; } },
    'firebase/firestore': { doc: () => 'me', onSnapshot: (_r, ok) => { doc = (d) => ok({ data: () => d }); return () => {}; } },
    'expo-router': { usePathname: () => at, useRouter: () => ({ push: (x) => went.push(x) }) },
    './firebase': { auth: {}, db: {} }, './LanguageContext': { useLanguage: () => ({ t: { drawerProfile: 'הפרופיל שלי', locationLockTitle: 'נעול' } }), T: 'T', useAppColors: () => ({}) },
    './logError': { logError: assert.fail }, './signOutDevice': { signOutOfDevice: async () => {} }, './buttonStyles': { BTN: {} }, './authRoute': { setSignedOutTo: () => {} },
  }).default;
  const rig = mount(make, {});
  user({ uid: 'k1' }); rig.draw();
  doc({ role: 'cleaner' }); await rig.answered(); await rig.answered();
  assert.ok(rig.says('נעול')); assert.equal(covers.at(-1), true);
  rig.press('הפרופיל שלי');
  assert.deepEqual(went, ['/profile']);
  at = '/profile'; rig.draw();
  assert.deepEqual(rig.texts(), [], 'the profile and its form are open');
  assert.equal(covers.at(-1), false);
  at = '/home'; rig.draw();
  assert.ok(rig.says('נעול'), 'and nothing else is');
  // She saved an address there: the account opens at once.
  doc({ role: 'cleaner', lat: 31.6, lng: 34.54 }); await rig.answered(); await rig.answered();
  assert.deepEqual(rig.texts(), []);
});

test('an old job on the board: what is only on it moves to the private half, and nothing is written over', async () => {
  const DELETE = { deleted: true };
  const run = async (pub, priv, shown = pub) => {
    const writes = [];
    const lib = loadLib('lib/bookingDetails.ts', {
      'firebase/firestore': {
        doc: (_db, ...path) => path.join('/'), deleteField: () => DELETE, getDoc: assert.fail, setDoc: assert.fail, updateDoc: assert.fail,
        runTransaction: async (_db, fn) => fn({ get: async (r) => ({ data: () => (r.endsWith('/details') ? priv : pub) }), set: (r, d, o) => writes.push(['set', r, d, o]), update: (r, d) => writes.push(['update', r, d]) }),
      },
      './firebase': { db: {}, auth: { currentUser: { uid: 'me' } } }, './logError': { logError: assert.fail }, './docShape': { shapeDetails }, './detailsMove': detailsMove, './bookingActions': bookingActions, './cityFromAddress': { cityFromAddress }, './jobUtils': { CITY_COORDS }, './statusChange': statusChange,
    });
    return [await lib.migrateOpenJobDetails({ id: 'b1', ...shown }), writes];
  };
  const job = { open: true, status: 'pending', address: 'הרצל 5, חיפה, קומה 2', addrFloor: 2, phone: 501234567, addrCity: 'הרצל 5, חיפה' };
  let [done, writes] = await run(job, undefined);
  assert.equal(done, true);
  assert.deepEqual(writes, [
    ['set', 'bookings/b1/private/details', { address: 'הרצל 5, חיפה, קומה 2', addrFloor: '2', phone: '501234567' }, { merge: true }],
    ['update', 'bookings/b1', { addrCity: 'חיפה', address: DELETE, addrFloor: DELETE, phone: DELETE }],
  ], 'a floor and a phone kept as numbers were deleted from both');
  // The private half holds a newer address: it stays, and the old floor is not put beside it.
  [done, writes] = await run(job, { address: 'בן גוריון 3, חיפה', phone: '0521111111' });
  assert.deepEqual(writes, [['update', 'bookings/b1', { addrCity: 'חיפה', address: DELETE, addrFloor: DELETE, phone: DELETE }]]);
  // Taken off the board since the list was drawn: not touched.
  assert.deepEqual(await run({ ...job, status: 'cancelled' }, undefined, job), [false, []]);
  assert.deepEqual(await run({ ...job, status: 'cancelled' }, undefined), [false, []]);
});

test('the lists: an expired request is no booking, and the percentage is of what she called off herself', () => {
  const p = read('app/profile.tsx');
  const rows = [{ status: 'done' }, { status: 'expired' }, { status: 'cancelled', cancelledBy: 'client' }, { status: 'cancelled', cancelledBy: 'admin' }, { status: 'cancelled', cancelledBy: 'cleaner' }];
  const count = /<T style=\{s\.statVal\}>\{(\(isCleaner \? incomingBks : bookings\)[^\n]*?)\}<\/T>/.exec(p)[1];
  assert.equal(new Function('isCleaner', 'incomingBks', 'bookings', `return ${count};`)(true, rows, []), 1);
  const rate = cut(p, '  const askedOfHer      = ', '* 100) : 0;\n', 'the percentage').replace(' as any[]', '').replace(/\(b: any\)/, 'b');
  const said = (list) => new Function('incomingBks', 'onePerEnding', `${rate} return cancelRate;`)(list, onePerEnding);
  assert.equal(said(rows), 20);
  // A weekly job she ended, nine visits ahead: one of five, and not nine of thirteen.
  const ended = Array.from({ length: 9 }, () => ({ status: 'cancelled', cancelledBy: 'cleaner', seriesId: 's', seriesCancel: 'k', seriesCancelAll: true }));
  assert.equal(said([...rows.slice(0, 4), ...ended]), 20);
});

test('the admin\'s list: an expired request has its word, its colour and its filter, and no cancel button', () => {
  const a = read('app/admin.tsx');
  const table = (name) => new Function(`return ${cut(a, `const ${name}`, '\n};\n', name).replace(/^const[^=]*= /, '')}`)();
  assert.equal(table('STATUS_LABELS').expired, 'פג');
  assert.deepEqual(Object.keys(table('STATUS_COLORS')).sort(), Object.keys(table('STATUS_LABELS')).sort());
  assert.match(a, /\{Object\.entries\(STATUS_LABELS\)\.map\(\(\[key, label\]\) => \{/, 'the filters are those words');
  assert.match(a, /\{b\.status !== 'cancelled' && b\.status !== 'done' && b\.status !== 'expired' && \(/);
});

test('the admin\'s message to everybody is asked first, with its text and the number it goes to; a blocked account is not in it', async () => {
  const src = cut(read('app/admin.tsx'), '  const pushTo = ', '\n      setPushSending(false);\n    }\n  };\n', 'the message to everybody');
  const on = (over = {}) => {
    const told = []; const sent = [];
    const env = {
      users: [{ uid: 'u1' }, { uid: 'u2', blocked: false }, { uid: 'u3', blocked: true }, { uid: 'u4' }],
      pushTitle: ' עדכון ', pushBody: 'מחר אין שירות', Alert: { alert: (...a) => told.push(a) },
      broadcast: async (...a) => { sent.push(a); return { sent: 2, skipped: 1 }; },
      setPushSending() {}, setPushTitle: () => told.push('emptied'), setPushBody() {}, ...over,
    };
    return { told, sent, press: () => screenPart(src, 'handleSendPush', env)() };
  };
  const it = on();
  await it.press();
  const [title, text, buttons] = it.told[0];
  assert.equal(title, 'לשלוח לכולם?');
  assert.equal(text, 'עדכון\nמחר אין שירות\n\nההתראה תישלח ל-3 משתמשים, בשפה שבה נכתבה. אי אפשר לבטל אחרי השליחה.');
  assert.deepEqual(buttons.map((b) => [b.text, b.style, typeof b.onPress]), [['ביטול', 'cancel', 'undefined'], ['שליחה', undefined, 'function']]);
  assert.deepEqual(it.sent, [], 'nothing leaves before the answer');
  // Accepted: once, and the answer says who it did not reach.
  await buttons[1].onPress();
  assert.deepEqual(it.sent, [['עדכון', 'מחר אין שירות', ['u1', 'u2', 'u4']]]);
  assert.deepEqual(it.told.slice(1), [['נשלח', 'ההתראה נשלחה ל-2 משתמשים. למשתמש אחד אין התראות פעילות.'], 'emptied']);
  // Reached everybody: no second sentence. Reached nobody: said, and the text stays.
  const all = on({ broadcast: async () => ({ sent: 3, skipped: 0 }) });
  await all.press(); await all.told[0][2][1].onPress();
  assert.equal(all.told[1][1], 'ההתראה נשלחה ל-3 משתמשים.');
  const none = on({ broadcast: async () => ({ sent: 0, skipped: 3 }) });
  await none.press(); await none.told[0][2][1].onPress();
  assert.deepEqual(none.told.slice(1), [['שגיאה', 'לאף משתמש אין התראות פעילות']]);
  assert.match(read('app/admin.tsx'), /`שלח לכל המשתמשים \(\$\{pushTo\.length\}\)`/, 'the button and the question say one number');
});

test('the admin\'s sums say they are of the last 300 bookings once the list was cut, and "since the launch" only when it was not', () => {
  const a = read('app/admin.tsx');
  const labels = (bookingsCut) => screenPart(`const BOOKINGS_LIMIT = 300;\n${cut(a, '  const ofLatest = ', '\n\n', 'the labels')}`, '{ ofLatest, incomeLabel }', { bookingsCut });
  assert.equal(labels(true).ofLatest('הזמנות בוצעו'), 'הזמנות בוצעו (מתוך 300 האחרונות)');
  assert.equal(labels(false).ofLatest('הזמנות בוצעו'), 'הזמנות בוצעו');
  assert.equal(labels(true).incomeLabel('הכנסה כוללת מאז השקה'), 'הכנסה מ-300 ההזמנות האחרונות');
  assert.equal(labels(false).incomeLabel('הכנסה כוללת מאז השקה'), 'הכנסה כוללת מאז השקה');
  // What the query returned decides, not what is left once the old copies of edited jobs are out.
  assert.match(a, /const BOOKINGS_LIMIT = 300;/);
  assert.match(a, /orderBy\('createdAt', 'desc'\), limit\(BOOKINGS_LIMIT\)\)/);
  assert.match(a, /setBookingsCut\(snap\.size >= BOOKINGS_LIMIT\);/);
  // Every sum and count of the whole list goes through them, on both tabs.
  for (const label of ['סה״כ הזמנות', 'הזמנות שבוצעו', 'הזמנות בוטלו', 'הזמנות בוצעו']) {
    assert.ok(a.includes(`ofLatest('${label}')`), label);
    assert.doesNotMatch(a, new RegExp(`label="${label}"|>${label}<`), label);
  }
  assert.doesNotMatch(a, /label="הכנסה כוללת"|>הכנסה כוללת מאז השקה</);
  assert.match(a, /incomeLabel\('הכנסה כוללת מאז השקה'\)[\s\S]*incomeLabel\('הכנסה כוללת'\)/);
});

test('small ones a person can see: no price, unread messages in the menu, and an ending that was not saved', () => {
  const home = read('app/home.tsx');
  assert.match(home, /shownPrice\(cleaner\) !== null \? t\.perHour : trNow\('noPriceYet'\)/);
  const menu = cut(home, 'function DrawerMenu(', '\n}\n', 'the menu');
  assert.match(menu, /\{unread > 0 && \([\s\S]{0,300}unread > 99 \? '99\+' : unread/);
  assert.match(home, /<DrawerMenu[\s\S]{0,900}unread=\{/);
  assert.match(home, /Alert\.alert\('', trNow\(notSavedText\(err\) \|\| 'saveFailedMsg'\)\);/);
});

test('the admin\'s search: a booking by its town, a phone by its digits, and a name does not list everybody', () => {
  // The street is in the private half: only the town is on the booking.
  assert.equal(adminFinds(' חיפה', ['אבי', 'דנה', 'חיפה', undefined]), true);
  assert.equal(adminFinds('DANA@', ['דנה', 'dana@example.com'], '0501234567'), true);
  for (const typed of ['050-123', '050 1234567', '+972 50-123', '+972501234567', '4567']) assert.equal(adminFinds(typed, [], '0501234567'), true, typed);
  assert.equal(adminFinds('0501234567', [], '+972-50-1234567'), true);
  assert.equal(adminFinds('4567', [], 501234567), true, 'a phone stored as a number');
  // No digits, or fewer than three, are "in" every phone.
  for (const typed of ['אבי', '05', '--', 'רחוב 123']) assert.equal(adminFinds(typed, ['דנה'], '0501234567'), false, typed);
  assert.equal(adminFinds('  ', ['דנה']), true, 'nothing typed: everybody');
  const a = read('app/admin.tsx');
  assert.match(a, /adminFinds\(bookingSearch, \[b\.clientName, b\.cleanerName, b\.addrCity, b\.address\]\)/);
  assert.match(a, /adminFinds\(cleanerSearch, \[c\.name, c\.city, c\.email\], c\.phone\)/);
  assert.match(a, /adminFinds\(clientSearch, \[c\.name, c\.email\], c\.phone\)/);
});

test('how a booking is paid is written by its name, and a word nobody knows as it is', () => {
  assert.deepEqual(['cash', 'bit', 'paybox', 'bank', 'card'].map(payWordKey), ['payCash', 'payBit', 'payPaybox', 'payBank', 'payCard']);
  // A free text field: looked up in an object, this one found an object, and the screen fell.
  for (const odd of ['__proto__', 'constructor', 'המחאה', '', undefined, null, {}]) assert.equal(payWordKey(odd), null);
  const a = read('app/admin.tsx');
  const word = screenPart(cut(a, '  const payWord = ', '\n  };\n', 'the word of a payment'), 'payWord', { payWordKey, trNow: (k) => `<${k}>` });
  assert.deepEqual(['cash', '__proto__', 'המחאה', undefined].map(word), ['<payCash>', '__proto__', 'המחאה', '']);
  assert.ok(a.includes('{payWord(b.payment || b.paymentMethod)}'));
  // The provider's window of a new request prints the same field.
  assert.match(read('app/home.tsx'), /const payKey = payWordKey\(b\.payment\);/);
});

test('a count of an account\'s bookings says it is of the last 300 once the list was cut', () => {
  const a = read('app/admin.tsx');
  assert.match(a, /\{extraBookings\} הזמנות\{bookingsCut \? ` מתוך \$\{BOOKINGS_LIMIT\} האחרונות` : ''\}/);
  assert.equal(a.split('bookingsCut={bookingsCut}').length - 1, 2, 'on both lists');
});

test('discount codes are not in the admin screen, and nothing reads or writes them', () => {
  assert.doesNotMatch(read('app/admin.tsx'), /promo|קוד הנחה|קודי הנחה/i);
});

test('the oldest app allowed: nothing is saved before what is stored was read, and taking it off is asked about', async () => {
  let stored = { minAndroidBuild: 1237, updateUrl: 'https://a.b/c' }; let up = false;
  const wrote = []; const asked = [];
  const open = () => mount((hooks) => loadLib('lib/AppVersionAdmin.tsx', {
    react: { __esModule: true, default: {}, ...hooks },
    'react-native': parts({ Alert: { alert: (...a) => asked.push(a) }, Platform: { OS: 'ios' } }),
    'firebase/firestore': {
      doc: () => 'settings/appVersion', setDoc: async (_r, d) => { wrote.push(d); },
      // From the server alone: the device's own copy of nothing is not an answer.
      getDocFromServer: async () => { if (!up) throw new Error('offline'); return { data: () => stored }; },
    },
    'expo-application': {}, './firebase': { db: {} }, './LanguageContext': { T: 'T' }, './DirTextInput': { __esModule: true, default: 'TextInput' },
    './within': { within: (_ms, work) => work }, './statusChange': { SAVE_WAIT_MS: 15000 },
  }).default, { s: {}, C: {} });
  const field = (rig) => rig.all().find((e) => e.type === 'TextInput').props;
  let rig = open();
  await rig.answered(); await rig.answered();
  assert.ok(rig.says('מה ששמור לא נטען, ולכן אי אפשר לשמור כאן כרגע.'), rig.texts().join(' | '));
  assert.deepEqual([rig.button('שמירה').props.disabled, field(rig).editable], [true, false]);
  rig.button('שמירה').props.onPress();
  assert.deepEqual([wrote, asked], [[], []]);
  // Read again, and it is as stored.
  up = true;
  rig.press('נסה שוב'); await rig.answered(); await rig.answered();
  assert.deepEqual([field(rig).value, rig.button('שמירה').props.disabled, rig.button('נסה שוב')], ['1237', false, undefined]);
  // Emptied, or lowered: asked first, with the number that goes.
  for (const [typed, says, min] of [['', 'אף גרסה לא תיחסם', undefined], ['1200', 'ייחסמו רק גרסאות ישנות מ-1200', 1200]]) {
    asked.length = 0; wrote.length = 0;
    field(rig).onChangeText(typed); rig.draw();
    rig.press('שמירה');
    assert.deepEqual(wrote, []);
    assert.ok(asked[0][1].startsWith('עכשיו נחסמות גרסאות ישנות מ-1237.') && asked[0][1].includes(says), asked[0][1]);
    asked[0][2][1].onPress(); await rig.answered(); await rig.answered();
    assert.deepEqual(wrote.map((d) => [d.minAndroidBuild, d.updateUrl]), [[min, 'https://a.b/c']]);
    // Back up: today's own question.
    field(rig).onChangeText('1237'); rig.draw(); rig.press('שמירה');
    assert.match(asked[1][1], /^כל אנדרואיד עם בילד נמוך מ-1237/);
    asked[1][2][1].onPress(); await rig.answered(); await rig.answered();
  }
  // Nothing was ever set: an empty form is saved without a question, as before.
  stored = undefined; asked.length = 0; wrote.length = 0;
  rig = open(); await rig.answered(); await rig.answered();
  rig.press('שמירה'); await rig.answered();
  assert.deepEqual([asked, wrote.map((d) => Object.keys(d))], [[], [['updatedAt']]]);
});
