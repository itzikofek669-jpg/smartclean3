import { cityFromAddress, readTownsWith } from './cityFromAddress';
import { townNamed } from './cityNames';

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
 * passed in, as in lib/cityFromAddress, which does the reading.
 */

type Known = Record<string, unknown>;
const has = (known: Known, k: string) => Object.prototype.hasOwnProperty.call(known, k);

/** A small place by its kind: "קיבוץ יגור", "מושב בצרה 12", "Moshav Batzra". */
const SETTLEMENT = /^(קיבוץ|קבוץ|מושב|מושבה|יישוב|ישוב|kibbutz|moshav|moshava|кибуц|киббуц|мошав|кібуц|كيبوتس|موشاف|किबुत्ज़|मोशाव)\s+\S/i;
/** The country is not the town. */
const COUNTRY = /^(ישראל|israel|israël|израиль|ізраїль|إسرائيل|اسرائيل|इज़राइल|इजराइल|इस्राएल)$/i;
/** A first part that opens with one of these is a street. */
const STREET_BEFORE = /(^|\s)(רחוב|רח'?|שדרות|שד'?|דרך|סמטת|כיכר|שביל|משעול|rue|rue de|avenue|av\.?|ул\.?|улица|вул\.?|вулиця|пр\.?|проспект|شارع|طريق)$/i;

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

/**
 * The town in `raw` when it is certain, as the table spells it (or as written,
 * for "קיבוץ …" and the like); '' when it is not.
 *
 * The reading is the one every address goes through (lib/cityFromAddress, with
 * the names of lib/cityNames). This file had its own list of spellings and its
 * own reading of the other languages, so a town accepted at sign-up was not
 * found by a search, and a booking in "Хайфа" was in no town of ours
 * (24.12.2026). What is different here: an unlisted town is not taken.
 */
export function homeTown(raw: string, known: Known): string {
  readTownsWith(known, townNamed);
  const text = flat(raw);
  if (!text) return '';
  const listed = (s: string) => { const c = s ? cityFromAddress(s, known) : ''; return c && has(known, c) ? c : ''; };
  const parts = text.split(', ').map((p) => p.trim()).filter((p) => p && !COUNTRY.test(p));
  const whole = listed(parts.join(', '));
  if (whole) return whole;
  // The town written first, before the street.
  if (parts.length > 1 && !/\d/.test(parts[0]) && !STREET_BEFORE.test(parts[0].split(' ')[0])) {
    const first = listed(parts[0]);
    if (first) return first;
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
