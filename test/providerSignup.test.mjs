/**
 * Nobody signs up as a provider without an address, a town and a profile photo
 * (Ofek, 23.12.2026). The form asks, the save writes the photo and the profile
 * together or not at all, and firestore.rules hold the same (test/rules.test.mjs
 * on the website's side). And nobody who has a town is turned away for how she
 * wrote it (review, 23.12.2026).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cityFromAddress } from '../.tsbuild/cityFromAddress.mjs';
import { homeAddress, homeTown, townWritten } from '../.tsbuild/homeTown.mjs';
import { CITY_NAMES, otherTownNames, townNamed } from '../.tsbuild/cityNames.mjs';
import { sameTown, townOf, townShown } from '../.tsbuild/townName.mjs';
import { resolvePlace, searchCleaners, suggestTowns, textMatches } from '../.tsbuild/search.mjs';
import { matchJob } from '../.tsbuild/jobSearch.mjs';
import { CITY_COORDS } from '../.tsbuild/jobUtils.mjs';
import { cut } from './miniReact.mjs';
import { elements, screenPart, wordsOf } from './drawn.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const STREET = { he: 'הרצל 5', en: '5 Herzl St', ru: 'ул. Герцля 5', ar: 'شارع هرتسل 5', fr: '5 rue Herzl', hi: 'हर्ज़ल 5', uk: 'вул. Герцля 5' };
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 94);

test('every listed town is read, in all seven languages, alone, before the street and after it', () => {
  let n = 0;
  for (const [city, names] of Object.entries(CITY_NAMES)) {
    if (!CITY_COORDS[city]) continue;
    for (const [lang, name] of [['he', city], ...Object.entries(names)]) {
      for (const typed of [name, name.toLowerCase(), `${name}, ${STREET[lang]}`, `${STREET[lang]}, ${name}`]) {
        const got = homeTown(typed, CITY_COORDS);
        // A few towns are in the table under two spellings: the same place will do.
        assert.ok(got && CITY_COORDS[got] && km(CITY_COORDS[got], CITY_COORDS[city]) < 5, `${lang}: "${typed}" -> "${got}", not ${city}`);
        n += 1;
      }
    }
  }
  assert.ok(n > 5000, String(n));
});

test('and as people write it', () => {
  for (const [typed, town] of [
    ['פתח תקווה', 'פתח תקוה'], ['רחוב הרצל פתח תקווה', 'פתח תקוה'], ['תל אביב יפו, הרצל 5', 'תל אביב'], ['תל אביב', 'תל אביב'],
    ['מודיעין מכבים רעות, עמק דותן 5', 'מודיעין'], ['הרצל 5 ב"ש', 'באר שבע'], ["ראשל''צ", 'ראשון לציון'], ['\u200fחיפה', 'חיפה'], ['חיפה!', 'חיפה'],
    ['Haifa Israel', 'חיפה'], ['5 Herzl St Haifa', 'חיפה'], ['5 Herzl St Tel Aviv', 'תל אביב'], ['5 rue Herzl Netanya', 'נתניה'],
    ['г. Хайфа, ул. Герцля, д. 5', 'חיפה'], ['ул. Герцля 5, Хайфа, Израиль', 'חיפה'], ['شارع القدس 5، حيفا، الطابق الثاني', 'חיפה'],
    ['רחוב חיפה 5, עכו', 'עכו'], ['קיבוץ יגור', 'קיבוץ יגור'], ['מושב בצרה, הדקל 4', 'מושב בצרה'], ['בית 30, קיבוץ יגור', 'קיבוץ יגור'],
  ]) assert.equal(homeTown(typed, CITY_COORDS), town, typed);
});

test('a street, a country or a floor is not a town', () => {
  for (const typed of ['', '   ', undefined, null, '5', 'הרצל', 'הרצל 5', 'הרצל,', '5, הרצל', 'הרצל 5, ישראל.', 'הרצל 5, קומה 2, דירה 3', 'הרצל 5, וילה',
    'שדרות ירושלים 5', 'דרך חיפה 30', 'רחוב ירושלים 5', 'חיפה 5', 'Haifa Street 5', 'Haifa 5', 'Herzl', '5, rue Herzl', 'rue de Haifa 5',
    '5 rue Herzl, Israël', 'Герцля 5, Израиль', 'ул. Хайфа 5', 'شارع القدس 5'])
    assert.equal(homeTown(typed, CITY_COORDS), '', String(typed));
  assert.equal(cityFromAddress('شارع هرتزل 5، حيفا', CITY_COORDS), 'חיפה', 'the Arabic comma is not part of the town, and the town has one name');
});

// ── One town, one name (24.12.2026) ─────────────────────────────────────────
test('every accepted spelling is one town, and no spelling is two', () => {
  const owner = new Map();
  for (const [city, names] of Object.entries(CITY_NAMES)) {
    const one = townNamed(city);
    assert.ok(one && CITY_NAMES[one] && townNamed(one) === one, `${city} -> ${one}`);
    for (const n of [city, ...Object.values(names), ...otherTownNames(city)]) {
      assert.equal(townNamed(n), one, `${n} (${city})`);
      assert.equal(owner.get(n) ?? one, one, `${n} is both ${owner.get(n)} and ${one}`);
      owner.set(n, one);
      // In an address, after the street and before the floor, in every language.
      const read = cityFromAddress(`הרצל 5, ${n}, קומה 2, דירה 3`, CITY_COORDS);
      if (CITY_COORDS[one]) assert.equal(read, one, `an address in ${n}`);
    }
  }
  assert.ok(owner.size > 1200, String(owner.size));
});

test('a client\'s address in any language gives the one Hebrew town', () => {
  for (const [typed, town] of [
    ['Герцля 5, Хайфа', 'חיפה'], ['ул. Герцля 5, Хайфа, 2 этаж, кв. 3', 'חיפה'], ['Герцля 5, Петах-Тиква', 'פתח תקוה'], ['شارع هرتزل 5، حيفا، الطابق الثاني', 'חיפה'],
    ['5 Herzl St, Haifa, Floor 2, Apt 3', 'חיפה'], ['12 Rothschild Blvd Tel Aviv', 'תל אביב'], ['Dizengoff 99, Tel Aviv-Yafo, Israel', 'תל אביב'], ['हर्ज़ल 5, हैफ़ा', 'חיפה'],
    ['הרצל 5, פתח תקווה, קומה 2, דירה 3', 'פתח תקוה'], ['הרצל 5 פתח תקווה', 'פתח תקוה'], ['הרצל 5, תל-אביב-יפו', 'תל אביב'], ['בן גוריון 5 ראשלצ', 'ראשון לציון'],
    ['הגליל 4, נצרת עילית', 'נוף הגליל'], ['הגליל 4, נצרת', 'נצרת'], ['הרצל 5, קריית חיים', 'חיפה'], ['הרצל 5, מודיעין עלית', 'מודיעין עילית'], ['הרצל 5, מודיעין', 'מודיעין'],
    // A town inside another's name, and a town that is a street or a word.
    ['העמק 3, מגדל העמק', 'מגדל העמק'], ['העמק 3, מגדל', 'מגדל'], ['הרצל 5 אזור התעשייה חולון', 'חולון'], ['הרצל 5, אזור', 'אזור'], ['יפו 97, ירושלים', 'ירושלים'],
    ['5 Haifa St, Netanya', 'נתניה'], ['Ariel Sharon 5, Holon', 'חולון'], ['קדימה 3, חולון', 'חולון'], ['הרצל 5, גן יבנה', 'גן יבנה'], ['הרצל 5, יבנה', 'יבנה'],
    // Not ours, and so as typed; and no town at all.
    ['הרצל 5, קיבוץ יגור', 'קיבוץ יגור'], ['הרצל 5, עין קרם', 'עין קרם'], ['5 Ariel Sharon St', ''], ['Haifa St 5', ''], ['יפו 97', ''], ['אזור התעשייה, הרצל 5', ''],
  ]) assert.equal(cityFromAddress(typed, CITY_COORDS), town, typed);
  // A short name with one letter fewer, or one more, is another word.
  for (const no of ['רינה', 'איילת', 'איילת השחר', 'Rina', 'constructor', '__proto__', '', 'א', 'א'.repeat(5000)]) assert.equal(townNamed(no), '', no.slice(0, 20));
  // A megabyte of text in a profile holds nobody's list up.
  const t = Date.now();
  cityFromAddress('א '.repeat(500000), CITY_COORDS);
  assert.ok(Date.now() - t < 500);
});

// איילת השחר, a kibbutz in the Galilee, was read as אילת, 350 km away, and a
// search for a provider called איילת listed everyone in אילת (review 24.12.2026).
test('איילת is not אילת: not in an address, not in a search', () => {
  for (const [typed, town] of [['הזית 4, איילת השחר, ישראל', 'איילת השחר'], ['משק 12, איילת השחר', 'איילת השחר'], ['איילת השחר', 'איילת השחר'], ['קיבוץ איילת השחר', 'קיבוץ איילת השחר'],
    ['שכונת רמות, איילת', 'איילת'], ['איילת השחר 3', ''], ['הזית 4, אילת', 'אילת'], ['הזית 4 אילת', 'אילת']]) assert.equal(cityFromAddress(typed, CITY_COORDS), town, typed);
  assert.equal(homeTown('הזית 4, איילת השחר', CITY_COORDS), '');
  assert.ok(!sameTown('איילת השחר', 'אילת') && townOf('איילת') === '');
  assert.equal(resolvePlace('איילת', CITY_COORDS), null);
  assert.equal(resolvePlace('איילת', CITY_COORDS, (c) => c, false, false), null);
  assert.equal(resolvePlace('איי', CITY_COORDS), null, 'on the way to it');
  assert.equal(resolvePlace('רינ', CITY_COORDS), null, 'nor ריינה on the way to רינה');
  const all = [{ name: 'איילת', city: 'חיפה', ...CITY_COORDS['חיפה'] }, { name: 'דנה', city: 'אילת', ...CITY_COORDS['אילת'] }];
  const found = (q) => searchCleaners(all, q, resolvePlace(q, CITY_COORDS), (c) => c, km).map((x) => x.item.name);
  assert.deepEqual(found('איילת'), ['איילת']);
  assert.deepEqual(found('אילת'), ['דנה']);
  assert.equal(matchJob({ addrCity: 'אילת' }, 'איילת', {}), 'none');
  assert.equal(matchJob({ addrCity: 'אילת', clientName: 'איילת' }, 'איילת', {}), 'client');
  // What the folding is for is still found, half typed too.
  for (const [q, city] of [['קריי', 'קריית גת'], ['טיי', 'טייבה'], ['פתח תקוו', 'פתח תקוה'], ['הרצליי', 'הרצליה']]) assert.ok(textMatches({ city }, q), q);
  assert.equal(resolvePlace('טייב', CITY_COORDS)?.city, 'טייבה');
});

test('another town with a listed one in its name is that other town', () => {
  // "Upper", as people spell it: נוף הגליל and מודיעין עילית, not נצרת and מודיעין.
  for (const [typed, town] of [
    ...['Nazareth Illit', 'Nazaret Illit', 'Nazaret Ilit', 'Nazareth Eilit', 'Nazareth Elite', 'Natzeret Illit', 'Назарет Илит', 'Нацерет Елит', 'नाज़रेथ इलित', 'נצרת עלית', 'נצרת אילית'].map((x) => [x, 'נוף הגליל']),
    ...['Modiin Illit', 'Modiin Eilit', 'Modiin Elite', 'Модиин Елит', 'موديعين عليت', 'מודיעין עלית', 'מודיעין אילית'].map((x) => [x, 'מודיעין עילית']),
    ...['Beitar Eilit', 'Бейтар Элит', 'بيتار عليت', 'ביתר עילית'].map((x) => [x, 'ביתר עלית']),
    ['Nazareth', 'נצרת'], ['Modiin', 'מודיעין'], ['Eilat', 'אילת'], ['Эйлат', 'אילת'], ['إيلات', 'אילת'],
  ]) for (const line of [typed, `הרצל 5, ${typed}`, `הרצל 5 ${typed}`, `${typed}, הרצל 5`, `Herzl 5, ${typed}, floor 2, apt 3`]) assert.equal(cityFromAddress(line, CITY_COORDS), town, line);
  // One word of a town's name, in a longer one: as typed, and not that town.
  for (const typed of ['מבוא ביתר', 'Mevo Beitar', 'מושב מבוא ביתר', 'קיבוץ מעלות', 'יקנעם המושבה']) {
    assert.equal(cityFromAddress(`הגפן 3, ${typed}`, CITY_COORDS), typed);
    assert.equal(cityFromAddress(`הגפן 3 ${typed}`, CITY_COORDS), typed);
  }
  assert.equal(cityFromAddress('הגפן 3, שער יפו', CITY_COORDS), 'שער יפו', 'a gate in ירושלים');
  // …and alone, it is.
  for (const [typed, town] of [['הגפן 3, ביתר', 'ביתר עלית'], ['הגפן 3 ביתר', 'ביתר עלית'], ['הגפן 3 ביתר קומה 2', 'ביתר עלית'], ['הגפן 3, מעלות, ישראל', 'מעלות תרשיחא'], ['יפת 30 יפו', 'תל אביב'],
    ["יפת 30 א' יפו", 'תל אביב'], ['30 Yefet St Yafo', 'תל אביב'], ['г. Ришон, ул. Герцля 5', 'ראשון לציון'], ['העיר יקנעם, הגפן 3', 'יקנעם עילית'], ['הרצל 5 מרכז ת"א', 'תל אביב']])
    assert.equal(cityFromAddress(typed, CITY_COORDS), town, typed);
});

test('the common spellings that were a town of their own', () => {
  for (const [town, all] of Object.entries({
    'פתח תקוה': 'פתח תיקווה|פתח תיקוה', 'גני תקווה': 'גני תיקווה', 'ראשון לציון': 'ראשון|Rishon', 'זכרון יעקב': 'זכרון|זיכרון|Zichron', 'טייבה': 'טיבה', 'שפרעם': 'שפאעמר',
    'אום אל-פחם': 'Umm el-Fahm|Um-El-Fahm|Oum al-Fahm|Umm al Fahm', 'באקה אל-גרביה': 'Baqa al-Gharbiya|Baka el Garbia', 'קריית שמונה': 'Kiryat Shemona|Qiryat Shemona|Kiryat Chmona|किर्यत श्मोना', 'נצרת': 'Нацерет|Natzeret',
    'רחובות': 'Rehovoth', 'אור יהודה': 'Or Yehouda|Ор-Иегуда|Ор-Ехуда', 'מעלה אדומים': 'Maalé Adoumim', 'אשדוד': 'Achdod', 'אשקלון': 'Achkelon', 'בית שמש': 'Beit Chemech', 'חיפה': 'Гайфа',
    'קריית גת': 'كريات غات|كريات جات|किर्यत गत', 'גן יבנה': 'غان يفنه', 'רמת גן': 'رامات غان', 'גבעת שמואל': 'غفعات شموئيل', 'גדרה': 'غديرا', 'מגדל העמק': 'مغدال هعيمق', 'בית שאן': 'بيت شان',
    'קריית אתא': 'किर्यत अता', 'דימונה': 'डिमोना', 'שדרות': 'स्देरोत', 'יהוד-מונוסון': 'यहूद', 'אלעד': 'El-Ad|Elad', 'כרמיאל': 'Karmi-el',
  })) for (const n of all.split('|')) {
    assert.equal(townNamed(n), town, n);
    assert.equal(cityFromAddress(`הרצל 5, ${n}, קומה 2, דירה 3`, CITY_COORDS), town, n);
    assert.equal(resolvePlace(n, CITY_COORDS)?.city, town, n);
  }
  assert.deepEqual(suggestTowns('פתח תיקו', CITY_COORDS), ['פתח תקוה']);
});

test('what was saved before is the same town, is found, and is shown to its reader', () => {
  assert.ok(sameTown('Хайфа', 'הרצל 5, חיפה') && sameTown('פתח תקווה', 'פתח תקוה') && sameTown('נהלל', ' נהלל '));
  assert.ok(!sameTown('נצרת', 'נצרת עילית') && !sameTown('מודיעין', 'מודיעין עילית') && !sameTown('', '') && !sameTown(undefined, 'חיפה'));
  assert.equal(townOf('Haifa'), 'חיפה');
  assert.equal(townOf('הרצל 5, קיבוץ יגור'), '');
  assert.equal(townOf(7), '');
  assert.equal(townShown('פתח תקווה', { 'פתח תקוה': 'Petah Tikva' }), 'Petah Tikva');
  assert.equal(townShown('Haifa', { 'חיפה': 'חיפה' }), 'חיפה');
  assert.equal(townShown('נהלל', {}), 'נהלל');
  assert.equal(townShown(undefined), '');
  // The board: a job saved in Russian, asked for in Hebrew, and the other way round.
  for (const saved of ['Хайфа', 'Haifa', 'حيفا', 'חיפה']) for (const q of ['חיפה', 'Haifa', 'хайф', 'حيفا']) assert.equal(matchJob({ addrCity: saved }, q, {}), 'place', `${saved} by ${q}`);
  assert.equal(matchJob({ addrCity: 'פתח תקווה' }, 'פתח תקוה', {}), 'place');
  assert.equal(matchJob({ addrCity: 'חולון' }, 'חיפה', {}), 'none');
  // A provider's own town, and the place a search is for.
  assert.equal(textMatches({ city: 'Хайфа' }, 'חיפה'), true);
  assert.equal(textMatches({ city: 'תל אביב' }, 'תל אביב יפו'), true);
  assert.equal(textMatches({ city: 'נצרת' }, 'נצרת עילית'), false);
  for (const [q, city] of [['פתח תקווה', 'פתח תקוה'], ['יפו', 'תל אביב'], ['נצרת עלית', 'נוף הגליל'], ['Петах-Тиква', 'פתח תקוה'], ['כר', 'כרמיאל'], ['כרכור', 'פרדס חנה-כרכור']])
    assert.equal(resolvePlace(q, CITY_COORDS)?.city, city, q);
  assert.equal(resolvePlace('רינה', CITY_COORDS), null, 'a woman\'s name is not ריינה');
  // Under a field, each town once and by its own name first.
  assert.deepEqual(suggestTowns('פתח תקוו', CITY_COORDS), ['פתח תקוה']);
  assert.deepEqual(suggestTowns('Haif', CITY_COORDS), ['חיפה']);
  assert.equal(suggestTowns('קריי', CITY_COORDS)[0], 'קריית שמונה');
  assert.deepEqual(suggestTowns('תל אביב', CITY_COORDS), ['תל אביב']);
  assert.deepEqual(suggestTowns('  ', CITY_COORDS), []);
});

test('a town that cannot be read is asked for in a field of its own, and taken', () => {
  const ask = (a, t = '') => homeAddress(a, t, CITY_COORDS);
  assert.deepEqual(ask('  '), { gap: 'address', town: '', address: '' });
  assert.equal(ask('', 'חיפה').gap, 'address', 'a town is not an address');
  assert.equal(ask('הרצל 5').gap, 'town');
  assert.deepEqual(ask('הרצל 5', 'Хайфа'), { gap: '', town: 'חיפה', address: 'הרצל 5, חיפה' });
  assert.deepEqual(ask('הדקל 4,', 'ניר גלים'), { gap: '', town: 'ניר גלים', address: 'הדקל 4, ניר גלים' });
  assert.deepEqual(ask('נהלל', 'נהלל'), { gap: '', town: 'נהלל', address: 'נהלל' });
  assert.deepEqual(ask('נהלל, משק 5', 'נהלל'), { gap: '', town: 'נהלל', address: 'נהלל, משק 5' });
  assert.deepEqual(ask('הרצל 5, חיפה', 'עכו'), { gap: '', town: 'חיפה', address: 'הרצל 5, חיפה' }, 'the address wins');
  for (const junk of ['', ' ', '5', 'א', 'ישראל', 'Израиль', 'הרצל 5', '...']) assert.equal(ask('הרצל 5', junk).gap, 'town', junk);
  assert.equal(townWritten('נהלל', CITY_COORDS), 'נהלל');
});

test('the sign-up form names what is missing, and the photo goes in with the profile', () => {
  const reg = read('app/register.tsx');
  assert.match(reg, /const home = useMemo\(\(\) => homeAddress\(cleanerAddress, homeTownField, CITY_COORDS\)/);
  assert.match(reg, /const addrGap = role === 'cleaner' \? home\.gap : '';/);
  assert.match(reg, /&& !!photoB64 && !addrGap\)\);/);
  assert.match(reg, /if \(!photoB64\)\s+return Alert\.alert\(t\.error, t\.photoRequiredMsg\);\n\s*if \(addrGap\)/);
  assert.match(reg, /data\.city\s+= home\.town;/);
  assert.match(reg, /data\.cleanerAddress = home\.address;/);
  assert.ok(!/saveAvatar/.test(reg), 'no photo write of its own, whose failure was passed over');
  const batch = reg.slice(reg.indexOf('const profileBatch = writeBatch(db)'), reg.indexOf('await within(SAVE_WAIT_MS, profileBatch.commit())'));
  assert.match(batch, /if \(photoB64\) batchAvatar\(profileBatch, user\.uid, photoB64\);/);
  assert.match(reg, /: rolledBack \? t\.regErrDefault/, 'an account taken back is not "created, contact support"');
});

test('and the profile form does not take the address away again', () => {
  const edit = read('app/profile.tsx');
  assert.match(edit, /const moved = isCleaner && editCleanerAddress\.trim\(\) !== loadedAddressRef\.current;/);
  assert.match(edit, /if \(moved && home\.gap === 'address'\) return/);
  assert.match(edit, /if \(moved && home\.gap\) \{ setAskTown\(true\);/);
  assert.match(edit, /loadedAddressRef\.current = form\.cleanerAddress\.trim\(\);/);
});

test('a language button on Android has room for its word', () => {
  const reg = read('app/register.tsx');
  assert.match(reg, /const PILL_ROOM = Platform\.OS === 'android' \? ' {2}' : '';/);
  assert.match(reg, /\{label\}\{PILL_ROOM\}<\/T>/);
});

// ── To a screen reader, and on a small phone (24.12.2026) ───────────────────
const drawn = (name, props) => {
  const reg = read('app/register.tsx');
  const styles = { StyleSheet: { create: (x) => x }, isRTL: true };
  const el = screenPart(cut(reg, `function ${name}(`, '\n}\n', name), name, {
    ...styles, useAppColors: () => ({}), createS: () => new Proxy({}, { get: (_o, k) => ({ name: k }) }), TouchableOpacity: 'TouchableOpacity', View: 'View', T: 'T', PILL_ROOM: '',
  })(props);
  return [...elements(el)];
};
test('the boxes at the end of the sign-up are boxes, ticked or not, and the terms open beside them', () => {
  for (const checked of [false, true]) {
    let ticked = 0; let opened = 0;
    const all = drawn('Checkbox', { checked, onPress: () => { ticked += 1; }, label: 'קראתי את ', linkLabel: 'התנאים', onLinkPress: () => { opened += 1; } });
    const box = all.find((e) => e.type === 'TouchableOpacity');
    assert.deepEqual([box.props.accessibilityRole, box.props.accessibilityState, box.props.accessibilityLabel], ['checkbox', { checked }, 'קראתי את']);
    const link = all.find((e) => e.props.accessibilityRole === 'link');
    assert.equal(wordsOf(link), 'התנאים');
    // A button is one piece to a screen reader: a link inside it cannot be reached.
    assert.ok(![...elements(box.props.children)].includes(link) && ![...elements(box.props.children)].some((e) => e.props.onPress));
    link.props.onPress(); assert.deepEqual([ticked, opened], [0, 1]);
    box.props.onPress(); assert.deepEqual([ticked, opened], [1, 1]);
  }
});

test('the privacy policy that is agreed to opens from its own line, in the language of the form', () => {
  const reg = read('app/register.tsx');
  const line = cut(reg, 'checked={privacyOk}', '/>', 'the privacy line');
  assert.match(line, /label=\{t\.privacyConsent\} linkLabel=\{\(t as any\)\.privacyLink\}/);
  const opened = [];
  screenPart('', `(${cut(line, 'onLinkPress={', '\n', 'the link').replace('onLinkPress={', '').replace(/\}$/, '')})`, { lang: 'ru', Linking: { openURL: async (u) => { opened.push(u); } } })();
  assert.deepEqual(opened, ['https://smartclean1-db1fb.web.app/privacy?lang=ru']);
});

test('every choice in the sign-up and in the profile\'s form says whether it is chosen', () => {
  const [pill] = drawn('TogglePill', { label: 'עברית', active: true, onPress() {} });
  assert.deepEqual([pill.props.accessibilityRole, pill.props.accessibilityState], ['button', { selected: true }]);
  // Whatever changes colour when it is chosen: its opening tag carries the state too.
  const chosen = /(pillActive|roleBtnActive|dayBtnActive|traitChipOn|payBtnActive|hourBtnActive)\b/;
  const tags = (src) => [...src.matchAll(/<TouchableOpacity\b/g)].map((m) => {
    let i = m.index; let d = 0;
    for (; ; i += 1) { if (src[i] === '{') d += 1; else if (src[i] === '}') d -= 1; else if (src[i] === '>' && d === 0 && src[i - 1] !== '=') break; }
    return src.slice(m.index, i);
  });
  let n = 0;
  for (const f of ['app/register.tsx', 'app/profile.tsx']) {
    for (const tag of tags(read(f)).filter((x) => chosen.test(x))) {
      n += 1;
      assert.match(tag, /accessibilityState=\{\{ (selected|checked):/, `${f}: ${tag.slice(0, 160)}`);
      assert.match(tag, /accessibilityRole="(button|checkbox)"/, `${f}: ${tag.slice(0, 160)}`);
    }
  }
  assert.ok(n >= 14, String(n));
});

test('with the keyboard up the back button keeps a strip of its own, above the form', () => {
  const reg = read('app/register.tsx');
  const room = Number(/<View style=\{\[s\.hero, kbOpen && \{ minHeight: (\d+) \}\]\}>/.exec(reg)?.[1]);
  const top = Number(/backBtn:\s+\{ position: 'absolute', top: (\d+)/.exec(reg)[1]);
  const button = Number(/export const BTN_SM[\s\S]*?minHeight: (\d+)/.exec(read('lib/buttonStyles.ts'))[1]);
  assert.ok(room >= top + button, `${room} for ${top} + ${button}`);
});
