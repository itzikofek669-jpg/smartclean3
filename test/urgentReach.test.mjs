import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { busyAt, urgentReach } from '../.tsbuild/urgentReach.mjs';
import { lookUpTown, lookUpStreet, lookUpAddress, inIsrael, STREET_MAX_KM } from '../.tsbuild/townLookup.mjs';
import { getCoordsForCleaner, getDistanceKm, getJobCoords, hasKnownPlace, isRegionGuess, CITY_COORDS, spreadStacked } from '../.tsbuild/jobUtils.mjs';
import { findTownPoint, jobPoint, placeOfJob, sameName, townPoint, townsToFind } from '../.tsbuild/townPoints.mjs';
import { urgentForHer } from '../.tsbuild/urgentForHer.mjs';
import { filterBoard } from '../.tsbuild/jobSearch.mjs';
import { compareJobs } from '../.tsbuild/displayOrder.mjs';
import translations from '../.tsbuild/translations.mjs';

// Whom an urgent request rings (Ofek, 22.12.2026): only those within the range
// they set, and not already at work at that hour. Thursday 14:00–16:00.
const SLOT = { dateStr: '2026-11-05', startTime: '14:00', hours: 2, maxPrice: 80 };
const NOON = new Date(2026, 10, 5, 12, 0);
const reach = (her, km = 5, slot = SLOT) => urgentReach(her, km, slot, NOON);
const busy = (date, from, to) => ({ busySlots: [{ date, s: from * 60, e: to * 60 }] });

test('range: hers when she set one, 30 km when she did not', () => {
  assert.equal(reach({ maxDistance: 10 }, 10), 'ring');
  assert.equal(reach({ maxDistance: 10 }, 10.1), 'no');
  assert.equal(reach({ maxDistance: '50' }, 45), 'ring');
  assert.equal(reach({}, 30), 'ring');
  assert.equal(reach({}, 31), 'no');
});

test('a job whose place is not known is in nobody\'s range', () => {
  assert.equal(reach({ maxDistance: 200 }, null), 'no');
  assert.equal(reach({}, NaN), 'no');
});

test('at work for any part of the slot: not rung', () => {
  assert.equal(reach(busy('2026-11-05', 13, 15)), 'no');
  assert.equal(reach(busy('2026-11-05', 15, 18)), 'no');
  assert.equal(reach(busy('2026-11-05', 12, 14)), 'ring');
  assert.equal(reach(busy('2026-11-05', 16, 18)), 'ring');
  assert.equal(reach(busy('2026-11-06', 14, 16)), 'ring');
  assert.equal(reach({ busySlots: [{ date: '2026-11-05', s: 840, e: 960, p: 1 }] }), 'no', 'blocked in her diary');
});

test('a slot with a date and no instants, and an old build\'s with instants only, both count', () => {
  const from = new Date(2026, 10, 5, 15, 0).toISOString();
  const until = new Date(2026, 10, 5, 17, 0).toISOString();
  assert.equal(busyAt([{ from, until }], SLOT), true);
  assert.equal(busyAt([{ date: '2026-11-05', s: 900, e: 1020 }], SLOT), true);
  assert.equal(busyAt(undefined, SLOT), false);
});

test('across midnight, both ways', () => {
  assert.equal(reach(busy('2026-11-04', 22, 38.5)), 'no', 'from the night before until 14:30');
  const late = { ...SLOT, startTime: '22:00', hours: 4 };
  assert.equal(reach(busy('2026-11-06', 1, 3), 5, late), 'no');
  assert.equal(reach(busy('2026-11-06', 2, 4), 5, late), 'ring');
});

// Not a kind of cleaning she marked (Ofek, 31.12.2026): no alert, and it waits on her board.
test('kinds of cleaning: rung only when she offers every one the job asks for; otherwise it is on her board', () => {
  const of = (types, services, more = {}) => reach({ types, ...more }, 5, { ...SLOT, services });
  assert.equal(of(['ניקיון רגיל'], 'חלונות'), 'board');
  assert.equal(of(['ניקיון רגיל', 'חלונות'], 'חלונות'), 'ring');
  assert.equal(of(['ניקיון רגיל'], 'ניקיון רגיל + חלונות'), 'board', 'one of the two is not enough');
  assert.equal(of(['חלונות', 'שטיפת רכב', 'ניקיון רגיל'], ['ניקיון רגיל', 'חלונות']), 'ring', 'a list, as the forms hold it');
  // Out of range, dear or at work is "no" as ever, whatever she offers.
  assert.equal(of(['ניקיון רגיל'], 'חלונות', { price: 81 }), 'no');
  assert.equal(of(['ניקיון רגיל'], 'חלונות', busy('2026-11-05', 13, 15)), 'no');
  // The ordinary cleaning by its first names, on either side; the list as the website's shape has it.
  assert.equal(of(['ניקוי כללי'], 'ניקיון רגיל'), 'ring');
  assert.equal(of(['ניקיון רגיל'], 'ניקוי רגיל'), 'ring');
  assert.equal(reach({ services: ['חלונות'] }, 5, { ...SLOT, services: 'ניקיון רגיל' }), 'board');
  // An old profile with no list is booked for anything; a request with no kind suits anybody.
  for (const types of [undefined, [], 'חלונות', null]) assert.equal(of(types, 'חלונות'), 'ring');
  for (const asked of [undefined, null, '', [], 7]) assert.equal(of(['ניקיון רגיל'], asked), 'ring');
});

test('price, a blocked account, and nobody', () => {
  assert.equal(reach({ price: 81 }), 'no');
  assert.equal(reach({ price: 80 }), 'ring');
  assert.equal(reach({ blocked: true }), 'no');
  assert.equal(reach(null), 'no');
});

test('her working hours: the board, not the phone', () => {
  const week = (thu) => ({ availabilitySet: true, availability: { thu } });
  assert.equal(reach(week({ active: true, start: 9, end: 18 })), 'ring');
  assert.equal(reach(week({ active: true, start: 9, end: 13 })), 'board', 'her day is over by then');
  assert.equal(reach(week({ active: true, start: 13, end: 18 })), 'board', 'off duty now');
  assert.equal(reach({ ...week({ active: true, start: 13, end: 18 }), pushOffHours: true }), 'ring');
  assert.equal(reach(week({ active: false })), 'board');
});

test('her town is read as the website reads it: a street named after a town is not it', () => {
  assert.deepEqual(getCoordsForCleaner({ cleanerAddress: 'שדרות ירושלים 5, חריש' }), CITY_COORDS['חריש']);
  assert.deepEqual(getCoordsForCleaner({ city: 'הרצל 12, חדרה' }), CITY_COORDS['חדרה']);
  assert.deepEqual(getCoordsForCleaner({ lat: 31.5, lng: 34.6, city: 'חדרה' }), { lat: 31.5, lng: 34.6 });
});

