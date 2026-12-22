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
 * Null when neither knows it, or neither answers in time: the caller falls back
 * to what it has, and never invents a place.
 */
export interface Place { lat: number; lng: number }

/** A point inside Israel's bounds: a hit anywhere else is another country's town of that name. */
export function inIsrael(p: { lat?: unknown; lng?: unknown } | null | undefined): p is Place {
  return typeof p?.lat === 'number' && typeof p?.lng === 'number'
    && p.lat >= 29.3 && p.lat <= 33.5 && p.lng >= 34.1 && p.lng <= 36;
}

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
    { features?: { properties?: { countrycode?: string }; geometry?: { coordinates?: unknown[] } }[] } | null;
  for (const f of Array.isArray(photon?.features) ? photon.features : []) {
    if ((f?.properties?.countrycode ?? 'IL') !== 'IL') continue;
    const at = { lat: Number(f?.geometry?.coordinates?.[1]), lng: Number(f?.geometry?.coordinates?.[0]) };
    if (inIsrael(at)) return at;
  }
  const nominatim = await getJson(`https://nominatim.openstreetmap.org/search?format=jsonv2&accept-language=he&countrycodes=il&limit=3&q=${encodeURIComponent(q)}`, ms, headers);
  for (const r of Array.isArray(nominatim) ? nominatim as { lat?: unknown; lon?: unknown }[] : []) {
    const at = { lat: Number(r?.lat), lng: Number(r?.lon) };
    if (inIsrael(at)) return at;
  }
  return null;
}
