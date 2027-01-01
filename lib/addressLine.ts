import { cityFromAddress, NAME_TOWNS } from './cityFromAddress';
import { CITY_NAMES, foldText, townNamed } from './cityNames';
import { sameTown } from './townName';

/**
 * The booking form's address as one line, the way the urgent form takes it
 * (9.12.2026). The booking form asked for the town and the street in two
 * fields of their own, the urgent form for one line with suggestions — two
 * ways to type the same thing, a tap apart. Both are one line now. The booking
 * form still keeps the street and the town apart behind it: the town is what
 * the provider sees before she approves, and the saved address keeps both.
 */

/**
 * A line such as "הרצל 5, רמת גן" as its street and town.
 *
 * The town is the last comma-separated part that is a known town on its own
 * and carries no house number. Failing that, a last part without a number is
 * taken as the town as typed — a misspelt town was kept just the same in the
 * old town field. With no comma at all the whole line is the street, and the
 * town, if it is in there, is still read off the full address when booking.
 * The country is not part of the address here ("…, רמת גן, ישראל"): it is
 * dropped, or it would be read as the town.
 */
const COUNTRY = /^(ישראל|israel)$/i;

export function splitAddressLine(line: unknown, known: Record<string, unknown>): { street: string; city: string } {
  const text = String(line ?? '').trim();
  const parts = text.split(',').map((p) => p.trim()).filter((p) => !COUNTRY.test(p));
  if (parts.length < 2) return { street: parts.join(', '), city: '' };
  const without = (i: number) => parts.filter((_, j) => j !== i).filter(Boolean).join(', ');
  // cityFromAddress hands back any place-like text as it is ("ישראל", "נווה
  // צדק"); only a name from the list of towns counts as a known one.
  const isKnownTown = (p: string) => {
    const hit = cityFromAddress(p, known);
    return !!hit && Object.prototype.hasOwnProperty.call(known, hit);
  };
  for (let i = parts.length - 1; i > 0; i--) {
    const p = parts[i];
    if (p && !/\d/.test(p) && isKnownTown(p)) return { street: without(i), city: p };
  }
  const last = parts.length - 1;
  if (parts[last] && !/\d/.test(parts[last])) return { street: without(last), city: parts[last] };
  return { street: parts.filter(Boolean).join(', '), city: '' };
}

/** The street and town back as one line, for the field. */
export function joinAddressLine(street: unknown, city: unknown): string {
  return [street, city].map((x) => String(x ?? '').trim()).filter(Boolean).join(', ');
}

// ── The whole address, and what is missing of it (24.12.2026) ───────────────
//
// The website took a booking for "תל אביב" alone, and both boards a job for a
// town with no street: the provider who took it was sent to the middle of a
// city. One check for both products' forms, and one reading of an address saved
// as a single line. Shared, byte-identical, since then.

/** An address as the booking form's own fields. */
export interface AddressParts { street: string; city: string; floor: string; apt: string; isPrivate: boolean }

/** What is still missing, in the order the form asks; '' when nothing is. */
export type AddressGap = '' | 'street' | 'number' | 'town' | 'floor' | 'apt';

/** The text that says it (lib/translations, both products). */
export const ADDRESS_GAP_TEXT: Record<Exclude<AddressGap, ''>, string> = {
  street: 'fillStreetRequired', number: 'addressNoNumber', town: 'addressNeedsCity', floor: 'fillFloorRequired', apt: 'fillAptRequired',
};

// The floor, the flat and the house as this product writes them in a saved line,
// and as people type them in the other languages. The word may come last ("2nd
// floor", "2 этаж").
const FLOOR = 'קומה|קומת|floor|fl\\.?|étage|этаж|поверх|الطابق|طابق|मंज़िल';
const FLAT = "דירה|apt\\.?|apartment|flat|appt\\.?|appartement|кв\\.?|квартира|شقة|फ़्लैट";
const HOUSE = /^\(?\s*(בית פרטי|private house|частный дом|بيت خاص|maison individuelle|निजी मकान|приватний будинок)\s*\)?$/i;
const HOUSE_AFTER = /\s*\(\s*(בית פרטי|private house|частный дом|بيت خاص|maison individuelle|निजी मकान|приватний будинок)\s*\)\s*$/i;
const FLOOR_FIRST = new RegExp(`^(?:${FLOOR})\\s+(\\S.*)$`, 'i');
const FLOOR_LAST = new RegExp(`^(\\S+)\\s+(?:${FLOOR})$`, 'i');
// A space or the number right after it: "Flathead 5" is a street.
const FLAT_FIRST = new RegExp(`^(?:${FLAT})(?:\\s+|(?=\\d))(\\S.*)$`, 'i');
// Which flat: a number, or one letter ("דירה ב", "apt B").
const LETTER = "[A-Za-z\\u05D0-\\u05EA\\u0400-\\u04FF\\u0620-\\u064A]['׳]?";
const FLAT_IS = new RegExp(`\\d|^${LETTER}$`);

