/**
 * Where a town is, by its name, when the towns table does not list it — for an
 * urgent request's range check (lib/urgentReach). The same file in the app and
 * on the website, so the same address finds the same place on both.
 *
 * Over HTTP, from the two free services both products already ask for
 * addresses (Photon, then Nominatim), and not the phone's own geocoder:
 * Android's refuses without the location permission, which a client is never
 * required to give — the town was then nowhere, and nobody was in range of it
 * (review 22.12.2026). Only the town's name is sent.
 *
 * `headers`: the app names itself, as it does wherever it asks these services
 * (app/home.tsx AddressAutocomplete) — both answer 403 to the name Android's
 * HTTP client gives by default (checked 22.12.2026). A browser sends its own
 * and is given none: a header of ours there would cost a preflight the
 * services do not answer.
 *
 * A settlement only — a city, a town, a village, a kibbutz or moshav. Both
 * services list streets, bus stops and neighbourhoods under the same name, and
 * often first: "דגניה" came back as a street in Holon, "נווה שאנן" as a quarter
 * of Tel Aviv before Haifa's (checked against both, 22.12.2026). A name that
 * is only a street or a neighbourhood is in no one place, and gets none.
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

export async function lookUpTown(name: string, headers?: Record<string, string>, ms = 4000): Promise<Place | null> {
  // No town's name is longer; a pasted paragraph is not sent out whole.
  const q = String(name ?? '').trim().slice(0, 100);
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
