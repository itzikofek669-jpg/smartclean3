import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TERMS_BY_LANG } from '../.tsbuild/terms.mjs';
import translations from '../.tsbuild/translations.mjs';

// The terms are one document in seven languages. Hebrew is binding, so a clause
// that exists only there, or under another number, is one a reader never saw.
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];
const clauses = (s) => [...s.matchAll(/^(\d+(?:\.\d+)?)\.? /gm)].map((m) => m[1]);
const count = (s, re) => (s.match(re) ?? []).length;

test('every language holds the same clauses, in the same order', () => {
  const he = clauses(TERMS_BY_LANG.he);
  assert.equal(new Set(he).size, he.length, 'a clause number appears twice');
  for (const n of ['2.4', '13.5', '14.4', '15.1', '15.4', '16.4', '17.1']) assert.ok(he.includes(n), n);
  for (const l of LANGS) {
    assert.deepEqual(clauses(TERMS_BY_LANG[l]), he, l);
    assert.equal(count(TERMS_BY_LANG[l], /^•/gm), count(TERMS_BY_LANG.he, /^•/gm), `${l} bullets`);
    assert.equal(count(TERMS_BY_LANG[l], /^✓/gm), 4, `${l} confirmations`);
    assert.equal(count(TERMS_BY_LANG[l], /cleantouchapp@gmail\.com/g), 3, `${l} contact`);
  }
});

// The mark reads "הוצגה תעודה" since 25.12.2026. The terms that are up still quote the
// word the older builds show; the new one goes into 2.3 with the text the lawyer returns.
const OLD_MARK = { he: 'מאומת', en: 'Verified', ru: 'Проверен', ar: 'موثّق', fr: 'Vérifié', hi: 'सत्यापित', uk: 'Перевірений' };
test('the terms name the report button, and the mark by an ID, as the screens do or did', () => {
  for (const l of LANGS) {
    const t = translations[l];
    const quoted = (w) => ['"', '«', '« '].some((q) => TERMS_BY_LANG[l].includes(q + w));
    assert.ok(quoted(t.reportBtn), `${l} report: ${t.reportBtn}`);
    assert.ok(quoted(t.wordVerified) || quoted(OLD_MARK[l]), `${l} mark: ${t.wordVerified}`);
  }
});

test('the line under a chapter name fits the narrowest phone', () => {
  // 31 signs wrapped on every phone and left one dash on a line of its own.
  for (const l of LANGS) assert.doesNotMatch(TERMS_BY_LANG[l], /═{21,}/, l);
});
