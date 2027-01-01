import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { ALLOW, LANGS, allowed, compareRepos, dictionary, textDiffs } from '../scripts/shared-texts.mjs';

// A key both products show says the same in both, in the seven languages
// (24.12.2026). The website sits beside this repo on the owner's machine; it is
// private, so the CI skips this and the website's own CI does it for both.
const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE_REPO ?? path.resolve(APP, '..', 'A-M-Clean');
const skip = process.env.SITE_REPO || fs.existsSync(path.join(SITE, 'package.json')) ? false : `the website's repo is not at ${SITE}`;

test('the same place has one text in both products, in every language', { skip }, async () => {
  const { diffs, compared } = await compareRepos(SITE, APP);
  assert.ok(compared > 3000, `only ${compared} texts were compared: the scan reads the wrong files`);
  assert.deepEqual(diffs.filter((d) => !allowed(d)), [], 'change it in both dictionaries, or put it on ALLOW in scripts/shared-texts.mjs (both copies) with a reason');
  const still = new Set(diffs.map((d) => `${d.key} ${d.lang}`));
  assert.deepEqual(Object.entries(ALLOW).flatMap(([k, ls]) => ls.map((l) => `${k} ${l}`)).filter((x) => !still.has(x)), [], 'on ALLOW and no longer different: take it off');
});

test('the comparison: a key only one product shows is not compared, one inside a group is', () => {
  const words = new Set(['both', 'cities', 'siteOnly']);
  const { diffs } = textDiffs({
    site: { he: { both: 'א', siteOnly: 'ב', cities: { חיפה: 'חיפה' } }, fr: { both: "l'eau" } },
    app: { he: { both: 'א', siteOnly: 'ג', cities: { חיפה: 'Haifa' } }, fr: { both: 'l’eau' } },
    siteWords: words, appWords: new Set(['both', 'cities']),
  });
  assert.deepEqual(diffs.map((d) => `${d.key} ${d.lang}`), ['cities.חיפה he', 'both fr']);
});

/** What the lock and the "available" line say, in each language: the word for an address, and "hidden", which nobody is. */
const ADDRESS = { he: 'כתובת', en: 'address', ru: 'адрес', ar: 'عنوان', fr: 'adresse', hi: 'पता', uk: 'адрес' };
const HIDDEN = { he: 'מוסתר', en: 'hidden', ru: 'скрыт', ar: 'مخفي', fr: 'n’apparaissez pas', hi: 'छिपे', uk: 'приховано' };
test('the lock names both ways out, and "not available" does not say she is hidden, in every language', async () => {
  const d = await dictionary(path.join(APP, 'lib'));
  for (const lang of LANGS) {
    for (const k of ['locationLockNoAddress', 'locationLockBody']) assert.ok(d[lang][k].includes(ADDRESS[lang]), `${lang} ${k}: ${d[lang][k]}`);
    // She stays in the list, dimmed, and nobody books her from it (24.12.2026).
    assert.ok(!d[lang].hiddenFromClients.includes(HIDDEN[lang]), `${lang}: ${d[lang].hiddenFromClients}`);
  }
  assert.equal(new Set(LANGS.map((l) => d[l].hiddenFromClients)).size, LANGS.length, 'one language wears another\u2019s text');
});

test('taking back "I started" is not worded as a cancellation, in any language', async () => {
  // On her own job the button said "ביטול" alone, the word that calls a booking off (24.12.2026).
  const all = await dictionary(path.join(APP, 'lib'));
  for (const L of LANGS) {
    const t = all[L], plain = (s) => String(s).toLowerCase(), cancel = plain(t.cancel);
    for (const k of ['undoShortBtn', 'undoProgressBtn']) {
      assert.ok(t[k], `${L} ${k}`);
      assert.ok(!plain(t[k]).includes(cancel) && !cancel.includes(plain(t[k])), `${L} ${k}: "${t[k]}" beside "${t.cancel}"`);
      assert.doesNotMatch(plain(t[k]), /ביטול|לבטל|cancel|undo|отмен|annul|скасув|रद्द|إلغاء/, `${L} ${k}`);
    }
  }
});

// Imperatives to one man, in Hebrew and in Arabic (1.1.2027).
const TO_A_MAN = /(^|[\s\u05be])(נסה|בדוק|המתן|הכנס|הזן|מלא|בחר|לחץ)(?=\s|$)|(^|\s)(حاول|تحقق|انتظر|أدخل|جرّب|تواصل|وحاول|وتواصل)(?=\s|$)/;
test('the errors of signing in speak to nobody as a man, in Hebrew and in Arabic', async () => {
  const d = await dictionary(path.join(APP, 'lib'));
  for (const k of ['enterEmailFirst', 'loginErrUserNotFound', 'loginErrInvalidCred', 'loginErrTooMany', 'loginErrNetwork', 'loginErrGeneric', 'regErrDefault', 'regErrEmailInUseHint', 'regErrProfileSave']) {
    for (const L of LANGS) assert.ok(d[L][k], `${L} ${k}`);
    for (const L of ['he', 'ar']) assert.doesNotMatch(d[L][k], TO_A_MAN, `${L} ${k}`);
  }
});
