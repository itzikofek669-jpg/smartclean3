/**
 * One place, one text: what the website and the app say in the same spot.
 *
 * Each product keeps its own dictionary (the other half of the keys belongs to
 * screens only one of them has), so nothing compared the keys both show, and
 * some fifty of them had drifted, most in one language only (24.12.2026).
 *
 * test/sharedTexts.test.mjs of each repo runs this against the repo beside it.
 * The website's CI has the app's, which is public; the app's cannot have ours.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';

export const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];

/** Different on purpose: browser or phone settings, page or app, click or tap. */
export const ALLOW = {
  locationLockNoAddress: LANGS,
  bookNoNet: LANGS,
  placeNeededSub: ['he', 'en'],
  priceNeededSub: ['he', 'en'],
  boardLegendRegular: ['en'],
  freeFilterExplain: ['en'],
  tapToViewAndApprove: ['en'],
};

const ts = createRequire(import.meta.url)('typescript');
const TEXT_FILES = ['translations.ts', 'ukExtra.ts', 'ukData.ts'];

/** The dictionary as the product builds it: every layer over the one before. */
export async function dictionary(libDir) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'shared-texts-'));
  try {
    const seen = new Set();
    const take = (name) => {
      if (seen.has(name)) return;
      seen.add(name);
      const src = fs.readFileSync(path.join(libDir, `${name}.ts`), 'utf8');
      const js = ts.transpileModule(src, { compilerOptions: { target: 'ES2022', module: 'ESNext' } }).outputText;
      fs.writeFileSync(path.join(out, `${name}.mjs`), js.replace(/from '(?:\.|@\/lib)\/(\w+)'/g, (_, n) => { take(n); return `from './${n}.mjs'`; }));
    };
    take('translations');
    return (await import(url.pathToFileURL(path.join(out, 'translations.mjs')).href)).default;
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
}

/** Every word in the product's own code, the text files aside: a key shown is one of them. */
export function wordsIn(dirs) {
  const words = new Set();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name) && !TEXT_FILES.includes(e.name)) {
        for (const w of fs.readFileSync(p, 'utf8').match(/[A-Za-z_$][\w$]*/g) ?? []) words.add(w);
      }
    }
  };
  dirs.forEach(walk);
  return words;
}

/** A group (the towns, the kinds of cleaning) is compared text by text. */
const flat = (dict) => Object.fromEntries(Object.entries(dict ?? {}).flatMap(([k, v]) => (
  v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).map(([q, w]) => [`${k}.${q}`, w]) : [[k, v]])));

/** [{ key, lang, site, app }] for the keys both products show and say differently. */
export function textDiffs({ site, app, siteWords, appWords }) {
  const out = [];
  let compared = 0;
  for (const lang of LANGS) {
    const a = flat(site[lang]);
    const b = flat(app[lang]);
    for (const [key, text] of Object.entries(a)) {
      const word = key.split('.')[0];
      if (!(key in b) || !siteWords.has(word) || !appWords.has(word)) continue;
      compared += 1;
      if (JSON.stringify(text) !== JSON.stringify(b[key])) out.push({ key, lang, site: text, app: b[key] });
    }
  }
  return { diffs: out, compared };
}

export async function compareRepos(siteRoot, appRoot) {
  return textDiffs({
    site: await dictionary(path.join(siteRoot, 'src/lib')),
    app: await dictionary(path.join(appRoot, 'lib')),
    siteWords: wordsIn([path.join(siteRoot, 'src')]),
    appWords: wordsIn([path.join(appRoot, 'app'), path.join(appRoot, 'lib')]),
  });
}

export const allowed = (d) => (ALLOW[d.key] ?? []).includes(d.lang);
