// The support bot tells people which button to press. The name it quotes has to
// be a name that is really on a button, in that language: English said "Express
// Cleaning" for a button that reads "Urgent Cleaning", and Russian, Arabic and
// Ukrainian named five more that do not exist (20.12.2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';

const plain = (x) => x.replace(/[^\p{L}\p{N}\s'’&-]/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const src = fs.readFileSync(new URL('../lib/supportBotI18n.ts', import.meta.url), 'utf8');

for (const lang of ['en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
  test(`support: the buttons named in ${lang} exist`, () => {
    const labels = new Set(Object.values(translations[lang]).filter((x) => typeof x === 'string').map(plain));
    let named = 0;
    const wrong = [];
    for (const line of src.matchAll(new RegExp(`^\\s+${lang}: (?:'((?:[^'\\\\]|\\\\.)*)'|"((?:[^"\\\\]|\\\\.)*)"),?$`, 'gm'))) {
      for (const q of (line[1] ?? line[2]).matchAll(/"([^"]{2,40})"|«\s?([^»]{2,40}?)\s?»/g)) {
        named++;
        if (!labels.has(plain(q[1] ?? q[2]))) wrong.push(q[1] ?? q[2]);
      }
    }
    assert.ok(named >= 5, `only ${named} names found — did the file change shape?`);
    assert.deepEqual(wrong, []);
  });
}

// Providers' mail went to cleaners@amclean.co.il and everybody else's to
// support@ — a domain nobody ever registered (Ofek, 20.12.2026).
test('support and terms: the one address that exists, and nothing at amclean.co.il', () => {
  for (const f of ['../app/support.tsx', '../lib/supportBotI18n.ts', '../lib/terms.ts']) {
    const text = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /@amclean\.co\.il/, f);
  }
  assert.match(fs.readFileSync(new URL('../app/support.tsx', import.meta.url), 'utf8'), /const emailAddr = 'cleantouchapp@gmail\.com';/);
});

// "My bookings" for a provider answered in the client's words: "The provider is
// on the way to you now!" about her own job (20.12.2026).
test('support: a provider hears her own jobs from her side', async () => {
  const { botReplyI18n, BOT_LANGS } = await import('../.tsbuild/supportBotI18n.mjs');
  const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const job = (status) => ({ status, bookingDate: day, startTime: '10:00', clientName: 'C', cleanerName: 'P' });
  const ask = { en: 'My bookings', ru: 'Мои заказы', ar: 'حجوزاتي', fr: 'Mes réservations', hi: 'मेरी बुकिंग्स', uk: 'Мої замовлення' };
  const clean = (x) => x.replace(/[\u200e\u200f\u2066-\u2069]/g, '');
  for (const lang of BOT_LANGS) {
    // The client's words for a status: what is left of their line once what it
    // shares with the "confirmed" line, before and after, is taken away.
    const said = (status) => clean(botReplyI18n(ask[lang], { userName: 'C', role: 'client', activeBooking: job(status), allBookings: [job(status)] }, lang).text).split('\n');
    const words = (x, y) => { let i = 0; while (i < x.length && x[i] === y[i]) i++; let j = 0; while (j < x.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++; return x.slice(i, x.length - j).trim(); };
    for (const status of ['pending', 'onway']) {
      const mine = said(status), base = said('confirmed');
      const theirs = mine.map((l, k) => words(l, base[k] ?? '')).filter((w) => w.length > 6);
      assert.ok(theirs.length, `${lang} ${status}: no client sentence found`);
      const hers = clean(botReplyI18n(ask[lang], { userName: 'P', role: 'cleaner', activeBooking: null, allBookings: [job(status)] }, lang).text);
      for (const l of theirs) assert.ok(!hers.includes(l), `${lang} ${status}: "${l}" in the provider's answer`);
    }
  }
});

// Switched off, she is still on the list, dimmed: nobody books her from it, and
// "so as not to appear to clients" was not so (24.12.2026).
test('support: a vacation goes in the diary, by its button\'s own name, and the switch is told as it is', () => {
  const text = fs.readFileSync(new URL('../app/support.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(text, /כדי לא להופיע ללקוחות/);
  const answer = text.match(/text: '(לצאת לחופשה[^\n]*)',/)[1];
  for (const button of [translations.he.diaryTitle, translations.he.diaryAddBlockBtn]) assert.ok(answer.includes(`"${button}"`), button);
  assert.match(answer, /רואים אתכם ברשימה, אבל אי אפשר להזמין אתכם ממנה/);
});
