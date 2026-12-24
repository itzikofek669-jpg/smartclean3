// Cleaner discovery search — what a typed query actually selects.
//
// ── The bug this replaces ───────────────────────────────────────────────────
// A query that resolved to a PLACE (a city name, or a picked dropdown result)
// did not filter at all. It only re-sorted: searching "חיפה" returned every
// cleaner in the country, 207 of them in a seeded run, with Haifa merely near
// the top. Searching "תל אביב" put a Ramat Gan cleaner first and left the two
// actual Tel Aviv cleaners further down the list.
//
// From the other side of the screen that is simply a search box that does
// nothing, and that is exactly how it was reported: "doesn't find by name or
// by city". Names and services did filter; cities never did.
//
// The mobile app had the opposite bug with the same cause. It matched a city
// by text alone, against the cleaner's own `city` field — so with every real
// cleaner registered in חריש, searching חדרה, ten kilometres away, returned an
// empty list. One product showed everyone, the other showed no one, and both
// were wrong for the same reason: neither asked whether the cleaner goes there.
//
// The original reasoning is in the old comment — "never hides them, so the
// list is never empty just because of a radius" — and it is not wrong about
// the risk. A cleaner who lives in Pardesiya genuinely serves Netanya, and a
// strict city-text match would hide her. The answer is not to skip filtering,
// it is to filter on the right thing: whether she travels to the place you
// searched for.
//
// ── The rule ────────────────────────────────────────────────────────────────
// A cleaner answers a place search when EITHER
//   • her own text — name, city, work areas, services — contains the query, or
//   • the place is inside the distance she said she travels (`maxDistance`,
//     defaulting to the same 30 km the urgent broadcast uses).
// A cleaner we cannot place at all is kept rather than dropped: no coordinates
// means we do not know she is far away, and hiding a real cleaner on a guess
// is worse than showing one extra.
//
// Kept identical between the two products — shared-files.sha256 covers it.
import { cityFromAddress } from './cityFromAddress';
import { allCityNames, bareText, foldText, otherTownNames, townNamed } from './cityNames';
import { townOf } from './townName';

/** The fields discovery search reads. Deliberately structural — the Cleaner
 *  type carries thirty more that have nothing to do with searching. */
export interface SearchableCleaner {
  name?: string;
  city?: string;
  workAreas?: string[];
  services?: string[];
  lat?: number;
  lng?: number;
  maxDistance?: number;
}

export interface Place {
  lat: number;
  lng: number;
}

/** How far a cleaner travels when she never said. Matches the urgent broadcast. */
export const DEFAULT_TRAVEL_KM = 30;

/**
 * Text compared the way people type it: ״ and ", hyphens and spaces, קרית and
 * קריית, תקווה and תקוה, and case. Without it "תל-אביב" found nobody listed in
 * "תל אביב". The folding itself is lib/cityNames foldText, the one the towns'
 * names are read by.
 */
export function normText(s: string | null | undefined): string {
  return foldText(s);
}

/**
 * A short text that matched after the folding: is it there as it was typed too?
 * Under five letters a doubled yod is another word: a search for a provider
 * called איילת listed everyone in אילת (review 24.12.2026).
 */
export function asTyped(raw: string | null | undefined, query: string): boolean {
  if (normText(query).length >= 5) return true;
  const plain = (s: string) => bareText(s).replace(/וו/g, 'ו');
  const text = String(raw ?? '');
  return plain(text).includes(plain(query)) || text.includes(query.trim());
}

/** Everything about a cleaner that free text is matched against, as she wrote it. */
const ownText = (c: SearchableCleaner): string => [c.name, c.city, ...(c.workAreas ?? []), ...(c.services ?? [])]
  .filter(Boolean)
  .join(' ');

/** The same, for comparing. */
export function haystack(c: SearchableCleaner): string {
  return normText(ownText(c));
}

/** Does the cleaner's own text answer this query? */
export function textMatches(c: SearchableCleaner, query: string): boolean {
  const q = normText(query);
  if (!q) return false;
  if (haystack(c).includes(q) && asTyped(ownText(c), query)) return true;
  // Her town by another of its names: "Haifa" for one listed in חיפה, "תל אביב
  // יפו" for תל אביב, and one who saved "Хайфа" found by חיפה (24.12.2026).
  const town = townNamed(query);
  return !!town && !!c.city && town === townOf(c.city);
}

