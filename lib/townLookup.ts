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

async function getJson(url: string, ms: number, headers?: Record<string, string>): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, ...(headers ? { headers } : {}) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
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
  // No town's name is longer; a pasted paragraph is not sent out whole.
  const q = cut(String(name ?? '').trim());
  if (q.length < 2) return null;
  const photon = await getJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lang=default&limit=8&lat=31.8&lon=34.9`, ms, headers) as
    { features?: { properties?: { countrycode?: string; osm_key?: string; osm_value?: string }; geometry?: { coordinates?: unknown[] } }[] } | null;
  for (const f of Array.isArray(photon?.features) ? photon.features : []) {
    if ((f?.properties?.countrycode ?? 'IL') !== 'IL') continue;
    if (f?.properties?.osm_key !== 'place' || !SETTLEMENTS.includes(String(f.properties.osm_value))) continue;
    const at = { lat: Number(f?.geometry?.coordinates?.[1]), lng: Number(f?.geometry?.coordinates?.[0]) };
    if (inIsrael(at)) return at;
  }
  const nominatim = await getJson(`https://nominatim.openstreetmap.org/search?format=jsonv2&accept-language=he&countrycodes=il&limit=3&q=${encodeURIComponent(q)}`, ms, headers);
  for (const r of Array.isArray(nominatim) ? nominatim as { lat?: unknown; lon?: unknown; addresstype?: unknown }[] : []) {
    // `addresstype`: a town listed as its boundary ("קדימה - צורן") still says village.
    if (!SETTLEMENTS.includes(String(r?.addresstype))) continue;
    const at = { lat: Number(r?.lat), lng: Number(r?.lon) };
    if (inIsrael(at)) return at;
  }
  return null;
}

/** How far from its town's point a street may lie and still be that town's, in km. */
export const STREET_MAX_KM = 10;

/**
 * Which door, not which street: the floor, the flat and the entrance of a saved
 * address ("הרצל 5, רמת גן, קומה 2, דירה 3"), and "בית פרטי". They are nobody's
 * business outside, and a search for the whole line finds nothing, or another
 * street. A word that only begins like one ("Flatbush") is a street.
 */
const DOOR_PART = /^(?:קומה|דירה|כניסה|בית פרטי|floor|apt|apartment|entrance|flat)(?![a-z\u0590-\u05FF])/i;

/** A name as loosely as people type one: "תל-אביב", "קריית אונו", ״ for ". */
const loose = (s: string): string => s.replace(/[-־–]/g, ' ').replace(/[״”“]/g, '"').replace(/[׳’‘]/g, "'").replace(/קריית/g, 'קרית').replace(/\s+/g, ' ').trim();

/** Kilometres between two points. Here and not imported: this file reads nothing else, in either product. */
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
    const parts = String(address ?? '').replace(/\([^)]*\)/g, ' ').split(',')
      .map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x && !DOOR_PART.test(x));
    // Nothing but the town is left: there is no street to find, and nothing is
    // asked — the only answer taken would be a street named after the town.
    if (!/[^\s.'"]/.test(loose(parts.join(' ')).split(loose(name)).join(' '))) return null;
    let q = cut(parts.join(', '));
    if (!q.includes(name)) q += `, ${name}`;
    const photon = await getJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lang=default&limit=8&lat=${near.lat}&lon=${near.lng}`, ms, headers) as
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
      // 23.12.2026). An answer that names no town is judged by the bound.
      const inTown = loose(String(tags?.city ?? ''));
      if (inTown && !inTown.includes(loose(name)) && !loose(name).includes(inTown)) continue;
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
  const name = String(town ?? '').trim();
  if (!name) return null;
  const at = inIsrael(listed) ? listed : await lookUpTown(name, headers);
  if (!at) return null;
  return (await lookUpStreet(address, name, at, headers)) ?? at;
}
