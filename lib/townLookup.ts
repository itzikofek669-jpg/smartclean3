import { foldText, partOfTown, townNamed } from './cityNames';
import { sameTown } from './townName';

/**
 * Where a town is, by its name, when the towns table does not list it — and
 * where in its town a street is (lookUpStreet, below) — for an urgent request's
 * range check (lib/urgentReach). The same file in the app and on the website,
 * so the same address finds the same place on both.
 *
 * Over HTTP, from the two free services both products already ask for
 * addresses (Photon, then Nominatim), and not the phone's own geocoder:
 * Android's refuses without the location permission, which a client is never
 * required to give — the town was then nowhere, and nobody was in range of it
 * (review 22.12.2026). For a town, only its name is sent; for a street, the
 * street and the town (lookUpStreet).
 *
 * `headers`: the app names itself, as it does wherever it asks these services
 * (app/home.tsx AddressAutocomplete) — both answer 403 to the name Android's
 * HTTP client gives by default (checked 22.12.2026). A browser sends its own
 * and is given none: a header of ours there would cost a preflight the
 * services do not answer.
 *
 * A town is a settlement only — a city, a town, a village, a kibbutz or
 * moshav. Both services list streets, bus stops and neighbourhoods under the
 * same name, and often first: "דגניה" came back as a street in Holon, "נווה
 * שאנן" as a quarter of Tel Aviv before Haifa's (checked against both,
 * 22.12.2026). A name that is only a street or a neighbourhood is in no one
 * place, and gets none.
 *
 * Null when neither knows it, or neither answers in time: the caller falls back
 * to what it has, and never invents a place.
 */
export interface Place { lat: number; lng: number }

/** A point inside Israel's bounds: a hit anywhere else is another country's town of that name. */
export function inIsrael(p: { lat?: unknown; lng?: unknown } | null | undefined): p is Place {
  return typeof p?.lat === 'number' && typeof p?.lng === 'number'
    && p.lat >= 29.3 && p.lat <= 33.5 && p.lng >= 34.1 && p.lng <= 36;
}

/** What OpenStreetMap calls a place people live in that has one position (not a suburb or a quarter of one). */
const SETTLEMENTS = ['city', 'town', 'village', 'hamlet', 'municipality'];

