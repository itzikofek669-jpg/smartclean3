// The support bot tells people which button to press. The name it quotes has to
// be a name that is really on a button, in that language: English said "Express
// Cleaning" for a button that reads "Urgent Cleaning", and Russian, Arabic and
// Ukrainian named five more that do not exist (20.12.2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';
import { bookingAmount, closedAsDone, countsAsDoneWork, didNotHappen } from '../.tsbuild/bookingAmount.mjs';
import { settleWords } from '../.tsbuild/settleWords.mjs';
import { botDate } from '../.tsbuild/supportBotI18n.mjs';
import { todayYmd } from '../.tsbuild/workDiary.mjs';
import { cut } from './miniReact.mjs';
import { elements, loadLib, parts, screenPart, wordsOf } from './drawn.mjs';
import * as statement from '../.tsbuild/accessibilityStatement.mjs';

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

// ── What the Hebrew assistant answers, and what it promises (24.12.2026). The
// website's is asked the same (A-M-Clean test/supportBot.test.mjs).
const support = fs.readFileSync(new URL('../app/support.tsx', import.meta.url), 'utf8');
const answer = screenPart(cut(support, 'const HEB_FINALS', '// ─── Typing indicator', 'the Hebrew assistant'), 'getBotResponse', { bookingAmount, closedAsDone, countsAsDoneWork, didNotHappen, settleWords, botDate, todayYmd, ...statement });
const bot = (text, role, more = {}) => answer(text, { userName: 'יוסי', role, activeBooking: null, allBookings: [], ...more }).text;
const ONE = { id: 'b1', status: 'confirmed', cleanerName: 'דנה', bookingDate: '2026-12-29', startTime: '10:00', hours: 3, total: 240, payment: 'bit', address: 'הרצל 5' };
const GREETING = /שמחים שפנית/;
const FALLBACK = /לא הצלחנו להבין|לא הצלחתי לזהות/;

const DAY = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** A job of yesterday nobody closed (₪300), one of tomorrow (₪500), one closed (₪100). */
const WORK = [
  { id: 'y', status: 'confirmed', bookingDate: DAY(-1), total: 300 },
  { id: 't', status: 'confirmed', bookingDate: DAY(1), total: 500 },
  { id: 'd', status: 'done', bookingDate: DAY(-2), total: 100 },
];

test('a provider\'s earnings: the work her profile counts, a job of yesterday nobody closed too', () => {
  assert.match(bot('כמה הרווחתי?', 'cleaner', { allBookings: WORK }), /₪400/);
  assert.match(bot('ההזמנות שלי', 'cleaner', { allBookings: WORK }), /מאושרות: 1\n(?:.*\n)*?.*(?:בוצעו|הושלמו|שבוצעו): 2/);
  // One the client says never took place changes nothing, whatever state it was left in.
  for (const status of ['done', 'confirmed']) for (const q of ['כמה הרווחתי?', 'ההזמנות שלי']) {
    const said = [...WORK, { id: 'n', status, bookingDate: DAY(-1), total: 300, clientNoShowAt: 'x' }];
    assert.equal(bot(q, 'cleaner', { allBookings: said }), bot(q, 'cleaner', { allBookings: WORK }), `${status} ${q}`);
  }
});

