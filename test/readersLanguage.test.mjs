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
import { cut } from './miniReact.mjs';
import { loadLib } from './drawn.mjs';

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
    // The row's label; the price, which is a multiplication; the diary, which says one and two by name.
    .filter((l) => !/hoursLabel \?\? t\.hoursUnit\}<\/T>$/.test(l) && !/₪\$\{effectivePrice\}`\} × \{hours\}/.test(l) && !/^app\/diary\.tsx: : `\$\{Number\.isInteger\(h\)/.test(l));
  assert.deepEqual(left, []);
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
    './bookingAmount': bookingAmount, './cityFromAddress': cityFromAddress, './JobPhotos': { jobPhotosOf: () => [] }, './jobUtils': jobUtils, './payWays': payWays, './rooms': rooms,
  });
  assert.equal(boardJobOf({ clientName: '' }, {}, 'c').clientName, 'לקוח');
  assert.equal(boardJobOf({ clientName: 'אבי' }, {}, 'c').clientName, 'אבי');
  const [home, profile] = [read('app/home.tsx'), read('app/profile.tsx')];
  assert.ok(home.includes("clientUid: uid, clientName: b?.clientName || 'לקוח',"), 'a job posted again');
  assert.ok(profile.includes("clientUid: req.clientUid, clientName: req.clientName || 'לקוח',\n            hours,"), 'an urgent request taken');
  // Her card says the reader's word; her booking and her thread keep the Hebrew one.
  assert.match(home, /name: {7}data\.name {8}\|\| trNow\('cleanerLabel'\),/);
  assert.match(home, /storedName: data\.name {8}\|\| 'נותן שירות',/);
  assert.equal(home.split('cleaner.storedName ?? cleaner.name').length - 1, 3, 'the booking, and the thread twice');
  assert.doesNotMatch(home, /participantNames: \{[^}]*: cleaner\.name/);
});

test('a chat is never opened with a word in place of a name: it would be saved in the thread as their name', () => {
  const home = read('app/home.tsx');
  const sent = [];
  new Function('auth', 'router', 'Alert', 't', `${cut(home, 'const openClientChat = (', '\n  };', 'the chat').replace('(clientUid: string, clientName?: string)', '(clientUid, clientName)').replace('(t as any)', 't')} openClientChat('c'); openClientChat('c', 'אבי');`)(
    { currentUser: { uid: 'a' } }, { push: (x) => sent.push(x.params.openOtherName) }, {}, {});
  assert.deepEqual(sent, ['', 'אבי']);
  const profile = read('app/profile.tsx');
  assert.doesNotMatch(profile, /setChatClientName\([^)]*clientWord/);
  assert.equal(profile.split('...(chatClientName ? { [chatClientUid]: chatClientName } : {})').length - 1, 2);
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
});

test('the iPhone\'s permission windows: the same texts in every language but the two of the default', () => {
  const { locales } = JSON.parse(read('app.json')).expo;
  assert.deepEqual(Object.keys(locales).sort(), LANGS.filter((L) => L !== 'he' && L !== 'en').sort());
  const keys = Object.keys(JSON.parse(read('locales/ru.json')).ios).sort();
  assert.equal(keys.length, 8);
  for (const [L, p] of Object.entries(locales)) {
    const { ios } = JSON.parse(read(p.replace('./', '')));
    assert.deepEqual(Object.keys(ios).sort(), keys, L);
    for (const [k, v] of Object.entries(ios)) assert.ok(v.trim() && !/[\u0590-\u05FF]/.test(v), `${L} ${k}`);
  }
});