test('the day of the job, not today: a request for tomorrow', () => {
  const friday = { ...SLOT, dateStr: '2026-11-06' };
  const on = { active: true, start: 9, end: 18 };
  const week = (thu, fri, more = {}) => ({ availabilitySet: true, availability: { thu, fri }, ...more });
  assert.equal(reach(week(on, { active: false }), 5, friday), 'board', 'she does not work Fridays');
  assert.equal(reach(week(on, on), 5, friday), 'ring');
  assert.equal(reach(week({ active: false }, on), 5, friday), 'board', 'off today: her phone is quiet now');
  assert.equal(reach(week({ active: false }, on, { pushOffHours: true }), 5, friday), 'ring');
  assert.equal(reach({ busySlots: [{ date: '2026-11-05', s: 840, e: 960 }] }, 5, friday), 'ring', 'at work today, not tomorrow');
});

// Ofek, 2.1.2027: nobody is rung from Friday 16:00 to Sunday 08:00, but in hours she set herself,
// about that Friday evening and that Saturday alone. The 6th of November is a Friday.
test('Friday evening and Shabbat: the board alone, but of that evening\'s and that Saturday\'s job for one who set such hours', () => {
  const on = { active: true, start: 8, end: 20 };
  const everyDay = { availabilitySet: true, availability: Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, on])) };
  const notSaturday = { ...everyDay, availability: { ...everyDay.availability, sat: { ...on, active: false } } };
  const late = { ...everyDay, availability: { ...everyDay.availability, sat: { ...on, end: 22 } } };
  const never = {};
  const [FRI, SAT, SUN] = ['2026-11-06', '2026-11-07', '2026-11-08'];
  for (const [her, sent, job, start, said] of [
    [everyDay, [6, 15, 55], FRI, '18:00', 'ring'], [never, [6, 15, 55], FRI, '18:00', 'ring'],
    [everyDay, [6, 16, 5], FRI, '18:00', 'ring'], [never, [6, 16, 5], FRI, '18:00', 'board'],
    [everyDay, [6, 12, 0], SAT, '10:00', 'ring'], [notSaturday, [6, 12, 0], SAT, '10:00', 'board'], [never, [6, 12, 0], SAT, '10:00', 'board'],
    [everyDay, [6, 16, 5], SAT, '10:00', 'ring'], [notSaturday, [6, 16, 5], SAT, '10:00', 'board'], [never, [6, 16, 5], SAT, '10:00', 'board'],
    [everyDay, [7, 11, 0], SAT, '14:00', 'ring'], [never, [7, 11, 0], SAT, '14:00', 'board'],
    // Of the Sunday after it, any hour, in the hours she set for that Saturday ("כל יום ראשון בלבד"); of a Monday not.
    [late, [7, 19, 55], SUN, '08:00', 'ring'], [late, [7, 20, 5], SUN, '08:00', 'ring'], [late, [7, 20, 5], SUN, '09:00', 'ring'], [everyDay, [7, 11, 0], '2026-11-09', '13:30', 'board'], [everyDay, [7, 20, 5], SUN, '08:00', 'board'], [never, [7, 20, 5], SUN, '08:00', 'board'],
    [everyDay, [7, 11, 0], SUN, '13:30', 'ring'], [everyDay, [6, 16, 5], SUN, '13:30', 'board'], [notSaturday, [7, 11, 0], SUN, '13:30', 'board'], [never, [7, 11, 0], SUN, '13:30', 'board'],
    [everyDay, [8, 8, 0], SUN, '13:30', 'ring'], [never, [8, 8, 0], SUN, '13:30', 'ring'],
  ]) {
    const [d, h, m] = sent;
    assert.equal(urgentReach(her, 5, { ...SLOT, dateStr: job, startTime: start }, new Date(2026, 10, d, h, m)), said, `${JSON.stringify(sent)} for ${job} ${start}: ${Object.keys(her.availability ?? {}).length} days`);
  }
});

// ── A town the table does not list, by its name (lib/townLookup) ──
const withFetch = async (answers, fn) => {
  const real = globalThis.fetch; const asked = [];
  globalThis.fetch = async (url, init) => {
    asked.push(String(url));
    asked.headers = init?.headers;
    const a = answers[String(url).includes('photon') ? 'photon' : 'nominatim'];
    if (a === 'down') throw new Error('down');
    return { ok: a !== 'refused', json: async () => a };
  };
  try { return [await fn(), asked]; } finally { globalThis.fetch = real; }
};
const hit = (lng, lat, countrycode = 'IL', osm_key = 'place', osm_value = 'village') => ({ properties: { countrycode, osm_key, osm_value }, geometry: { coordinates: [lng, lat] } });
const found = (lat, lon, addresstype = 'village') => ({ lat: String(lat), lon: String(lon), addresstype });

test('a town by name: the first hit in Israel, and only the name goes out', async () => {
  const [at, asked] = await withFetch({ photon: { features: [hit(2.35, 48.85, 'FR'), hit(34.88, 32.38)] } }, () => lookUpTown('כפר ויתקין'));
  assert.deepEqual(at, { lat: 32.38, lng: 34.88 });
  assert.equal(asked.length, 1);
  assert.ok(asked[0].includes(encodeURIComponent('כפר ויתקין')));
  assert.equal(asked.headers, undefined, 'a browser is given no header of ours');
  // The app names itself: both services refuse Android's default client name.
  const [, named] = await withFetch({ photon: { features: [hit(34.88, 32.38)] } }, () => lookUpTown('כפר ויתקין', { 'User-Agent': 'x' }));
  assert.deepEqual(named.headers, { 'User-Agent': 'x' });
});

test('a town by name: the second service when the first knows nothing or is down', async () => {
  for (const photon of [{ features: [] }, 'down', 'refused', { features: [hit(-73.9, 40.7)] }]) {
    const [at, asked] = await withFetch({ photon, nominatim: [found(32.38, 34.88)] }, () => lookUpTown('כפר ויתקין'));
    assert.deepEqual(at, { lat: 32.38, lng: 34.88 });
    assert.equal(asked.length, 2);
  }
});

test('a town nobody knows, or a hit outside Israel, is no place at all', async () => {
  assert.equal((await withFetch({ photon: { features: [] }, nominatim: [] }, () => lookUpTown('מקום שלא קיים')))[0], null);
  assert.equal((await withFetch({ photon: 'down', nominatim: 'down' }, () => lookUpTown('כפר ויתקין')))[0], null);
  assert.equal((await withFetch({ photon: { features: [hit(2.35, 48.85)] }, nominatim: [found(51.5, -0.1)] }, () => lookUpTown('פריז')))[0], null);
  const [none, asked] = await withFetch({}, () => lookUpTown(' '));
  assert.equal(none, null);
  assert.equal(asked.length, 0, 'nothing to ask about');
  assert.equal(inIsrael({ lat: 32.08, lng: 34.78 }), true);
  assert.equal(inIsrael({ lat: NaN, lng: 34.78 }), false);
});