test('a question beside a hello or a thanks is answered; a hello or a thanks by itself is not a question', () => {
  for (const [ask, says] of [
    ['איך מבטלים הזמנה?', /ביטול|לביטול/], ['שלום, איך מבטלים הזמנה?', /ביטול|לביטול/], ['היי מה המחיר', /מחיר/], ['איך מזמינים?', /איך להזמין/],
    ['הזמנות שלי', /ההזמנות שלך/], ['הזמנות קודמות', /הזמנות/], ['שינוי מועד', /הצד השני מאשר/], ['היי, אפשר לשנות את המועד?', /הצד השני מאשר/],
  ]) {
    const text = bot(ask, 'client');
    assert.match(text, says, ask);
    assert.doesNotMatch(text, GREETING, ask);
  }
  assert.doesNotMatch(bot('הזמנות שלי', 'client'), /איך להזמין/);
  assert.doesNotMatch(bot('שינוי שפה', 'client'), /שינוי תאריך/);
  assert.match(bot('שלום, איך מבטלים הזמנה?', 'cleaner'), /ביטול הזמנה/);
  assert.match(bot('שינוי מועד', 'cleaner'), /הלקוח מאשר/);
  for (const role of ['client', 'cleaner']) {
    for (const said of ['תודה', 'תודה על העזרה', 'תודה, לא צריך']) assert.match(bot(said, role), /בשמחה/, `${role}: ${said}`);
    for (const said of ['היי', 'היי מה קורה', 'שלום, מה נשמע']) assert.match(bot(said, role), GREETING, `${role}: ${said}`);
  }
});

test('deleting an account: both roles are told where, and by the button\'s own name', () => {
  for (const role of ['client', 'cleaner']) for (const ask of ['איך מוחקים חשבון?', 'אני רוצה למחוק את החשבון שלי', 'מחיקת חשבון']) {
    const text = bot(ask, role);
    assert.match(text, /בתחתית הדף, יש "מחיקת חשבון"/, `${role}: ${ask}`);
    assert.doesNotMatch(text, /בטל\/י/);
  }
});

test('what is promised: she is seen while "not available", and the platform holds no money', () => {
  assert.doesNotMatch(bot('עדכון זמינות', 'cleaner'), /רק כשאתה מסומן/);
  const away = bot('חופשה', 'cleaner');
  assert.doesNotMatch(away, FALLBACK);
  assert.doesNotMatch(away, /לא להופיע/);
  assert.match(away, /רואים אתכם ברשימה/);
  assert.doesNotMatch(bot('לקוח ביטל', 'cleaner'), /פנה לתמיכה|@/);
  const active = { activeBooking: ONE, allBookings: [ONE] };
  for (const more of [{}, active]) for (const ask of ['החזר כספי', 'רוצה את הכסף בחזרה', 'רוצה לבטל', 'מדיניות ביטול']) {
    const text = bot(ask, 'client', more);
    if (more === active || ask === 'החזר כספי') assert.match(text, /החזר מלא/, ask);
    if (/החזר מלא/.test(text)) assert.match(text, /ישירות בינך לבין נותן השירות/, ask);
  }
});

