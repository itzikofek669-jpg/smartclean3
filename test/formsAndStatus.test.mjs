// What the forms and the booking buttons of both products ask before they save
// (24.12.2026): the shared files behind them. This test is the same in both.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { addressText } from '../.tsbuild/addressText.mjs';
import { addressGap, addressLeft, addressParts, addressTidy, addressTyped, addressWhole, doorOwner, postAddressGap, splitAddressLine, ADDRESS_GAP_TEXT } from '../.tsbuild/addressLine.mjs';
import * as price from '../.tsbuild/providerPrice.mjs';
import * as st from '../.tsbuild/statusChange.mjs';
import * as can from '../.tsbuild/missedCancels.mjs';
import * as chat from '../.tsbuild/chatPending.mjs';
import { within } from '../.tsbuild/within.mjs';
import { movedHour, openingMove, hoursToMoveTo } from '../.tsbuild/reschedulePick.mjs';
import { endDateOf } from '../.tsbuild/bookingSlot.mjs';
import { busyWindowOf, heldRequests } from '../.tsbuild/bookingActions.mjs';
import { signUpPlace, placeOnSave, ownPlace, findAddress, kmFromTown } from '../.tsbuild/townLookup.mjs';
import { CITY_COORDS as KNOWN } from '../.tsbuild/jobUtils.mjs';

// ── The address: enough of it to reach the door ──
const at = (o) => ({ street: '', city: '', floor: '', apt: '', isPrivate: false, ...o });

test('a booking needs a street with a number and a town, and in a building the floor and the flat', () => {
  assert.equal(addressGap(at({ street: 'הרצל 5', city: 'רמת גן', floor: '2', apt: '3' }), KNOWN), '');
  assert.equal(addressGap(at({ street: 'הרצל 5', city: 'רמת גן', isPrivate: true }), KNOWN), '');
  assert.equal(addressGap(at({ city: 'תל אביב', isPrivate: true }), KNOWN), 'street');
  assert.equal(addressGap(at({ street: 'תל אביב' }), KNOWN), 'street', 'a town typed as the street');
  assert.equal(addressGap(at({ street: 'הרצל', city: 'רמת גן', isPrivate: true }), KNOWN), 'number');
  assert.equal(addressGap(at({ street: 'הרצל 5', isPrivate: true }), KNOWN), 'town');
  assert.equal(addressGap(at({ street: 'הרצל 5', city: 'רמת גן' }), KNOWN), 'floor');
  assert.equal(addressGap(at({ street: 'הרצל 5', city: 'רמת גן', floor: 'קרקע' }), KNOWN), 'apt');
  assert.equal(addressGap(at({ street: 'הרצל 5', city: 'רמת גן', floor: 'קרקע', apt: 'ב' }), KNOWN), '', 'a flat with a letter');
  assert.equal(addressGap(at({}), KNOWN), 'street');
  for (const [street, city] of [['Herzl 5', 'Haifa'], ['улица Герцля 5', 'Хайфа'], ['شارع هرتسل 5', 'حيفا']])
    assert.equal(addressGap(at({ street, city, isPrivate: true }), KNOWN), '', street);
});

test('an older saved address is one line: read whole, and a full one is not sent back', () => {
  assert.equal(addressGap(at({ street: 'הרצל 5, רמת גן, קומה 2, דירה 3' }), KNOWN), '');
  assert.equal(addressGap(at({ street: 'הרצל 5, רמת גן (בית פרטי)' }), KNOWN), '');
  assert.equal(addressGap(at({ street: 'הרצל 5 רמת גן', isPrivate: true }), KNOWN), '', 'no comma');
  assert.equal(addressGap(at({ street: 'הרצל 5, רמת גן' }), KNOWN), 'floor', 'asked to complete it');
  assert.equal(addressGap(at({ street: 'קומה 2, דירה 3, רמת גן' }), KNOWN), 'street', 'a floor is no house number');
});

test('a saved line comes apart into the form, and goes back as it was', () => {
  const lines = ['הרצל 5, רמת גן, קומה 2, דירה 3', 'הרצל 5, רמת גן, בית פרטי', 'הרצל 5, רמת גן'];
  assert.deepEqual(addressParts(lines[0], KNOWN), at({ street: 'הרצל 5', city: 'רמת גן', floor: '2', apt: '3' }));
  assert.deepEqual(addressParts(lines[1], KNOWN), at({ street: 'הרצל 5', city: 'רמת גן', isPrivate: true }));
  assert.deepEqual(addressParts('הרצל 5, רמת גן (בית פרטי)', KNOWN), at({ street: 'הרצל 5', city: 'רמת גן', isPrivate: true }));
  assert.deepEqual(addressParts('רמת גן, הרצל 5', KNOWN), at({ street: 'הרצל 5', city: 'רמת גן' }));
  assert.deepEqual(addressParts('Herzl 5, Haifa, floor 2, apt 3', KNOWN), at({ street: 'Herzl 5', city: 'Haifa', floor: '2', apt: '3' }));
  assert.deepEqual(addressParts('Herzl 5, Haifa, 2nd floor', KNOWN), at({ street: 'Herzl 5', city: 'Haifa', floor: '2nd' }));
  assert.deepEqual(addressParts('Герцля 5, Хайфа, этаж 2, кв. 3', KNOWN), at({ street: 'Герцля 5', city: 'Хайфа', floor: '2', apt: '3' }));
  assert.deepEqual(addressParts('', KNOWN), at({})); assert.deepEqual(addressParts(undefined, KNOWN), at({}));
  for (const l of lines) assert.equal(addressWhole(addressParts(l, KNOWN)), l);
  // A street whose name only begins like the word for a flat keeps it.
  assert.equal(addressParts('Flathead 5, Haifa', KNOWN).street, 'Flathead 5');
  // The ground floor in its usual words, and a flat that is a letter: a whole
  // address was sent back to be filled in, with the floor in the street field.
  const ground = 'הרצל 5, רמת גן, קומת קרקע, דירה 1';
  assert.deepEqual(addressParts(ground, KNOWN), at({ street: 'הרצל 5', city: 'רמת גן', floor: 'קרקע', apt: '1' }));
  assert.equal(addressGap(at({ street: ground }), KNOWN), '');
  for (const [flat, apt] of [['דירה ב', 'ב'], ["דירה ב'", "ב'"], ['apt B', 'B'], ['кв. А', 'А']]) {
    const line = `הרצל 5, רמת גן, קומה 2, ${flat}`;
    assert.deepEqual(addressParts(line, KNOWN), at({ street: 'הרצל 5', city: 'רמת גן', floor: '2', apt }), flat);
    assert.equal(addressGap(at({ street: line }), KNOWN), '', flat);
  }
  assert.equal(addressParts('הרצל 5, רמת גן, קומה 2, דירה קטנה', KNOWN).apt, '', 'a word is not which flat');
});

// 31.12.2026: under a saved line that says both, the two fields stood empty, were filled in,
// and "…, קומה 3, דירה 8, קומה 3, דירה 8" was sent and kept as one more address.
test('the floor and the flat are said once, wherever they were written, in all seven languages', () => {
  const line = 'ביאליק 20, רמת גן, קומה 3, דירה 8';
  const door = at({ street: 'ביאליק 20', city: 'רמת גן', floor: '3', apt: '8' });
  assert.deepEqual(addressParts(`${line}, קומה 3, דירה 8`, KNOWN), door, 'kept so once: read once');
  assert.deepEqual(addressParts('ביאליק 20, רמת גן, קומה 3 דירה 8', KNOWN), door, 'with no comma between them');
  assert.equal(addressWhole(at({ street: 'ביאליק 20 רמת גן קומה 3 דירה 8' })), 'ביאליק 20 רמת גן, קומה 3, דירה 8');
  for (const lang of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
    const shown = addressText(line, lang), own = addressParts(shown, KNOWN);
    assert.deepEqual([own.floor, own.apt], ['3', '8'], shown);
    // The whole line in the street, and the same again in the fields under it.
    assert.deepEqual(addressParts(addressWhole(at({ street: shown, floor: '3', apt: '8' })), KNOWN), own, shown);
    assert.deepEqual(addressTidy(at({ street: shown })), { ...at({ floor: '3', apt: '8' }), street: [own.street, own.city].join(', ') }, shown);
  }
  // What the fields say stands over the line.
  assert.equal(addressWhole(at({ street: line, floor: '4', apt: '11' })), 'ביאליק 20, רמת גן, קומה 4, דירה 11');
  assert.deepEqual(addressTidy(at({ street: 'ביאליק 20', city: 'רמת גן, קומה 3, דירה 8' })), door);
  // A house said twice is said once, and a line that says which flat is not a house's.
  const house = 'הדקל 3, חריש, בית פרטי';
  assert.equal(addressWhole(at({ street: house, isPrivate: true })), house);
  assert.equal(addressWhole(at({ street: line, isPrivate: true })), line);
  assert.equal(addressWhole(at({ street: 'הדקל 3, קומה 2', city: 'חריש', isPrivate: true })), 'הדקל 3, קומה 2, חריש, בית פרטי');
  // Nothing to move: the very same, so a form knows there is nothing to do. A street is no floor.
  for (const p of [door, at({}), at({ street: 'שדרות התקומה 5', city: 'רמת גן' }), at({ street: 'Flathead 5', city: 'Haifa' })]) assert.equal(addressTidy(p), p);
});