/**
 * Which of her services the search box or the filter's types asked for. A
 * card that folds her services to two shows these first: a search for חלונות
 * listed a cleaner with a free slot whose card had folded windows out of
 * sight (Ofek, 21.11.2026). The filter's choices come first — a broad word
 * typed as well ("ניקיון") must not push them back out of the two — then
 * what the text matched, each in her order. `label` is a service's name in
 * the screen's language, so "Windows" counts too.
 */
export function servicesAsked(
  services: readonly string[],
  query: string,
  chosen: readonly string[],
  label: (service: string) => string = () => '',
): string[] {
  const q = normText(query);
  const picked = services.filter((s) => chosen.includes(s));
  const typed = q ? services.filter((s) => !picked.includes(s)
    && (normText(s).includes(q) || normText(label(s)).includes(q))) : [];
  return [...picked, ...typed];
}

/**
 * The town a query names, if it names one.
 *
 * The app used to accept only an exact Hebrew key of the city table, so the
 * fix for "search by town finds nothing" survived in six of seven languages:
 * "Hadera", "תל-אביב", "פרדס חנה כרכור" and a half-typed "חדר" all fell back to
 * matching the cleaner's own city text, and found nobody. The website had a
 * looser rule of its own; this is the one rule both now use.
 *
 * An exact match — Hebrew or the viewer's language, after normText — always
 * wins. A PARTIAL one (the start of a town's name, two letters or more) counts
 * only when `allowPartial`: callers pass false when the text already matches a
 * cleaner's name, so "אבי" finds Avi rather than dragging the list to תל אביב.
 * Among partial matches the shortest name wins — "חדר" is חדרה, not חדרה-West.
 *
 * Beyond Hebrew and the viewer's language, a town is found by its name in any
 * language of lib/cityNames: "Afula", "Хайфа" and "عرابة" each find their town
 * whatever language the screen is in. Two limits keep that from swallowing
 * other searches: `otherLanguages` is false when the text already matches a
 * cleaner's name (a cleaner called Omer must not drag the map to the town of
 * עומר), and a name in another language counts as started only from three
 * letters ("ha", "al", "ка" begin dozens of them).
 *
 * An address typed whole is its town: "הרצל 5, חיפה" (decision 7).
 */
export function resolvePlace(
  query: string,
  table: Record<string, Place>,
  nameOf: (city: string) => string = () => '',
  allowPartial = true,
  otherLanguages = true,
): (Place & { city: string }) | null {
  const q = normText(query);
  if (!q) return null;
  // The town by any of its accepted names (lib/cityNames): פתח תקווה, תל אביב
  // יפו, נצרת עלית and Хайфа found nothing, or another town (24.12.2026). When
  // the text is also a cleaner's name, only as the table or the screen writes it.
  const town = townNamed(query);
  if (town && Object.prototype.hasOwnProperty.call(table, town)
    && (otherLanguages || (normText(town) === q && asTyped(town, query)) || normText(nameOf(town)) === q)) return { city: town, ...table[town] };
  let partial: string | null = null;
  let partialLen = Infinity;
  let also: string | null = null;
  let alsoLen = Infinity;
  for (const city of Object.keys(table)) {
    const own = [city, nameOf(city)].map(normText).filter(Boolean);
    const { others, more } = otherLanguages ? spelled(city) : NO_NAMES;
    // The table's own name for it, when lib/cityNames has not read it above. Not
    // רינה for ריינה: that is a woman's name, one letter short of the town.
    if ((own.includes(q) && (q.length >= 5 || q !== normText(city) || sameLetters(query, city))) || others.includes(q)) return { city, ...table[city] };
    // An abbreviation typed without its mark, when it is long enough to be
    // nothing else: ראשלצ is ראשל"צ. (Two bare letters — תא, כס — are not.)
    if (q.length >= 4 && own.some((n) => n.includes('"') && n.replace('"', '') === q)) return { city, ...table[city] };
    if (allowPartial && q.length >= 2) {
      // The shortest name that starts with the query, in whichever language.
      for (const n of [...own, ...(q.length >= 3 ? others : [])]) {
        // Not the name itself: that was asked above, and רינה is not ריינה here either.
        if (n.startsWith(q) && n !== q && n.length < partialLen && (n !== normText(city) || asTyped(city, query))) { partial = city; partialLen = n.length; }
      }
      // The start of another spelling ("זיכר", "Petach T") only when no town's
      // own name starts so: "כר" is כרמיאל, not כרכור.
      if (q.length >= 3) for (const n of more) if (n.startsWith(q) && n.length < alsoLen) { also = city; alsoLen = n.length; }
    }
  }
  let found = partial ?? also;
  if (!found && allowPartial && /[,\d]/.test(query)) {
    const of = cityFromAddress(query, table);
    if (of && Object.prototype.hasOwnProperty.call(table, of)) found = of;
  }
  return found ? { city: found, ...table[found] } : null;
}

