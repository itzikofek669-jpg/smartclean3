// What a reader of another language was still shown in Hebrew or in English, or
// in words that do not agree with their number (check of all texts, 24.12.2026):
// "2 ساعات", "1 hours", 'לקוח' for somebody who gave no name, the system's own error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';
import { settleWords } from '../.tsbuild/settleWords.mjs';
import { addressText } from '../.tsbuild/addressText.mjs';
import * as bookingAmount from '../.tsbuild/bookingAmount.mjs';
import * as cityFromAddress from '../.tsbuild/cityFromAddress.mjs';
import * as jobUtils from '../.tsbuild/jobUtils.mjs';
import * as payWays from '../.tsbuild/payWays.mjs';
import * as rooms from '../.tsbuild/rooms.mjs';
import * as firstName from '../.tsbuild/firstName.mjs';
import { cut } from './miniReact.mjs';
import { loadLib, screenPart } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];
const SCREENS = ['app', 'lib'].flatMap((d) => fs.readdirSync(new URL(`../${d}`, import.meta.url)).filter((f) => f.endsWith('.tsx')).map((f) => `${d}/${f}`));

test('a length in hours agrees with its number, in every language', () => {
  const said = Object.fromEntries(LANGS.map((L) => [L, [1, 2, 3, 5, 11].map((n) => settleWords(L).hours(n))]));
  assert.deepEqual(said, {
    he: ['שעה', 'שעתיים', '3 שעות', '5 שעות', '11 שעות'],
    en: ['1 hour', '2 hours', '3 hours', '5 hours', '11 hours'],
    ru: ['1 час', '2 часа', '3 часа', '5 часов', '11 часов'],
    ar: ['ساعة', 'ساعتان', '3 ساعات', '5 ساعات', '11 ساعة'],
    fr: ['1 heure', '2 heures', '3 heures', '5 heures', '11 heures'],
    hi: ['1 घंटा', '2 घंटे', '3 घंटे', '5 घंटे', '11 घंटे'],
    uk: ['1 година', '2 години', '3 години', '5 годин', '11 годин'],
  });
});

test('no screen puts a number and the bare word "hours" side by side', () => {
  const left = SCREENS.flatMap((f) => read(f).split('\n').filter((l) => /hours(Unit|Short)\b/.test(l)).map((l) => `${f}: ${l.trim()}`))
    // The row's label.
    .filter((l) => !/hoursLabel \?\? t\.hoursUnit\}<\/T>$/.test(l));
  assert.deepEqual(left, []);
  for (const L of LANGS) assert.equal(translations[L].hoursShort, undefined, `${L}: the bare word is out of the texts too`);
  // The price of a booking: "₪90 × 1 hour".
  assert.match(read('app/home.tsx'), /`₪\$\{effectivePrice\}`\} × \{settleWords\(lang\)\.hours\(hours\)\}/);
});

test('one of a thing: no sentence has a number beside a word for many', () => {
  const said = (L, k, put) => { const x = Object.entries(put).reduce((all, [n, v]) => all.replace(`{${n}}`, v), translations[L][k]); assert.doesNotMatch(x, /[{}]/, `${L} ${k}`); return x; };
  const w = (L) => settleWords(L);
  assert.deepEqual(LANGS.map((L) => said(L, 'endEarlyStarted', { m: w(L).minutes(0) })), [
    'העבודה התחילה לפני דקה.', 'The job started 1 minute ago.', 'Работа началась 1 минуту назад.', 'بدأ العمل قبل دقيقة.', 'Le travail a commencé il y a 1 minute.', 'काम 1 मिनट पहले शुरू हुआ।', 'Робота почалася 1 хвилину тому.']);
  assert.match(said('he', 'cleanerNoStretchMsg', { h: w('he').hours(1) }), /^אין ביום הזה זמן פנוי רצוף של שעה\./);
  for (const L of LANGS) said(L, 'cleanerNoStretchMsg', { h: w(L).hours(1) });
  // Chosen in a list: the count stands after the words, so one fits as well as many.
  for (const L of LANGS) for (const k of ['convsSelected', 'msgsSelected', 'deleteConvsBtn']) assert.match(said(L, k, { n: '1' }), / ?: 1$| \(1\)$/, `${L} ${k}`);
  // …and the screens put in the whole phrase, not the bare number.
  assert.match(read('app/profile.tsx'), /endEarlyStarted \?\? '[^']*'\)\.replace\('\{m\}', w\.minutes\(mins\)\)/);
  assert.match(read('app/home.tsx'), /cleanerNoStretchMsg \?\? '[^']*'\)\.replace\('\{h\}', settleWords\(lang\)\.hours\(hours\)\)/);
  assert.match(read('app/messages.tsx'), /t\.msgsSelected\.replace\('\{n\}', String\(selectedMsgs\.size\)\)/);
});