test('a town by name: a settlement only, never a street or a neighbourhood of that name', async () => {
  // As the services answered on 22.12.2026: "דגניה" is a street in Holon first; the kibbutz is the second service's.
  const streets = { features: [hit(34.778, 32.014, 'IL', 'highway', 'residential'), hit(34.807, 31.926, 'IL', 'highway', 'residential')] };
  const [kibbutz] = await withFetch({ photon: streets, nominatim: [found(32.708, 35.574), found(31.783, 35.189, 'road')] }, () => lookUpTown('דגניה'));
  assert.deepEqual(kibbutz, { lat: 32.708, lng: 35.574 });
  // A street listed before the village in one answer: the village.
  const mixed = { features: [hit(34.801, 32.076, 'IL', 'highway', 'residential'), hit(35.197, 32.69)] };
  assert.deepEqual((await withFetch({ photon: mixed }, () => lookUpTown('נהלל')))[0], { lat: 32.69, lng: 35.197 });
  // A town listed as its boundary is a town.
  assert.deepEqual((await withFetch({ photon: { features: [] }, nominatim: [found(32.276, 34.912, 'village')] }, () => lookUpTown('קדימה')))[0], { lat: 32.276, lng: 34.912 });
  // A neighbourhood two cities have ("נווה שאנן"), or only streets ("הרצל"): no place.
  const quarters = { features: [hit(34.777, 32.057, 'IL', 'place', 'suburb'), hit(35.019, 32.787, 'IL', 'place', 'suburb')] };
  assert.equal((await withFetch({ photon: quarters, nominatim: [found(32.787, 35.018, 'suburb'), found(32.056, 34.777, 'suburb')] }, () => lookUpTown('נווה שאנן')))[0], null);
  assert.equal((await withFetch({ photon: streets, nominatim: [found(32.081, 34.816, 'road')] }, () => lookUpTown('הרצל')))[0], null);
});

test('a town by name: a long name is cut between characters, not through an emoji', async () => {
  // Half an emoji makes encodeURIComponent throw, and the request was not sent at all.
  const name = `${'א'.repeat(99)}🧹${'ב'.repeat(20)}`;
  const [at, asked] = await withFetch({ photon: { features: [hit(34.88, 32.38)] } }, () => lookUpTown(name));
  assert.deepEqual(at, { lat: 32.38, lng: 34.88 });
  assert.equal(new URL(asked[0]).searchParams.get('q'), 'א'.repeat(99));
});

// ── The street inside its town (lib/townLookup lookUpStreet; Ofek, 22.12.2026:
// the range is measured from the full address, not from the town's centre) ──
const RAMAT_GAN = { lat: 32.082, lng: 34.813 };
const feature = (lng, lat, properties) => ({ properties: { countrycode: 'IL', ...properties }, geometry: { coordinates: [lng, lat] } });
const building = (lng, lat, housenumber = '100') => feature(lng, lat, { osm_key: 'building', osm_value: 'apartments', housenumber });
const road = (lng, lat) => feature(lng, lat, { osm_key: 'highway', osm_value: 'residential' });
const queryOf = (asked) => new URL(asked[0]).searchParams.get('q');
const street = (photon, address = "ז'בוטינסקי 100, רמת גן", town = 'רמת גן', near = RAMAT_GAN, ...more) =>
  withFetch({ photon, nominatim: [found(32.0853, 34.8021, 'road')] }, () => lookUpStreet(address, town, near, ...more));

test('a street: an addressed building in the town, in one request that leans to the town', async () => {
  const [at, asked] = await street({ features: [building(34.8021, 32.0853)] });
  assert.deepEqual(at, { lat: 32.0853, lng: 34.8021 });
  assert.equal(asked.length, 1);
  const url = new URL(asked[0]);
  assert.equal(url.origin + url.pathname, 'https://photon.komoot.io/api/');
  assert.equal(url.searchParams.get('q'), "ז'בוטינסקי 100, רמת גן");
  assert.deepEqual([url.searchParams.get('lat'), url.searchParams.get('lon'), url.searchParams.get('limit')], ['32.082', '34.813', '8']);
  assert.equal(asked.headers, undefined, 'a browser is given no header of ours');
  // The app names itself, as for a town.
  const [, named] = await street({ features: [building(34.8021, 32.0853)] }, undefined, undefined, undefined, { 'User-Agent': 'x' });
  assert.deepEqual(named.headers, { 'User-Agent': 'x' });
  // A street with no number on it is a street too.
  assert.deepEqual((await street({ features: [road(34.815, 32.08)] }, 'הרצל, רמת גן'))[0], { lat: 32.08, lng: 34.815 });
});

test('a street: the same name in another town is skipped, however high it is listed', async () => {
  // חדרה's הרצל, 41 km away, first; then נס ציונה's, 17 km; then רמת גן's own.
  const [at] = await street({ features: [road(34.92, 32.44), building(34.797, 31.93, '10'), building(34.8235, 32.0689, '10')] }, 'הרצל 10, רמת גן');
  assert.deepEqual(at, { lat: 32.0689, lng: 34.8235 });
  // Only the far ones: no street, and the caller keeps the town's point.
  assert.equal((await street({ features: [road(34.92, 32.44), building(34.797, 31.93, '10')] }, 'הרצל 10, רמת גן'))[0], null);
  // The line is STREET_MAX_KM from the town's point: 0.085° of latitude is 9.5 km, 0.095° is 10.6.
  assert.equal(STREET_MAX_KM, 10);
  assert.deepEqual((await street({ features: [road(34.813, 32.167)] }))[0], { lat: 32.167, lng: 34.813 });
  assert.equal((await street({ features: [road(34.813, 32.177)] }))[0], null);
  // Another country's, or one with no position.
  assert.equal((await street({ features: [feature(34.8021, 32.0853, { countrycode: 'JO', osm_key: 'highway' }), building(2.35, 48.85), { properties: { osm_key: 'highway' } }] }))[0], null);
});

test('a street: the town itself, or a shop with no number, is not one', async () => {
  // Only the town came back: the street was not found.
  const [none, asked] = await street({ features: [feature(34.813, 32.082, { osm_key: 'place', osm_value: 'city' }), feature(34.82, 32.07, { osm_key: 'place', osm_value: 'suburb' })] });
  assert.equal(none, null);
  assert.equal(asked.length, 1, 'no second service is asked');
  // A shop of that name is not the address — unless it carries a house number.
  const shop = (housenumber) => feature(34.81, 32.09, { osm_key: 'shop', osm_value: 'supermarket', ...(housenumber === undefined ? {} : { housenumber }) });
  assert.equal((await street({ features: [shop()] }))[0], null);
  assert.equal((await street({ features: [shop('')] }))[0], null);
  assert.equal((await street({ features: [shop('  ')] }))[0], null);
  assert.deepEqual((await street({ features: [shop('100')] }))[0], { lat: 32.09, lng: 34.81 });
  // An address drawn as a point is an address; the town is not one, whatever it carries.
  assert.deepEqual((await street({ features: [feature(34.8021, 32.0853, { osm_key: 'place', osm_value: 'house', housenumber: '100' })] }))[0], { lat: 32.0853, lng: 34.8021 });
  assert.equal((await street({ features: [feature(34.8021, 32.0853, { osm_key: 'place', osm_value: 'house' })] }))[0], null);
  assert.equal((await street({ features: [feature(34.813, 32.082, { osm_key: 'place', osm_value: 'city', housenumber: '1' })] }))[0], null);
  // The town first, the shop second, the street third: the street.
  assert.deepEqual((await street({ features: [feature(34.813, 32.082, { osm_key: 'place', osm_value: 'city' }), shop(), road(34.8, 32.085)] }))[0], { lat: 32.085, lng: 34.8 });
});