test('the price of a booking of one hour: "שעה", not "1 שעות"', () => {
  const price = (hours) => bot('כמה זה עולה?', 'client', { activeBooking: { ...ONE, hours }, allBookings: [] });
  assert.match(price(1), /\nשעה × ₪240/);
  assert.match(price(2), /\nשעתיים × ₪120/);
  assert.match(price(3), /\n3 שעות × ₪80/);
  assert.doesNotMatch(price(undefined), /undefined|NaN|×/);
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

// Decision 31 (24.12.2026): one name and one address, for every reader.
test('accessibility: seven languages with the name and the address, and the buttons they name', () => {
  const { ACCESSIBILITY, A11Y_EMAIL } = statement;
  assert.deepEqual(Object.keys(ACCESSIBILITY), ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']);
  assert.equal(ACCESSIBILITY.he.name, 'אופק');
  for (const [lang, x] of Object.entries(ACCESSIBILITY)) {
    assert.ok(x.name && x.contact && x.title && x.sections.length === 3 && x.sections.every((s) => s.h && s.p.every(Boolean)), lang);
    const said = x.sections[0].p[0].toLowerCase();
    for (const k of ['accessibilityTitle', 'textSizeLabel', 'highContrastLabel']) assert.ok(said.includes(translations[lang][k].toLowerCase()), `${lang}: ${translations[lang][k]}`);
    // The website has the same window (24.12.2026), and the statement says so.
    const site = x.sections[0].p[1].toLowerCase();
    for (const k of ['accessibilityTitle', 'textSizeLabel', 'highContrastLabel']) assert.ok(site.includes(translations[lang][k].toLowerCase()), `${lang}, the website: ${translations[lang][k]}`);
    assert.doesNotMatch(JSON.stringify(x), /WCAG|5568|\bAA\b|05\d/, `${lang}: a standard or a phone`);
    assert.equal(statement.a11yHelp(lang), `${x.ask}: ${x.name}${lang === 'ar' ? '،' : ','} ${A11Y_EMAIL}.`);
  }
});

test('accessibility: the help bot answers it in every language, and the availability of a provider stays hers', async () => {
  const { botReplyI18n, BOT_LANGS } = await import('../.tsbuild/supportBotI18n.mjs');
  const asked = { en: 'I have an accessibility problem', ru: 'Проблема с доступностью', ar: 'مشكلة في إمكانية الوصول', fr: 'Problème d’accessibilité', hi: 'सुलभता की समस्या', uk: 'Проблема з доступністю' };
  const say = (text, role, lang) => botReplyI18n(text, { userName: 'C', role, activeBooking: null, allBookings: [] }, lang).text;
  for (const lang of BOT_LANGS) assert.ok(say(asked[lang], 'client', lang).includes(statement.a11yHelp(lang)), lang);
  for (const lang of ['en', 'ar', 'fr', 'hi']) assert.ok(say(asked[lang], 'cleaner', lang).includes(statement.a11yHelp(lang)), lang);
  for (const [lang, x] of [['ru', 'Обновить доступность'], ['ru', 'Как изменить доступность?'], ['uk', 'Оновити доступність']]) assert.doesNotMatch(say(x, 'cleaner', lang), /cleantouchapp/, x);
  // The Hebrew one is the screen's own.
  for (const role of ['client', 'cleaner']) {
    for (const x of ['נגישות', 'יש לי בעיה בנגישות', 'האפליקציה לא נגישה', 'קורא מסך לא מקריא את התפריט']) assert.equal(bot(x, role), 'לכל שאלה או בעיה בנגישות: אופק, cleantouchapp@gmail.com.', `${role}: ${x}`);
    assert.notEqual(bot('יש לי בעיה', role), statement.a11yHelp('he'));
  }
});

test('accessibility: the window in the app ends with whom to write to and the statement, in its language', () => {
  for (const lang of ['he', 'ru']) {
    const opened = [];
    const Window = loadLib('lib/AccessibilityModal.tsx', {
      react: {}, 'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 0 }) }, './textColors': parts({ TEXT: {} }), './buttonStyles': { BTN: {}, BTN_SM: {} },
      'react-native': parts({ StyleSheet: { create: (x) => x }, Linking: { openURL: async (u) => { opened.push(u); } } }),
      './LanguageContext': { T: 'T', HC: {}, useLanguage: () => ({ t: translations[lang], textScale: 1.3, highContrast: false, isRTL: true, setTextScale() {}, setHighContrast() {}, setFlipSide() {} }) },
      './accessibilityStatement': statement, './trNow': { trLang: () => lang },
    }).default;
    const all = [...elements(Window({ visible: true, onClose() {} }))];
    const said = all.flatMap((e) => wordsOf(e)).join(' ');
    const x = statement.ACCESSIBILITY[lang];
    assert.ok(said.includes(x.name) && said.includes(x.contact), lang);
    const mail = all.find((e) => e.props?.selectable);
    assert.deepEqual(wordsOf(mail), statement.A11Y_EMAIL);
    for (const e of all.filter((e) => e.props?.accessibilityRole === 'link')) e.props.onPress();
    assert.deepEqual(opened, [`mailto:${statement.A11Y_EMAIL}`, `https://smartclean1-db1fb.web.app/accessibility?lang=${lang}`]);
  }
});
