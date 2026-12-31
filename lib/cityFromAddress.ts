/**
 * The city in an address, for the one place a job's location is public.
 *
 * A board job is readable by every signed-in account, so it carries the city
 * and nothing finer; the street, floor and flat live in its private details.
 * Both post forms start from a saved FULL address — "street, city, floor, flat",
 * the shape the app builds — and the city used to be dug out of it in ways that
 * were each wrong often enough to matter:
 *
 *   - the longest known city name found ANYWHERE in the text. Streets are named
 *     after cities all over the country, so "שדרות ירושלים 5, חריש" was posted
 *     in ירושלים, 77 km away: out of range for every cleaner in חריש, and not
 *     found by a search for חריש;
 *   - with no known city, the last comma-separated part (the app) or the first
 *     (the web form) — "דירה 3", or the street itself, on a public document.
 *
 * So a part that IS a known city wins, searched from the end, where the city
 * sits. Then a known city inside a later part that is not a street, a floor or
 * a flat. A city name straight after a street word is the street ("שדרות
 * ירושלים"), and in text with no commas the city that ends last is taken — the
 * city is written after the street far more often than before it. With no known
 * city at all, a town the table does not list is still better than nothing,
 * provided it cannot be the street or the flat.
 *
 * Spelling is compared loosely — ״ and ", hyphens and spaces, קרית and קריית,
 * תקווה and תקוה — because "ת״א", "תל-אביב" and "קרית שמונה" are how people type
 * them.
 *
 * And the town comes back by ONE name, the table's Hebrew one, whatever it was
 * written in (24.12.2026). "Герцля 5, Хайфа" and "Haifa" were taken for towns
 * nobody listed and stored as they stood: no provider in חיפה was in range of
 * the job, and a search for חיפה did not find it. The names themselves are in
 * lib/cityNames (townNamed), handed to a table by readTownsWith — this file
 * imports nothing, so the notify Worker reads the same one.
 *
 * Byte-identical in both products. The city table is passed in because each
 * product keeps its own copy of it.
 */

/** Any accepted spelling of a town, in any language, to its one Hebrew name; '' for anything else. `inside`: it stands beside other words. */
type TownNamed = (text: string, inside?: boolean) => string;
const namers = new WeakMap<object, TownNamed>();

/**
 * From here on the towns of `known` are read by all their names and in every
 * language (lib/cityNames townNamed). Called once where the table is kept:
 * lib/cityCoords on the website, lib/jobUtils in the app.
 */
export function readTownsWith(known: object, townNamed: TownNamed): void {
  if (namers.get(known) === townNamed) return;
  namers.set(known, townNamed);
  answers.delete(known);
}