/** The line rubbed out from its end and another written, letter by letter, as the one line of the app comes to its fields; and then the next of `lines`. `from`: what the form opened on. */
const byLetter = (p, lines, from = p) => {
  let now = p, on = [p.street, p.city].filter(Boolean).join(', ');
  const show = (x) => { on = x; now = addressTyped(now, splitAddressLine(x, KNOWN), from); };
  for (const line of [lines].flat()) {
    while (!line.startsWith(on)) show(on.slice(0, -1));
    while (on.length < line.length) show(line.slice(0, on.length + 1));
  }
  return now;
};

// 31.12.2026: over a saved address with floor 2 and flat 7 another was typed, with its own
// floor and flat; they were dropped from the line, and the new street went out with 2 and 7.
test('another address typed over a saved one goes out with the floor and the flat he typed, and a field changed after it stands', () => {
  const old = at({ street: 'הרצל 5', city: 'חיפה', floor: '2', apt: '7' });
  const type = (p, line) => byLetter(p, line, old);
  const sent = (p, line) => addressWhole(type(p, line));
  assert.equal(sent(old, 'ביאליק 20, רמת גן, קומה 3, דירה 8'), 'ביאליק 20, רמת גן, קומה 3, דירה 8');
  assert.equal(sent(old, 'ביאליק 20 קומה 3 דירה 8 רמת גן'), 'ביאליק 20, רמת גן, קומה 3, דירה 8');
  assert.equal(sent(old, 'ביאליק 20, רמת גן, קומה 3 דירה ב'), 'ביאליק 20, רמת גן, קומה 3, דירה ב');
  assert.equal(sent(old, 'ביאליק 20, רמת גן, בית פרטי'), 'ביאליק 20, רמת גן, בית פרטי');
  assert.equal(sent({ ...old, floor: '', apt: '', isPrivate: true }, 'ביאליק 20, רמת גן, קומה 3, דירה 8'), 'ביאליק 20, רמת גן, קומה 3, דירה 8');
  for (const lang of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
    const shown = addressText('ביאליק 20, רמת גן, קומה 3, דירה 8', lang), p = addressTyped(old, { street: shown }, old);
    assert.deepEqual([p.floor, p.apt], ['3', '8'], shown);
  }
  // The street alone, or the town, as the website's form and both profiles have them.
  assert.equal(addressWhole(addressTyped(old, { street: 'ביאליק 20, קומה 3, דירה 8' }, old)), 'ביאליק 20, חיפה, קומה 3, דירה 8');
  assert.equal(addressWhole(addressTyped(old, { city: 'חיפה, דירה 8' }, old)), 'הרצל 5, חיפה, קומה 2, דירה 8');
  // Changed in its field after the line, and the line touched again: the field was the last.
  const field = { ...type(old, 'ביאליק 20, רמת גן, קומה 3, דירה 8'), floor: '4', apt: '11' };
  assert.equal(addressWhole(addressTyped(field, { street: 'ביאליק 21', city: 'רמת גן, קומה 3, דירה 8' }, old)), 'ביאליק 21, רמת גן, קומה 4, דירה 11');
});

// 31.12.2026, seen on an Android phone: "ויצמן 5, חולון" over a saved floor 4 and flat 11 went out
// with them, under a list of suggestions that covered the fields.
test('the floor and the flat are of the building they came with: another street, number or town asks for them, a letter put right does not', () => {
  const saved = at({ street: 'סוקולוב 7', city: 'חולון', floor: '4', apt: '11' });
  const door = (line, from = saved) => { const p = byLetter(from, line, from); return [p.floor, p.apt]; };
  const kept = ['4', '11'], asked = ['', ''];
  for (const line of ['ויצמן 5, חולון', 'ויצמן 7, חולון', 'סוקולוב 9, חולון', 'סוקולוב 7א, חולון', 'סוקולוב 7, רמת גן', 'סוקולוב 7 רמת גן', 'ויצמן 5 חולון', 'סוקולוב, חולון', 'סוקולוב 20/8, חולון', '']) assert.deepEqual(door(line), asked, line);
  assert.equal(addressGap(byLetter(saved, 'ויצמן 5, חולון'), KNOWN), 'floor', 'and the form asks');
  // The same building: another spelling, a fuller name, the town without its comma or in another language, an entrance; and all of it rubbed out and written again.
  for (const line of ['סוקולב 7, חולון', 'שדרות סוקולוב 7, חולון', 'סוקולוב 7 חולון', 'סוקולוב 7, Holon', 'סוקולוב 7 כניסה ב, חולון', 'סוקולוב 7, חולון']) assert.deepEqual(door(line), kept, line);
  // Chosen from a list, all at once.
  const pick = (p, line) => { const x = addressTyped(p, splitAddressLine(line, KNOWN), saved); return [x.floor, x.apt]; };
  assert.deepEqual([pick(saved, 'ויצמן 5, חולון'), pick(saved, 'נחום סוקולוב 7, חולון')], [asked, kept]);
  // A saved one that is not whole is filled in, not written over: its floor and flat stand.
  assert.deepEqual(door('הרצל 5, חיפה', at({ street: 'הרצל', city: 'חיפה', floor: '2', apt: '7' })), ['2', '7']);
  assert.deepEqual(door('הרצל 5, חיפה', at({ street: 'הרצל 5', floor: '2', apt: '7' })), ['2', '7']);
  // What he filled in himself is of the address he is writing.
  const his = { ...byLetter(saved, 'ויצמן 5, חולון'), floor: '4', apt: '3' };
  assert.deepEqual([byLetter(his, 'ויצמן 15, חולון', saved), byLetter(his, 'סוקולוב 7, חולון', saved)].map((p) => [p.floor, p.apt]), [['4', '3'], ['4', '3']]);
  // The town in a field of its own, as on the website.
  const town = addressTyped(saved, { city: 'רמת גן' }, saved);
  assert.deepEqual([[town.floor, town.apt], ['ח', 'חולו', 'חולון'].reduce((p, city) => addressTyped(p, { city }, saved), saved)], [asked, saved]);
  // A house stays one: that is no floor, and it is lit where he sees it.
  const house = at({ street: 'הדקל 3', city: 'חריש', isPrivate: true });
  assert.equal(addressWhole(byLetter(house, 'ויצמן 5, חולון')), 'ויצמן 5, חולון, בית פרטי');
  // A door in words that are not read is no door of the saved one either: asked, never two floors in one address.
  for (const line of ['סוקולוב 7 קומת קרקע דירה 1, חולון', 'סוקולוב 7 קומה ראשונה דירה 1, חולון', 'ויצמן 5 קומת קרקע דירה 1, חולון']) {
    const p = byLetter(saved, line);
    assert.deepEqual([p.floor, p.apt, addressGap(p, KNOWN)], ['', '1', 'floor'], line);
  }
});

// 31.12.2026, found in review: "דירה 12" rubbed out letter by letter left a 1 in the field, nothing was asked, and it went out so.
test('a door written in the line and rubbed out again is said no more, and one in a line that a suggestion replaced stands', () => {
  const none = at({}), saved = at({ street: 'ביאליק 20', city: 'רמת גן', floor: '2', apt: '7' });
  for (const from of [none, saved]) {
    for (const door of ['קומה 3, דירה 12', 'קומה 11, דירה 12', 'קומה 3 דירה מספר 8', 'קומה 2, דירה ימנית', 'בית פרטי']) {
      for (const line of [`ביאליק 20, רמת גן, ${door}`, `ביאליק 20, ${door}, רמת גן`]) {
        const p = byLetter(from, [line, 'ביאליק 20', 'ביאליק 20, רמת גן']);
        assert.deepEqual([p.floor, p.apt, p.isPrivate, addressGap(p, KNOWN)], ['', '', false, 'floor'], line);
      }
    }
    // Put right, and not taken out.
    const p = byLetter(from, ['ביאליק 20, רמת גן, קומה 3, דירה 12', 'ביאליק 20, רמת גן, קומה 3, דירה 8']);
    assert.deepEqual([p.floor, p.apt], ['3', '8']);
  }
  const typed = byLetter(none, 'ביאליק 20 קומה 3 דירה 12');
  const pick = (line) => { const p = addressTyped(typed, splitAddressLine(line, KNOWN), none); return [p.floor, p.apt]; };
  assert.deepEqual([pick('ביאליק 20, רמת גן'), pick('שדרות ביאליק, רמת גן')], [['3', '12'], ['3', '12']]);
  // All of it marked, and another street begun over it: that door went with it.
  assert.deepEqual([pick('ו'), pick('')], [['', ''], ['', '']]);
});