test('a street: the service down, refusing or answering nonsense is no street, and nothing throws', async () => {
  for (const photon of ['down', 'refused', null, {}, { features: 'x' }, { features: [null, 7, {}] }, []]) {
    const [at, asked] = await street(photon);
    assert.equal(at, null);
    assert.equal(asked.length, 1, 'one request, and no second service');
  }
});

test('a street: an address with no street asks nothing', async () => {
  const silent = async (address, town = 'רמת גן', near = RAMAT_GAN) => {
    const [at, asked] = await street({ features: [road(34.815, 32.08)] }, address, town, near);
    assert.equal(at, null, address);
    assert.equal(asked.length, 0, address);
  };
  await silent('רמת גן');
  await silent(' רמת גן , ');
  await silent('רמת גן, קומה 2, דירה 3');
  await silent('רמת גן (בית פרטי)');
  await silent('רמת גן, בית פרטי');
  await silent('רמת גן, רמת גן');
  await silent('');
  await silent(null);
  // The town as people type it.
  await silent('תל-אביב', 'תל אביב');
  await silent('קרית אונו', 'קריית אונו');
  // No town to look in, or no point to look near.
  await silent('הרצל 5', '');
  await silent('הרצל 5, רמת גן', 'רמת גן', null);
  await silent('הרצל 5, רמת גן', 'רמת גן', { lat: NaN, lng: 34.8 });
});

test('a street: the floor, the flat and the entrance are not sent', async () => {
  const sent = async (address, town = 'רמת גן') => queryOf((await street({ features: [] }, address, town))[1]);
  assert.equal(await sent('הרצל 5, רמת גן, קומה 2, דירה 3'), 'הרצל 5, רמת גן');
  assert.equal(await sent('הרצל 5, רמת גן, כניסה ב, קומה 2, דירה 3'), 'הרצל 5, רמת גן');
  assert.equal(await sent('הרצל 5, רמת גן (בית פרטי)'), 'הרצל 5, רמת גן');
  assert.equal(await sent('הרצל 5, רמת גן, בית פרטי'), 'הרצל 5, רמת גן');
  assert.equal(await sent('קומה 2, דירה 3, הרצל 5, רמת גן'), 'הרצל 5, רמת גן');
  assert.equal(await sent('Herzl 5, Floor 2, Apt 3, apartment 4, Entrance B, FLAT 6, apt. 7'), 'Herzl 5, רמת גן');
  // A word that only begins like one is a street.
  assert.equal(await sent('Flatbush 5, רמת גן'), 'Flatbush 5, רמת גן');
  assert.equal(await sent('דירות הגן 5, רמת גן'), 'דירות הגן 5, רמת גן');
  // The town goes into the query once, by the table's name, however the address writes it.
  assert.equal(await sent('הרצל 5'), 'הרצל 5, רמת גן');
  assert.equal(await sent('הרצל 5, תל-אביב', 'תל אביב'), 'הרצל 5, תל אביב');
  assert.equal(await sent('Герцля 5, Рамат-Ган'), 'Герцля 5, רמת גן');
  assert.equal(await sent('הרצל 5, פתח תקווה', 'פתח תקוה'), 'הרצל 5, פתח תקוה');
  assert.equal(await sent('הרצל 5 רמת גן'), 'הרצל 5 רמת גן');
  // A hundred characters of it, cut between characters, and the town after them.
  assert.equal(await sent(`${'א'.repeat(150)} 5`), `${'א'.repeat(100)}, רמת גן`);
  assert.equal(await sent(`${'א'.repeat(99)}🧹 5`), `${'א'.repeat(99)}, רמת גן`);
});

// The rule is one function; these pin the three places the app calls it from
// (review 22.12.2026: a window opened for 'board', or a profile read without
// her hours, would pass every test above).
test('the app sends by the rule, and its full-screen window opens only on "ring"', () => {
  const src = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  const send = src.slice(src.indexOf("const slot = { dateStr: r.dateStr, startTime: r.startTime, hours: r.hours, maxPrice: r.maxPrice, services: r.serviceType };"));
  assert.match(send.slice(0, 1100), /const reach = urgentReach\(cData, km, slot, nowIL\);\s+if \(reach === 'no'\) continue;\s+notified\.push\(cd\.id\);\s+if \(reach === 'ring'\) ring\.push\(cd\.id\);/);
  // A provider whose place is a guess (the middle of her region) has no distance: km is null, and the rule says no.
  assert.match(src, /const at = getCoordsForCleaner\(cData\);\s+(?:\/\/[^\n]*\n\s*)*const km = jobAt && hasKnownPlace\(cData\) \? getDistanceKm\(jobAt\.lat, jobAt\.lng, at\.lat, at\.lng\) : null;\s+const reach = urgentReach\(cData, km, slot, nowIL\);/);
  // The stored point is the measured one.
  assert.match(src, /\.\.\.\(jobAt \? \{ lat: jobAt\.lat, lng: jobAt\.lng \} : \{\}\),/);
  // Her window measures from the request's stored point to her own place.
  assert.match(src, /const at = getJobCoords\(r\);\s+const km = at && me\.coords \? getDistanceKm\(me\.coords\.lat, me\.coords\.lng, at\.lat, at\.lng\) : null;\s+return urgentReach\(me, km,/);
  assert.match(src, /return urgentReach\(me, km, \{[^}]+, services: r\.serviceType \}, israelNow\(\)\) === 'ring';/);
  const mine = src.slice(src.indexOf('myUrgentProfileRef.current = {'), src.indexOf('myUrgentProfileRef.current = {') + 560);
  for (const field of ['availability: data.availability', 'availabilitySet:', 'pushOffHours:', 'maxDistance: data.maxDistance', 'price:', 'types: data.types, services: data.services', 'busySlots: data.busySlots', 'blocked:']) {
    assert.ok(mine.includes(field), `her own profile for the window carries ${field}`);
  }
});

