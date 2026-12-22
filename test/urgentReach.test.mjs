import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { busyAt, urgentReach } from '../.tsbuild/urgentReach.mjs';
import { lookUpTown, inIsrael } from '../.tsbuild/townLookup.mjs';
import { getCoordsForCleaner, CITY_COORDS } from '../.tsbuild/jobUtils.mjs';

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

// The rule is one function; these pin the three places the app calls it from
// (review 22.12.2026: a window opened for 'board', or a profile read without
// her hours, would pass every test above).
test('the app sends by the rule, and its full-screen window opens only on "ring"', () => {
  const src = readFileSync(new URL('../app/home.tsx', import.meta.url), 'utf8');
  const send = src.slice(src.indexOf("const slot = { dateStr, startTime: `${hh}:${mm}`, hours: urgentHours, maxPrice: urgentMaxPrice };"));
  assert.match(send.slice(0, 900), /const reach = urgentReach\(cData, km, slot, nowIL\);\s+if \(reach === 'no'\) continue;\s+notified\.push\(cd\.id\);\s+if \(reach === 'ring'\) ring\.push\(cd\.id\);/);
  assert.match(src, /const km = jobAt \? getDistanceKm\(jobAt\.lat, jobAt\.lng, at\.lat, at\.lng\) : null;/);
  // A town the table does not list: by name, and the app names itself to the services.
  assert.match(src, /if \(!jobAt && jobCity\) jobAt = await lookUpTown\(jobCity, \{ 'User-Agent': '[^']+' \}\);/);
  // One rounded point, stored and measured from.
  assert.match(src, /if \(jobAt\) jobAt = \{ lat: publicCoord\(jobAt\.lat\), lng: publicCoord\(jobAt\.lng\) \};/);
  assert.match(src, /\.\.\.\(jobAt \? \{ lat: jobAt\.lat, lng: jobAt\.lng \} : \{\}\),/);
  // Her window measures from the request's stored point to her own place.
  assert.match(src, /const at = getJobCoords\(r\);\s+const km = at && me\.coords \? getDistanceKm\(me\.coords\.lat, me\.coords\.lng, at\.lat, at\.lng\) : null;\s+return urgentReach\(me, km,/);
  assert.match(src, /return urgentReach\(me, km, \{[^}]+\}, israelNow\(\)\) === 'ring';/);
  const mine = src.slice(src.indexOf('myUrgentProfileRef.current = {'), src.indexOf('myUrgentProfileRef.current = {') + 500);
  for (const field of ['availability: data.availability', 'availabilitySet:', 'pushOffHours:', 'maxDistance: data.maxDistance', 'price:', 'busySlots: data.busySlots', 'blocked:']) {
    assert.ok(mine.includes(field), `her own profile for the window carries ${field}`);
  }
});