/** The names of a town in the other languages, and its other spellings, folded once. */
const NO_NAMES: { others: string[]; more: string[] } = { others: [], more: [] };
const foldedNames = new Map<string, { others: string[]; more: string[] }>();
function spelled(city: string): { others: string[]; more: string[] } {
  let names = foldedNames.get(city);
  if (!names) {
    names = { others: allCityNames(city).slice(1).map(normText).filter(Boolean), more: otherTownNames(city).map(normText).filter(Boolean) };
    foldedNames.set(city, names);
  }
  return names;
}
/** Written with the same letters, doubled ones too. */
const sameLetters = (a: string, b: string): boolean => a.replace(/[^\u05D0-\u05EA]/g, '') === b.replace(/[^\u05D0-\u05EA]/g, '');

/**
 * The towns to offer under a field while one is typed: Hebrew keys of `known`,
 * found by any of their names and spellings in any language, each town once.
 * An exact name first, then those starting with the text (the town's own names
 * before its other spellings: "קריי" is קריית שמונה before חיפה, for קריית
 * חיים), then those containing it. The caller shows each in its reader's language, and an
 * address keeps the Hebrew key (24.12.2026: the address field offered פתח
 * תקוה to nobody who typed "פתח תקוו", and nothing at all to "Haif").
 */
