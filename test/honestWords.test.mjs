// What we say about ourselves and about a provider is what we can show (Ofek,
// 25.12.2026): an ID was shown and not "verified", no "leading", "professional" or
// "within minutes", and no work that the terms do not stand behind. The same file on
// both sides: the website's own pages and the app's listing are read where they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dictionary, LANGS } from '../scripts/shared-texts.mjs';
import { serviceLinesFor } from '../.tsbuild/serviceLines.mjs';
import { SERVICE_DESCRIPTIONS } from '../.tsbuild/serviceDescriptions.mjs';

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const read = (p) => readFileSync(at(p), 'utf8');
const SITE = existsSync(at('index.html'));
const dict = await dictionary(at(SITE ? 'src/lib' : 'lib'));
const texts = (lang) => Object.entries(dict[lang]).filter(([, v]) => typeof v === 'string');

const MARK = {
  he: ['הוצגה תעודה', 'ראינו צילום של תעודה מזהה. זו לא המלצה.', /מאומת(?!ת)|זהות מאומתת/],
  en: ['ID shown', 'We have seen a photo of an ID. This is not a recommendation.', /\bverified\b/i],
  ru: ['Документ показан', 'Мы видели фото удостоверения личности. Это не рекомендация.', /проверен(?!и)|подтвержден[аы]? личн/i],
  ar: ['تم تقديم هوية', 'رأينا صورة لبطاقة هوية. هذه ليست توصية.', /موث[ّ]?ق/],
  fr: ['Pièce d’identité présentée', 'Nous avons vu la photo d’une pièce d’identité. Ce n’est pas une recommandation.', /\bvérifiée?s?\b/i],
  hi: ['पहचान पत्र दिखाया गया', 'हमने पहचान पत्र की फ़ोटो देखी है। यह कोई सिफ़ारिश नहीं है।', /सत्यापित/],
  uk: ['Документ показано', 'Ми бачили фото посвідчення особи. Це не рекомендація.', /перевірен(?!н)/i],
};
// Verified is said of an email address alone, or of an address on the map.
const NOT_OF_A_PERSON = /^(verifyEmail|fixEmail|place|errMustVerify)/;

test('a provider whose ID we saw: "an ID was shown", in every language, and never "verified"', () => {
  for (const l of LANGS) {
    const [mark, means, old] = MARK[l];
    assert.deepEqual([dict[l].wordVerified, dict[l].idShownExplain], [mark, means], l);
    // Her own form promises the word that will stand on her card.
    for (const k of ['idVerifyInfo', 'idVerifySubmitted']) assert.ok(dict[l][k].includes(mark), `${l} ${k}: ${dict[l][k]}`);
    for (const [k, v] of texts(l)) if (!NOT_OF_A_PERSON.test(k)) assert.doesNotMatch(v, old, `${l} ${k}`);
  }
});

const CLAIMS = {
  he: /המוביל|מקצועיים|תוך דקות|בדקות|אמין|במהירות|לחיבור בין|חיבור חכם/,
  en: /\bleading\b|professional|reliable|get a service provider in|\bquickly\b|connecting clients|smart connection/i,
  ru: /ведущ|профессионал|надёжн|исполнитель за минуты|легко и быстро|связ[иь] (клиент|между клиент)/i,
  ar: /الرائدة|محترف|موثوق|في دقائق|بسهولة وسرعة|لربط العملاء|ربط ذكي/,
  fr: /\bleader|\bfiable|prestataires? professionnel|prestataire en quelques minutes|connecter clients|connexion intelligente/i,
  hi: /पेशेवर|भरोसेमंद|मिनटों में सेवा|प्रमुख प्लेट|स्मार्ट संपर्क/,
  uk: /провідн|професійн|надійн|виконавця за хвилини|легко та швидко|з'єднує клієнтів/i,
};
const BY = {
  he: 'מוצאים נותן שירות ניקיון לפי אזור, מחיר ודירוג', en: 'Find a cleaning service provider by area, price and rating', ru: 'Находите исполнителя для уборки по району, цене и рейтингу',
  ar: 'ابحث عن مقدم خدمة تنظيف حسب المنطقة والسعر والتقييم', fr: 'Trouvez un prestataire de ménage selon la zone, le prix et la note', hi: 'इलाके, कीमत और रेटिंग के हिसाब से सफ़ाई सेवा प्रदाता खोजें', uk: 'Знаходьте виконавця для прибирання за районом, ціною та рейтингом',
};

test('the opening screens and every other text say what can be shown, and no more', () => {
  for (const l of LANGS) {
    assert.equal(dict[l].onboarding1Sub, BY[l], l);
    for (const [k, v] of texts(l)) assert.doesNotMatch(v, CLAIMS[l], `${l} ${k}`);
  }
  const bot = read(SITE ? 'src/lib/supportBot.ts' : 'app/support.tsx');
  assert.ok(bot.includes(BY.he));
  // Asked for the provider's phone, the bot says where it is, in the words of the profile (24.12.2026).
  assert.ok(bot.includes(`\\n\\n${dict.he.phoneInBooking}\\n\\nלשיחה עם נותן השירות`));
  // The search covers the country; that there is a provider everywhere we cannot show.
  assert.ok(bot.includes('אפשר לחפש לפי עיר בכל הארץ') && !bot.includes('כל הארץ — '));
  for (const line of bot.split('\n').filter((x) => /^\s*(text:|\?|:)/.test(x))) assert.doesNotMatch(line, CLAIMS.he, line.trim().slice(0, 90));
});