// Written with no comma before it: "ביאליק 20 רמת גן קומה 3 דירה 8", "קומה 3 דירה ב".
const DOOR_NEXT = new RegExp(`\\s+(?=(?:${FLOOR}|${FLAT})\\s*\\d|(?:${FLAT})\\s+${LETTER}(?:[\\s,]|$))`, 'gi');

/**
 * "3 חיפה" as what stands before a town's name, and the town; no town, and all of it is the
 * first. Nor when that is a word of its own or a person's: "דירה 5 עומר" is a name on the door.
 */
function townAfter(text: string): [string, string] {
  const words = text.split(/\s+/);
  for (let n = Math.min(words.length - 1, 5); n > 0; n--) {
    // Beside another word, one word of a town's name is not the town (lib/cityNames townNamed).
    const before = words[words.length - n - 1], name = words.slice(-n).join(' ');
    const town = townNamed(name, !/\d/.test(before) && before.length > 2);
    if (town && !NAME_TOWNS.includes(town)) return [words.slice(0, -n).join(' '), name];
  }
  return [text, ''];
}

interface Door { rest: string; floor: string; apt: string; isPrivate: boolean; after: string }

/**
 * What a line says of the door, and the rest of it. The last word stands: a line that
 * says the floor and the flat twice was joined from one that had them and from fields
 * that were filled in again under it (31.12.2026).
 *
 * `after`: the town, written after the door with no comma: "הרצל 5 קומה 2 דירה 3 חיפה" had
 * the flat "3 חיפה" and no town (31.12.2026). Only where no other town is said, there or in
 * `town`, the field beside it.
 */
function doorIn(line: unknown, town: unknown = ''): Door {
  const read = (towns: boolean): Door => {
    const out = { floor: '', apt: '', isPrivate: false, after: '' };
    const rest: string[] = [];
    const door = (x: string) => {
      const [is, name] = towns ? townAfter(x.trim()) : [x.trim(), ''];
      if (name) out.after = name;
      return is;
    };
    for (let part of String(line ?? '').replace(/،/g, ',').replace(DOOR_NEXT, ', ').split(',').map((p) => p.trim())) {
      if (HOUSE_AFTER.test(part)) { out.isPrivate = true; part = part.replace(HOUSE_AFTER, '').trim(); }
      if (!part) continue;
      if (HOUSE.test(part)) { out.isPrivate = true; continue; }
      const floor = FLOOR_FIRST.exec(part) ?? FLOOR_LAST.exec(part);
      if (floor) { out.floor = door(floor[1]); continue; }
      const flat = FLAT_FIRST.exec(part);
      if (flat && FLAT_IS.test(towns ? townAfter(flat[1].trim())[0] : flat[1].trim())) { out.apt = door(flat[1]); continue; }
      rest.push(part);
    }
    return { ...out, rest: rest.join(', ') };
  };
  const at = read(true);
  if (!at.after) return at;
  const own = String(town ?? '').trim() ? [String(town).trim()]
    : at.rest.split(', ').flatMap((p) => [p, townAfter(p)[1]]).filter((p) => townNamed(p));
  if (own.some((p) => townNamed(p) !== townNamed(at.after))) return read(false);
  return own.length ? { ...at, after: '' } : at;
}

/** A saved line, "הרצל 5, רמת גן, קומה 2, דירה 3", as the form's fields. What is not read stays in the street. */
export function addressParts(line: unknown, known: Record<string, unknown>): AddressParts {
  let { rest: text, after, ...door } = doorIn(line);
  let at = splitAddressLine(text, known);
  if (after && at.city && townNamed(at.city) !== townNamed(after)) {
    ({ rest: text, after, ...door } = doorIn(line, at.city));
    at = splitAddressLine(text, known);
  }
  const rest = text.split(', ');
  const out: AddressParts = { street: at.street, city: at.city || after, ...door };
  // The town written first: "רמת גן, הרצל 5".
  if (!out.city && rest.length > 1 && !/\d/.test(rest[0])) {
    if (townNamed(rest[0])) { out.city = rest[0]; out.street = rest.slice(1).join(', '); }
  }
  // …and with no comma at all ("הרצל 5 רמת גן") the street keeps it.
  return out;
}

