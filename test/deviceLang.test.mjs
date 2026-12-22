import test from 'node:test';
import assert from 'node:assert/strict';
import { langOfLocale, guessLang, langAfterSignIn, GUESS_FROM } from '../.tsbuild/deviceLang.mjs';

// A first launch opens in the phone's language when it is one of the seven
// (Ofek, 21.12.2026); existing users get back the language they had.

test('a locale tag maps to one of the seven, in any of the forms phones give', () => {
  assert.equal(langOfLocale('he-IL'), 'he');
  assert.equal(langOfLocale('he'), 'he');
  // Android still reports Hebrew by its old code.
  assert.equal(langOfLocale('iw_IL'), 'he');
  assert.equal(langOfLocale('iw'), 'he');
  assert.equal(langOfLocale('en_US'), 'en');
  assert.equal(langOfLocale('en-IL'), 'en');
  assert.equal(langOfLocale('ru-RU'), 'ru');
  assert.equal(langOfLocale('ar-EG'), 'ar');
  assert.equal(langOfLocale('fr-CA'), 'fr');
  assert.equal(langOfLocale('hi-IN'), 'hi');
  assert.equal(langOfLocale('uk-UA'), 'uk');
  assert.equal(langOfLocale('sr_RS_#Latn'), null);
  assert.equal(langOfLocale(' EN-gb '), 'en');
  // Not ours: none of these is one of the seven.
  for (const other of ['de-DE', 'zh-Hant-TW', 'am-ET', 'yi', 'english', '', 'x', null, undefined, 7, {}]) {
    assert.equal(langOfLocale(other), null, String(other));
  }
});

test('the phone shows its first language: that one if it is ours, otherwise Hebrew', () => {
  assert.equal(guessLang(['ru-RU', 'he-IL']), 'ru');
  assert.equal(guessLang(['he-IL', 'en-US']), 'he');
  assert.equal(guessLang(['en-US']), 'en');
  // German first: Hebrew, not the English further down the list.
  assert.equal(guessLang(['de-DE', 'en-US']), 'he');
  // Nothing readable: Hebrew, as the app always opened.
  assert.equal(guessLang([]), 'he');
  assert.equal(guessLang(null), 'he');
  assert.equal(guessLang(undefined), 'he');
  assert.equal(guessLang([null, '', 'fr-FR']), 'fr');
});

test('after sign-in the account language wins over the guess', () => {
  assert.equal(langAfterSignIn({ preferredLang: 'ru' }), 'ru');
  assert.equal(langAfterSignIn({ preferredLang: 'he', createdAt: new Date().toISOString() }), 'he');
  assert.equal(langAfterSignIn({ preferredLang: 'ar', createdAt: '2025-01-01T00:00:00.000Z' }), 'ar');
});

test('an account from before this change with no language on it gets Hebrew', () => {
  assert.equal(langAfterSignIn({}), 'he');
  assert.equal(langAfterSignIn({ createdAt: '2026-11-01T10:00:00.000Z' }), 'he');
  assert.equal(langAfterSignIn({ createdAt: { seconds: Date.parse('2026-01-01') / 1000, nanoseconds: 0 } }), 'he');
  assert.equal(langAfterSignIn({ createdAt: 'not a date' }), 'he');
  // A language that is not one of the seven is no language.
  assert.equal(langAfterSignIn({ preferredLang: 'de' }), 'he');
  assert.equal(langAfterSignIn({ preferredLang: 7 }), 'he');
});

test('a brand-new account keeps the guess, and one still being made is waited for', () => {
  assert.equal(langAfterSignIn({ createdAt: new Date(GUESS_FROM + 60_000).toISOString() }), null);
  assert.equal(langAfterSignIn({ createdAt: GUESS_FROM }), null);
  assert.equal(langAfterSignIn({ createdAt: { seconds: (GUESS_FROM + 1000) / 1000 } }), null);
  assert.equal(langAfterSignIn(null), null);
  assert.equal(langAfterSignIn(undefined), null);
});
