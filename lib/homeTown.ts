import { cityFromAddress } from './cityFromAddress';
import { CITY_NAMES, allCityNames } from './cityNames';

/**
 * The town in the address a provider signs up with (23.12.2026).
 *
 * Nobody signs up as a provider without an address and a town (Ofek). Reading
 * the town out of free text misses real people, though: the table lists about
 * two hundred towns, most kibbutzim and moshavim are not among them, and
 * "Хайфа, ул. Герцля 5", "Haifa" and "פתח תקווה" were all read as "no town"
 * (review, 23.12.2026). Turning those people away is worse than what this is
 * for. So the town is read here only when it is certain, and when it is not the
 * form opens a field of its own for it; what is written there is taken.
 *
 * Shared, byte-identical, between the app and the website. The town table is
 * passed in, as in lib/cityFromAddress.
 */

type Known = Record<string, unknown>;
const has = (known: Known, k: string) => Object.prototype.hasOwnProperty.call(known, k);

/** How towns are also written in Hebrew. Used only when the table has the town. */
const ALSO: Record<string, string> = {
  'פתח תקווה': 'פתח תקוה', 'פתח-תקווה': 'פתח תקוה', 'פ"ת': 'פתח תקוה',
  'תל אביב יפו': 'תל אביב', 'יפו': 'תל אביב', 'ת"א': 'תל אביב',
  'הרצלייה': 'הרצליה', 'הרצליה פיתוח': 'הרצליה', 'נהרייה': 'נהריה', 'ראשל"צ': 'ראשון לציון', 'ב"ש': 'באר שבע',
  'זיכרון יעקב': 'זכרון יעקב', 'טירת הכרמל': 'טירת כרמל', 'קריית חיים': 'חיפה', 'קרית חיים': 'חיפה',
  'מבשרת': 'מבשרת ציון', 'מודיעין מכבים רעות': 'מודיעין', 'מעלות': 'מעלות תרשיחא', 'קדימה': 'קדימה-צורן',
  'כרכור': 'פרדס חנה-כרכור', 'יקנעם': 'יקנעם עילית', 'סכנין': 'סח\'נין', 'עספיא': 'עוספיא',
};

/** A small place by its kind: "קיבוץ יגור", "מושב בצרה 12", "Moshav Batzra". */
const SETTLEMENT = /^(קיבוץ|קבוץ|מושב|מושבה|יישוב|ישוב|kibbutz|moshav|moshava|кибуц|киббуц|мошав|кібуц|كيبوتس|موشاف|किबुत्ज़|मोशाव)\s+\S/i;
/** The country is not the town. */
const COUNTRY = /^(ישראל|israel|israël|израиль|ізраїль|إسرائيل|اسرائيل|इज़राइल|इजराइल|इस्राएल)$/i;
/** A name after or before one of these is a street's. (English writes "St" after it.) */
const STREET_BEFORE = /(^|\s)(רחוב|רח'?|שדרות|שד'?|דרך|סמטת|כיכר|שביל|משעול|rue|rue de|avenue|av\.?|ул\.?|улица|вул\.?|вулиця|пр\.?|проспект|شارع|طريق)$/i;
const STREET_AFTER = /^(street|st|str|road|rd|blvd|boulevard|avenue|ave)(\s|$|\.)/i;