// 31.12.2026, found in review before the release.
test('a floor and a flat he filled in are of the address that stood there then: another street asks again, its number or its town put right does not', () => {
  const none = at({}), saved = at({ street: 'הרצל 5', city: 'חיפה', floor: '2', apt: '7' }), house = at({ street: 'הדקל 3', city: 'חריש', isPrivate: true });
  const door = (p) => [p.floor, p.apt];
  // As the forms do it: written in the line, and then the two fields filled in under it.
  const filled = (from, line) => { const p = { ...byLetter(from, line, from), floor: '3', apt: '8', isPrivate: false }; return [p, doorOwner(p, from)]; };
  for (const from of [none, saved, house]) {
    const [p, owner] = filled(from, 'ביאליק 20, רמת גן');
    for (const line of ['ויצמן 5, חולון', 'ויצמן 20, רמת גן', 'הרצל 6, חיפה']) assert.deepEqual(door(byLetter(p, line, owner)), ['', ''], line);
    for (const line of ['ביאליק 22, רמת גן', 'ביאליק 2, רמת גן', 'ביאלק 20, רמת גן', 'ביאליק 20, חולון']) assert.deepEqual(door(byLetter(p, line, owner)), ['3', '8'], line);
    // There and back.
    assert.deepEqual(door(byLetter(p, ['ויצמן 5, חולון', 'ביאליק 20, רמת גן'], owner)), ['3', '8']);
    assert.deepEqual(door(byLetter(p, ['ויצמן 5, חולון', 'ביאליק 7, רמת גן'], owner)), ['', '']);
  }
  // Back on the first one, which he had left: asked, and never the floor and the flat of the second.
  const [p, owner] = filled(saved, 'ביאליק 20, רמת גן');
  assert.deepEqual(door(byLetter(p, 'הרצל 5, חיפה', owner)), ['', '']);
  // On the saved address itself a field put right is still of that building: its number written over asks for both.
  const right = { ...saved, floor: '3' };
  assert.deepEqual(door(byLetter(right, 'הרצל 9, חיפה', doorOwner(right, saved))), ['', '']);
  // Both filled in anew, and then the town and the street above them: they are of the address he comes to write.
  const moved = { ...saved, floor: '3', apt: '8' };
  assert.deepEqual(door(byLetter(moved, 'ביאליק 20, רמת גן', doorOwner(moved, saved))), ['3', '8']);
  assert.deepEqual(door(byLetter(addressTyped(moved, { city: 'רמת גן' }, doorOwner(moved, saved)), 'ביאליק 20, רמת גן', saved)), ['3', '8']);
  // A saved address that said none, and he filled it in: of that street.
  const short = at({ street: 'הרצל 5', city: 'חיפה' }), whole = { ...short, floor: '3', apt: '8' };
  assert.deepEqual(door(byLetter(whole, 'ויצמן 5, חולון', doorOwner(whole, short))), ['', '']);
  // Nothing filled in is nobody's.
  assert.equal(doorOwner(at({ street: 'ביאליק 20' }), saved), saved);
  assert.equal(doorOwner(none, none), none);
});

test('a flat rubbed out letter by letter does not come back by its first digit', () => {
  const none = at({}), at20 = at({ street: 'ביאליק 20', city: 'רמת גן' });
  let owner = none;
  for (const [floor, apt] of [['3', ''], ['3', '1'], ['3', '12'], ['', '12'], ['', '1'], ['', '']]) owner = doorOwner({ ...at20, floor, apt }, owner);
  const p = byLetter(at20, ['ביאליק 2', 'ביאליק 20, רמת גן'], owner);
  assert.deepEqual([p.floor, p.apt], ['', '']);
});

test('the name of a street he is writing put right keeps the floor and the flat he filled in for it, and another name does not', () => {
  const door = (first, second) => { const p = at({ street: `${first} 5`, city: 'חיפה', floor: '3', apt: '8' }), x = addressTyped(p, { street: `${second} 5` }, doorOwner(p, at({}))); return x.floor + x.apt; };
  for (const [a, b] of [['שד רוטשילד', 'שדרות רוטשילד'], ['ביאלקי', 'ביאליק'], ['סוקלב', 'סוקולוב'], ['דגם', 'דגן']]) assert.equal(door(a, b), '38', b);
  for (const [a, b] of [['הרצל', 'הדקל'], ['האלון', 'האורן'], ['דוד המלך', 'שאול המלך'], ['בן גוריון', 'בן יהודה'], ['ביאליק', 'ויצמן'], ['הגפן', 'הזית'], ['יצחק רבין', 'יצחק שמיר']]) {
    // The word that is before both of them is no part of the name.
    for (const kind of ['', 'רחוב ', "רח' ", 'שדרות ', 'דרך ', 'הרב ']) assert.equal(door(kind + a, kind + b), '', kind + b);
  }
  assert.equal(door('רחוב ביאלקי', 'רחוב ביאליק'), '38');
  // Rubbed out from its end to the word before it, and another written.
  const p = at({ street: 'רחוב הגפן 5', city: 'חיפה', floor: '3', apt: '8' });
  const x = byLetter({ ...p, city: '' }, 'רחוב הזית 12', doorOwner(p, at({})));
  assert.deepEqual([x.floor, x.apt], ['', '']);
});

test('a floor or a flat put right on the saved address is back with it, and not the one that was saved', () => {
  const saved = at({ street: 'הרצל 5', city: 'חיפה', floor: '2', apt: '7' });
  for (const his of [{ floor: '3', apt: '7' }, { floor: '2', apt: '9' }, { floor: '3', apt: '9' }]) {
    const p = { ...saved, ...his }, owner = doorOwner(p, saved);
    for (const lines of [['הרצל ', 'הרצל 5, חיפה'], ['', 'הרצל 5, חיפה']]) {
      const x = byLetter(p, lines, owner);
      assert.deepEqual([x.floor, x.apt], [his.floor, his.apt], JSON.stringify([his, lines]));
    }
  }
  // Untouched, it is the very same owner.
  assert.equal(doorOwner(saved, saved), saved);
});

// 31.12.2026: "ביאליק 20, נהלל" went out to floor 4, flat 11 of רמת גן: the town is not on our list.
test('a town that is not on the list is another town once it is left: the floor and the flat of the old one are asked for', async () => {
  const saved = at({ street: 'ביאליק 20', city: 'רמת גן', floor: '4', apt: '11' });
  const door = (p) => [p.floor, p.apt];
  const town = (p, name, owner) => ['', ...[...name].map((_, i) => name.slice(0, i + 1))].reduce((x, city) => addressTyped(x, { city }, owner), p);
  for (const name of ['נהלל', 'נחלת יהודה', 'מושב נהלל', 'Nahalal', 'Нахалаль']) {
    const typed = town(saved, name, saved);
    assert.deepEqual(door(typed), ['4', '11'], 'while it is written it may still become the saved one');
    const { at: left, of } = addressLeft(typed, saved);
    assert.deepEqual([door(left), left.city, addressGap(left, KNOWN)], [['', ''], name, 'floor'], name);
    // What he fills in now is of the new one, and stays: the same floor, or the very same door.
    for (const [floor, apt] of [['4', '2'], ['4', '11']]) {
      const half = { ...left, floor }, own = doorOwner(half, of), whole = { ...half, apt }, owner = doorOwner(whole, own);
      for (const p of [whole, town(whole, name, owner), addressTyped(whole, { street: 'ביאליק 22' }, owner)]) assert.deepEqual(door(addressLeft(p, owner).at), [floor, apt], name);
      assert.deepEqual(door(addressTyped(whole, { street: 'ויצמן 5' }, owner)), ['', ''], 'and another street asks again');
    }
    // As the app writes it, on one line, and as one that was offered and pressed.
    assert.deepEqual(door(addressLeft(byLetter(saved, `ביאליק 20, ${name}`), saved).at), ['', ''], name);
    assert.deepEqual(door(addressLeft(addressTyped(saved, splitAddressLine(`ביאליק 20, ${name}`, KNOWN), saved), saved).at), ['', ''], name);
  }
  // The same town by any of its names, a letter that slipped, or none yet: nothing is asked.
  for (const name of ['רמת גן', 'רמת-גן', 'Ramat Gan', 'Рамат-Ган', 'רמת ג', 'רמת גןן', '']) assert.deepEqual(door(addressLeft(town(saved, name, saved), saved).at), ['4', '11'], name);
  // Written in the line itself, or both filled in anew before the town: they are of the new one, the first time it is left and the second.
  for (const p of [byLetter(saved, 'ביאליק 20, נהלל, קומה 4, דירה 11'), { ...town({ ...saved, floor: '4', apt: '11' }, 'נהלל', saved), city: 'נהלל, קומה 4, דירה 11' }]) {
    const once = addressLeft(p, saved), twice = addressLeft(once.at, once.of);
    assert.deepEqual([door(once.at), addressWhole(twice.at)], [['4', '11'], 'ביאליק 20, נהלל, קומה 4, דירה 11']);
  }
  const anew = { ...saved, floor: '1', apt: '2' };
  assert.deepEqual(door(addressLeft(town(anew, 'נהלל', doorOwner(anew, saved)), doorOwner(anew, saved)).at), ['1', '2']);
  // A flat put right on the saved one is still the saved one's.
  const right = { ...saved, apt: '12' };
  assert.deepEqual(door(addressLeft(town(right, 'נהלל', doorOwner(right, saved)), doorOwner(right, saved)).at), ['', '']);
  // Filled in for the address he is writing: its town put right keeps them, as one on the list does. A house stays a house.
  const his = { ...saved, own: true };
  assert.deepEqual(door(addressLeft(town(saved, 'נהלל', his), his).at), ['4', '11']);
  const house = at({ street: 'הדקל 3', city: 'חריש', isPrivate: true });
  assert.deepEqual(addressLeft(town(house, 'נהלל', house), house).at, { ...house, city: 'נהלל' });
  // Left as it was, it is the very same object, with the very same owner.
  for (const from of [saved, house, at({}), at({ street: 'ביאליק 20', city: 'נהלל', floor: '1', apt: '2' })]) { const x = addressLeft(from, from); assert.ok(x.at === from && x.of === from, from.city); }
  // The profile writes the town in the reader's language, over one that is stored in Hebrew: no town is another one for that
  // (but טול כרם, which has a name to show and is not one of ours).
  const texts = await dictionary();
  let n = 0;
  for (const lang of Object.keys(texts)) for (const [he, shown] of Object.entries(texts[lang].cities ?? {}).filter(([he]) => he !== 'טול כרם')) {
    const from = { ...saved, city: he }, p = { ...saved, city: shown };
    assert.equal(addressLeft(p, from).at, p, `${lang}: ${he} / ${shown}`); n += 1;
  }
  assert.ok(n > 500, `${n}`);
});