/** What the street and the town say of the door between them, and the two without it. */
function doorOf(p: AddressParts): AddressParts {
  const town = doorIn(p.city), city = town.rest || town.after;
  const line = doorIn(p.street, city);
  return {
    street: line.rest, city: city || line.after,
    floor: town.floor || line.floor, apt: town.apt || line.apt, isPrivate: line.isPrivate || town.isPrivate,
  };
}

/** The word for a floor, for a flat: standing in a line that says none that can be read ("קומת קרקע" with no comma). */
const DOOR_WORD = { floor: FLOOR, apt: FLAT } as const;
const hasWord = (p: AddressParts, k: 'floor' | 'apt') => new RegExp(`(?:^|[\\s,])(?:${DOOR_WORD[k]})(?=[\\s,]|$)`, 'i').test(joinAddressLine(p.street, p.city));

/** The words of the street's name, the numbers beside it, and the town. */
function buildingOf(p: AddressParts): { words: string[]; numbers: string; town: string } {
  const at = doorOf(p);
  const [street, town] = at.city ? [at.street, at.city] : townAfter(at.street);
  const number = /\d+[a-z\u05D0-\u05EA]?(?![\da-z\u05D0-\u05EA])/gi;
  return { words: foldText(street.replace(number, ' ')).split(/[^\p{L}\p{M}"]+/u).filter(Boolean), numbers: (street.match(number) ?? []).join(' '), town };
}

/** One letter more, less or other: a slip put right, and not another street. */
function nearly(a: string, b: string): boolean {
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < s.length && s[i] === l[i]) i++;
  return a === b || (s.length > 3 && l.length - s.length < 2 && s.slice(s.length === l.length ? i + 1 : i) === l.slice(i + 1));
}

/** How many letters apart two names are. */
function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** What kind of street, and not its name. */
const KIND = /^(רחוב|רח|שדרות|שדרת|שד|דרך|סמטת|סמטה|סמ|כיכר|ככר|street|st|avenue|ave|road|rd|rue|улица|ул|вулиця|вул|شارع)$/i;

/**
 * Is `b` still on the street of `a`: by its name or a part of it ("הרצל", "שדרות הרצל"), and in no
 * other town? `his`: he is writing it himself, so its town may still change, and a name of which
 * two letters in three stand is put right and not another: "ביאלקי", "ביאליק". Of the words that
 * differ alone: with "רחוב" before both, "הזית" was "הגפן" put right.
 */
function sameStreet(a: AddressParts, b: AddressParts, his = false): boolean {
  const x = buildingOf(a), y = buildingOf(b);
  // A town's name that is still being written is no other town yet.
  if (!x.words.length || !y.words.length || (!his && x.town && townNamed(y.town) && !sameTown(x.town, y.town))) return false;
  if (x.words.every((w) => y.words.includes(w)) || y.words.every((w) => x.words.includes(w)) || nearly(x.words.join(' '), y.words.join(' '))) return true;
  if (!his) return false;
  const own = (of: string[], other: string[]) => of.filter((w) => !KIND.test(w) && !other.includes(w)).join(' ');
  const m = own(x.words, y.words), n = own(y.words, x.words);
  return m && n ? apart(m, n) * 3 <= Math.max(m.length, n.length) : !m && !n;
}

/** …and at its number, where it has one. */
function sameBuilding(a: AddressParts, b: AddressParts): boolean {
  const { numbers } = buildingOf(a);
  return sameStreet(a, b) && (!numbers || numbers === buildingOf(b).numbers);
}

/** Does it say a floor or a flat? */
const hasDoor = (p: AddressParts) => [p.floor, p.apt].some((x) => !!String(x ?? '').trim());

/** How much of a line was replaced: what stands between its common beginning and its common end, the longer of the two. */
function replaced(a: string, b: string): number {
  const least = Math.min(a.length, b.length);
  let i = 0, j = 0;
  while (i < least && a[i] === b[i]) i++;
  while (j < least - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j;
}

/**
 * The address the floor and the flat in the fields are of. `own`: he filled them in himself for
 * it, and they did not come with it: its number put right keeps them, and so does its town, which
 * on the website is written after the street; another street does not.
 */
export interface DoorOwner extends AddressParts {
  own?: boolean;
  /** Of a saved address: what he last put in its two fields, to be back with it. */
  last?: { floor: string; apt: string };
}

/**
 * A floor or a flat was filled in, or the line was left with one: from now on they are of the
 * address that stands there. `from`: whose they were. Filled in for "ביאליק 20, רמת גן" they went
 * out with "ויצמן 5, חולון" that he wrote after it (31.12.2026).
 *
 * On the saved address itself, whose door is known, it stays the owner: what is written there may be
 * put right, or be the door of the next one, filled in before its street (addressTyped).
 */
export function doorOwner(p: AddressParts, from: DoorOwner): DoorOwner {
  const here = sameBuilding(from, p);
  if (here && !from.own && hasDoor(from)) {
    const last = from.last ?? from;
    return p.floor === last.floor && p.apt === last.apt ? from : { ...from, last: hasDoor(p) ? { floor: p.floor, apt: p.apt } : undefined };
  }
  if (hasDoor(p)) return { ...p, own: true };
  // Rubbed out letter by letter: the "1" of a flat 12 is not one to bring back.
  return here && from.own ? { ...from, floor: '', apt: '' } : from;
}

/**
 * The street or the town being typed over. The floor, the flat or "private house" written
 * there now is the last word on the door, and stands in place of what its fields held: over
 * a saved address with floor 2 and flat 7, "ביאליק 20, רמת גן, קומה 3, דירה 8" went out as
 * the new street with the old door (31.12.2026). What it said already is no news: a field
 * that was changed after it stays.
 *
 * `from`: the address the form opened on, the saved one chosen since, or the one he filled the
 * two fields in for (doorOwner). Its floor and flat are of its own building: with another street, number or town written over it, and nothing
 * said of the door, they are emptied and asked for. "ויצמן 5, חולון" went out to floor 4,
 * flat 11 of the street that stood there before (31.12.2026). A letter put right keeps them;
 * back on that building they are back, and so is its being a private house.
 *
 * And what was written in the line and taken out of it again is no longer said: of "דירה 12"
 * rubbed out letter by letter a "1" was left in the field, and went out. Not when an offered
 * address took the place of the line: there the door he had written stands.
 */
export function addressTyped(p: AddressParts, typed: Partial<Pick<AddressParts, 'street' | 'city'>>, from: DoorOwner): AddressParts {
  const next = { ...p, ...typed };
  const was = doorOf(p), now = doorOf(next);
  if (now.isPrivate && !now.apt && !was.isPrivate) return { ...next, floor: '', apt: '', isPrivate: true };
  // A floor is a building's as much as a flat: "ביאליק 20, קומה 3" over a saved house went out as a house on floor 3.
  const flat = (['floor', 'apt'] as const).some((k) => !!now[k] && now[k] !== was[k]);
  const erased = replaced(joinAddressLine(p.street, p.city), joinAddressLine(next.street, next.city)) <= 2 || !sameStreet(p, next);
  const at = (x: AddressParts) => (from.own ? sameStreet(from, x, true) : sameBuilding(from, x));
  // Both of them others than its own were filled in for the address that he comes to write now.
  const left = at(p) && !at(next) && (p.floor === from.floor || p.apt === from.apt);
  const bare = !hasDoor(p) && !p.isPrivate;
  const back = bare && !sameBuilding(from, p) && sameBuilding(from, next);
  const field = (k: 'floor' | 'apt'): string => {
    if (now[k]) return now[k] !== was[k] ? now[k] : p[k];
    if (was[k] && p[k] === was[k] && erased) return '';
    // Said in words that are not read: never the saved one beside them.
    if (hasWord(now, k) && !hasWord(was, k)) return '';
    if (left) return '';
    return back ? (from.last ?? from)[k] : p[k];
  };
  return {
    ...next, floor: field('floor'), apt: field('apt'),
    isPrivate: p.isPrivate ? !flat && !(was.isPrivate && !now.isPrivate && erased) : back && from.isPrivate && !now.floor && !now.apt,
  };
}

/**
 * The fields, with the floor and the flat that were written in the street or in the town
 * in their own. Under such a line the two stood empty, were filled in again, and the
 * provider was sent "…, קומה 3, דירה 8, קומה 3, דירה 8" (31.12.2026). What a field says
 * itself stands, and a line that says which flat is not a private house's. The very same
 * object when there is nothing to move.
 */
export function addressTidy(p: AddressParts): AddressParts {
  const { street, city, ...said } = doorOf(p);
  if (p.isPrivate ? !said.apt && !said.isPrivate : !said.floor && !said.apt && !said.isPrivate) return p;
  if (p.isPrivate && !said.apt) return { ...p, street, city };
  const floor = String(p.floor ?? '').trim() || said.floor, apt = String(p.apt ?? '').trim() || said.apt;
  return { ...p, street, city, floor, apt, isPrivate: said.isPrivate && !floor && !apt };
}

/**
 * Only the beginning of that town's name, in any of its languages, and no town itself: "רמת"
 * of "רמת גן", half rubbed out and left. The floor and the flat were emptied, and the whole
 * name did not bring them back (1.1.2027).
 */
function half(town: string, text: string): boolean {
  return !townNamed(text) && [town, ...Object.values(CITY_NAMES[townNamed(town)] ?? {})].some((name) => foldText(name).startsWith(foldText(text)));
}

/** Is the town another one? Asked once nobody is writing it: a letter more or less is a slip, on or off the list. */
function otherTown(a: AddressParts, b: AddressParts): boolean {
  const x = buildingOf(a).town, y = buildingOf(b).town;
  return !!x && !!y && !sameTown(x, y) && !nearly(foldText(x), foldText(y)) && !half(x, y);
}

/**
 * The street or the town is left: the address as it stands (addressTidy), and whose its floor
 * and flat are from now on (doorOwner).
 *
 * While a town's name is being written, one that is not on our list may still become the saved
 * one, and the old floor and flat stayed beside it (addressTyped). Left, it is another town:
 * "ביאליק 20, נהלל" went out to floor 4, flat 11 of רמת גן, and nothing was asked (31.12.2026).
 */
export function addressLeft(p: AddressParts, from: DoorOwner): { at: AddressParts; of: DoorOwner } {
  if (from.own || !otherTown(from, p)) { const at = addressTidy(p); return { at, of: doorOwner(at, from) }; }
  const said = doorOf(p);
  // As in addressTyped: both of them others than its own were filled in for the new one.
  const old = !said.floor && !said.apt && hasDoor(p) && (p.floor === from.floor || p.apt === from.apt);
  const at = addressTidy(old ? { ...p, floor: '', apt: '' } : p);
  return { at, of: { ...at, own: true } };
}

/** The fields as the one line both products save: the floor and the flat once, wherever they were written. */
export function addressWhole(fields: AddressParts): string {
  const p = addressTidy(fields);
  const f = (x: unknown) => String(x ?? '').trim();
  return [
    f(p.street), f(p.city),
    p.isPrivate ? 'בית פרטי' : (f(p.floor) ? `קומה ${f(p.floor)}` : ''),
    !p.isPrivate && f(p.apt) ? `דירה ${f(p.apt)}` : '',
  ].filter(Boolean).join(', ');
}

/**
 * The first thing missing for a provider to reach the door: the street, its
 * number, the town, and in a building the floor and the flat.
 *
 * Asked of the fields and of a saved address alike. An older saved address is
 * one line inside `street` with the rest empty, so the whole of it is read
 * again first, and one that is complete is not sent back to be filled in.
 */
export function addressGap(p: AddressParts, known: Record<string, unknown>): AddressGap {
  const whole = addressWhole(p);
  const a = addressParts(whole, known);
  const town = cityFromAddress(whole, known);
  // "חיפה" alone is a town, not a street with no number.
  if (!a.street || townNamed(a.street)) return 'street';
  if (!/\d/.test(a.street)) return 'number';
  if (!town) return 'town';
  if (a.isPrivate) return '';
  // Hers as typed in the field too: a flat can be "ב".
  return !a.floor && !String(p.floor ?? '').trim() ? 'floor' : !a.apt && !String(p.apt ?? '').trim() ? 'apt' : '';
}

/**
 * The same for a job on the board, whose form is one line: a street with its
 * number, and a town. The number of a floor, of a flat or of a zip code is not
 * the house's.
 */
export function postAddressGap(line: unknown, known: Record<string, unknown>): '' | 'number' | 'town' {
  const a = addressParts(line, known);
  const street = a.street.replace(/(^|\s)\d{5,7}(?=\s|$)/g, ' ');
  if (String(line ?? '').trim().length < 5 || !/\d/.test(street)) return 'number';
  return cityFromAddress(String(line ?? ''), known) ? '' : 'town';
}