export function suggestTowns(text: string, known: Record<string, unknown>, limit = 6): string[] {
  const squeeze = (n: string) => n.replace(/[\s"]+/g, '');
  const q = squeeze(normText(text));
  if (!q) return [];
  const named = townNamed(text);
  const found: { city: string; rank: number }[] = [];
  for (const city of Object.keys(known)) {
    // The table's second key for a town leads to the first.
    const one = townNamed(city);
    if (one && one !== city && Object.prototype.hasOwnProperty.call(known, one)) continue;
    const { others, more } = spelled(city);
    const own = [normText(city), ...others].map(squeeze);
    const also = more.map(squeeze);
    const rank = city === named || own.includes(q) || also.includes(q) ? 0
      : own.some((n) => n.startsWith(q)) ? 1 : also.some((n) => n.startsWith(q)) ? 2
      : own.some((n) => n.includes(q)) ? 3 : also.some((n) => n.includes(q)) ? 4 : 5;
    if (rank < 5) found.push({ city, rank });
  }
  return found.sort((a, b) => a.rank - b.rank).slice(0, limit).map((x) => x.city);
}

export interface SearchHint { kind: 'town' | 'name' | 'service'; label: string; key: string }

/** Lines under the search box, and of each kind: names and services keep their places. */
const HINTS = 8, TOWN_HINTS = 6, NAME_HINTS = 3, SERVICE_HINTS = 3;

/**
 * What to offer under the search box while one is typed: towns, then providers'
 * names, then services, one function for both products (decision 7, 24.12.2026).
 * The names come in the order they were given, and the screens give them
 * shuffled (lib/displayOrder): three places are too few to be always the same
 * people's.
 */
export function searchHints(text: string, from: {
  /** The towns' table. */
  known: Record<string, unknown>;
  /** Providers' own towns that it does not hold. */
  unlisted?: readonly string[];
  /** The providers on the list; none on a provider's own board. */
  names?: readonly string[];
  /** By their Hebrew keys. */
  services?: readonly string[];
  /** In the screen's language. */
  townName?: (city: string) => string;
  serviceName?: (service: string) => string;
}): SearchHint[] {
  const q = normText(text);
  if (!q) return [];
  const hint = (kind: SearchHint['kind'], key: string, label = key): SearchHint => ({ kind, key, label: (label || key).trim() });
  const once = (list: SearchHint[], limit: number) => list.filter((x, i) => list.findIndex((y) => y.label === x.label) === i).slice(0, limit);
  const has = (s: string) => normText(s).includes(q) && asTyped(s, text);
  const starts = (s: string) => Number(normText(s).startsWith(q));
  const names = once((from.names ?? []).filter((n) => !!n && has(n)).sort((a, b) => starts(b) - starts(a)).map((n) => hint('name', n)), NAME_HINTS);
  const serviceName = from.serviceName ?? (() => '');
  const services = once((from.services ?? []).filter((x) => !!x && (has(x) || has(serviceName(x)))).map((x) => hint('service', x, serviceName(x))), SERVICE_HINTS);
  const towns = once([
    ...suggestTowns(text, from.known, 2 * TOWN_HINTS),
    ...(from.unlisted ?? []).filter((c) => !!c && normText(c).includes(q)),
  ].map((c) => hint('town', c, from.townName?.(c))), Math.min(TOWN_HINTS, HINTS - names.length - services.length));
  const all = [...towns, ...names, ...services];
  // One that is the very text typed says nothing new.
  return all.length === 1 && all[0].label === text.trim() ? [] : all;
}

/**
 * Does this cleaner travel to `place`?
 *
 * `distanceKm` is injected rather than imported so this stays pure and
 * testable; callers pass the same haversine the rest of the app uses.
 */
export function servesPlace(
  c: SearchableCleaner,
  place: Place,
  distanceKm: (a: Place, b: Place) => number,
): boolean {
  if (typeof c.lat !== 'number' || typeof c.lng !== 'number') return true; // unplaceable — keep
  const reach = typeof c.maxDistance === 'number' && c.maxDistance > 0 ? c.maxDistance : DEFAULT_TRAVEL_KM;
  return distanceKm(place, { lat: c.lat, lng: c.lng }) <= reach;
}

/**
 * Should this cleaner appear for this search?
 *
 * `place` is non-null when the query resolved to somewhere on the map — a city
 * name or a picked dropdown result. An empty query keeps everyone.
 */
export function matchesSearch(
  c: SearchableCleaner,
  query: string,
  place: Place | null,
  distanceKm: (a: Place, b: Place) => number,
): boolean {
  if (!query.trim()) return true;
  if (textMatches(c, query)) return true;
  return place ? servesPlace(c, place, distanceKm) : false;
}

/**
 * The search step of both cleaner lists, as one testable function.
 *
 * Each screen did this inline — filter, then re-derive the text match inside
 * the sort comparator — and that inline wiring is exactly where all three
 * search bugs lived, out of reach of every test. Here each cleaner is adapted
 * once (the app's list rebuilds on every render, and building the searchable
 * shape twice per comparison was measurable at 700 cleaners), and the caller
 * gets back who stays plus whether their own text matched, so it can put the
 * cleaners who actually say that town above the ones who merely travel there.
 */
export function searchCleaners<T>(
  cleaners: T[],
  query: string,
  place: Place | null,
  toSearchable: (c: T) => SearchableCleaner,
  distanceKm: (a: Place, b: Place) => number,
): { item: T; textHit: boolean }[] {
  const q = query.trim();
  const kept: { item: T; textHit: boolean }[] = [];
  for (const item of cleaners) {
    if (!q) { kept.push({ item, textHit: false }); continue; }
    const s = toSearchable(item);
    const textHit = textMatches(s, q);
    if (textHit || (place && servesPlace(s, place, distanceKm))) kept.push({ item, textHit });
  }
  return kept;
}