// 1.1.2027: half a town's name rubbed out and the field left: the floor and the flat were to be filled in again.
test('half a town\'s name that is left is that town still: the floor and the flat stay, and the whole name has them', () => {
  const door = (p) => [p.floor, p.apt];
  for (const [city, ...halves] of [['רמת גן', 'רמת', 'רמ', 'ר'], ['ראשון לציון', 'ראשון', 'ראשון לצ'], ['רמת גן', 'Ramat', 'Рамат-'], ['נהלל', 'נה'], ['קריית אונו', 'קרית']]) for (const name of halves) {
    const saved = at({ street: 'ביאליק 20', city, floor: '4', apt: '11' });
    const { at: left, of } = addressLeft(addressTyped(saved, { city: name }, saved), saved);
    assert.deepEqual([door(left), left.city, of], [['4', '11'], name, saved], `${city} / ${name}`);
    assert.deepEqual(door(addressLeft(addressTyped(left, { city }, of), of).at), ['4', '11'], `${city}, whole again`);
    // And another town written after it is another town.
    for (const next of ['חולון', 'נהריה', 'עין חרוד']) assert.deepEqual(door(addressLeft(addressTyped(left, { city: next }, of), of).at), ['', ''], next);
  }
  // A town that is the beginning of another one's name is a town; so is one that only ends like it.
  for (const [city, other] of [['מודיעין עילית', 'מודיעין'], ['קריית גת', 'גת'], ['רמת גן', 'רמת נגב']]) {
    const saved = at({ street: 'ביאליק 20', city, floor: '4', apt: '11' });
    assert.deepEqual(door(addressLeft(addressTyped(saved, { city: other }, saved), saved).at), ['', ''], `${city} / ${other}`);
  }
});

test('a floor written over a saved house is a building, whose flat is asked for; back on the house it is one again', () => {
  const house = at({ street: 'הדקל 3', city: 'חריש', isPrivate: true });
  const p = byLetter(house, 'ביאליק 20, רמת גן, קומה 3');
  assert.deepEqual([p.isPrivate, p.floor, addressGap(p, KNOWN)], [false, '3', 'apt']);
  const back = byLetter(house, ['ביאליק 20, רמת גן, בית פרטי', 'הדקל 3, חריש'], house);
  assert.deepEqual([back.isPrivate, addressGap(back, KNOWN)], [true, '']);
  assert.equal(addressWhole(byLetter(house, ['ביאליק 20, רמת גן, קומה 3, דירה 8', 'הדקל 3, חריש'], house)), 'הדקל 3, חריש, בית פרטי');
});

test('an offered address of about the same length leaves the floor and the flat that were written in the line', () => {
  const none = at({}), typed = byLetter(none, 'דיזנגוף 50 קומה 3 דירה 8');
  for (const line of ['דיזנגוף 50, תל אביב-יפו', 'דיזנגוף 50, תל אביב', 'דיזנגוף 50, רמת גן']) {
    const p = addressTyped(typed, splitAddressLine(line, KNOWN), none);
    assert.deepEqual([p.floor, p.apt], ['3', '8'], line);
  }
});

test('a town written after the floor or the flat, with no comma, is the town', () => {
  const whole = at({ street: 'הרצל 5', city: 'חיפה', floor: '2', apt: '3' });
  for (const line of ['הרצל 5 קומה 2 דירה 3 חיפה', 'הרצל 5, קומה 2, דירה 3 חיפה', 'הרצל 5 קומה 2 חיפה דירה 3', 'הרצל 5, חיפה, קומה 2, דירה 3 חיפה']) {
    assert.deepEqual(addressParts(line, KNOWN), whole, line);
    assert.equal(addressGap(at({ street: line }), KNOWN), '', line);
    assert.equal(addressWhole(at({ street: line })), 'הרצל 5, חיפה, קומה 2, דירה 3', line);
  }
  assert.deepEqual(addressParts('Herzl 5 floor 2 apt 3 Tel Aviv', KNOWN), at({ street: 'Herzl 5', city: 'Tel Aviv', floor: '2', apt: '3' }));
  assert.deepEqual(addressParts('הרצל 5 קומת קרקע דירה א באר שבע', KNOWN).apt, 'א');
  // A name on the door that is a town's too, and a town that is said already, are left alone.
  assert.equal(addressParts('הרצל 5, קומה 2, דירה 5 עומר', KNOWN).apt, '5 עומר');
  assert.deepEqual(addressParts('הרצל 5, רמת גן, קומה 2, דירה 3 חיפה', KNOWN), at({ street: 'הרצל 5', city: 'רמת גן', floor: '2', apt: '3 חיפה' }));
  assert.equal(addressWhole(at({ street: 'הרצל 5, דירה 3 חיפה', city: 'רמת גן' })), 'הרצל 5, רמת גן, דירה 3 חיפה');
  // The board takes what it took: a town at the end of the line.
  assert.deepEqual(['הרצל 5 קומה 2 דירה 3 חיפה', 'הרצל 5 קומה 2 דירה 3'].map((l) => postAddressGap(l, KNOWN)), ['', 'town']);
});

test('a post on the board: a street with a number, and a town', () => {
  for (const ok of ['הרצל 5, חיפה', 'הרצל 5 חיפה', 'חיפה, הרצל 5', 'Herzl 5, Haifa', 'הרצל 5, רמת גן, קומה 2, דירה 3']) assert.equal(postAddressGap(ok, KNOWN), '', ok);
  for (const bad of ['חיפה', 'תל אביב', '', undefined, 'רמת גן, קומה 2, דירה 3', 'חיפה 3303101', 'הרצל, חיפה', 'א 1']) assert.equal(postAddressGap(bad, KNOWN), 'number', String(bad));
  assert.equal(postAddressGap('הרצל 5', KNOWN), 'town');
});

// ── Prices ──
const REG = 'ניקיון רגיל'; const WIN = 'ניקוי חלונות'; const OFF = 'ניקיון משרדים';

test('one price for a provider everywhere, and none is a dash, never cheap', () => {
  assert.equal(price.shownPrice({ price: 90, servicePricing: { [WIN]: 60 } }), 90);
  assert.equal(price.shownPrice({ price: 0, servicePricing: { [WIN]: 150, [OFF]: 120 } }), 120);
  assert.equal(price.shownPrice({ price: '80' }), 80, 'older builds wrote it as text');
  for (const none of [{}, { price: 0 }, { price: null, servicePricing: { [WIN]: 0 } }, { price: 'x', servicePricing: ['x'] }, { price: 1e999 }, { price: -5 }, null, undefined]) {
    assert.equal(price.shownPrice(none), null);
    assert.equal(price.withinMaxPrice(none, 100), false, 'not within any limit');
    assert.equal(price.withinMaxPrice(none, 0), true, 'no limit: in the list');
  }
  assert.equal(price.withinMaxPrice({ servicePricing: { [WIN]: 150 } }, 100), false);
  assert.equal(price.withinMaxPrice({ price: 100 }, '100'), true);
  assert.deepEqual([{}, { price: 90 }, { price: 50 }, { servicePricing: { [WIN]: 70 } }].sort(price.cheaperFirst).map(price.shownPrice), [50, 70, 90, null]);
});

test('a booking is priced by the services chosen, or is not sent', () => {
  const her = { price: 80, servicePricing: { [WIN]: 150, [OFF]: 60 } };
  assert.equal(price.bookingRate(her, [WIN]), 150);
  assert.equal(price.bookingRate(her, [REG]), 80, 'no price of its own: the general one');
  assert.equal(price.bookingRate(her, [OFF, REG]), 80, 'the dearest of them');
  assert.equal(price.bookingRate({ price: 0, servicePricing: { [WIN]: 150 } }, [WIN]), 150);
  assert.equal(price.bookingRate({ price: 0, servicePricing: { [WIN]: 150 } }, [REG]), null);
  assert.equal(price.bookingRate({}, [REG]), null); assert.equal(price.bookingRate(her, []), null); assert.equal(price.bookingRate(null, [REG]), null);
});