// The street is looked for once the town is known, near the town's own point,
// and the one point that comes of it is rounded once (Ofek, 22.12.2026).
test('the app measures from the street: after the town, and rounded once', () => {
  const src = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  // A town the table does not list: by name. Then the street in the town. The
  // app names itself to the services for both, by the one name.
  assert.match(src, /const asApp = \{ 'User-Agent': '[^']+' \};/);
  assert.match(src, /const jobCity = cityFromAddress\(urgentAddress, CITY_COORDS\);\s+(?:\/\/[^\n]*\n\s*)*const asApp = [^\n]+\n\s+(?:\/\/[^\n]*\n\s*)*const jobTown = !jobCity \? null : CITY_COORDS\[jobCity\] \|\| await lookUpTown\(jobCity, asApp\);\s+(?:\/\/[^\n]*\n\s*)*const jobStreet = jobTown \? await lookUpStreet\(urgentAddress, jobCity, jobTown, asApp\) : null;\s+let jobAt: \{ lat: number; lng: number \} \| null = jobStreet \?\? jobTown \?\? \(coordsAreHome \? null : userCoords\);\s+(?:\/\/[^\n]*\n\s*)*if \(jobAt\) jobAt = \{ lat: publicCoord\(jobAt\.lat\), lng: publicCoord\(jobAt\.lng\) \};/);
  assert.equal(src.match(/lookUpStreet\(/g).length, 1);
  assert.equal(src.match(/lookUpTown\(/g).length, 1);
  // Nothing rounds the town or the street on its own: one rounding, of the one point, before it is stored.
  const sending = src.slice(src.indexOf('const handleSendUrgent = async () => {'), src.indexOf('reqBatch.commit()'));
  assert.ok(sending.includes('const jobStreet = ') && sending.includes('...(jobAt ? { lat: jobAt.lat, lng: jobAt.lng } : {}),'));
  assert.deepEqual(sending.match(/publicCoord\([^)]*\)/g), ['publicCoord(jobAt.lat)', 'publicCoord(jobAt.lng)']);
});

// ── A provider nothing places (Ofek, 22.12.2026): not rung, and asked for her address ──
test('a provider with no saved position and no town the table lists is placed by a guess', () => {
  const guess = (d) => !hasKnownPlace(d);
  assert.equal(isRegionGuess(getCoordsForCleaner({})), true, 'the point she is drawn at is a region\'s centre');
  assert.equal(guess({}), true);
  assert.equal(guess({ city: '' }), true);
  assert.equal(guess({ city: '', region: 'north' }), true);
  assert.equal(guess({ workAreas: ['south'] }), true);
  assert.equal(guess({ city: 'כפר שאינו ברשימה', region: 'center' }), true);
  // A town the table lists — in her city, her address or her areas — or a position she saved, is a place.
  assert.equal(guess({ city: 'חריש' }), false);
  assert.equal(guess({ city: '', cleanerAddress: 'רקפת 27, חריש' }), false);
  assert.equal(guess({ city: '', workAreas: ['center', 'אור יהודה'] }), false);
  assert.equal(guess({ city: '', lat: 32.46, lng: 35.05 }), false);
  // A position she saved is a place wherever it is — even one that, rounded as
  // every public position is, lands on a region's own centre (review 23.12.2026).
  assert.equal(guess({ lat: 32.0, lng: 34.85 }), false);
  assert.equal(guess({ lat: 32.8, lng: 35.2, city: '' }), false);
  // Areas that are not a list (a profile is its owner's to write) place nobody, and throw nothing.
  assert.equal(guess({ workAreas: { 0: 'חריש' } }), true);
  assert.equal(guess({ workAreas: 'חריש' }), true);
  assert.equal(guess({ workAreas: [null, 7, 'חריש'] }), false);
  // …and the rule gives her no reach at all, whatever range she set.
  assert.equal(urgentReach({ maxDistance: 200 }, null, SLOT, NOON), 'no');
  // One test of it in the app: the list's own copy is gone.
  const src = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  assert.ok(!/(?:const|function) isRegionGuess\b/.test(src), 'home.tsx uses the one in lib/jobUtils');
  assert.match(src, /import \{[^}]*\bisRegionGuess\b[^}]*\} from '\.\.\/lib\/jobUtils';/);
});

