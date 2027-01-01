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
import { botDate, botReplyI18n, DANGER_HE, DUES_HE, MONEY_HE } from '../.tsbuild/supportBotI18n.mjs';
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
const answer = screenPart(cut(support, 'const HEB_FINALS', '// ─── Typing indicator', 'the Hebrew assistant'), 'getBotResponse', { bookingAmount, closedAsDone, countsAsDoneWork, didNotHappen, settleWords, botDate, todayYmd, DANGER_HE, DUES_HE, MONEY_HE, ...statement });
const whole = (text, role, more = {}) => answer(text, { userName: 'יוסי', role, activeBooking: null, allBookings: [], ...more });
const bot = (text, role, more) => whole(text, role, more).text;
const six = (text, role, lang) => botReplyI18n(text, { userName: 'C', role, activeBooking: null, allBookings: [] }, lang).text;
const words = translations;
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

test('what is promised: she is seen while "not available", and nobody here holds money, checks, or finds somebody else', async () => {
  assert.doesNotMatch(bot('עדכון זמינות', 'cleaner'), /רק כשאתה מסומן/);
  const away = bot('חופשה', 'cleaner');
  assert.doesNotMatch(away, FALLBACK);
  assert.doesNotMatch(away, /לא להופיע/);
  assert.match(away, /רואים אתכם ברשימה/);
  // What a cleaning company would say, and we are not one (24.12.2026).
  const COMPANY = /החזר מלא|ללא החזר|אין החזר|נטפל|מיידית!|נבדוק|נחזור|נעזור|24 שעות!|מדיניות (?:ביטול|החזרים)/;
  const active = { activeBooking: ONE, allBookings: [ONE] };
  const own = (text) => assert.doesNotMatch(text, COMPANY);
  for (const more of [{}, active]) for (const ask of ['החזר כספי', 'רוצה את הכסף בחזרה', 'רוצה לבטל', 'מדיניות ביטול', 'נותן השירות לא הגיע', 'תלונה', 'יש לי בעיה', 'גנבו לי', 'שינוי מועד', 'כמה זה עולה?', 'צור קשר', 'שלח מייל', 'להחליף נותן שירות', 'נותן שירות לא מקצועי', 'קשקוש']) own(bot(ask, 'client', more));
  for (const ask of ['לקוח ביטל', 'לבטל הזמנה', 'צור קשר', 'שלח מייל', 'תלונה', 'הזמנה עבודה', 'קשקוש']) own(bot(ask, 'cleaner'));
  // The money is between the two, as the terms have it (6.1, 6.2, 6.3, 6.5).
  for (const text of [bot('החזר כספי', 'client'), bot('החזר כספי', 'client', active), bot('רוצה לבטל', 'client', active)]) {
    for (const says of [/הכסף לא עובר דרך A&M Clean/, /עד 24 שעות לפני המועד — לא משלם, ומה ששילם מראש מוחזר לו במלואו/, /מאוחר יותר, או לא היה במקום בלי להודיע — מה ששולם מראש לא מוחזר/, /נותן השירות ביטל או לא הגיע — הלקוח לא משלם/, /חוק הגנת הצרכן/]) assert.match(text, says);
  }
  assert.match(bot('רוצה לבטל', 'client', active), /בהזמנה עם [^\n]+ ב-[^\n]+, לוחצים "בטל הזמנה"/);
  const his = bot('לקוח ביטל', 'cleaner');
  assert.match(his, /הכסף לא עובר דרך A&M Clean[^]*ישירות מול הלקוח/);
  assert.doesNotMatch(his, /פנה לתמיכה|@/);
  assert.match(bot('לבטל הזמנה', 'cleaner'), /מחזירים לו את מלוא הסכום/);
  const late = bot('נותן השירות לא הגיע', 'client');
  for (const label of ['chatBtn', 'cancelBookingBtn', 'whenTitle', 'whenUrgentRow', 'reportBtn']) assert.ok(late.includes(`"${words.he[label]}"`), `${label}: ${late}`);
  // On the booking's own card since 1.1.2027, where he already is, and not on the home screen.
  assert.ok(late.includes(`לוחצים שם "${settleWords('he').noShow}"`), late);
  // First the other side; theft, violence and danger need not wait for that.
  assert.match(bot('תלונה', 'client'), /קודם כותבים לצד השני[^]*אינה צד להזמנה[^]*"דיווח" בתפריט[^]*משטרה: 100/);
  // The price is the provider's in a direct booking, and the client's on the board.
  assert.match(bot('כמה זה עולה?', 'client'), /בהזמנה ישירה כל נותן שירות קובע[^]*בלוח העבודות ובבקשה דחופה הלקוח מציע/);
});