const SAFE = {
  he: ['בבטחה', 'בלי עבודה בגובה או ליד חשמל', /שקע|מתג|תאורה/], en: ['safely', 'No work at a height or near electricity', /socket|switch|light/i],
  ru: ['безопасно', 'Без работ на высоте и рядом с электричеством', /розет|выключат|светильник/i], ar: ['بأمان', 'بدون عمل على ارتفاع أو قرب الكهرباء', /مقابس|مفاتيح|إنارة/],
  fr: ['sans danger', 'Aucun travail en hauteur ni près de l’électricité', /prises|interrupteur|luminaire/i], hi: ['सुरक्षित', 'ऊँचाई पर या बिजली के पास कोई काम नहीं', /सॉकेट|स्विच|लाइट/],
  uk: ['безпечно', 'Без робіт на висоті та поруч з електрикою', /розетк|вимикач|світильник/i],
};
test('what a service includes: a window from outside only where it is reached safely, nothing at a height or near electricity', () => {
  for (const l of LANGS) {
    const [safely, none, near] = SAFE[l];
    assert.ok(serviceLinesFor('חלונות', l)[0].includes(safely), `${l}: ${serviceLinesFor('חלונות', l)[0]}`);
    for (const s of ['חלונות', 'לאחר שיפוץ', 'ניקוי חדר מדרגות']) assert.ok(serviceLinesFor(s, l).includes(none), `${l} ${s}`);
    for (const s of Object.keys(SERVICE_DESCRIPTIONS)) {
      const lines = serviceLinesFor(s, l);
      for (const line of lines) assert.doesNotMatch(line, near, `${l} ${s}: ${line}`);
      // A language whose list is of another length falls back to Hebrew in silence.
      if (l !== 'he') for (const line of lines) assert.doesNotMatch(line, /[א-ת]/, `${l} ${s}`);
    }
  }
  // Said once: the screens and the help bot hold no list of their own.
  assert.match(read(SITE ? 'src/lib/supportBot.ts' : 'app/support.tsx'), /חלונות — זגוגיות, מסגרות וסורגים, מבפנים\. מבחוץ רק היכן שמגיעים בבטחה מבפנים/);
  for (const f of SITE ? ['src/components/CleanerProfileModal.tsx', 'src/components/ServiceInfoModal.tsx'] : ['app/home.tsx', 'app/profile.tsx']) assert.doesNotMatch(read(f), /זגוגיות|SERVICE_DESCRIPTIONS\[\w+\]\.map/, f);
});

test('what is said outside: the head of the website, its shortcut and the page of the stores', () => {
  if (!SITE) {
    const page = read('store/listing.md');
    assert.doesNotMatch(page, /מתווך|middleman|מאומת(?!ת)(?!,)|מהירה אם|quick replacement/);
    assert.doesNotMatch(page, CLAIMS.he);
    assert.ok(page.includes('"הוצגה תעודה"'));
    // The phone's own question about the place: near you and by distance, and nobody is matched.
    for (const l of ['ru', 'ar', 'fr', 'hi', 'uk']) for (const [k, v] of Object.entries(JSON.parse(read(`locales/${l}.json`)).ios)) assert.doesNotMatch(v, /mettre en relation|المطابقة|للمطابقة|मिलान|подбира|підбира/, `${l} ${k}`);
    for (const f of ['tutorial_script.html', 'MARKETING_VIDEOS.md']) assert.doesNotMatch(read(f), /(מנקים|מנקה|ניקיון|נותני שירות) מקצועי(ים)?[ .]|המחברת/, f);
    return;
  }
  const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
  const head = html.slice(0, html.indexOf('<style>'));
  assert.doesNotMatch(head, /מקצועי|מהיר|אמין|שמחברת|וקבלו הצעות|בכל הארץ|LocalBusiness|priceRange/);
  assert.match(head, /<meta name="description" content="מוצאים נותן שירות ניקיון לפי אזור, מחיר ודירוג/);
  // To a search engine too: a place to find each other, free of charge, and no cleaning business.
  const said = JSON.parse(head.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual([said['@type'], said.offers.price, said.publisher['@type']], ['WebApplication', '0', 'Organization']);
  assert.ok(!('serviceType' in said) && !('areaServed' in said));
  assert.equal(JSON.parse(read('public/manifest.webmanifest')).description, `${BY.he} · 0% עמלה`);
  // The tab's own name, the same in the page and in the code that follows the language.
  const title = head.match(/<title>(.*?)<\/title>/)[1];
  const code = read('src/contexts/LanguageContext.tsx');
  assert.ok(code.includes(`he: '${title}'`), title);
  assert.doesNotMatch(code.slice(code.indexOf('PAGE_TITLE'), code.indexOf('};')), /professional|מקצועי/);
});