/** One spelling for comparing: no hidden marks, one comma, quote, hyphen and space, small letters. */
function flat(s: string): string {
  return String(s ?? '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/،/g, ',')
    .replace(/[״”“]|''|׳׳/g, '"')
    .replace(/[׳’‘`´ʼ]/g, "'")
    .replace(/[-־–—\u2011]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/^[\s,.;:!]+|[\s,.;:!]+$/g, '')
    .trim();
}
const EDGE = /[\s,.;:()/"!?]/;
const isEdge = (c: string | undefined) => c === undefined || EDGE.test(c);

/** Every name of every listed town, the longest first, with the town it names. */
const cache = new WeakMap<object, { n: string; key: string; he: boolean }[]>();
function namesOf(known: Known) {
  let list = cache.get(known);
  if (!list) {
    list = [];
    for (const key of Object.keys(CITY_NAMES)) {
      if (!has(known, key)) continue;
      for (const n of allCityNames(key).slice(1)) list.push({ n: flat(n).toLowerCase(), key, he: false });
    }
    for (const [n, key] of Object.entries(ALSO)) if (has(known, key)) list.push({ n: flat(n), key, he: true });
    list.sort((a, b) => b.n.length - a.n.length);
    cache.set(known, list);
  }
  return list;
}

/**
 * The town in `raw` when it is certain, as the table spells it (or as written,
 * for "קיבוץ …" and the like); '' when it is not.
 */
export function homeTown(raw: string, known: Known): string {
  let text = flat(raw);
  if (!text) return '';
  const names = namesOf(known);

  // Another Hebrew spelling is put as the table has it, and read as usual.
  for (const { n, key, he } of names) {
    if (!he) continue;
    for (let at = text.indexOf(n); at >= 0; at = text.indexOf(n, at + key.length)) {
      if (!isEdge(text[at - 1]) || !isEdge(text[at + n.length])) continue;
      // "תל אביב" inside "תל אביב יפו" and the like: the longer one went first.
      if (key.length >= n.length && text.slice(at, at + key.length) === flat(key)) continue;
      text = text.slice(0, at) + key + text.slice(at + n.length);
    }
  }
  const listed = (s: string) => { const c = s ? cityFromAddress(s, known) : ''; return c && has(known, c) ? c : ''; };
  const parts = text.split(', ').map((p) => p.trim()).filter((p) => p && !COUNTRY.test(p));
  const whole = listed(parts.join(', '));
  if (whole) return whole;
  // The town written first, before the street.
  if (parts.length > 1 && !/\d/.test(parts[0]) && !STREET_BEFORE.test(parts[0].split(' ')[0])) {
    const first = listed(parts[0]);
    if (first) return first;
  }

  // Its name in another language: a part that is just the name, else inside.
  const low = parts.map((p) => p.toLowerCase().replace(/^(г|м|город|місто)\.?\s+/, ''));
  for (let i = low.length - 1; i >= 0; i -= 1) {
    const hit = names.find((x) => !x.he && x.n === low[i]);
    if (hit) return hit.key;
  }
  for (let i = low.length - 1; i >= 0; i -= 1) {
    let best: { key: string; end: number; len: number } | null = null;
    for (const { n, key, he } of names) {
      if (he) continue;
      for (let at = low[i].indexOf(n); at >= 0; at = low[i].indexOf(n, at + 1)) {
        const end = at + n.length;
        if (!isEdge(low[i][at - 1]) || !isEdge(low[i][end])) continue;
        if (STREET_BEFORE.test(low[i].slice(0, at).trim()) || STREET_AFTER.test(low[i].slice(end).trim())) continue;
        // Right before the number it is the street's: "Haifa 5".
        if (/^\s*\d/.test(low[i].slice(end)) && at === 0 && low.length === 1) continue;
        if (!best || end > best.end || (end === best.end && n.length > best.len)) best = { key, end, len: n.length };
      }
    }
    if (best) return best.key;
  }

  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (SETTLEMENT.test(parts[i])) return parts[i].replace(/\s*\d.*$/, '').trim();
  }
  return '';
}

/** What was written in the town's own field: a listed town as the table spells it, else as written. */
export function townWritten(raw: string, known: Known): string {
  const text = flat(raw);
  const town = homeTown(text, known);
  if (town) return town;
  const letters = (text.match(/[A-Za-z\u00C0-\u024F\u05D0-\u05EA\u0400-\u04FF\u0620-\u064A\u0904-\u0939]/g) || []).length;
  return letters >= 2 && !/\d/.test(text) && !text.includes(',') && !COUNTRY.test(text) ? text : '';
}

export type HomeAddress = {
  /** What is still missing: the address itself, her town, or nothing. */
  gap: 'address' | 'town' | '';
  town: string;
  /** The address to save, the town added to it when it was written apart. */
  address: string;
};

/** The address field and the town's own field, together. */
export function homeAddress(raw: string, townField: string, known: Known): HomeAddress {
  const address = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!flat(address)) return { gap: 'address', town: '', address: '' };
  const read = homeTown(address, known);
  if (read) return { gap: '', town: read, address };
  const town = townWritten(townField, known);
  if (!town) return { gap: 'town', town: '', address };
  // "נהלל, משק 5" and then "נהלל" in the field: it is there already.
  const there = flat(address).split(', ').some((x) => x === flat(town) || x === flat(townField));
  return { gap: '', town, address: there ? address : `${address.replace(/[\s,،]+$/, '')}, ${town}` };
}