test('her own window has no place to measure from when hers is a guess', () => {
  const src = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  // Read off the public document, as whoever sends a request reads her — and
  // through the shape every other reader of her profile uses (lib/docShape,
  // 23.12.2026), with nothing of her private half folded in: a town named only
  // in her private address places her for nobody.
  assert.match(src, /const unsubUserDoc = onSnapshot\(doc\(db, 'users', uid\), snap => \{\s+(?:if \(!roleSetupRef\.current\) \{\n(?:[^\n]+\n)+?      \}\n\s+)?if \(snap\.exists\(\)\) \{\s+const raw = snap\.data\(\);/);
  assert.match(src, /\n\s+const data = shapeOwnProfile\(raw, \{\}\) as Record<string, any>;\n/);
  assert.equal(src.match(/const data = shapeOwnProfile\(/g).length, 1);
  assert.match(src, /try \{ coords = getCoordsForCleaner\(data\); setMyCleanerCoords\(coords\); \} catch \(_\) \{\}\s+(?:\/\/[^\n]*\n\s*)*const placed = !!coords && hasKnownPlace\(data\);\s+setMyPlaceUnknown\(!placed\);\s+const myPrice = shownPrice\(data\);\s+setMyPriceMissing\(myPrice === null\);\s+myUrgentProfileRef\.current = \{/);
  const mine = src.slice(src.indexOf('myUrgentProfileRef.current = {'), src.indexOf('myUrgentProfileRef.current = {') + 500);
  assert.match(mine, /\n\s+coords: placed \? coords : null,\n/);
  assert.equal(src.match(/myUrgentProfileRef\.current = \{/g).length, 1, 'written in one place');
});

test('the app asks her for her address under the search, as the website does, and opens her profile', () => {
  const src = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  // Its colours (Ofek, 23.12.2026): the light amber note, the orange of the
  // map's "my location" button around it, and both lines in the dark-blue text
  // colour — in place of a brown block with white text. Its place and measures
  // are the website's; the words and what a press does are as they were.
  assert.match(src, /\{myRole === 'cleaner' && myPlaceUnknown && \(\s+<TouchableOpacity\s+style=\{\{ backgroundColor: '#FEF3C7', borderWidth: 1\.5, borderColor: '#F59E0B', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, marginHorizontal: 10, marginVertical: 8, flexDirection: 'row-reverse', alignItems: 'center' \}\}\s+onPress=\{\(\) => router\.push\('\/profile'\)\}\s+activeOpacity=\{0\.88\}\s+>\s+<View style=\{\{ flex: 1, gap: 2 \}\}>\s+<T style=\{\{ color: '#042C53', fontSize: 15, fontWeight: '900' \}\}>\{\(t as any\)\.placeNeededTitle \?\? 'חסרה כתובת בפרופיל'\}<\/T>\s+<T style=\{\{ color: '#042C53', fontSize: 13, fontWeight: '600' \}\}>\{\(t as any\)\.placeNeededSub \?\? '[^']+'\}<\/T>\s+<\/View>\s+<\/TouchableOpacity>\s+\)\}/);
  // Nothing of the old look is left in it, and nothing in it has a colour of
  // its own besides these three: no white text, no brown, no icon in another.
  const from = src.indexOf("{myRole === 'cleaner' && myPlaceUnknown && (");
  const banner = src.slice(from, src.indexOf('</TouchableOpacity>', from));
  assert.ok(from > 0 && banner.length > 300 && banner.length < 1500);
  assert.deepEqual(banner.match(/#[0-9A-Fa-f]{3,8}\b/g), ['#FEF3C7', '#F59E0B', '#042C53', '#042C53']);
  assert.doesNotMatch(banner, /#fff|white|#B45309|#9A4607|rgba?\(|\bC\.[a-zA-Z]+/, 'fixed colours, and only the three');
  assert.equal((banner.match(/<T /g) ?? []).length, 2, 'two lines of text, and no icon or arrow beside them');
  // Under the search and above the map, where the website has it.
  const search = src.indexOf('placeholder={t.searchPlaceholder}');
  const map = src.indexOf('<View style={[s.mapWrap, ');
  assert.ok(search > 0 && search < from && from < map);
  // Between it and the map only the same strip for a price that is missing (24.12.2026).
  const price = src.indexOf("{myRole === 'cleaner' && myPriceMissing && (");
  assert.ok(from < price && price < map);
  assert.equal(src.slice(from + banner.length, price).replace(/\{\/\*[\s\S]*?\*\/\}|\s+/g, ''), '</TouchableOpacity>)}');
  const second = src.slice(price, src.indexOf('</TouchableOpacity>', price));
  assert.deepEqual(second.match(/#[0-9A-Fa-f]{3,8}\b/g), ['#FEF3C7', '#F59E0B', '#042C53', '#042C53'], 'the same colours');
  assert.equal(src.slice(price + second.length, map).replace(/\s+/g, ''), '</TouchableOpacity>)}', 'nothing between it and the map');
  // The fallback in the code is the Hebrew text itself.
  assert.ok(src.includes(`(t as any).placeNeededSub ?? '${translations.he.placeNeededSub}'`));
});

test('the notice is written in all seven languages, in the website\'s words', () => {
  const texts = {
    he: ['חסרה כתובת בפרופיל', 'בלי כתובת לא יגיעו אליך התראות על ניקיונות באזור שלך. הקש/י כדי לעדכן.'],
    en: ['Your profile has no address', 'Without an address, alerts for cleanings in your area will not reach you. Tap to update.'],
    ru: ['В профиле нет адреса', 'Без адреса уведомления об уборках в вашем районе не будут приходить. Нажмите, чтобы обновить.'],
    ar: ['لا يوجد عنوان في ملفك', 'بدون عنوان لن تصلك تنبيهات التنظيف في منطقتك. اضغط للتحديث.'],
    fr: ['Votre profil n’a pas d’adresse', 'Sans adresse, les alertes de ménage dans votre secteur ne vous parviendront pas. Appuyez pour la mettre à jour.'],
    hi: ['आपकी प्रोफ़ाइल में पता नहीं है', 'पते के बिना आपके इलाके की सफ़ाई के अलर्ट आप तक नहीं पहुँचेंगे। अपडेट करने के लिए टैप करें।'],
    uk: ['У профілі немає адреси', 'Без адреси сповіщення про прибирання у вашому районі не надходитимуть. Натисніть, щоб оновити.'],
  };
  for (const [L, [title, sub]] of Object.entries(texts)) {
    assert.equal(translations[L]?.placeNeededTitle, title, `${L}.placeNeededTitle`);
    assert.equal(translations[L]?.placeNeededSub, sub, `${L}.placeNeededSub`);
  }
});

test('a street: a neighbouring town\'s street of the same name, inside the bound, is not taken', async () => {
  // As the service answered for "שדרות ירושלים 60, תל אביב" on 23.12.2026: Ramat Gan's first, 4 km from Tel Aviv's point.
  const at = (lng, lat, city, more = {}) => ({ properties: { countrycode: 'IL', osm_key: 'building', osm_value: 'yes', housenumber: '60', city, ...more }, geometry: { coordinates: [lng, lat] } });
  const telAviv = { lat: 32.087, lng: 34.789 };
  const answers = { photon: { features: [at(34.8263, 32.0743, 'רמת גן'), at(34.7585, 32.0487, 'תל אביב–יפו', { osm_key: 'place', osm_value: 'house' })] } };
  assert.deepEqual((await withFetch(answers, () => lookUpStreet('שדרות ירושלים 60, תל אביב', 'תל אביב', telAviv)))[0], { lat: 32.0487, lng: 34.7585 });
  // Only the neighbour's: no street, and the caller keeps the town's point.
  assert.equal((await withFetch({ photon: { features: [at(34.8263, 32.0743, 'רמת גן')] } }, () => lookUpStreet('שדרות ירושלים 60, תל אביב', 'תל אביב', telAviv)))[0], null);
  // An answer that names no town is judged by the distance alone, and a town written a little differently is the same town.
  assert.deepEqual((await withFetch({ photon: { features: [at(34.7741, 32.0792, undefined)] } }, () => lookUpStreet('דיזנגוף 100, תל אביב', 'תל אביב', telAviv)))[0], { lat: 32.0792, lng: 34.7741 });
  assert.deepEqual((await withFetch({ photon: { features: [at(34.7741, 32.0792, 'תל-אביב יפו')] } }, () => lookUpStreet('דיזנגוף 100, תל אביב', 'תל אביב', telAviv)))[0], { lat: 32.0792, lng: 34.7741 });
});

// A quarter, or one of two joined towns, is a name of the town now, and was cut
// out of the question: "הרצל 10, קריית חיים" was asked as "הרצל 10, חיפה", and a
// street of that name kilometres away was taken (review 24.12.2026).
test('a street: the quarter it is written in is asked for, with the town after it', async () => {
  const ask = async (address, town) => { const [, asked] = await withFetch({ photon: { features: [] } }, () => lookUpStreet(address, town, RAMAT_GAN)); return asked.length ? queryOf(asked) : null; };
  for (const [address, town, q] of [
    ['הרצל 10, קריית חיים', 'חיפה', 'הרצל 10, קריית חיים, חיפה'],
    ['הרצל 10, קריית חיים, חיפה', 'חיפה', 'הרצל 10, קריית חיים, חיפה'],
    ['שדרות ירושלים 60, יפו', 'תל אביב', 'שדרות ירושלים 60, יפו, תל אביב'],
    ['Yefet 30, Jaffa', 'תל אביב', 'Yefet 30, Jaffa, תל אביב'],
    ['הזית 3, צורן', 'קדימה-צורן', 'הזית 3, צורן, קדימה-צורן'],
    ['הזית 3, כרכור, קומת קרקע', 'פרדס חנה-כרכור', 'הזית 3, כרכור, פרדס חנה-כרכור'],
    // Another spelling of the same town is not a part of it: once, by its own name.
    ['Герцля 5, Хайфа', 'חיפה', 'Герцля 5, חיפה'],
    ['הרצל 5, פתח תיקווה', 'פתח תקוה', 'הרצל 5, פתח תקוה'],
    ['הרצל 5, תל אביב יפו', 'תל אביב', 'הרצל 5, תל אביב'],
    // The quarter and the town, and no street: nothing to ask.
    ['קריית חיים, חיפה', 'חיפה', null], ['יפו', 'תל אביב', null], ['כרכור, קומה 2', 'פרדס חנה-כרכור', null],
  ]) assert.equal(await ask(address, town), q, address);
});

// ── Where an address is: its street, else its town (lib/townLookup lookUpAddress) ──
test('an address: a listed town asks only for the street; an unlisted one is found first', async () => {
  const house = { properties: { countrycode: 'IL', osm_key: 'building', osm_value: 'yes', housenumber: '25' }, geometry: { coordinates: [34.857, 32.329] } };
  const netanya = { lat: 32.332, lng: 34.86 };
  const [street, asked] = await withFetch({ photon: { features: [house] } }, () => lookUpAddress('הרצל 25, נתניה', 'נתניה', netanya));
  assert.deepEqual(street, { lat: 32.329, lng: 34.857 });
  assert.equal(asked.length, 1, 'the town is the table\'s: one request, for the street');
  // The street is not found: the town's own point.
  assert.deepEqual((await withFetch({ photon: { features: [] } }, () => lookUpAddress('רחוב שאין 9, נתניה', 'נתניה', netanya)))[0], netanya);
  // A town the table does not list: looked up by name, then its street near it.
  const village = hit(34.88, 32.38);
  const [inVillage, asks] = await withFetch({ photon: { features: [village] } }, () => lookUpAddress('הגפן 3, כפר ויתקין', 'כפר ויתקין', null));
  assert.deepEqual(inVillage, { lat: 32.38, lng: 34.88 }, 'no street among the answers: the village');
  assert.equal(asks.length, 2);
  // A town nobody knows, or no town at all: no place, and for none nothing is asked.
  assert.equal((await withFetch({ photon: { features: [] }, nominatim: [] }, () => lookUpAddress('הרצל 5, מקום שלא קיים', 'מקום שלא קיים', undefined)))[0], null);
  const [none, nothing] = await withFetch({}, () => lookUpAddress('הרצל 5', '', null));
  assert.equal(none, null);
  assert.equal(nothing.length, 0);
});

test('the app\'s profile form stores a position with the address: the shared lookup first, the phone\'s own only after it', () => {
  const src = readFileSync(new URL('../app/profile.tsx', import.meta.url), 'utf8');
  // The rule both products share decides (lib/townLookup placeOnSave), and the phone's geocoder is asked only when it finds nothing.
  assert.match(src, /await providerPlace\(\{\s*moved, address: newAddress, town: placeTown, stored: opened\.at, unsure: opened\.unsure,\s*townBefore: homeTown\(loadedAddressRef\.current, CITY_COORDS\) \|\| opened\.city,/);
  const rule = readFileSync(new URL('../lib/phonePlace.ts', import.meta.url), 'utf8');
  assert.match(rule, /await placeOnSave\(\{\s*\.\.\.p, listed: listedAt\(p\.town\),\s*headers: \{ 'User-Agent': '[^']+' \},\s*also: \(\) => phonePlace\(p\.address, p\.town\),/);
  assert.match(rule, /if \(r\.place === 'clear'\) \{ fields\.lat = deleteField\(\); fields\.lng = deleteField\(\); \}\s+else if \(r\.place !== 'keep'\) \{ fields\.lat = r\.place\.lat; fields\.lng = r\.place\.lng; \}/);
});

// ── A town the table does not list (lib/townPoints, 24.12.2026) ─────────────
const settlement = (name, lng, lat, value = 'village') => ({ properties: { countrycode: 'IL', osm_key: 'place', osm_value: value, name }, geometry: { coordinates: [lng, lat] } });
const ASHKELON = CITY_COORDS['אשקלון'];
const kmTo = (from, to) => getDistanceKm(from.lat, from.lng, to.lat, to.lng);

test('a job in a town the table does not list: measured once the town is found, and found by its name as ever', async () => {
  // Her home is in Ashkelon and she travels 30 km: the first town is some 90 km away, the second 10.
  const jobs = [{ addrCity: 'בית הלל הקטנה' }, { addrCity: 'מושב כרמיה' }, { addrCity: 'אשקלון' }];
  const board = (typed = '') => filterBoard(jobs.map((j) => {
    const at = jobPoint(j, getJobCoords);
    return { ...j, _distKm: at ? kmTo(ASHKELON, at) : null };
  }), typed, 30).map((j) => j.addrCity);
  assert.equal(townsToFind(jobs, getJobCoords), 'בית הלל הקטנה\nמושב כרמיה', 'only those the table has no point for');
  assert.equal(board().length, 3, 'until there is an answer all are shown, as before');
  // The urgent requests on her bookings page are those of the board, by the same places.
  const page = () => urgentForHer(jobs, { ...ASHKELON, maxDistance: 30 }, []).map((j) => j.addrCity);
  assert.deepEqual(page(), board());
  const [, asked] = await withFetch({ photon: { features: [settlement('בית הלל הקטנה', 35.0, 32.45), settlement('כרמיה', 34.54, 31.6)] } },
    () => Promise.all(townsToFind(jobs, getJobCoords).split('\n').map((x) => findTownPoint(x))));
  assert.equal(asked.length, 2, 'one request a town');
  assert.ok(asked[1].includes(encodeURIComponent('כרמיה')) && !asked[1].includes(encodeURIComponent('מושב')), 'by its name alone');
  assert.deepEqual(board(), ['מושב כרמיה', 'אשקלון']);
  assert.deepEqual(page(), board(), 'and there too once it was found');
  assert.deepEqual(board('בית הלל'), ['בית הלל הקטנה'], 'typed by name, it is found however far');
  // Known by now, with "מושב" and without it: nothing goes out again.
  const [again, none] = await withFetch({}, () => findTownPoint('כרמיה'));
  assert.deepEqual([again, none.length], [{ lat: 31.6, lng: 34.54 }, 0]);
});

test('a town by its very name only; one nobody knows is asked for once, and one with no answer again', async () => {
  // The nearest name the service knows is another place.
  const other = { photon: { features: [settlement('כרמיאל', 35.3, 32.9, 'city')] }, nominatim: [{ ...found(32.9, 35.3), name: 'כרמיאל' }] };
  const [wrong, asked] = await withFetch(other, () => findTownPoint('כרמית הגדולה'));
  assert.equal(wrong, null);
  assert.equal(asked.length, 2, 'both services');
  assert.equal((await withFetch(other, () => findTownPoint('כרמית הגדולה')))[1].length, 0, 'neither knows it: not asked for again');
  assert.equal(townPoint('כרמית הגדולה'), null);
  // A sign-up, a profile and an urgent request go on taking the first settlement there is.
  assert.deepEqual((await withFetch(other, () => lookUpTown('כרמית הגדולה')))[0], { lat: 32.9, lng: 35.3 });
  // No connection is no answer.
  assert.equal((await withFetch({ photon: 'down', nominatim: 'down' }, () => findTownPoint('שדה חדש')))[0], null);
  assert.deepEqual((await withFetch({ photon: { features: [] }, nominatim: [{ ...found(31.5, 34.6), name: 'שדה חדש' }] }, () => findTownPoint('שדה חדש')))[0], { lat: 31.5, lng: 34.6 });
  // One of two joined names; not a woman's name one letter short of a town.
  assert.ok(sameName('קדימה - צורן', 'צורן') && sameName('נווה-ים', 'קיבוץ נוה ים'));
  assert.ok(!sameName('ריינה', 'רינה') && !sameName('כרמיאל', 'כרמי') && !sameName('', 'x'));
  // The start of a word, and an address with a number, are not sent out.
  for (const x of ['כר', 'מושב כר', 'הרצל 5', '', null]) assert.equal((await withFetch({}, () => findTownPoint(x)))[1].length, 0, String(x));
});

test('one town at a time, whoever asks: two at once are one request each, in turn', async () => {
  let open = 0, most = 0;
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => { open++; most = Math.max(most, open); await new Promise((r) => setTimeout(r, 5)); open--; return { ok: true, json: async () => (String(url).includes('photon') ? { features: [] } : []) }; };
  try { await Promise.all(['גבעת אלף', 'גבעת בית', 'גבעת אלף'].map((x) => findTownPoint(x))); } finally { globalThis.fetch = real; }
  assert.equal(most, 1);
});

// ── Where a job is as it goes on the board (lib/townPoints placeOfJob, 1.1.2027) ──
// Ofek, 22.12.2026, of a provider in Jaffa who travels 5 km: "למדוד מהכתובת המלאה".
const aHouse = (lng, lat, more = {}) => ({ properties: { countrycode: 'IL', osm_key: 'building', osm_value: 'yes', housenumber: '30', city: 'תל אביב–יפו', ...more }, geometry: { coordinates: [lng, lat] } });
const TEL_AVIV = CITY_COORDS['תל אביב'];
const two = (at) => ({ lat: Math.round(at.lat * 100) / 100, lng: Math.round(at.lng * 100) / 100 });

test('a job on the board: its street when it is found, else its town, rounded to about a kilometre', async () => {
  const [street, asked] = await withFetch({ photon: { features: [aHouse(34.75512, 32.05034)] } }, () => placeOfJob('יפת 30, תל אביב, קומה 2, דירה 3', 'תל אביב', TEL_AVIV));
  assert.deepEqual(street, { lat: 32.05, lng: 34.76 }, 'no nearer than an urgent request says it');
  assert.equal(asked.length, 1, 'a listed town asks for the street alone');
  assert.ok(!/קומה|דירה/.test(decodeURIComponent(asked[0])), 'the door is nobody\'s business');
  // Not found, and no answer: the town, and nothing is thrown.
  for (const [n, photon] of [{ features: [] }, 'down', 'refused'].entries()) {
    assert.deepEqual((await withFetch({ photon }, () => placeOfJob(`אלנבי ${n + 1}, תל אביב`, 'תל אביב', TEL_AVIV)))[0], two(TEL_AVIV));
  }
  // A town the table does not list is taken by its very name, as the boards take it: no job is put in another.
  const village = { photon: { features: [settlement('נווה הדר', 34.88231, 32.38119)] }, nominatim: [] };
  assert.deepEqual((await withFetch(village, () => placeOfJob('הגפן 3, מושב נווה הדר', 'מושב נווה הדר', undefined)))[0], { lat: 32.38, lng: 34.88 });
  assert.equal((await withFetch(village, () => placeOfJob('הגפן 3, נווה הדס', 'נווה הדס', undefined)))[0], null);
  for (const town of ['', undefined, null]) assert.equal((await withFetch({}, () => placeOfJob('הרצל 5', town, undefined)))[0], null);
});

test('a job made from another keeps its point while the address is the same, and never on another', async () => {
  const was = { address: 'יפת 30, תל אביב', lat: 32.05, lng: 34.76 };
  const go = (address, from, photon = { features: [aHouse(34.77411, 32.07921)] }) => withFetch({ photon }, () => placeOfJob(address, 'תל אביב', TEL_AVIV, from));
  for (const same of ['יפת 30, תל אביב', ' יפת  30, תל אביב ']) {
    const [at, asked] = await go(same, was);
    assert.deepEqual([at, asked.length], [{ lat: 32.05, lng: 34.76 }, 0], 'nothing is asked');
  }
  // A new address: a new point, and with no answer the town's, not the old one.
  assert.deepEqual((await go('דיזנגוף 100, תל אביב', was))[0], { lat: 32.08, lng: 34.77 });
  assert.deepEqual((await go('דיזנגוף 200, תל אביב', was, 'down'))[0], two(TEL_AVIV));
  // One from before has none; and one stored more exactly is rounded as it goes up.
  assert.deepEqual((await go('בן יהודה 30, תל אביב', { address: 'בן יהודה 30, תל אביב' }))[0], { lat: 32.08, lng: 34.77 });
  assert.deepEqual((await go('יפת 30, תל אביב', { ...was, lat: 32.050341, lng: 34.755128 }))[0], { lat: 32.05, lng: 34.76 });
  assert.deepEqual((await go('בן יהודה 32, תל אביב', { address: 'בן יהודה 32, תל אביב', lat: '32.05', lng: 34.76 }))[0], { lat: 32.08, lng: 34.77 });
});

test('an address just asked about is not asked again: the visits of a series put up together wait once', async () => {
  const [all, asked] = await withFetch({ photon: { features: [aHouse(34.77411, 32.07921)] } }, async () => {
    const out = [];
    for (let n = 0; n < 4; n++) out.push(await placeOfJob('פרישמן 12, תל אביב', 'תל אביב', TEL_AVIV));
    return out;
  });
  assert.deepEqual([all.length, new Set(all.map((x) => JSON.stringify(x))).size, asked.length], [4, 1, 1]);
});

test('the board measures a job from its point, and one from before from its town', () => {
  const jaffa = { lat: 32.05, lng: 34.75, maxDistance: 5 }, centre = { lat: 32.087, lng: 34.789, maxDistance: 2 };
  const jobs = [{ id: 'jaffa', addrCity: 'תל אביב', lat: 32.05, lng: 34.76 }, { id: 'north', addrCity: 'תל אביב', lat: 32.09, lng: 34.78 }, { id: 'before', addrCity: 'תל אביב' }];
  const board = (her, typed = '') => filterBoard(jobs.map((j) => ({ ...j, _distKm: kmTo(getCoordsForCleaner(her), jobPoint(j, getJobCoords)) })), typed, her.maxDistance).map((j) => j.id);
  assert.deepEqual(board(jaffa), ['jaffa'], '5 km do not reach the middle of Tel Aviv, and do reach the next street');
  assert.deepEqual(board(centre), ['north', 'before']);
  assert.deepEqual(board(jaffa, 'תל אביב'), ['jaffa', 'north', 'before'], 'typed by name, the town has them all');
  assert.equal(townsToFind(jobs, getJobCoords), '', 'no town is asked for');
  // The nearest first, and its pin where it is; one from before stands at the town's.
  const far = (j) => ({ id: j.id, distKm: kmTo(jaffa, jobPoint(j, getJobCoords)) });
  assert.equal([...jobs].reverse().sort((a, b) => compareJobs(far(a), far(b)))[0].id, 'jaffa');
  assert.deepEqual(spreadStacked(jobs, (j) => jobPoint(j, getJobCoords)).map((p) => [p.item.id, p.lat, p.lng]), [['jaffa', 32.05, 34.76], ['north', 32.09, 34.78], ['before', TEL_AVIV.lat, TEL_AVIV.lng]]);
});