test('a text that names a button names one that is there', () => {
  for (const L of LANGS) {
    assert.ok(translations[L].nrAvail.includes(translations[L].filterAvailLabel), `${L}: ${translations[L].nrAvail}`);
    assert.ok(translations[L].verifyEmailSendFailed.includes(translations[L].verifyEmailResend), L);
  }
});

test('the diary: one hour and two by its own words, from three on in the form of the number', () => {
  const line = cut(read('app/diary.tsx'), 'const hoursText = (h: number)', ';\n', 'the hours').replace('(h: number)', '(h)');
  const said = (lang, h) => new Function('tt', 'lang', 'settleWords', `${line} return hoursText;`)(translations[lang], lang, settleWords)(h);
  for (const L of LANGS) {
    assert.deepEqual([said(L, 1), said(L, 2)], [translations[L].diaryOneHour, translations[L].diaryTwoHours], L);
    for (const h of [3, 5, 11]) assert.equal(said(L, h), settleWords(L).hours(h), L);
  }
  assert.deepEqual([said('ar', 11), said('ru', 5), said('he', 3), said('he', 2.5), said('en', 3.25)], ['11 ساعة', '5 часов', '3 שעות', '2.5 שעות', '3.3 hours']);
});

test('a provider\'s place: the town and the floor of a whole address line, in the reader\'s language', () => {
  const home = read('app/home.tsx');
  const row = cut(home, 'const place     = cleaner?.cleanerAddress', "lang) : '';", 'the location row');
  const label = (cleaner, lang) => new Function('cleaner', 'lang', 't', 'addressText', 'cityOf', `${row} return cityLabel;`)(
    cleaner, lang, translations[lang], addressText, (t, x) => t.cities?.[x] ?? x);
  assert.equal(label({ cleanerAddress: 'הרצל 5, נתניה, קומה 2' }, 'en'), 'הרצל 5, Netanya, floor 2');
  assert.equal(label({ city: 'נתניה' }, 'ru'), translations.ru.cities['נתניה']);
  assert.equal(label({ cleanerAddress: 'הרצל 5, נתניה, קומה 2' }, 'he'), 'הרצל 5, נתניה, קומה 2');
  assert.equal(label({}, 'en'), '');
});

test('a side that gave no name: its word in the reader\'s language, and nothing bare', () => {
  for (const L of LANGS) for (const k of ['clientWord', 'cleanerLabel', 'providerWord']) {
    assert.ok(translations[L][k], `${L}.${k}`);
    if (L !== 'he') assert.doesNotMatch(translations[L][k], /[\u0590-\u05FF]/, `${L}.${k}`);
  }
  // lib/docShape reads the word kept for "no name" as '': a name printed by itself would be a blank.
  const bare = [];
  for (const f of SCREENS) {
    const src = read(f);
    for (const m of src.matchAll(/>[^<>\n]*(?<!\$)\{([\w.[\]]+\.(?:clientName|cleanerName))\}/g)) {
      if (!src.slice(Math.max(0, m.index - 500), m.index).includes(`!!${m[1]} &&`)) bare.push(`${f}: ${m[1]}`);
    }
  }
  assert.deepEqual(bare, []);
});

test('…and what is stored for it stays the Hebrew word, whatever language wrote it: the builds already installed print it as it is', () => {
  const { boardJobOf } = loadLib('lib/boardJob.ts', {
    './bookingAmount': bookingAmount, './cityFromAddress': cityFromAddress, './JobPhotos': { jobPhotosOf: () => [] }, './jobUtils': jobUtils, './payWays': payWays, './rooms': rooms, './firstName': firstName,
  });
  assert.equal(boardJobOf({ clientName: '' }, {}, 'c').clientName, 'לקוח');
  // An approved booking holds the whole name; the board is read by every provider (24.12.2026).
  assert.equal(boardJobOf({ clientName: 'אבי כהן' }, {}, 'c').clientName, 'אבי');
  const [home, profile] = [read('app/home.tsx'), read('app/profile.tsx')];
  assert.ok(profile.includes("clientUid: req.clientUid, clientName: req.clientName || 'לקוח',\n            hours,"), 'an urgent request taken');
  // Her card says the reader's word; her booking and her thread keep the Hebrew one.
  assert.match(home, /name: {7}data\.name {8}\|\| trNow\('cleanerLabel'\),/);
  assert.match(home, /storedName: data\.name {8}\|\| 'נותן שירות',/);
  assert.equal(home.split('cleaner.storedName ?? cleaner.name').length - 1, 2, 'the booking, and the thread');
  assert.doesNotMatch(home, /participantNames: \{[^}]*: cleaner\.name/);
  // No write begins from an empty name: a job on the board did (24.12.2026).
  for (const f of ['app/home.tsx', 'app/profile.tsx', 'lib/boardJob.ts', 'lib/repostJob.ts', 'lib/endJob.ts', 'lib/reviews.ts']) {
    assert.doesNotMatch(read(f), /(?:clientName|cleanerName|authorName|myName)\s*[:=] [^,;\n]*(?:\|\||\?\?) ''\s*[,;]/, f);
  }
  assert.match(home, /let clientName = firstNameOf\(auth\.currentUser\?\.displayName\) \|\| 'לקוח';/);
});

