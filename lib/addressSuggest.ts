/**
 * Addresses offered while one is being typed: the sign-up's address box and the
 * one of the booking and the urgent forms (24.12.2026).
 *
 * Photon (OpenStreetMap's data, built for typing) is asked first. Nominatim,
 * whose rules forbid being asked at every pause of the typing, only when Photon
 * failed or found nothing, and only after the typing has rested longer. Both
 * named in the privacy policy.
 */
export interface AddressOffer { main: string; secondary: string }

/** One request, its body included. */
export const SUGGEST_LIMIT_MS = 4000;
/** How much longer the typing rests before Nominatim is asked. */
export const NOMINATIM_REST_MS = 1000;
const MOST = 6;

/** The whole text of one offer. */
export const offerText = (o: AddressOffer): string => (o.secondary ? `${o.main}, ${o.secondary}` : o.main);

async function getJson(url: string, signal: AbortSignal): Promise<any> {
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  const timer = setTimeout(stop, SUGGEST_LIMIT_MS);
  if (signal.aborted) stop(); else signal.addEventListener('abort', stop);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'AMCleanApp/1.0' } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}

/** Once each: several entries read the same once shortened ("הרצל 10, תל־אביב–יפו" three times), a longer dash or not. */
const once = (offers: AddressOffer[]): AddressOffer[] => {
  const seen = new Set<string>();
  const read = (o: AddressOffer) => offerText(o).replace(/[\s\u05BE\u2010-\u2015-]+/g, ' ');
  return offers.filter((o) => o.main && !seen.has(read(o)) && !!seen.add(read(o))).slice(0, MOST);
};

/** What fits the typed text; `signal`: something else was typed, or the form was closed. */
export async function suggestAddresses(typed: string, signal: AbortSignal): Promise<AddressOffer[]> {
  // 100 characters at most: no address is longer, and a pasted paragraph went out whole.
  // Never half an emoji: encodeURIComponent throws on it.
  const q = encodeURIComponent(String(typed ?? '').trim().slice(0, 100).replace(/[\uD800-\uDBFF]$/, '').trim());
  if (decodeURIComponent(q).length < 2) return [];
  const photon = await getJson(`https://photon.komoot.io/api/?q=${q}&lang=default&limit=8&lat=31.8&lon=34.9`, signal);
  const near = once((Array.isArray(photon?.features) ? photon.features : [])
    .map((f: any) => f?.properties ?? {})
    // It answers with places abroad too.
    .filter((p: any) => (p.countrycode ?? 'IL') === 'IL')
    .map((p: any) => {
      const main = [p.street || p.name, p.housenumber].filter(Boolean).join(' ');
      const town = p.city || p.town || p.village || '';
      return { main, secondary: town === main ? '' : town };
    }));
  if (near.length || signal.aborted) return near;
  await new Promise<void>((done) => {
    const timer = setTimeout(done, NOMINATIM_REST_MS);
    signal.addEventListener('abort', () => { clearTimeout(timer); done(); });
  });
  if (signal.aborted) return [];
  const found = await getJson(`https://nominatim.openstreetmap.org/search?q=${q}&format=json&countrycodes=il&limit=${MOST}&addressdetails=1&accept-language=he`, signal);
  return once((Array.isArray(found) ? found : []).map((p: any) => {
    const a = p?.address || {};
    const said = String(p?.display_name || '').split(',').map((x) => x.trim());
    const road = a.road || a.pedestrian || '';
    return {
      main: road ? [road, a.house_number].filter(Boolean).join(' ') : said[0],
      secondary: a.city || a.town || a.village || a.municipality || said.slice(1, 2).join(''),
    };
  }));
}