/** A service's answer. `ok` false: there was none — no reception, too slow, or refused (429, 5xx) — which is not "found nothing". */
async function getJson(url: string, ms: number, headers?: Record<string, string>): Promise<{ ok: boolean; body: unknown }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, ...(headers ? { headers } : {}) });
    return res.ok ? { ok: true, body: await res.json() } : { ok: false, body: null };
  } catch {
    return { ok: false, body: null };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * What one request carries of a text: a hundred characters. Never half of an
 * emoji — the cut can fall inside one, and encodeURIComponent throws on the
 * half that is left, which failed the whole request being sent.
 */
function cut(text: string): string {
  const s = text.slice(0, 100);
  return /[\uD800-\uDBFF]$/.test(s) ? s.slice(0, -1) : s;
}

export async function lookUpTown(name: string, headers?: Record<string, string>, ms = 4000): Promise<Place | null> {
  return (await askTown(name, headers, ms)).at;
}

/**
 * The same. `answered`: both services answered, so a null is a town neither knows.
 *
 * `named`: is this the name that was asked for? Without it, as for a sign-up, a
 * profile and an urgent request, the first settlement of the answer is taken.
 * With it (lib/townPoints) one that is called something else is passed over.
 */
export async function askTown(name: string, headers?: Record<string, string>, ms = 4000, named?: (name: string) => boolean): Promise<{ at: Place | null; answered: boolean }> {
  // No town's name is longer; a pasted paragraph is not sent out whole.
  const q = cut(String(name ?? '').trim());
  if (q.length < 2) return { at: null, answered: true };
  const first = await getJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lang=default&limit=8&lat=31.8&lon=34.9`, ms, headers);
  const photon = first.body as
    { features?: { properties?: { countrycode?: string; osm_key?: string; osm_value?: string; name?: unknown }; geometry?: { coordinates?: unknown[] } }[] } | null;
  for (const f of Array.isArray(photon?.features) ? photon.features : []) {
    if ((f?.properties?.countrycode ?? 'IL') !== 'IL') continue;
    if (f?.properties?.osm_key !== 'place' || !SETTLEMENTS.includes(String(f.properties.osm_value))) continue;
    if (named && !named(String(f.properties.name ?? ''))) continue;
    const at = { lat: Number(f?.geometry?.coordinates?.[1]), lng: Number(f?.geometry?.coordinates?.[0]) };
    if (inIsrael(at)) return { at, answered: true };
  }
  const second = await getJson(`https://nominatim.openstreetmap.org/search?format=jsonv2&accept-language=he&countrycodes=il&limit=3&q=${encodeURIComponent(q)}`, ms, headers);
  for (const r of Array.isArray(second.body) ? second.body as { lat?: unknown; lon?: unknown; addresstype?: unknown; name?: unknown }[] : []) {
    // `addresstype`: a town listed as its boundary ("קדימה - צורן") still says village.
    if (!SETTLEMENTS.includes(String(r?.addresstype))) continue;
    if (named && !named(String(r?.name ?? ''))) continue;
    const at = { lat: Number(r?.lat), lng: Number(r?.lon) };
    if (inIsrael(at)) return { at, answered: true };
  }
  return { at: null, answered: first.ok && second.ok };
}

/** How far from its town's point a street may lie and still be that town's, in km. */
export const STREET_MAX_KM = 10;

/**
 * Which door, not which street: the floor, the flat and the entrance of a saved
 * address ("הרצל 5, רמת גן, קומה 2, דירה 3"), and "בית פרטי". They are nobody's
 * business outside, and a search for the whole line finds nothing, or another
 * street. A word that only begins like one ("Flatbush") is a street.
 */
const DOOR_PART = /^(?:קומה|קומת|דירה|כניסה|בית פרטי|floor|apt|apartment|entrance|flat)(?![a-z\u0590-\u05FF])/i;

/** A name as loosely as people type one: "תל-אביב", "קריית אונו", ״ for ", פתח תקווה for פתח תקוה (lib/cityNames). */
const loose = foldText;

/** Kilometres between two points. Here and not imported: each product keeps its own. */
function kmApart(a: Place, b: Place): number {
  const rad = (x: number) => (x * Math.PI) / 180;
  const s = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

/**
 * Where in its town the street of an address is, for the same range check
 * (Ofek, 22.12.2026: "למדוד מהכתובת המלאה"). A job stood at its town's one point
 * in the table, kilometres from the street inside a large town: a provider in
 * Jaffa with a 5 km range was never rung for a job in "תל אביב".
 *
 * `near` is the town's point. A wrong street is worse than the town's centre —
 * the same street name is in other towns, and the first answer for "הרצל 10" in
 * Ramat Gan can be Ness Ziona's — so the town goes into the query, the search
 * leans to `near`, and an answer further than STREET_MAX_KM from it is refused.
 * Only a street, or a building with a number on one: the town itself as the
 * answer means the street was not found, and a shop or an office of that name
 * is not the address.
 *
 * One request, to Photon alone, as the website places a provider's street
 * (lib/cleanerGeocode): Nominatim takes one request a second and blocks whoever
 * passes it, and the address boxes of both products ask it too.
 *
 * The street and the town are what is sent: the floor, the flat and the
 * entrance of a saved address are left out. An address with no street asks
 * nothing.
 *
 * Null when it is not found, or not in time: the caller keeps the town's point.
 * Never throws.
 */
export async function lookUpStreet(address: string, town: string, near: Place, headers?: Record<string, string>, ms = 2500): Promise<Place | null> {
  try {
    const name = String(town ?? '').trim();
    if (name.length < 2 || !Number.isFinite(near?.lat) || !Number.isFinite(near?.lng)) return null;
    // A bracket is a note ("(בית פרטי)"), not a part of the street's name.
    // The town written another way ("Хайфа", "פתח תקווה") goes: its name in the
    // table is what is sent, once. A quarter of it, or one of two joined towns
    // (יפו, קריית חיים, צורן), stays, with the town after it: "הרצל 10, קריית
    // חיים" was asked for as "הרצל 10, חיפה", and a street of that name kilometres
    // away was taken (review 24.12.2026).
    const isTown = (x: string) => x === name || (!!townNamed(name) && townNamed(x) === townNamed(name));
    const written = String(address ?? '').replace(/\([^)]*\)/g, ' ').split(/[,،]/)
      .map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x && !DOOR_PART.test(x));
    // Nothing but the town is left: there is no street to find, and nothing is
    // asked — the only answer taken would be a street named after the town.
    if (!/[^\s.'"]/.test(loose(written.filter((x) => !isTown(x)).join(' ')).split(loose(name)).join(' '))) return null;
    const parts = written.filter((x) => x === name || !isTown(x) || partOfTown(x));
    let q = cut(parts.join(', '));
    if (!loose(q).includes(loose(name))) q += `, ${name}`;
    const { body } = await getJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lang=default&limit=8&lat=${near.lat}&lon=${near.lng}`, ms, headers);
    const photon = body as
      { features?: { properties?: { countrycode?: string; osm_key?: string; osm_value?: string; housenumber?: unknown; city?: unknown }; geometry?: { coordinates?: unknown[] } }[] } | null;
    for (const f of Array.isArray(photon?.features) ? photon.features : []) {
      const tags = f?.properties;
      if ((tags?.countrycode ?? 'IL') !== 'IL') continue;
      // Never the town itself, or a quarter of it. ("place" / "house" is the
      // service's name for an address that is only a point, with no building.)
      if (tags?.osm_key === 'place' && tags?.osm_value !== 'house') continue;
      if (tags?.osm_key !== 'highway' && !String(tags?.housenumber ?? '').trim()) continue;
      // In THIS town, when the answer says which it is in: the bound alone lets
      // a neighbour's street through — "שדרות ירושלים 60, תל אביב" came back
      // first as Ramat Gan's, 4 km away (checked against the service,
      // 23.12.2026). An answer that names no town is judged by the bound. By any
      // of the town's names: the service calls פתח תקוה "פתח תקווה", and her
      // street was thrown away for it (24.12.2026).
      const inTown = loose(String(tags?.city ?? ''));
      if (inTown && !sameTown(String(tags?.city), name) && !inTown.includes(loose(name)) && !loose(name).includes(inTown)) continue;
      const at = { lat: Number(f?.geometry?.coordinates?.[1]), lng: Number(f?.geometry?.coordinates?.[0]) };
      if (inIsrael(at) && kmApart(near, at) <= STREET_MAX_KM) return at;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Where an address is: its street when that can be found, else its town. What
 * a provider's profile stores when she saves her address, in both products
 * (23.12.2026): the editors stored a position only when the phone's own
 * geocoder answered (the app), or never (the website), so the notice asking a
 * provider nothing places for her address sent her to a form that could not
 * place her — and her urgent pushes stayed off.
 *
 * `listed` is the towns table's point for `town` when it has one (no network
 * is asked for the town then). Null when the town itself cannot be found.
 */
export async function lookUpAddress(address: string, town: string, listed: Place | null | undefined, headers?: Record<string, string>): Promise<Place | null> {
  return (await findAddress(address, town, listed, headers))?.at ?? null;
}

/** The same, and what it was found by: her street, or only her town. */
export async function findAddress(address: string, town: string, listed: Place | null | undefined, headers?: Record<string, string>): Promise<{ at: Place; by: 'street' | 'town' } | null> {
  return (await seekAddress(address, town, listed, headers)).found;
}

/** The same. `answered` false: it is not found because a map service did not answer. */
async function seekAddress(address: string, town: string, listed: Place | null | undefined, headers?: Record<string, string>): Promise<{ found: { at: Place; by: 'street' | 'town' } | null; answered: boolean }> {
  const name = String(town ?? '').trim();
  if (!name) return { found: null, answered: true };
  const { at, answered } = inIsrael(listed) ? { at: { lat: listed.lat, lng: listed.lng }, answered: true } : await askTown(name, headers);
  if (!at) return { found: null, answered };
  const street = await lookUpStreet(address, name, at, headers);
  return { found: street ? { at: street, by: 'street' } : { at, by: 'town' }, answered: true };
}

/**
 * Where a provider who signs up is (24.12.2026): the address just typed — her
 * street, else her town — and the device only when neither can be found. The
 * device was asked first, so one who signed up from work, or on the way, stood
 * on every client's map where the phone had been that minute, and was rung for
 * urgent jobs around there.
 *
 * `device` is called only then, so a position (and its permission) is asked of
 * nobody whose address was found. Outside Israel it is no place of work, and is
 * not taken. Null: nothing is known, and the sign-up says so as it does today.
 *
 * "No answer" is not "not found": the services are asked once more, and where the
 * device is taken after all, `unsure` says so. A provider who signed up from work
 * in Tel Aviv for a moshav near Ashkelon stood 60 km away without a word, for good
 * (review 24.12.2026): she is told (placeByDevice), and `placeUnsure: 'device'` is
 * saved with her profile, so that the address is looked up again (placeOnSave).
 */
export async function signUpPlace(p: {
  address: string; town: string; listed?: Place | null;
  device?: () => Promise<Place | null | undefined>; headers?: Record<string, string>;
}): Promise<(Place & { unsure?: true }) | null> {
  let { found, answered } = await seekAddress(p.address, p.town, p.listed, p.headers);
  if (!found && !answered) ({ found, answered } = await seekAddress(p.address, p.town, p.listed, p.headers));
  if (found) return found.at;
  const here = p.device ? await p.device().catch(() => null) : null;
  return inIsrael(here) ? { lat: here.lat, lng: here.lng, ...(answered ? {} : { unsure: true as const }) } : null;
}

/**
 * Kept in the private half of a provider's profile (`placeUnsure`) while the place
 * saved with it was never checked against her address, and removed once it is:
 *
 *   'moved'   she wrote another town while no map service answered: the saved
 *             place is still the old town's.
 *   'device'  she signed up while none answered: it is where her device was.
 */
export type PlaceUnsure = 'moved' | 'device';

/** A saved position this far from the town of its own address is not in it: it was taken from a phone somewhere else. */
export const FAR_FROM_TOWN_KM = 15;

/** How far a provider's saved position is from her town's point, in km; null when either is unknown. */
export function kmFromTown(stored: { lat?: unknown; lng?: unknown } | null | undefined, townPoint: Place | null | undefined): number | null {
  return inIsrael(stored) && inIsrael(townPoint) ? kmApart(stored, townPoint) : null;
}

/** What a profile save does to the saved position, and what to tell her about it. */
export interface PlaceOnSave {
  /** A position to write; 'keep' writes neither lat nor lng; 'clear' removes both. */
  place: Place | 'keep' | 'clear';
  /**
   * '' nothing; 'town': only her town was found; 'none': not even that (placeOnlyTown,
   * placeNotFound). 'unchecked': no map service answered, and the place saved is still
   * the old town's (placeNotChecked).
   */
  say: '' | 'town' | 'none' | 'unchecked';
  /** What `placeUnsure` is to hold after this save; absent: nothing, and one that is there is removed. */
  unsure?: PlaceUnsure;
}

/**
 * The position a provider's profile keeps when she saves it (24.12.2026).
 *
 * Every save looked the address up again, a save of a price alone too: with the
 * map service slow she was moved from her street to the middle of town, and an
 * address nobody could place left her at her old one. So it is looked up only
 * when she changed the address, when no position is saved, or when the saved one
 * is not in her town at all (FAR_FROM_TOWN_KM).
 *
 * Only the town was found, and the saved position is in that town: it stays,
 * being at least as good. Changed and not found at all: it is cleared, because
 * the old one is wrong for certain, and she is told. But only when the services
 * answered, and her town is another one: with the map down, or with a house
 * number put right in a kibbutz the maps do not know, she lost a good position,
 * and her urgent requests with it (review 24.12.2026).
 *
 * No answer, and her town is another one: nothing is changed either, but the
 * saved place is wrong, and it stayed so for good — later saves saw the same
 * address and did not look (review 24.12.2026). So she is told, and `unsure` asks
 * for a mark. `unsure` in the call is that mark as it is saved: with it the address
 * is looked up again on any save, and when her profile is opened (`moved` false).
 *
 * `townBefore`: her town as it was saved before this change. Without it a town
 * nobody can find is taken for a new one.
 *
 * `also`: another way to find the address when this one finds nothing (the
 * phone's own, in the app).
 */
export async function placeOnSave(p: {
  moved: boolean; address: string; town: string; townBefore?: string; listed?: Place | null;
  stored?: { lat?: unknown; lng?: unknown } | null; unsure?: unknown;
  also?: () => Promise<Place | null | undefined>; headers?: Record<string, string>;
}): Promise<PlaceOnSave> {
  const saved = inIsrael(p.stored);
  const mark: PlaceUnsure | undefined = p.unsure === 'moved' || p.unsure === 'device' ? p.unsure : undefined;
  if (!p.moved && !mark && saved && (kmFromTown(p.stored, p.listed) ?? 0) <= FAR_FROM_TOWN_KM) return { place: 'keep', say: '' };
  const { found, answered } = await seekAddress(p.address, p.town, p.listed, p.headers);
  if (found?.by === 'street') return { place: found.at, say: '' };
  if (found) {
    const near = saved && (kmFromTown(p.stored, found.at) ?? Infinity) <= STREET_MAX_KM;
    return { place: near ? 'keep' : found.at, say: p.moved ? 'town' : '' };
  }
  const other = p.also ? await p.also().catch(() => null) : null;
  if (inIsrael(other)) return { place: { lat: other.lat, lng: other.lng }, say: '' };
  const sameAsBefore = sameTown(p.townBefore, p.town);
  // No answer is not "not found": nothing is changed.
  if (!answered) {
    if (p.moved && !sameAsBefore) return { place: 'keep', say: 'unchecked', unsure: 'moved' };
    return { place: 'keep', say: '', ...(mark ? { unsure: mark } : {}) };
  }
  // Not found, and the saved place is the old town's by the mark: as when she had just moved.
  if (!p.moved && mark !== 'moved') return { place: 'keep', say: '' };
  return { place: saved && sameAsBefore && mark !== 'moved' ? 'keep' : 'clear', say: 'none' };
}

/**
 * Where someone with an address in the profile is, for the map and the distances
 * of their own home screen (24.12.2026): the address in ITS town, else the town,
 * else the position saved with the profile. Never the first answer a map service
 * gives for the text — "הרצל 5" is in every town — and never the middle of a
 * region. Null when nothing is known.
 */
export async function ownPlace(p: {
  address: string; town: string; listed?: Place | null;
  saved?: { lat?: unknown; lng?: unknown } | null; headers?: Record<string, string>;
}): Promise<Place | null> {
  const at = await lookUpAddress(p.address, p.town, p.listed, p.headers);
  if (at) return at;
  return inIsrael(p.saved) ? { lat: p.saved.lat, lng: p.saved.lng } : null;
}
