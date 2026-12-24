import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { ALLOW, allowed, compareRepos, textDiffs } from '../scripts/shared-texts.mjs';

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