test('sign-up: a price for each service chosen, and the missing one by name', () => {
  assert.equal(price.unpricedService([WIN], { [WIN]: '150' }), '', 'windows alone: nothing is asked of the regular cleaning');
  assert.equal(price.unpricedService([WIN, REG], { [WIN]: '150' }), REG);
  assert.equal(price.unpricedService([WIN], { [REG]: '70' }), WIN);
  assert.equal(price.unpricedService([WIN], { [WIN]: '  ' }), WIN); assert.equal(price.unpricedService([WIN], undefined), WIN);
  // A regular price typed and then unchosen is not saved as hers.
  assert.deepEqual(price.pricesToSave([WIN], { [WIN]: '150', [REG]: '70' }), { price: 150, servicePricing: { [WIN]: 150 } });
  assert.deepEqual(price.pricesToSave([WIN, REG], { [WIN]: '150', [REG]: '70' }), { price: 70, servicePricing: { [WIN]: 150, [REG]: 70 } });
  assert.deepEqual(price.pricesToSave([OFF, WIN], { [WIN]: '150', [OFF]: '90' }), { price: 90, servicePricing: { [OFF]: 90, [WIN]: 150 } }, 'the first she chose');
  assert.deepEqual(price.pricesToSave([], { [WIN]: '150' }), { price: 150, servicePricing: { [WIN]: 150 } });
});

// 25.12.2026: the lowest price a provider may write is ₪36. One stored before it
// is shown, found and booked as it stands.
test('₪36 is the lowest price that may be written, and one stored before stays what it is', () => {
  assert.deepEqual([price.PRICE_MIN, price.PRICE_MAX], [36, 500]);
  for (const [v, low] of [[35, true], ['30', true], [35.99, true], [36, false], ['36', false], [500, false], [0, false], ['', false], [undefined, false], ['x', false]]) assert.equal(price.belowMin(v), low, String(v));
  const old = { price: 30, servicePricing: { [WIN]: 32 } };
  assert.deepEqual([price.shownPrice(old), price.withinMaxPrice(old, 31), price.bookingRate(old, [WIN]), price.bookingRate(old, [REG])], [30, true, 32, 30]);
  assert.deepEqual(price.openedPrices(old, [WIN, REG]), { [WIN]: '32', [REG]: '30' });
});

// Stored by the old sign-up, which asked everybody for the price of a regular
// cleaning: she does only windows, and ₪80 stood beside a service she never offered.
test('editing: a service with no price of its own stands at the general one, and never takes another\'s', () => {
  const WASH = 'שטיפת רכב';
  const her = { price: 80, servicePricing: { [REG]: 80 } };
  const opened = { chosen: [WIN], prices: price.openedPrices(her, [WIN]) };
  assert.equal(opened.prices[WIN], '80', 'what a client pays for her windows today');
  assert.equal(price.bookingRate(her, [WIN]), 80);
  assert.deepEqual(price.priceEdit(opened, opened), { touched: false, gap: false }, 'a form nobody touched writes nothing');
  // She adds car washing at ₪200: her windows stay at ₪80.
  const now = { chosen: [WIN, WASH], prices: { ...opened.prices, [WASH]: '200' } };
  assert.equal(price.priceEdit(now, opened).touched, true);
  const saved = price.pricesToSave(now.chosen, now.prices);
  assert.deepEqual(saved, { price: 80, servicePricing: { [WIN]: 80, [WASH]: 200 } });
  assert.equal(price.bookingRate(saved, [WIN]), 80); assert.equal(price.bookingRate(saved, [WASH]), 200);
  // The same with the general price alone, and no map at all.
  assert.deepEqual(price.openedPrices({ price: 120 }, [WIN]), { [WIN]: '120' });
  assert.deepEqual(price.openedPrices({ price: 120 }, []), { [REG]: '120' }, 'no service chosen: as before');
  assert.deepEqual(price.openedPrices({ price: 90, servicePricing: { [WIN]: 60, [OFF]: null } }, [REG, WIN, OFF]), { [REG]: '90', [WIN]: '60', [OFF]: '90' });
  assert.deepEqual(price.openedPrices({ price: 0 }, [WIN]), {}); assert.deepEqual(price.openedPrices(null, [WIN]), {});
  // Emptied, with the service left on: said by its name, and not saved at the windows' price.
  assert.equal(price.unpricedService([WIN, REG], { [WIN]: '120', [REG]: '' }), REG);
});

test('editing: prices are checked only when she touched them, and cleared ones stop the save', () => {
  const was = { chosen: [REG, WIN], prices: { [REG]: '70', [WIN]: 150 } };
  assert.deepEqual(price.priceEdit(was, was), { touched: false, gap: false });
  assert.deepEqual(price.priceEdit({ chosen: [WIN, REG], prices: { [REG]: 70, [WIN]: '150' } }, was), { touched: false, gap: false }, 'the same, in another order and type');
  assert.deepEqual(price.priceEdit({ ...was, prices: { [REG]: '', [WIN]: '' } }, was), { touched: true, gap: true });
  assert.deepEqual(price.priceEdit({ ...was, prices: { [REG]: '80', [WIN]: 150 } }, was), { touched: true, gap: false });
  assert.deepEqual(price.priceEdit({ chosen: [WIN], prices: was.prices }, was), { touched: true, gap: false });
  // Stored with no price since the old days: a new phone number is saved with nothing asked.
  assert.deepEqual(price.priceEdit({ chosen: [REG], prices: {} }, { chosen: [REG], prices: {} }), { touched: false, gap: false });
});

// ── A press that did not go through ──
test('inside the transaction: as it was, already so, or something else happened', () => {
  assert.equal(st.changeStep({ status: 'pending' }, 'pending', 'confirmed'), 'write');
  assert.equal(st.changeStep({ status: 'confirmed' }, 'pending', 'confirmed'), 'done', 'the late first press landed: a second one is harmless');
  assert.equal(st.changeStep({ status: 'cancelled' }, 'pending', 'confirmed'), 'moved');
  assert.equal(st.changeStep(null, 'pending', 'confirmed'), 'moved');
});

test('what is said: no reception, changed meanwhile, or the screen\'s own words', async () => {
  const err = (code, message = '') => Object.assign(new Error(message), { code });
  assert.equal(st.notSavedText(err('unavailable')), 'stNoNet');
  assert.equal(st.notSavedText(err('firestore/unavailable')), 'stNoNet');
  assert.equal(st.notSavedText(err('', 'Failed to get document because the client is offline.')), 'stNoNet');
  assert.equal(st.notSavedText(err('permission-denied')), '');
  assert.equal(st.notSavedText(err('permission-denied'), false), 'stNoNet', 'the browser knows it is offline');
  assert.equal(st.notSavedText(undefined), '');
  assert.equal(st.notSavedText(new st.BookingMovedError('cancelled'), false), 'stMovedCancelled');
  assert.equal(st.notSavedText(new st.BookingMovedError('confirmed')), 'stMovedApproved');
  assert.equal(st.notSavedText(new st.BookingMovedError('done')), 'stMovedOther');
  // The wait itself, as the plain writes use it.
  const late = await within(20, new Promise(() => {})).catch((e) => e);
  assert.equal(st.notSavedText(late), 'stNoNet');
  assert.equal(await within(1000, Promise.resolve(5)), 5);
});

// ── Cancellations the provider was not told about ──
test('missed cancellations: the first run keeps quiet, later ones are told once', () => {
  const NOW = new Date('2026-12-24T08:00:00+02:00');
  const b = (o) => ({ id: 'x', status: 'cancelled', cancelledBy: 'client', cancelledAt: '2026-12-24T01:00:00.000Z', bookingDate: '2026-12-25', startTime: '10:00', ...o });
  const rows = [
    b({ id: 'a' }), b({ id: 'b', cancelledBy: 'admin', cancelledAt: '2026-12-24T03:00:00.000Z' }),
    b({ id: 'mine', cancelledBy: 'cleaner' }), b({ id: 'past', bookingDate: '2026-12-23' }), b({ id: 'today-past', bookingDate: '2026-12-24', startTime: '07:30' }),
    b({ id: 'edited', replacedBy: 'n' }), b({ id: 'live', status: 'confirmed' }), b({ id: 'odd', bookingDate: undefined }),
    b({ id: 's2', seriesCancel: 'K', bookingDate: '2027-01-08' }), b({ id: 's1', seriesCancel: 'K', bookingDate: '2027-01-01' }),
  ];
  const first = can.missedCancels(rows, null, NOW);
  assert.deepEqual(first.tell, []);
  assert.deepEqual([...first.seen].sort(), ['a', 'b', 's1', 's2']);
  const next = can.missedCancels(rows, [], NOW);
  assert.deepEqual(next.tell.map((g) => g.map((x) => x.id)), [['a'], ['b'], ['s1', 's2']], 'the soonest cleaning first; a series is one window, by date');
  assert.equal(next.more, 0);
  assert.deepEqual(can.missedCancels(rows, next.seen, NOW).tell, [], 'once');
  assert.deepEqual(can.missedCancels([...rows, b({ id: 'n' })], next.seen, NOW).tell.map((g) => g[0].id), ['n']);
  // The stored list: read, broken, capped.
  assert.equal(can.readCancelSeen(null), null); assert.equal(can.readCancelSeen('{'), null); assert.equal(can.readCancelSeen('{"a":1}'), null);
  assert.deepEqual(can.readCancelSeen('["a",5]'), ['a', '5']); assert.deepEqual(can.readCancelSeen('[]'), []);
  assert.deepEqual(can.addCancelSeen(['a'], ['n', 'a']), ['a', 'n']); assert.deepEqual(can.addCancelSeen(null, ['n']), ['n']);
  assert.match(can.cancelSeenKey('Ab1'), /^[A-Za-z0-9._-]+$/);
});