test('every list of the client\'s own bookings is read through shapeJob', () => {
  const list = cut(read('app/home.tsx'), 'clientDocsRef.current = rows;', "logError('home:clientBookings', err);", 'the client\'s bookings');
  assert.doesNotMatch(list.replace(/shapeJob\(d\.data\(\)\)/g, ''), /\.data\(\)/);
  assert.ok(read('app/home.tsx').includes("const rows: any[] = snap.docs.map(d => ({ ...(shapeJob(d.data()) as any), id: d.id }));\n      clientDocsRef.current = rows;"));
});

test('a chat is never opened with a word in place of a name: it would be saved in the thread as their name', () => {
  const home = read('app/home.tsx');
  const sent = [];
  new Function('auth', 'router', 'Alert', 't', `${cut(home, 'const openClientChat = (', '\n  };', 'the chat').replace('(clientUid: string, clientName?: string)', '(clientUid, clientName)').replace('(t as any)', 't')} openClientChat('c'); openClientChat('c', 'אבי');`)(
    { currentUser: { uid: 'a' } }, { push: (x) => sent.push(x.params.openOtherName) }, {}, {});
  assert.deepEqual(sent, ['', 'אבי']);
  const profile = read('app/profile.tsx');
  assert.doesNotMatch(profile, /setChatClientName\([^)]*clientWord/);
  // Of a client the first name alone, on the website too: an approved booking holds the whole one (24.12.2026).
  assert.deepEqual(profile.match(/setChatClientName\(.{12}/g), ['setChatClientName(firstNameOf(', 'setChatClientName(firstNameOf(']);
  assert.equal(profile.split('...threadNames({ [uid]: userName, [chatClientUid]: chatClientName })').length - 1, 2);
  // Nor any stand-in of the app's own: "..." was kept as the name of whoever has none, or whose name was not read.
  const messages = read('app/messages.tsx');
  assert.equal(messages.split('...threadNames({ [myUid]: myName, [otherUid]: otherName })').length - 1, 3);
  assert.doesNotMatch(messages, /name \|\| '\.\.\.'|=> '\.\.\.'/);
  const firestore = new Proxy({ __esModule: true }, { get: (o, k) => o[k] ?? (() => {}), has: () => true });
  const { threadNames } = loadLib('lib/sendChatLine.ts', { 'firebase/firestore': firestore, './firebase': { db: {} }, './notify': { notify() {} } });
  assert.deepEqual(threadNames({ a: 'אבי', b: 'דנה' }), { participantNames: { a: 'אבי', b: 'דנה' } });
  assert.deepEqual(threadNames({ a: '', b: 'דנה', c: undefined }), { participantNames: { b: 'דנה' } });
  assert.deepEqual(threadNames({ a: '' }), {}, 'an empty map would take away the names that are there');
  assert.deepEqual(threadNames({ a: 'לקוח', b: 'נותן שירות', c: '...', d: '?', e: 'דנה' }), { participantNames: { e: 'דנה' } }, 'nor a word kept in place of one');
});

test('the chat on a provider\'s profile: the client\'s name goes to the thread once it was read, and never a word instead', async () => {
  const firestore = new Proxy({ __esModule: true }, { get: (o, k) => o[k] ?? (() => {}), has: () => true });
  const { threadNames } = loadLib('lib/sendChatLine.ts', { 'firebase/firestore': firestore, './firebase': { db: {} }, './notify': { notify() {} } });
  const home = read('app/home.tsx');
  const kept = async (profile, storedName) => {
    const thread = { participantNames: { c: 'אבי' } };
    let rung = 0;
    const send = screenPart(cut(home, 'const send = async () => {', '\n  };', 'the send'), 'send', {
      text: 'שלום', setText() {}, chatId: 'c_p', clientUid: 'c', cleaner: { uid: 'p1234', storedName }, db: {}, logError() {}, threadNames, chatOnScreen: { current: '' },
      collection: () => 'messages', addDoc: async () => {}, arrayUnion: (x) => x, doc: (_db, c) => c, notify: () => { rung++; },
      getDoc: async () => { if (!profile) throw new Error('no connection'); return { data: () => profile }; },
      setDoc: async (_ref, x, how) => { assert.deepEqual(how, { merge: true }); Object.assign(thread.participantNames, x.participantNames); },
      Alert: { alert: (...a) => assert.fail(`not sent: ${a}`) }, trNow: (k) => k, notSavedText: () => '',
    });
    await send();
    assert.equal(rung, 1, 'the provider hears of it, name or no name');
    return thread.participantNames;
  };
  assert.deepEqual(await kept({ name: 'אבי לוי' }, 'דנה'), { c: 'אבי לוי', p1234: 'דנה' });
  assert.deepEqual(await kept(null, 'דנה'), { c: 'אבי', p1234: 'דנה' }, 'the profile was not read');
  assert.deepEqual(await kept({}, 'נותן שירות'), { c: 'אבי' }, 'no name on either side');
});

test('the support mail is in the reader\'s language, and nobody is greeted by a Hebrew word', () => {
  for (const L of LANGS) for (const k of ['supportEmailSubject', 'supportEmailGreeting']) {
    assert.ok(translations[L][k], `${L}.${k}`);
    if (L !== 'he' && L !== 'en') assert.notEqual(translations[L][k], translations.en[k], `${L}.${k}`);
    if (L !== 'he') assert.doesNotMatch(translations[L][k], /[\u0590-\u05FF]/, `${L}.${k}`);
  }
  const src = read('app/support.tsx');
  assert.equal(src.split("'אורח'").length - 1, 1, 'the word stands in one place');
  assert.ok(src.includes("const noName = botLang ? '' : 'אורח';"));
});

test('a failure is said in the reader\'s words, not in the system\'s English', () => {
  for (const f of SCREENS) assert.doesNotMatch(read(f), /Alert\.alert\([^;\n]*\be\??\.message \|\|/, f);
  // Nor a code in brackets, which fell back to that English (24.12.2026): it goes to the log.
  for (const L of LANGS) for (const [k, v] of Object.entries(translations[L])) if (typeof v === 'string') assert.ok(!v.includes('{code}'), `${L} ${k}`);
  for (const f of SCREENS) assert.doesNotMatch(read(f), /'\{code\}'|String\(e\.code/, f);
  for (const L of LANGS) for (const k of ['loginErrGeneric', 'regErrDefault', 'regErrProfileSave']) assert.ok(translations[L][k], `${L} ${k}`);
  assert.match(read('app/login.tsx'), /t\.loginErrGeneric;\n[^;]*\n\s+logError\('login', e\);/);
  assert.match(read('app/register.tsx'), /logError\('register:auth', e\);/);
});

test('the iPhone\'s permission windows: the same texts in every language, and Hebrew is one of the app\'s own', () => {
  const { locales } = JSON.parse(read('app.json')).expo;
  assert.deepEqual(Object.keys(locales).sort(), LANGS.filter((L) => L !== 'en').sort());
  const keys = Object.keys(JSON.parse(read('locales/ru.json')).ios).sort();
  // Face ID, motion and reminders too: never asked for today, but the libraries that
  // could are in the app, and without a text of ours each came in their English.
  assert.equal(keys.length, 12);
  for (const [L, p] of Object.entries(locales)) {
    const { ios } = JSON.parse(read(p.replace('./', '')));
    assert.deepEqual(Object.keys(ios).sort(), keys, L);
    for (const [k, v] of Object.entries(ios)) assert.ok(v.trim() && /[\u0590-\u05FF]/.test(v) === (L === 'he'), `${L} ${k}`);
  }
  // Hebrew said the same without a file, by the default. But an iPhone lays its own windows —
  // an alert, the map's words, the photo picker — by the languages the app says it has: a
  // Hebrew alert stood to the left (31.12.2026). So it has one, and it says what the default says.
  const declared = new Set(JSON.parse(read('app.json')).expo.plugins.flatMap((p) => Object.values(p[1] ?? {})));
  for (const [k, v] of Object.entries(JSON.parse(read('locales/he.json')).ios)) assert.ok(declared.has(v), k);
});