test('another provider, or a bad cleaning: the button that does it, by its own name, and no search of ours', () => {
  const other = bot('להחליף נותן שירות', 'client'), bad = bot('נותן שירות לא מקצועי', 'client');
  for (const label of ['replaceBtn', 'cancelBookingBtn']) assert.ok(other.includes(`"${words.he[label]}"`), `${label}: ${other}`);
  for (const label of ['historyTabLabel', 'rateTitle', 'reportBtn']) assert.ok(bad.includes(`"${words.he[label]}"`), `${label}: ${bad}`);
  assert.match(bad, /אינה צד להזמנה/);
});

test('the answer on cancelling stays on the screen to be read: it took the client to the profile after a second', () => {
  assert.equal(whole('רוצה לבטל', 'client', { activeBooking: ONE, allBookings: [ONE] }).navigateTo, undefined);
});

test('six languages: the same of the money, of a complaint, of the price and of tax', () => {
  const SIX = {
    en: { ask: ['I want to cancel', 'complaint', 'How much does it cost?', 'Do I need to pay tax?'], own: /refund|free up to|look into|get back to you|within 24/i, none: /never goes through A&M Clean/, not: /not a party to the booking/, urgent: /urgent request you offer/, boss: /A regular cleaning may make the client an employer/ },
    ru: { ask: ['Хочу отменить', 'Жалоба', 'Сколько это стоит?', 'Нужно платить налог?'], own: /возврат|бесплатн|разбер[её]мся/i, none: /не проходят через A&M Clean/, not: /не является стороной заказа/, urgent: /срочном запросе цену предлагаете вы/, boss: /Регулярная уборка может сделать клиента работодателем/ },
    ar: { ask: ['أريد إلغاء الحجز', 'شكوى', 'كم التكلفة؟', 'هل يجب دفع الضرائب؟'], own: /استرداد|مجان|سنتابع/, none: /لا يمر المال عبر A&M Clean/, not: /ليست طرفًا في الحجز/, urgent: /الطلب العاجل أنت من يعرض السعر/, boss: /التنظيف الدوري قد يجعل العميل صاحب عمل/ },
    fr: { ask: ['Je veux annuler', 'plainte', 'Combien ça coûte ?', 'Dois-je payer des impôts ?'], own: /rembours|gratuit|examinerons/i, none: /ne passe jamais par A&M Clean/, not: /n'est pas partie à la réservation/, urgent: /demande urgente, c'est vous qui proposez/, boss: /Un ménage régulier peut faire du client un employeur/ },
    hi: { ask: ['बुकिंग रद्द करनी है', 'शिकायत', 'इसकी कीमत कितनी है?', 'क्या आयकर देना है?'], own: /रिफंड|मुफ़्त/, none: /A&M Clean से होकर नहीं जाता/, not: /बुकिंग का पक्ष नहीं है/, urgent: /तत्काल अनुरोध में कीमत की पेशकश आप करते हैं/, boss: /नियमित सफ़ाई ग्राहक को नियोक्ता बना सकती है/ },
    uk: { ask: ['Хочу скасувати', 'Скарга', 'Скільки це коштує?', 'Чи треба платити податки?'], own: /безкоштовн|розберемося/i, none: /не проходять через A&M Clean/, not: /не є стороною замовлення/, urgent: /терміновому запиті ціну пропонуєте ви/, boss: /Регулярне прибирання може зробити клієнта роботодавцем/ },
  };
  for (const [lang, { ask, own, none, not, urgent, boss }] of Object.entries(SIX)) {
    const said = ask.map((x) => six(x, 'client', lang));
    [none, not, urgent, boss].forEach((says, i) => assert.match(said[i], says, `${lang}: ${ask[i]}`));
    said.forEach((x) => assert.doesNotMatch(x, own, lang));
    assert.match(said[1], /100/, `${lang}: the police`);
  }
  for (const text of [bot('ביטוח לאומי', 'client'), ...Object.entries(SIX).map(([lang, x]) => six(x.ask[3], 'client', lang))]) assert.match(text, /www\.btl\.gov\.il/);
  assert.match(bot('ביטוח לאומי', 'cleaner'), /ניקיון קבוע עשוי להפוך את הלקוח למעסיק[^]*להירשם בביטוח הלאומי/);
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
  assert.match(answer, /רואים אתכם ברשימה, ואי אפשר להזמין אתכם להיום\. לימים אחרים אפשר/);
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

// Asked of tax and National Insurance, the assistant spoke of damage, or told a
// provider what to file (24.12.2026). What it says stands without the new terms, which
// wait for a lawyer: no clause, and not "not an intermediary" (25.12.2026).
const DUES_ASK = ['ביטוח לאומי', 'מי משלם לי ביטוח לאומי?', 'אתם מעסיקים אותי?', 'צריך להוציא קבלות?', 'מי אחראי להפרשות לפנסיה?', 'צריך לשלם מס הכנסה?', 'חשבונית'];
const DUES_SAYS = /A&M Clean אינה מעסיקה את נותני השירות, ואינה מחשבת, מנכה או משלמת[^]*כל צד אחראי לחובות שלו מול הביטוח הלאומי ורשויות המס/;
const ONLY_IN_NEW_TERMS = /מתווכת|תיק עצמאי|סעיף \d|intermediary|self-employed|посредник|самозанят|وسيط|عامل مستقل|intermédiaire|indépendant|मध्यस्थ|स्वरोज़गार|посередник|самозайнят/;
test('tax, National Insurance, employment: one answer, in Hebrew and in the six other languages, and nothing that only the new terms say', async () => {
  for (const role of ['client', 'cleaner']) {
    for (const ask of DUES_ASK) { assert.match(bot(ask, role), DUES_SAYS, `${role}: ${ask}`); assert.doesNotMatch(bot(ask, role), ONLY_IN_NEW_TERMS, ask); }
    for (const ask of ['ביטוח', 'יש ביטוח על נזק?', 'מס הזמנה', 'מספר הטלפון שלי']) assert.doesNotMatch(bot(ask, role), DUES_SAYS, `${role}: ${ask}`);
  }
  const ASK = { en: ['Who pays National Insurance?', 'Do I need to pay tax?'], ru: ['Кто платит Битуах Леуми?', 'Нужно платить налог?'], ar: ['من يدفع التأمين الوطني؟', 'هل يجب دفع الضرائب؟'], fr: ['Qui paie Bituah Leumi ?', 'Dois-je payer des impôts ?'], hi: ['राष्ट्रीय बीमा कौन देगा?', 'क्या आयकर देना है?'], uk: ['Хто платить Бітуах Леумі?', 'Чи треба платити податки?'] };
  const NOT = { hi: 'बुकिंग रद्द करें', uk: 'чекаю на прибирання' }; // "do" holds the word "tax", "I am waiting" the word "receipt"
  const says = { en: /does not employ the service providers/, ru: /не нанимает исполнителей/, ar: /لا تشغّل A&M Clean مقدمي الخدمة/, fr: /n'emploie pas les prestataires/, hi: /सेवा प्रदाताओं का नियोक्ता नहीं है/, uk: /не є роботодавцем виконавців/ };
  for (const role of ['client', 'cleaner']) for (const [lang, asks] of Object.entries(ASK)) {
    const say = (x) => botReplyI18n(x, { userName: 'C', role, activeBooking: null, allBookings: [] }, lang).text;
    for (const x of asks) { assert.match(say(x), says[lang], `${lang} ${role}: ${x}`); assert.doesNotMatch(say(x), ONLY_IN_NEW_TERMS, `${lang}: ${x}`); }
    if (NOT[lang]) assert.doesNotMatch(say(NOT[lang]), says[lang], `${lang} ${role}: ${NOT[lang]}`);
  }
});

// Taxes and danger, asked in a person's own words (25.12.2026): "do I need to pay VAT" was
// told how to pay, "theft" was not understood. "Are you a broker" waits with the new terms:
// the answer about taxes does not speak of it.
const TAX_SIX = {
  en: { yes: ['Do I need to pay VAT?', 'severance', 'health insurance', 'sick pay'], no: ['are you a broker?', 'is the payment safe?', 'the cleaner broke my vase'] },
  ru: { yes: ['нужно ли платить НДС', 'я самозанятый', 'нужна ли квитанция', 'медицинское страхование', 'выходное пособие', 'дмей авраа'], no: ['Где Авраам?', 'голландский сыр'] },
  ar: { yes: ['هل يجب أن أدفع للتأمين الوطني؟', 'من هو صاحب العمل؟', 'التأمين الصحي'], no: ['هل أنتم وسطاء؟', 'منظف قرب عملي', 'أنا مشغول'] },
  fr: { yes: ['dois je payer un impot', 'TVA', 'sécurité sociale', 'je suis salarié ?', 'indemnités de licenciement'], no: ['nettoyer une maison indépendante'] },
  hi: { yes: ['बितुआख़ लेउमी', 'क्या मैं आपका कर्मचारी हूँ', 'वैट', 'इनवॉइस'], no: ['क्या आप बिचौलिया हैं', 'सफाई कर्मचारी कब आएगा?', 'बिल्कुल'] },
  uk: { yes: ['чи треба платити ПДВ', 'я самозайнята', 'квитанція', 'медичне страхування', 'вихідна допомога'], no: ['Де Авраам?', 'чекаю на прибирання'] },
};
test('six languages: every duty people name gets the answer about taxes, and a word that only looks like one does not', () => {
  for (const [lang, { yes, no }] of Object.entries(TAX_SIX)) for (const role of ['client', 'cleaner']) {
    for (const ask of yes) assert.match(six(ask, role, lang), /www\.btl\.gov\.il/, `${lang} ${role}: ${ask}`);
    for (const ask of no) assert.doesNotMatch(six(ask, role, lang), /www\.btl\.gov\.il/, `${lang} ${role}: ${ask}`);
  }
  // Nor is a broker something broken.
  for (const role of ['client', 'cleaner']) { assert.doesNotMatch(six('are you a broker?', role, 'en'), /Something went wrong/); for (const ask of ['the cleaner broke my vase', 'a broken vase']) assert.match(six(ask, 'cleaner', 'en'), /Something went wrong/, ask); }
});

test('theft, violence, harassment, danger: the police first, to both roles and in every language', () => {
  const ASK = {
    he: ['גניבה', 'המנקה גנבה לי טבעת', 'אלימות', 'הטרדה', 'הלקוח הטריד אותי', 'אני בסכנה', 'יש לי בעיה בנגישות ואלימות', 'איך מבטלים? גנבו לי', 'מי משלם מס על גניבה'],
    en: ['theft', 'the cleaner stole my ring', 'violence', 'the client harassed me', 'danger'],
    ru: ['кража', 'исполнитель украл кольцо', 'насилие', 'домогательства', 'клиент домогался меня', 'в опасности'],
    ar: ['سرقة', 'مقدم الخدمة سرق خاتمي', 'عنف', 'تحرش', 'خطر'],
    fr: ['vol', 'le prestataire a volé ma bague', 'violence', 'harcèlement', 'danger'],
    hi: ['चोरी', 'सेवा प्रदाता ने अंगूठी चुराई', 'हिंसा', 'उत्पीड़न', 'खतरा'],
    uk: ['крадіжка', 'виконавець вкрав каблучку', 'насильство', 'домагання', 'небезпека'],
  };
  // "First" stands twice: the other side is written to first, and here the police is called first.
  const FIRST = { he: 'קודם', en: 'first', ru: 'сначала', ar: 'أولًا', fr: "d'abord", hi: 'पहले', uk: 'спершу' };
  const NOT = { en: ['is the payment safe?'], ru: ['безопасно ли платить картой'], fr: ['produits agressifs'], uk: ['безпечно платити карткою?', 'ледве, насилу прибрали'] };
  const say = (ask, role, lang) => (lang === 'he' ? bot(ask, role) : six(ask, role, lang));
  for (const [lang, asks] of Object.entries(ASK)) for (const role of ['client', 'cleaner']) {
    for (const ask of asks) {
      const text = say(ask, role, lang);
      assert.match(text, /100/, `${lang} ${role}: ${ask}`);
      assert.equal(text.toLowerCase().split(FIRST[lang]).length - 1, 2, `${lang} ${role}: ${text}`);
    }
    for (const ask of NOT[lang] ?? []) assert.doesNotMatch(say(ask, role, lang), /100[.।]/, `${lang} ${role}: ${ask}`);
  }
});

test('no commission is not "all of it is yours": what the client pays goes to her, and the tax on it is hers', () => {
  const ASK = { en: 'How much did I earn?', ru: 'Сколько я заработал?', ar: 'كم ربحت؟', fr: "Combien ai-je gagné ?", hi: 'मैंने कितना कमाया?', uk: 'Скільки я заробив?' };
  const FEE = { en: 'commission', ru: 'комиссия', ar: 'عمولة', fr: 'commission', hi: 'कमीशन', uk: 'комісія' };
  // "Keep 100% of your earnings", on the sign-up screen beside the box about taxes.
  const GAINS = /earning|заработ|أرباح|gains|कमाई|заробіт/i;
  for (const lang of Object.keys(ASK)) {
    const share = six(FEE[lang], 'cleaner', lang).split('— ')[1];
    assert.match(share, /100 ?%/, lang);
    assert.ok(six(ASK[lang], 'cleaner', lang).endsWith(`— ${share}`), `${lang}: ${six(ASK[lang], 'cleaner', lang)}`);
    assert.match(words[lang].freeCleanerPromo, /100%/, lang);
    assert.doesNotMatch(words[lang].freeCleanerPromo, GAINS, lang);
  }
});

// A request she has not answered has a button of its own, "להציע מועד אחר" (24.12.2026). The
// assistant sent her to the chat instead, and a yes after it booked the old hour.
test('another hour for a request not yet approved: the provider is told of the button, by its own name, in all seven languages', () => {
  const ASK = { he: 'שינוי מועד', en: 'How do I reschedule my booking?', ru: 'Как перенести заказ?', ar: 'كيف يمكنني تغيير موعد الحجز؟', fr: 'Comment reporter ma réservation ?', hi: 'बुकिंग का समय बदलना है', uk: 'Як перенести замовлення?' };
  const CHAT = /צ.אט|in the chat|в чате|المحادثة|la discussion|चैट|у чаті/;
  for (const [lang, ask] of Object.entries(ASK)) {
    const say = (role) => (lang === 'he' ? bot(ask, role) : six(ask, role, lang));
    for (const key of ['rsBtn', 'rsCounter']) assert.ok(say('cleaner').includes(words[lang][key]), `${lang} ${key}: ${say('cleaner')}`);
    assert.doesNotMatch(say('cleaner'), CHAT, lang);
    // The client asked for the hour it is at: that button is not on her card.
    assert.ok(!say('client').includes(words[lang].rsCounter), `${lang}: ${say('client')}`);
  }
});