test('missed cancellations: one client cannot fill the screen, hide another\'s, or bring them back', () => {
  const NOW = new Date('2026-12-24T08:00:00+02:00');
  const b = (o) => ({ id: 'x', status: 'cancelled', cancelledBy: 'client', cleanerId: 'me', clientUid: 'spam', cancelledAt: '2026-12-24T01:00:00.000Z', bookingDate: '2026-12-25', startTime: '07:00', ...o });
  const spam = Array.from({ length: 260 }, (_, i) => b({ id: `s${i}` }));
  const real = [b({ id: 'r1', clientUid: 'dana', bookingDate: '2026-12-28' }), b({ id: 'r2', clientUid: 'miri', bookingDate: '2026-12-27' })];
  const got = can.missedCancels([...spam, ...real], [], NOW);
  assert.equal(got.tell.length, can.MISSED_WINDOWS);
  assert.deepEqual(got.tell.map((g) => g[0].clientUid).sort(), ['dana', 'miri', 'spam'], 'each client\'s first before anyone\'s second');
  assert.equal(got.more, 259);
  // Two hundred were kept and the other sixty came back at every opening.
  const again = can.missedCancels([...spam, ...real], got.seen, NOW);
  assert.deepEqual([again.tell, again.more], [[], 0]);
  assert.deepEqual([...again.seen].sort(), [...got.seen].sort());
  // What is no longer ahead goes from the list in time; what is ahead never does.
  const old = Array.from({ length: 500 }, (_, i) => `o${i}`);
  const kept = can.missedCancels([...spam, ...real], [...real.map((x) => x.id), ...old], NOW).seen;
  assert.equal(kept.length, 200 + 262); assert.ok(kept.includes('r1') && kept.includes('o499') && !kept.includes('o0'));
  // A visit of a series is a booking of its own in the number.
  const series = Array.from({ length: 4 }, (_, k) => [0, 1].map((i) => b({ id: `k${k}-${i}`, seriesCancel: `K${k}` }))).flat();
  assert.deepEqual([can.missedCancels(series, [], NOW).tell.length, can.missedCancels(series, [], NOW).more], [3, 2]);
  // `replacedBy` on a job she holds is no edit: the rules let its client write it, and the cancellation was silent.
  assert.equal(can.missedCancels([b({ id: 'q', replacedBy: 'x' })], [], NOW).tell.length, 1);
  assert.equal(can.missedCancels([b({ id: 'q', replacedBy: 'x', cleanerId: '' })], [], NOW).tell.length, 0);
});

// ── A message that has not left ──
test('waiting to be sent: after two seconds, and gone once it is sent', () => {
  const t0 = Date.parse('2026-12-24T08:00:00.000Z');
  const m = { pending: true, createdAt: '2026-12-24T08:00:00.000Z' };
  assert.equal(chat.waitsToSend(m, t0 + 500), false);
  assert.equal(chat.waitsToSend(m, t0 + 2000), true);
  assert.equal(chat.waitsToSend({ ...m, pending: false }, t0 + 60000), false);
  assert.equal(chat.waitsToSend({ createdAt: m.createdAt }, t0 + 60000), false);
  assert.equal(chat.waitsToSend(m, t0 - 60000), true, 'the clock moved back');
  assert.equal(chat.waitsToSend({ pending: true }, t0), true);
  assert.equal(chat.nextWaitIn([m, { pending: false, createdAt: m.createdAt }], t0 + 500), 1500);
  assert.equal(chat.nextWaitIn([m], t0 + 2500), null); assert.equal(chat.nextWaitIn([], t0), null);
  assert.equal(chat.anyPending([{ pending: false }, m]), true); assert.equal(chat.anyPending([{}]), false);
});

// ── The hour the "move" window shows ──
const day = (date, hours, busy = []) => ({ date, works: true, hours: hours.map((time) => ({ time, busy: busy.includes(time) })) });
const H = ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00'];

test('moving a cleaning: its own hour on another day, else the nearest free one, never the first of the day', () => {
  const m = { ownDate: '2026-12-28', ownTime: '10:00' };
  assert.equal(movedHour(day('2026-12-29', H), m), '10:00');
  assert.equal(movedHour(day('2026-12-29', H, ['10:00']), m), '09:00', 'the nearest, the earlier of two');
  assert.equal(movedHour(day('2026-12-29', H, ['09:00', '10:00']), m), '11:00');
  assert.equal(movedHour(day('2026-12-28', H), m), '', 'its own day: nothing until he picks');
  assert.equal(hoursToMoveTo(day('2026-12-28', H), m).includes('10:00'), false);
  assert.equal(movedHour(day('2026-12-29', H), { ...m, chosen: '12:00' }), '12:00', 'the hour he picked himself');
  assert.equal(movedHour(day('2026-12-29', H, ['12:00']), { ...m, chosen: '12:00' }), '10:00', 'taken there: back to its own');
  assert.equal(movedHour(day('2026-12-29', H, H), m), '', 'never a taken hour');
  assert.deepEqual(openingMove([day('2026-12-28', H), day('2026-12-29', H)], m), { date: '2026-12-28', time: '' });
  assert.deepEqual(openingMove([day('2026-12-28', H, H), day('2026-12-29', H)], m), { date: '2026-12-29', time: '10:00' });
  assert.equal(openingMove([], m), null);
  // Answering with another time: from the hour that was asked for.
  const answer = { ...m, askedDate: '2026-12-29', askedTime: '11:00' };
  assert.equal(movedHour(day('2026-12-29', H), answer), '10:00', 'not the very one asked for');
  assert.equal(movedHour(day('2026-12-30', H), answer), '11:00');
});

