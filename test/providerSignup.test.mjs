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
import { CITY_NAMES } from '../.tsbuild/cityNames.mjs';
import { CITY_COORDS } from '../.tsbuild/jobUtils.mjs';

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
  assert.equal(cityFromAddress('شارع هرتزل 5، حيفا', CITY_COORDS), 'حيفا', 'the Arabic comma is not part of the town');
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
  const batch = reg.slice(reg.indexOf('const profileBatch = writeBatch(db)'), reg.indexOf('await profileBatch.commit()'));
  assert.match(batch, /if \(photoB64\) batchAvatar\(profileBatch, cred\.user\.uid, photoB64\);/);
  assert.match(reg, /rolledBack \? t\.regErrDefault/, 'an account taken back is not "created, contact support"');
});

test('and the profile form does not take the address away again', () => {
  const edit = read('app/profile.tsx');
  assert.match(edit, /const moved = isCleaner && editCleanerAddress\.trim\(\) !== loadedAddressRef\.current;/);
  assert.match(edit, /if \(moved && home\.gap === 'address'\) return/);
  assert.match(edit, /if \(moved && home\.gap\) \{ setAskTown\(true\);/);
  assert.match(edit, /loadedAddressRef\.current = String\(d\.cleanerAddress \|\| ''\)\.trim\(\);/);
});

test('a language button on Android has room for its word', () => {
  const reg = read('app/register.tsx');
  assert.match(reg, /const PILL_ROOM = Platform\.OS === 'android' \? ' {2}' : '';/);
  assert.match(reg, /\{label\}\{PILL_ROOM\}<\/T>/);
});