const STREET_WORDS = ['רחוב', "רח'", 'שדרות', "שד'", 'דרך', 'סמטת', 'כיכר', 'שביל', 'משעול'];
// Who or which door, not where (review 12.12.2026: "הרצל 5 משפחת כהן" and
// "הרצל 5 קומה 2 דלת שמאל" came out as towns), and a neighbourhood, which
// names no town of its own.
const NOT_A_PLACE = /^(קומה|קומת|דירה|כניסה|בית פרטי|פינת|מול|ליד|קרקע|בניין|בנין|פנטהאוז|פנטהאוס|מרתף|אגף|מבנה|משפחת|משפחה|אצל|דלת|שכונת|שכונה|שכ')(\s|$)/;
// A bare "בית", or a building's letter ("בית ב", "בית א'", "מגדל ב"), is not a
// town — "בית שמש" is.
const BUILDING = /^(?:בית(\s+\S'?)?|מגדל\s+\S'?)$/;
// What a zip code leaves behind ("מיקוד", "ת.ד.") and the floor and flat in
// English — none of them a town (review 12.12.2026).
// And in the other languages (23.12.2026): with the Arabic comma read, "الطابق
// الثاني" (second floor) came after the town and stood for it.
const NOT_A_PLACE_EN = /^(מיקוד|ת\.?ד\.?|ת"ד|zip|postal|p\.?o\.?\s*box|floor|fl\.?|apt\.?|apartment|entrance|flat|building|bldg|étage|appartement|appt\.?|bâtiment|entrée|этаж|квартира|кв\.?|подъезд|корпус|дом|поверх|під'їзд|будинок|الطابق|طابق|شقة|مدخل|بناية|मंज़िल|फ़्लैट)(\s|$)/i;
// "Second floor", "2-й этаж" with its number written out: the word comes last.
const FLOOR_LAST = /\s(floor|étage|этаж|поверх|मंज़िल)$/i;
const notPlace = (s: string) => NOT_A_PLACE.test(s) || BUILDING.test(s) || NOT_A_PLACE_EN.test(s) || FLOOR_LAST.test(s);
// The country is not the town ("הרצל 5, ישראל"): read as one, it passed for a
// town nobody listed.
const COUNTRY = /^(ישראל|israel|israël|израиль|ізраїль|إسرائيل|اسرائيل|इज़राइल|इजराइल|इस्राएल)$/i;

// The same street words in the other languages. A name after one of these is a
// street's ("rue de Haifa"); in English and Hindi the word comes after it.
const STREET_OF = 'rue de|rue|avenue|av\\.?|boulevard|bd\\.?|chemin|sderot|sderoth|shderot|derech|derekh|rehov|rechov|kikar'
  + '|ул\\.?|улица|вул\\.?|вулиця|пр\\.?|проспект|бульвар|пер\\.?|переулок|провулок|площадь|площа|сдерот|дерех|рехов|شارع|طريق|جادة';
const STREET_BEFORE = new RegExp(`(^|\\s)(${STREET_OF})$`, 'i');
const STREET_FIRST = new RegExp(`^(${STREET_OF})\\s`, 'i');
const STREET_AFTER = /(^|\s)(street|st|str|road|rd|blvd|boulevard|avenue|ave|lane|ln|drive|dr|मार्ग|सड़क|रोड|गली|स्ट्रीट)(\s|$|\.)/i;
// Towns whose name is a word of its own, or a person's: with another word after
// it, it is something else ("אזור התעשייה", "מגדל עוז", "Ariel Sharon 5").
const WORD_TOWNS = ['מגדל', 'אזור', 'מסעדה'];
export const NAME_TOWNS = [...WORD_TOWNS, 'שדרות', 'אריאל', 'עמנואל', 'אלעד', 'עומר', 'אפרת', 'נשר', 'ערד', 'שוהם', 'מיתר', 'זמר', 'ראמה', 'תקוע', 'טירה', 'שלומי', 'חורה'];

function norm(s: string): string {
  return s
    // The hidden marks that come along with copied right-to-left text.
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[״”“]|''|׳׳/g, '"')
    .replace(/[׳’‘`´ʼ]/g, "'")
    .replace(/[-־–—\u2011]/g, ' ')
    // The comma of an Arabic keyboard, as in the form's own Arabic example: the
    // town came out as "، حيفا", comma and all (23.12.2026).
    .replace(/،/g, ',')
    .replace(/קריית/g, 'קרית')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "The city of …", before a town's name. */
const CITY_WORD = /^(?:העיר|עיר|город|місто|city|ville|مدينة|शहर)$/i;

const isHebrew = (s: string) => /[\u05D0-\u05EA]/.test(s);

/** The table's own keys, for a table nobody gave names to, and for a key that is not in lib/cityNames. */
const looseKey = (s: string) => norm(s).replace(/'/g, '').toLowerCase();
const doubled = (s: string) => looseKey(s).replace(/וו/g, 'ו').replace(/יי/g, 'י');
const keys = new WeakMap<object, Map<string, string>>();
function keysOf(known: Record<string, unknown>): Map<string, string> {
  let map = keys.get(known);
  if (!map) {
    map = new Map();
    const names = Object.keys(known);
    for (const k of names) map.set(looseKey(k), k);
    // A short name with a letter fewer is another word (ריינה, רינה): only as written.
    for (const k of names) if (doubled(k).length >= 5 && !map.has(doubled(k))) map.set(doubled(k), k);
    keys.set(known, map);
  }
  return map;
}

/** The answers already given, by table: a board asks for every job's town on each drawing. */
const answers = new WeakMap<object, Map<string, string>>();

export function cityFromAddress(raw: string, known: Record<string, unknown>): string {
  const asked = String(raw || '');
  let given = answers.get(known);
  if (!given) answers.set(known, (given = new Map()));
  const before = given.get(asked);
  if (before !== undefined) return before;
  const town = readTown(asked, known);
  if (given.size >= 500) given.clear();
  if (asked.length <= 300) given.set(asked, town);
  return town;
}

function readTown(raw: string, known: Record<string, unknown>): string {
  // No address is longer, and every word of it is looked up: a text of a
  // megabyte in someone's profile must not hold up everyone's list.
  const text = norm(raw.slice(0, 400));
  if (!text) return '';
  const own = keysOf(known);
  const named = namers.get(known);
  /** The one name of the town this text is a name of, and nothing else. */
  const exact = (s: string, inside = false): string => {
    const town = named ? named(s, inside) : '';
    if (town && Object.prototype.hasOwnProperty.call(known, town)) return town;
    // And a short text with a letter more is another word: איילת is not אילת.
    const two = doubled(s);
    return own.get(looseKey(s)) ?? (two.length >= 5 ? own.get(two) : undefined) ?? '';
  };
  const hasDigit = (s: string) => /\d/.test(s);
  const streetLike = (s: string) => STREET_WORDS.some((w) => s === w || s.startsWith(w + ' '))
    || STREET_FIRST.test(s) || (!isHebrew(s) && STREET_AFTER.test(s));

  // A known city inside some text: whole words only, never straight after a
  // street word, and the one that ends last.
  const insideAt = (s: string) => {
    const words = [...s.matchAll(/[^\s,.;:()/!?]+/g)].map((m) => ({ at: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
    const word = (i: number) => (words[i] ? s.slice(words[i].at, words[i].end) : '');
    // Nothing of a name beside it: the end, a number, a single letter, "city".
    const open = (w: string) => w.replace(/'/g, '').length < 2 || hasDigit(w) || CITY_WORD.test(w);
    let best: { k: string; end: number; len: number } | null = null;
    for (let i = 0; i < words.length; i += 1) {
      // The longest name has five words ("Рош ха Аин" three, "כוכב יאיר צור יגאל" four).
      for (let j = i; j < words.length && j < i + 5; j += 1) {
        const { at } = words[i];
        let { end } = words[j];
        const written = s.slice(at, end);
        // One word of a town's name is the town only when it stands alone: "הרצל 5
        // ביתר קומה 2", "5 Herzl St Yafo", and not "מבוא ביתר" (review 24.12.2026).
        const after = s.slice(end).replace(/^[\s,.;:()/!?]+/, '');
        const alone = (open(word(i - 1)) || STREET_AFTER.test(word(i - 1))) && (open(word(j + 1)) || notPlace(after) || COUNTRY.test(after));
        let k = exact(written, !alone);
        if (!k) continue;
        // The next word makes another town of it: "Nazaret Illit" is not נצרת.
        const wider = word(j + 1) ? exact(`${k} ${word(j + 1)}`) : '';
        if (wider && wider !== k) { k = wider; end = words[j + 1].end; }
        const before = s.slice(0, at).trim();
        if (STREET_WORDS.some((w) => before === w || before.endsWith(' ' + w)) || STREET_BEFORE.test(before)) continue;
        const rest = s.slice(end).replace(/^[\s,.;:()/!?]+/, '');
        // A town that is also a street word, with a name after it, is the
        // street: "שדרות רוטשילד 5" is not in שדרות.
        if (STREET_WORDS.includes(k) && isHebrew(written) && rest) continue;
        const more = /^[^\s\d]/.test(rest) && !notPlace(rest) && !COUNTRY.test(rest);
        if (more && (isHebrew(written) ? WORD_TOWNS : NAME_TOWNS).includes(k)) continue;
        // "5 Haifa St", "Ariel Sharon Blvd": all of it is the street's name.
        if (!isHebrew(written) && STREET_AFTER.test(rest)) continue;
        if (!best || end > best.end || (end === best.end && end - at > best.len)) best = { k, end, len: end - at };
      }
    }
    return best;
  };
  const inside = (s: string) => insideAt(s)?.k ?? '';

  // Text with a house number in it, and no comma before the town (12.12.2026).
  // The town is written after the number — "הרצל 5 רמת גן", or a town the
  // table does not list or spells otherwise ("הרצל 5 פתח תקווה"), which is
  // still better than none. Before the street it counts only with the street
  // between it and the number ("רמת גן הרצל 5"): a city name right before the
  // number is the street's ("ירושלים 5"), and so is שדרות before a name
  // ("שדרות רוטשילד 5", which came out in שדרות).
  const letters = (s: string) => (s.match(/[A-Za-z\u0590-\u05FF\u0400-\u04FF\u0600-\u06FF]/g) || []).length;
  //
  // A known town is looked for in everything from the number on, not only
  // after the last digit: "הרצל 5 רמת גן קומה 2" and "הרצל 5 תל אביב 6473925"
  // (a zip code) came out with no town, and the form refused an address that
  // had one (review 12.12.2026). An unlisted town only with a street before the
  // number, and never a floor or a building: "5 Herzl St" put the street on a
  // public document, and "הרצל 5 קרקע" posted a job in קרקע.
  const aroundNumber = (s: string) => {
    const first = s.search(/\d/);
    const fromNumber = inside(s.slice(first));
    if (fromNumber) return fromNumber;
    const before = s.slice(0, first).trim();
    const found = before ? insideAt(before) : null;
    if (found && before.slice(found.end).trim() && !STREET_WORDS.includes(found.k)) return found.k;
    const tail = s.match(/\d[^\d]*$/);
    const after = tail ? tail[0].slice(1).replace(/^[\s,.\-/'"]+/, '').trim() : '';
    if (after && letters(before) >= 2 && !STREET_WORDS.includes(before) && letters(after) >= 3 && !streetLike(after)
      && !notPlace(after) && !COUNTRY.test(after)) return after;
    return '';
  };

  const whole = exact(text);
  if (whole) return whole;

  // A zip code is not a house number — no house number has five digits:
  // "הרצל 5, תל אביב 6473925" read its last part as a street, and "רמת גן
  // 52520" the town as the street's name. Both came out with no town.
  const parts = text.split(',')
    .map((p) => p.replace(/(^|\s)\d{5,7}(?=\s|$)/g, ' ').trim())
    .filter((p) => p && !COUNTRY.test(p));
  if (parts.length === 0) return '';
  if (parts.length === 1) {
    const one = parts[0];
    if (hasDigit(one)) return aroundNumber(one);
    return exact(one) || inside(one) || (streetLike(one) || notPlace(one) ? '' : one);
  }
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const hit = exact(parts[i]);
    if (hit) return hit;
  }
  // A listed town is looked for inside any part that is not a street; only the
  // fallback below, which takes a whole part as an unlisted town, skips "who
  // or which door" too. Skipping it here lost "חיפה" in "הרצל 5, שכונת הדר
  // חיפה" (review 12.12.2026).
  const searchable = (p: string) => !hasDigit(p) && !streetLike(p);
  const placeLike = (p: string) => searchable(p) && !notPlace(p);
  for (let i = parts.length - 1; i >= 1; i -= 1) {
    if (!searchable(parts[i])) continue;
    const hit = inside(parts[i]);
    if (hit) return hit;
  }
  for (let i = parts.length - 1; i >= 1; i -= 1) {
    if (placeLike(parts[i])) return parts[i];
  }
  // "הרצל 5 רמת גן, קומה 2, דירה 3": the town in the first part, with no
  // comma, and the floor and flat the booking form adds after it. It came out
  // with no town, and the booking reached the provider with none (12.12.2026).
  // Last, so a town in a later part still wins ("הרצל 5 מגדל ב, קציר").
  if (hasDigit(parts[0])) return aroundNumber(parts[0]);
  // "г. Хайфа, ул. Герцля, д. 5", "העיר חיפה, רחוב הרצל 5": the town written
  // first, with a word before it (24.12.2026).
  const first = searchable(parts[0]) ? insideAt(parts[0]) : null;
  return first && !parts[0].slice(first.end).trim() ? first.k : '';
}