test('an offer of another time: an hour picked by hand is kept over a day on which it is taken', () => {
  const src = readFileSync(new URL('../lib/SeriesUI.tsx', import.meta.url), 'utf8');
  const made = src.match(/const from: MoveFrom = useMemo\(\n\s+(\(\) => \(\{[^\n]+\}\)),\n/)[1];
  const asked = { ownDate: '2026-12-28', ownTime: '10:00', askedDate: '2026-12-29', askedTime: '11:00' };
  const from = (time, picked) => new Function('ownDate', 'ownTime', 'askedDate', 'askedTime', 'time', 'picked', `return (${made})();`)(asked.ownDate, asked.ownTime, asked.askedDate, asked.askedTime, time, picked);
  const [busy, free] = [day('2026-12-30', H, ['08:00']), day('2026-12-31', H)];
  const passed = movedHour(busy, from('08:00', '08:00'));
  assert.equal(passed, '11:00', 'taken there: the nearest to what was asked for');
  assert.equal(movedHour(free, from(passed, '08:00')), '08:00', 'the next day gave the nearest again, and his own hour was gone');
  assert.equal(movedHour(free, from('10:00', '')), '10:00', 'with none picked, the hour the window shows, as before');
});

test('how far she travels: the same choices in the sign-up of both products', () => {
  // 15 was the website's alone, and 200, "no limit", the app's (1.1.2027). Nobody's list takes more.
  const src = readFileSync(new URL('../app/register.tsx', import.meta.url), 'utf8');
  assert.ok(/\{\[5, 10, 15, 20, 30, 50, 200\]\.map\(\(?km\)? => \(/.test(src) && /km === 200 \? t\.noLimit : /.test(src));
});

// ── A length no day holds ──
test('a booking of an impossible length has no end, and nothing throws', () => {
  for (const hours of [1e308, Infinity]) {
    const b = { bookingDate: '2026-12-28', startTime: '10:00', hours };
    const end = endDateOf(b);
    assert.ok(end === null || Number.isFinite(end.getTime()), String(hours));
    assert.doesNotThrow(() => busyWindowOf(b));
  }
  assert.equal(busyWindowOf({ bookingDate: 'x', startTime: 'y', hours: 2 }), null);
  assert.ok(busyWindowOf({ bookingDate: '2026-12-28', startTime: '10:00', hours: 2 }));
});

// ── Where a provider and a client are: by the address, not by the phone ──
const TOWN = { lat: 32.082, lng: 34.813 };                 // רמת גן
const PHONE = { lat: 32.794, lng: 34.989 };                // חיפה
const answer = (lng, lat) => ({ features: [{ properties: { countrycode: 'IL', osm_key: 'building', osm_value: 'yes', type: 'house', street: 'הרצל', housenumber: '5', city: 'רמת גן', name: '' }, geometry: { coordinates: [lng, lat] } }] });
const withFetch = async (json, fn) => {
  const real = globalThis.fetch; let asked = 0;
  globalThis.fetch = async () => { asked++; if (!json) throw new Error('down'); return { ok: true, json: async () => json }; };
  try { return [await fn(), asked]; } finally { globalThis.fetch = real; }
};
const HERE = { address: 'הרצל 5, רמת גן', town: 'רמת גן', listed: TOWN };

test('sign-up: her street, else her town; the phone only when there is no such town', async () => {
  let phone = 0;
  const device = async () => { phone++; return PHONE; };
  assert.deepEqual((await withFetch(answer(34.8021, 32.0853), () => signUpPlace({ ...HERE, device })))[0], { lat: 32.0853, lng: 34.8021 });
  assert.deepEqual((await withFetch(null, () => signUpPlace({ ...HERE, device })))[0], TOWN, 'the map service is down: her town');
  assert.equal(phone, 0, 'the phone was not asked');
  assert.deepEqual((await withFetch(null, () => signUpPlace({ address: 'שום מקום 5', town: '', listed: null, device })))[0], PHONE);
  assert.equal((await withFetch(null, () => signUpPlace({ address: 'שום מקום 5', town: '', device: async () => ({ lat: 48.8, lng: 2.3 }) })))[0], null, 'abroad is no place of work');
  assert.equal((await withFetch(null, () => signUpPlace({ address: 'שום מקום 5', town: '', device: async () => { throw new Error('refused'); } })))[0], null);
});

test('sign-up from a village no table lists: "no answer" is not "not found"', async () => {
  const village = { address: 'משק 14, מושב כרמיה', town: 'מושב כרמיה', listed: null, device: async () => PHONE };
  // Asked again once, and then the device's place is said to be one nobody checked.
  const [at, asked] = await withFetch(null, () => signUpPlace(village));
  assert.deepEqual(at, { ...PHONE, unsure: true });
  assert.equal(asked, 4, 'both services, twice');
  // They answered, and do not know it: the device, as before, and nothing more to check.
  const [known, once] = await withFetch({ features: [] }, () => signUpPlace(village));
  assert.deepEqual(known, PHONE);
  assert.equal(once, 2);
  // Silent the first time only.
  const real = globalThis.fetch; let n = 0;
  globalThis.fetch = async () => { if (n++ < 2) throw new Error('down'); return { ok: true, json: async () => ({ features: [{ properties: { countrycode: 'IL', osm_key: 'place', osm_value: 'village' }, geometry: { coordinates: [34.54, 31.6] } }] }) }; };
  try { assert.deepEqual(await signUpPlace(village), { lat: 31.6, lng: 34.54 }); } finally { globalThis.fetch = real; }
});

test('saving a profile: the position moves only with the address', async () => {
  const stored = { lat: 32.0853, lng: 34.8021 };
  const save = (o, json = null) => withFetch(json, () => placeOnSave({ ...HERE, stored, moved: false, ...o }));
  assert.deepEqual(await save({}), [{ place: 'keep', say: '' }, 0], 'a price alone: nothing is even looked up');
  assert.deepEqual((await save({ moved: true }, answer(34.82, 32.09)))[0], { place: { lat: 32.09, lng: 34.82 }, say: '' });
  assert.deepEqual((await save({ moved: true }))[0], { place: 'keep', say: 'town' }, 'only the town is found, and she is in it');
  assert.deepEqual((await save({ moved: true, stored: PHONE }))[0], { place: TOWN, say: 'town' }, 'moved to another town');
  assert.deepEqual((await save({ moved: true, address: 'שום מקום 5', town: '', listed: null }))[0], { place: 'clear', say: 'none' });
  assert.deepEqual((await save({ stored: null }))[0], { place: TOWN, say: '' }, 'none was saved');
  // Placed by the phone at sign-up, forty miles from her own address: put right quietly.
  assert.deepEqual((await save({ stored: PHONE }, answer(34.8021, 32.0853)))[0], { place: { lat: 32.0853, lng: 34.8021 }, say: '' });
  assert.ok(kmFromTown(PHONE, TOWN) > 15); assert.equal(kmFromTown(null, TOWN), null);
});

test('a town nobody lists: a position is lost only when the maps answered, and she moved', async () => {
  const stored = { lat: 32.69, lng: 35.197 };
  const nahalal = { address: 'משק 5, מושב נהלל', town: 'מושב נהלל', listed: null, stored, moved: true };
  // `answers`: what each service does — null: down; a number: that status; else its answer.
  const save = async (o, answers) => {
    const real = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const a = answers[String(url).includes('photon') ? 0 : 1];
      if (a === null) throw new Error('down');
      return typeof a === 'number' ? { ok: false, status: a, json: async () => ({}) } : { ok: true, json: async () => a };
    };
    try { return await placeOnSave({ ...nahalal, ...o }); } finally { globalThis.fetch = real; }
  };
  const none = [{ features: [] }, []];
  for (const down of [[null, null], [429, 503], [{ features: [] }, null], [null, []]]) {
    assert.deepEqual(await save({ townBefore: 'מושב נהלל' }, down), { place: 'keep', say: '' }, `no answer, the same town: ${JSON.stringify(down)}`);
    // Another town, and nobody to ask: the place is still the old town's. Said, and marked (24.12.2026).
    assert.deepEqual(await save({ townBefore: 'חיפה' }, down), { place: 'keep', say: 'unchecked', unsure: 'moved' }, JSON.stringify(down));
    assert.deepEqual(await save({ stored: null }, down), { place: 'keep', say: 'unchecked', unsure: 'moved' });
  }
  // Marked: looked up again by the next save, whatever was changed in it, and when the profile is opened.
  const later = { moved: false, townBefore: 'מושב נהלל' };
  assert.deepEqual(await save({ ...later, unsure: 'moved' }, [null, null]), { place: 'keep', say: '', unsure: 'moved' }, 'still no answer: the mark stays, and nothing is said again');
  const here = { features: [{ properties: { countrycode: 'IL', osm_key: 'place', osm_value: 'village' }, geometry: { coordinates: [35.3, 32.9] } }] };
  assert.deepEqual(await save({ ...later, unsure: 'moved' }, [here, []]), { place: { lat: 32.9, lng: 35.3 }, say: '' }, 'found: put right, and the mark goes');
  assert.deepEqual(await save({ ...later, unsure: 'moved' }, none), { place: 'clear', say: 'none' }, 'the maps do not know it: the old town\'s place is not hers');
  assert.deepEqual(await save({ ...later, unsure: 'device' }, none), { place: 'keep', say: '' }, 'signed up there by her device: nothing better is known');
  assert.deepEqual(await save(later, none), { place: 'keep', say: '' }, 'no mark: an old profile is left alone');
  assert.deepEqual(await save({ townBefore: 'מושב נהלל' }, none), { place: 'keep', say: 'none' }, 'the same town: only the rest of the line was changed');
  assert.deepEqual(await save({ townBefore: 'חיפה' }, none), { place: 'clear', say: 'none' }, 'another town: the old place is wrong');
  assert.deepEqual(await save({}, none), { place: 'clear', say: 'none' });
  assert.deepEqual(await save({ also: async () => ({ lat: 32.7, lng: 35.2 }) }, [null, null]), { place: { lat: 32.7, lng: 35.2 }, say: '' }, 'the phone knew');
});

test('a client\'s own place: the address in its town, else the town, else what is saved', async () => {
  assert.deepEqual((await withFetch(answer(34.8021, 32.0853), () => ownPlace({ ...HERE, saved: PHONE })))[0], { lat: 32.0853, lng: 34.8021 });
  assert.deepEqual((await withFetch(null, () => ownPlace({ ...HERE, saved: PHONE })))[0], TOWN);
  assert.deepEqual((await withFetch(null, () => ownPlace({ address: 'הרצל 5', town: '', saved: PHONE })))[0], PHONE);
  assert.equal((await withFetch(null, () => ownPlace({ address: 'הרצל 5', town: '' })))[0], null);
  assert.equal((await withFetch(answer(34.8021, 32.0853), () => findAddress(HERE.address, HERE.town, HERE.listed)))[0].by, 'street');
});

test('every text these ask for is there, in all seven languages, with nothing left in Hebrew', () => {
  const src = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
  const table = new Function(`return ${/const FORMS_STATUS_TEXT[^=]*= (\{[\s\S]*?\n\});/.exec(src)[1]}`)();
  const asked = [
    ...Object.values(ADDRESS_GAP_TEXT).filter((k) => k.startsWith('fill')), 'addrFillRest', 'boardTownOnly', 'placeOnlyTown', 'placeNotFound',
    'noPriceYet', 'noPriceCantBook', 'priceNeedOne', 'priceMissingFor', 'priceNeededTitle', 'priceNeededSub',
    'stNoNet', 'stMovedCancelled', 'stMovedApproved', 'stMovedOther', 'chatWaiting', 'cancelledByMgmt', 'cancelledMoreToo', 'repReporter', 'repGone',
    'changePassBtn', 'changePassAsk', 'changePassSend', 'changePassSent', 'changePassTooMany', 'changePassFailed', 'fixEmailLink', 'fixEmailLabel', 'fixEmailPassLabel', 'fixEmailBtn', 'fixEmailDone', 'fixEmailNotSent', 'fixEmailTaken', 'fixEmailTooMany', 'fixEmailFailed', 'fixEmailSignIn',
  ].sort();
  const braces = (t) => (t.match(/\{\w+\}/g) ?? []).join();
  assert.deepEqual(Object.keys(table).sort(), ['ar', 'en', 'fr', 'he', 'hi', 'ru', 'uk']);
  for (const [L, words] of Object.entries(table)) {
    assert.deepEqual(Object.keys(words).sort(), asked, L);
    for (const [k, t] of Object.entries(words)) {
      assert.equal(/[\u0590-\u05FF]/.test(t), L === 'he', `${L}.${k}`);
      assert.equal(braces(t), braces(table.he[k]), `${L}.${k}: the same blanks`);
    }
  }
  // Written once more in the old dictionary, further up: these come last, so they are what is shown.
  for (const k of ['addressNoNumber', 'addressNeedsCity']) assert.ok(src.split(`${k}:`).length > 6, k);
});

// The texts as a reader gets them, all the additions in: the app's are compiled
// for the tests, the website's are bundled here.
async function dictionary() {
  const built = new URL('../.tsbuild/translations.mjs', import.meta.url);
  if (existsSync(built)) return (await import(built.href)).default;
  const { build } = await import('esbuild');
  const out = await build({ entryPoints: [new URL('../src/lib/translations.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
  return (await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'))).default;
}
const LANGS7 = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];

// "The most per hour" was what the client always paid (24.12.2026): the form
// says the price is the price. The search filter's maximum is a maximum.
test('an urgent job and a board post: the price per hour that will be paid, not a maximum', async () => {
  const dict = await dictionary();
  const MOST = /מקסימ|משוער|תקציב|\bmax|estimat|budget|макс|пример|бюджет|أقصى|تقدير|ميزانية|estim|अधिकतम|अनुमानित|बजट|приблиз/i;
  for (const L of LANGS7) {
    for (const k of ['urgentMaxPriceLabel', 'estimatedTotal', 'pickBudgetNote']) {
      assert.ok(dict[L][k]?.trim(), `${L}.${k}`);
      assert.doesNotMatch(dict[L][k], MOST, `${L}.${k}`);
    }
    assert.match(dict[L].filterMaxPriceLabel, MOST, `${L}: the filter keeps its maximum`);
  }
  assert.equal(dict.he.urgentMaxPriceLabel, 'המחיר לשעה שתשלמו');
  assert.equal(dict.he.estimatedTotal, 'סך הכול');
  assert.equal(dict.he.pickBudgetNote, 'בחר/י מחיר לשעה');
  // The assistant tells how to send an urgent request, in every language.
  const at = (...paths) => readFileSync(paths.map((p) => new URL(p, import.meta.url)).find((u) => existsSync(u)), 'utf8');
  const others = at('../lib/supportBotI18n.ts', '../src/lib/supportBotI18n.ts');
  const urgent = [...others.matchAll(/^  urgent(?:App)?: \{\n([\s\S]*?)\n  \},/gm)].map((m) => m[1]);
  assert.ok(urgent.length >= 2);
  for (const said of urgent) assert.doesNotMatch(said, MOST);
  assert.match(at('../app/support.tsx', '../src/lib/supportBot.ts'), /ואת המחיר לשעה שתשלמו, ושולחים/);
});

test('one client\'s many requests do not close a provider\'s calendar: the first three hold their hours', () => {
  const now = new Date(2026, 11, 24, 12, 0);
  const row = (id, day, over = {}) => ({ id, clientUid: 'c1', cleanerId: 'p1', status: 'pending', origin: 'direct', bookingDate: `2027-01-${String(day).padStart(2, '0')}`, startTime: '10:00', hours: 2,
    createdAt: `2026-12-24T09:${String(day).padStart(2, '0')}:00.000Z`, ...over });
  const ids = (rows) => heldRequests(rows, now).map((b) => b.id);
  // By when they were sent, whatever the order of the list, which is kept.
  const many = [5, 4, 3, 2, 1].map((n) => row(`a${n}`, n));
  assert.deepEqual(ids(many), ['a3', 'a2', 'a1']);
  assert.deepEqual(ids([...many, row('b1', 9, { clientUid: 'c2' })]), ['a3', 'a2', 'a1', 'b1'], 'another client\'s is held');
  // One answered: the next one's hour is taken in its place.
  assert.deepEqual(ids(many.filter((b) => b.id !== 'a1')), ['a4', 'a3', 'a2']);
  // Not of the client's asking, or gone by: neither counted nor left out.
  const extra = [row('board', 6, { origin: 'open', open: false, createdAt: '' }), row('b9-next', 7, { createdAt: '' }), row('past', 1, { bookingDate: '2026-12-01', createdAt: '' })];
  assert.deepEqual(ids([...extra, ...many]), ['board', 'b9-next', 'past', 'a3', 'a2', 'a1']);
  // A regular cleaning is one request, however many visits it has.
  const series = [11, 12, 13, 14].map((n) => row(`s${n}`, n, { seriesId: 'h1', createdAt: '2026-12-24T08:00:00.000Z' }));
  assert.deepEqual(ids([...series, ...many]), ['s11', 's12', 's13', 's14', 'a2', 'a1']);
  assert.deepEqual(ids([row('old', 1, { createdAt: undefined }), row('x', 2, { clientUid: undefined })]), ['old', 'x']);
});

test('no answer, back out, blocked: the texts are there in all seven languages, with the same blanks', async () => {
  const dict = await dictionary();
  const asked = {
    reqExpired: '', reqNoAnswer: '', reqReplaceAsk: '', replaceExplain: '', heldReleased: '',
    urgentBackOut: '', urgentMyRequest: '', urgentStillNobody: '', urgentNobody: '', urgentPickHour: '', regPlaceMissing: '',
    blockAskCancel: '{name},{n}', blockAskCancelOne: '{name}', blockAndCancel: '', blockOnly: '',
    blockedCancelled: '{n}', blockCancelFailed: '', blockCountFailed: '', a11yMessages: '', a11yMessagesUnread: '{n}',
  };
  for (const L of LANGS7) for (const [k, blanks] of Object.entries(asked)) {
    const t = dict[L][k];
    assert.ok(typeof t === 'string' && t.trim(), `${L}.${k}`);
    assert.equal(/[\u0590-\u05FF]/.test(t), L === 'he', `${L}.${k}`);
    assert.equal((t.match(/\{\w+\}/g) ?? []).sort().join(), blanks, `${L}.${k}: the same blanks`);
  }
  assert.equal(dict.he.reqExpired, 'לא התקבלה תשובה בזמן');
  assert.equal(dict.he.urgentNobody, 'אף אחד לא התפנה בזמן. אפשר לבחור שעה אחרת.');
});

test('not sent, not saved, not checked: the texts of the second round, in all seven languages', async () => {
  const dict = await dictionary();
  const asked = { msgNotSent: '', urgentSwapAsk: '{name}', placeByDevice: '', placeNotChecked: '', noProfileFinish: '', saveFailedMsg: '', bookNoNet: '', noProfile: '', stNoNet: '' };
  for (const L of LANGS7) for (const [k, blanks] of Object.entries(asked)) {
    const t = dict[L][k];
    assert.ok(typeof t === 'string' && t.trim(), `${L}.${k}`);
    assert.equal(/[\u0590-\u05FF]/.test(t), L === 'he', `${L}.${k}`);
    assert.equal((t.match(/\{\w+\}/g) ?? []).sort().join(), blanks, `${L}.${k}: the same blanks`);
  }
  assert.equal(dict.he.msgNotSent, 'ההודעה לא נשלחה. אפשר לנסות שוב.');
  assert.equal(dict.he.stNoNet, 'אין חיבור לאינטרנט. לחצו שוב כשהחיבור חוזר.');
});

test('the bookings did not load: said to a man and to a woman alike, in Hebrew', async () => {
  const said = (await dictionary()).he.loadBookingsError;
  assert.doesNotMatch(said, /\//);
  assert.match(said, /לנסות שוב/);
});

test('the window of a cancellation was closed: at night and on Shabbat the server is told, and by day it is not', () => {
  // Winter, two hours ahead of UTC: Tuesday 5.1.2027 at 21:00 in Israel; Wednesday at 08:00; Friday at 15:59 and 16:00; Saturday at noon; Sunday at 07:59.
  const at = (iso, ids = ['b1']) => can.cancelReadReport(ids, new Date(iso));
  const told = { event: 'cancel_seen', bookingId: 'b1', ids: ['b1'] };
  for (const iso of ['2027-01-05T19:00:00Z', '2027-01-06T03:00:00Z', '2027-01-08T14:00:00Z', '2027-01-09T10:00:00Z', '2027-01-10T05:59:00Z']) assert.deepEqual(at(iso), told, iso);
  for (const iso of ['2027-01-06T06:00:00Z', '2027-01-05T12:00:00Z', '2027-01-08T13:59:00Z', '2027-01-10T06:00:00Z']) assert.equal(at(iso), null, iso);
  const night = '2027-01-05T19:00:00Z';
  assert.deepEqual(at(night, ['a', 'b', 'a', undefined, '']), { event: 'cancel_seen', bookingId: 'a', ids: ['a', 'b'] });
  assert.equal(at(night, []), null);
  assert.equal(at(night, [undefined]), null);
  assert.equal(at(night, Array.from({ length: 50 }, (_, i) => `v${i}`)).ids.length, 30);
});
