/**
 * The visitor's provider list and "who is free then", as the app reads them
 * (Ofek, 22.12.2026: the app's visitor home looks and behaves like the
 * website's). They come from the notification server's two read-only routes
 * (A-M-Clean worker/notify.js, "The visitors' provider list"): GET
 * /public/providers and GET /public/free. A visitor has no account, and the
 * database shows profiles to signed-in accounts only — so the server hands out a
 * fixed projection of them (a first name and an initial, a town, services,
 * prices, rating, work days; never a phone, an address, a photo or a booking)
 * and answers "free" by working hours and the on/off switch alone.
 *
 * This file is the pure half: the address guard, the answers' parsers, the
 * mapping into the home screen's cleaner shape and the "free" cache. The fetch
 * and the hooks are lib/publicProviders. No Firebase, no React Native, no
 * `process`, and no URL / URLSearchParams (partial in React Native) —
 * test/guestHome.test.mjs runs it in node.
 */
import { getCoordsForCleaner } from './jobUtils';
import { townNamed } from './cityNames';
import { shownPrice } from './providerPrice';
import { payWaysOf } from './payWays';

/** The live notification server — the same address lib/notify.ts uses. */
export const PROD_NOTIFY_URL = 'https://am-clean-notify.amclean.workers.dev';
/**
 * The app is no browser and sends no Origin; it names itself with this header
 * instead, and the server takes it only from a request with no Origin.
 */
export const PUBLIC_APP_HEADER = 'X-AM-Client';
export const PUBLIC_APP_VALUE = 'app';

/** Longer than this and the server is not answering: the screen says so. */
export const FETCH_TIMEOUT_MS = 10_000;

/** A call that did not give an answer: `status` 0 for no network, no address, or a refused one. */
export class PublicError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'PublicError';
    this.status = status;
  }
}

/** The three build-time settings, read by the caller as written (Expo inlines them). */
export interface PublicEnv { useEmulator?: string; notifyUrl?: string; emulatorHost?: string }

/** The host of an http(s) address, lower-cased; '' when it is not one. */
export function hostOf(url: string): string {
  const m = /^https?:\/\/(\[[^\]]+\]|[^/:?#]+)/i.exec(String(url ?? ''));
  return m ? m[1].toLowerCase() : '';
}

const LOCAL_HOSTS: readonly string[] = ['127.0.0.1', 'localhost', '10.0.2.2', '[::1]'];
const LIVE_HOST = /\.(workers\.dev|web\.app|firebaseapp\.com)$/i;

/**
 * The server's address, checked. A store build always asks the live server. A
 * build for the local emulators (EXPO_PUBLIC_USE_EMULATOR=1) may only ever ask
 * a server on this machine, the Android emulator's host, or the emulator host
 * it was given: a local or test run must never reach the live one — where
 * lib/notify.ts, missing its address, quietly falls back to it.
 */
export function publicBase(env: PublicEnv): string {
  if (env.useEmulator !== '1') return PROD_NOTIFY_URL;
  const url = String(env.notifyUrl ?? '').trim().replace(/\/+$/, '');
  if (!url) throw new PublicError('config: EXPO_PUBLIC_NOTIFY_URL is not set (emulator build)', 0);
  const refuse = () => new PublicError(`config: an emulator build may only call a local notify server, not ${url}`, 0);
  if (!/^https?:\/\//i.test(url)) throw refuse();
  // "http://127.0.0.1:1@elsewhere" goes to elsewhere: no user part at all.
  const authority = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0];
  if (authority.includes('@')) throw refuse();
  const host = hostOf(url);
  const extra = String(env.emulatorHost ?? '').trim().toLowerCase();
  const allowed = extra ? [...LOCAL_HOSTS, extra] : LOCAL_HOSTS;
  if (!host || !allowed.includes(host) || LIVE_HOST.test(host)) throw refuse();
  return url;
}

/** One provider, in the shape the home screen's list, map, card and profile read. */
export interface AppCleaner {
  id: string;
  uid: string;
  name: string;
  initials: string;
  city: string;
  region: string;
  workAreas: string[];
  types: string[];
  price: number;
  servicePricing: Record<string, number>;
  rating: number;
  reviews: number;
  level: 'bronze' | 'silver' | 'gold' | 'platinum' | undefined;
  identityVerified: boolean;
  available: boolean;
  availableFlag: boolean;
  onShift: boolean;
  busyNow: boolean;
  busyUntil: null;
  freeActive: never[];
  freeSlots: never[];
  busySlots: never[];
  pendingSlots: never[];
  workDays: number[];
  isMobile: boolean;
  maxDistance: number | undefined;
  languages: string[];
  bringSupplies: boolean | null;
  payment: string[];
  hasPhoto: false;
  photoB64: null;
  showPhone: false;
  phone: '';
  bio: '';
  cleanerAddress: '';
  portfolio: never[];
  reviewsList: never[];
  availability: Record<string, never>;
  availabilitySet: false;
  isReal: false;
  /** From the visitor's list: the profile reads her days from `workDays`. */
  isPublic: true;
  lat: number;
  lng: number;
}

/** Exactly the keys toAppCleaner hands out (test/guestHome.test.mjs holds it to that). */
export const PUBLIC_CLEANER_KEYS: readonly string[] = [
  'id', 'uid', 'name', 'initials', 'city', 'region', 'workAreas', 'types', 'price', 'servicePricing',
  'rating', 'reviews', 'level', 'identityVerified', 'available', 'availableFlag', 'onShift', 'busyNow',
  'busyUntil', 'freeActive', 'freeSlots', 'busySlots', 'pendingSlots', 'workDays', 'isMobile',
  'maxDistance', 'languages', 'bringSupplies', 'payment', 'hasPhoto', 'photoB64', 'showPhone', 'phone',
  'bio', 'cleanerAddress', 'portfolio', 'reviewsList', 'availability', 'availabilitySet', 'isReal',
  'isPublic', 'lat', 'lng',
];

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x) : []);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const REGIONS = new Set(['north', 'center', 'south']);
const LEVELS = new Set(['bronze', 'silver', 'gold', 'platinum']);
const ID = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * One item of /public/providers as the home screen's cleaner — read field by
 * field, every key built here, nothing else copied. What a visitor's list cannot
 * know stays empty: no bookings (so never "busy now"), no hours of her week, no
 * photo (initials), no phone, bio or address. `available` is her switch alone;
 * `onShift` (the green dot) is the server's: switched on and inside today's hours.
 */
export function toAppCleaner(raw: unknown): AppCleaner | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  const id = typeof p.id === 'string' ? p.id : '';
  const name = str(p.name);
  if (!ID.test(id) || !name) return null;
  // By its one Hebrew name (24.12.2026): the dictionaries are keyed by it.
  const town = townNamed(str(p.town)) || str(p.town);
  const areas = strList(p.areas);
  const region = REGIONS.has(str(p.region)) ? str(p.region) : 'center';
  const near = p.near && typeof p.near === 'object' ? p.near as { lat?: unknown; lng?: unknown } : null;
  const nearOk = !!near && typeof near.lat === 'number' && typeof near.lng === 'number'
    && Number.isFinite(near.lat) && Number.isFinite(near.lng);
  // Her town on the map; with none, where she is to within about 5 km; with
  // neither, her areas' or her region's middle (a guess — the list's
  // isRegionGuess knows it for one).
  const at = town
    ? getCoordsForCleaner({ city: town, workAreas: areas, region })
    : nearOk
      ? { lat: near!.lat as number, lng: near!.lng as number }
      : getCoordsForCleaner({ workAreas: areas, region });
  const on = p.on !== false;
  const prices: Record<string, number> = {};
  if (p.prices && typeof p.prices === 'object' && !Array.isArray(p.prices)) {
    for (const [k, v] of Object.entries(p.prices as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) prices[k] = v;
    }
  }
  const maxKm = num(p.maxKm);
  const level = LEVELS.has(str(p.level)) ? str(p.level) as AppCleaner['level'] : undefined;
  return {
    id,
    uid: id,
    name,
    // The cleaners listener's formula: "דנה ל." → "דל".
    initials: name.split(' ').map((w) => w[0] ?? '').join('').slice(0, 2),
    city: town,
    region,
    workAreas: areas,
    types: strList(p.services),
    // The general price, else her lowest by service, as every card shows it (24.12.2026).
    price: shownPrice({ price: num(p.price), servicePricing: prices }) ?? 0,
    servicePricing: prices,
    rating: Math.min(5, Math.max(0, num(p.rating))),
    reviews: Math.max(0, Math.floor(num(p.reviews))),
    level,
    identityVerified: p.verified === true,
    available: on,
    availableFlag: on,
    onShift: on && p.onShift === true,
    busyNow: false,
    busyUntil: null,
    freeActive: [],
    freeSlots: [],
    busySlots: [],
    pendingSlots: [],
    workDays: Array.isArray(p.days) ? p.days.filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6) : [],
    isMobile: p.mobile !== false,
    maxDistance: maxKm > 0 ? maxKm : undefined,
    languages: strList(p.langs),
    bringSupplies: typeof p.supplies === 'boolean' ? p.supplies : null,
    payment: payWaysOf(p.pay, null),
    hasPhoto: false,
    photoB64: null,
    showPhone: false,
    phone: '',
    bio: '',
    cleanerAddress: '',
    portfolio: [],
    reviewsList: [],
    availability: {},
    availabilitySet: false,
    isReal: false,
    isPublic: true,
    lat: at.lat,
    lng: at.lng,
  };
}

/** GET /public/providers' answer: every provider a visitor may see, in the listener's base order. */
export function parseProviders(body: unknown): { cleaners: AppCleaner[]; stale: boolean } {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object' || b.v !== 1 || !Array.isArray(b.providers)) throw new PublicError('bad answer', 200);
  const seen = new Set<string>();
  const cleaners: AppCleaner[] = [];
  for (const item of b.providers) {
    const c = toAppCleaner(item);
    if (!c || seen.has(c.id)) continue;
    seen.add(c.id);
    cleaners.push(c);
  }
  // A steady base order only, as the signed-in list's; what is shown first is
  // decided at the end of the home screen's filter (lib/displayOrder).
  cleaners.sort((a, b2) => a.name.localeCompare(b2.name));
  return { cleaners, stale: b.stale === true };
}

/** Who is free then: ids only, and which of them never set their hours. */
export interface PublicFree {
  free: Set<string>;
  noHours: Set<string>;
  /** The server's word for a time with nobody to book: passed, past the last start, more than a year ahead. */
  flag?: 'past' | 'late' | 'beyond';
}

/** GET /public/free's answer. */
export function parseFree(body: unknown): PublicFree {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object' || b.v !== 1 || !Array.isArray(b.free)) throw new PublicError('bad answer', 200);
  const flag: PublicFree['flag'] = b.past === true ? 'past' : b.late === true ? 'late' : b.beyond === true ? 'beyond' : undefined;
  // A time with nobody to book has nobody in it, whatever came with it.
  if (flag) return { free: new Set(), noHours: new Set(), flag };
  const free = new Set(strList(b.free));
  return { free, noHours: new Set(strList(b.noHours).filter((id) => free.has(id))) };
}

/** The question for that day, start hour and length — built by hand (no URLSearchParams). */
export function freeQuery(ymd: string, h: number, n: number): string {
  return `/public/free?date=${encodeURIComponent(ymd)}&hour=${h}&hours=${n}`;
}

/**
 * Answers already in hand, per day, hour and length, for `ttlMs`. Never more
 * than `cap` of them: past that it starts again from empty.
 */
export function makeFreeCache(ttlMs = 60_000, cap = 200) {
  const kept = new Map<string, { at: number; value: PublicFree }>();
  const keyOf = (ymd: string, h: number, n: number) => `${ymd}|${h}|${n}`;
  return {
    get(ymd: string, h: number, n: number, now: number): PublicFree | null {
      const hit = kept.get(keyOf(ymd, h, n));
      return hit && now - hit.at >= 0 && now - hit.at < ttlMs ? hit.value : null;
    },
    set(ymd: string, h: number, n: number, value: PublicFree, now: number): void {
      const k = keyOf(ymd, h, n);
      if (kept.size >= cap && !kept.has(k)) kept.clear();
      kept.set(k, { at: now, value });
    },
  };
}

/** The little of `fetch` this needs: injected, so test/guestHome.test.mjs can play the server. */
export type FetchLike = (url: string, init: {
  method: 'GET';
  headers: Record<string, string>;
  credentials: 'omit';
  signal: AbortSignal;
}) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface GetJsonDeps {
  fetchImpl: FetchLike;
  timeoutMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: any) => void;
}

/**
 * One GET of a public route, as an object — or a PublicError saying why not:
 * 'network' and 'timeout' (status 0), 'HTTP <status>' for any answer that is
 * not a 2xx (403 before the server takes the app's marker, 429, 503, 404), and
 * 'bad answer' for a body that is not a JSON object. A caller's own abort
 * (`signal`) is thrown as it came, never as a failure: it is no answer to show.
 *
 * The app names itself with X-AM-Client and sends no Origin and no cookies
 * (worker/notify.js takes the marker only from a request with no Origin).
 */
export async function getPublicJson(url: string, deps: GetJsonDeps, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const { fetchImpl, timeoutMs = FETCH_TIMEOUT_MS } = deps;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((id: any) => clearTimeout(id));
  const ctrl = new AbortController();
  let timedOut = false;
  const onAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener('abort', onAbort);
  }
  const timer = setTimer(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
  try {
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await fetchImpl(url, {
        method: 'GET',
        headers: { [PUBLIC_APP_HEADER]: PUBLIC_APP_VALUE, Accept: 'application/json' },
        credentials: 'omit',
        signal: ctrl.signal,
      });
    } catch (e) {
      if (timedOut) throw new PublicError('timeout', 0);
      if (signal?.aborted) throw e;
      throw new PublicError('network', 0);
    }
    if (!res.ok) throw new PublicError(`HTTP ${res.status}`, res.status);
    let body: unknown = null;
    try { body = await res.json(); } catch (e) {
      // Not JSON: a bad answer, below. Stopped by the caller: as it came.
      if (signal?.aborted && !timedOut) throw e;
    }
    if (timedOut) throw new PublicError('timeout', 0);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new PublicError('bad answer', res.status);
    return body as Record<string, unknown>;
  } finally {
    clearTimer(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** One answer of usePublicFree's, as it holds it: for which question, and what came. */
export interface FreeGot { key: string; value?: PublicFree; failed?: boolean }

/**
 * What the "when" card shows for the question `key` (`ymd|h|n`; '' for none):
 *  - its answer, when it came (`got`) or is kept from the last minute (`hit`);
 *  - failed when it did not come — never "nobody is free";
 *  - otherwise pending, with the last answer that came (the list stays, dimmed,
 *    under "בודקים מי פנוי…").
 */
export function freeView(key: string, got: FreeGot | null, last: PublicFree | null, hit: PublicFree | null): {
  value: PublicFree | null; failed: boolean; pending: boolean;
} {
  if (!key) return { value: null, failed: false, pending: false };
  const cur = got && got.key === key ? got : null;
  if (cur?.failed) return { value: null, failed: true, pending: false };
  if (cur) return { value: cur.value ?? null, failed: false, pending: false };
  if (hit) return { value: hit, failed: false, pending: false };
  return { value: last, failed: false, pending: true };
}

// ─── Where a visitor's map opens ─────────────────────────────────────────────

/** City-region span in degrees: the website's zoom 10 (CleanersMap MIN_FIT_ZOOM). */
export const VISITOR_MAP_SPAN = 0.35;
/** Closest a fit goes: the website's maxZoom 12. */
export const VISITOR_MAP_MIN_SPAN = 0.1;

export interface MapRegion { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number }

/**
 * Where a visitor's map opens, as on the website (CleanersMap): nobody's place
 * is known, so it opens on the providers. The pins when they all sit within a
 * city region; otherwise the real pin nearest the median of each coordinate,
 * at city-region level. The country is long and narrow, so fitting pins from
 * Haifa to Tel Aviv zooms out to half the Middle East; and a median that is a
 * real pin never centers the map on empty ground between two groups.
 * Null with no usable pin (the map stays where it is).
 */
export function visitorMapRegion(pins: readonly { lat: number; lng: number }[]): MapRegion | null {
  const pts = pins.filter(p => Number.isFinite(p?.lat) && Number.isFinite(p?.lng)
    && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180);
  if (!pts.length) return null;
  const lats = pts.map(p => p.lat), lngs = pts.map(p => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const span = Math.max(maxLat - minLat, maxLng - minLng) * 1.3;   // room for the pins at the edges
  if (span <= VISITOR_MAP_SPAN) {
    const d = Math.max(span, VISITOR_MAP_MIN_SPAN);
    return { latitude: (minLat + maxLat) / 2, longitude: (minLng + maxLng) / 2, latitudeDelta: d, longitudeDelta: d };
  }
  const mid = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const lat = mid(lats), lng = mid(lngs);
  const k = Math.cos((lat * Math.PI) / 180);   // a degree of longitude is shorter here
  let best = pts[0], bestD = Infinity;
  for (const p of pts) {
    const d = (p.lat - lat) ** 2 + ((p.lng - lng) * k) ** 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  return { latitude: best.lat, longitude: best.lng, latitudeDelta: VISITOR_MAP_SPAN, longitudeDelta: VISITOR_MAP_SPAN };
}

/**
 * One step of the visitor's map: `region` to move to now (null: stay), and
 * `latch` once the map's opening place is settled for this visit — after the
 * fit, or as soon as the visitor put the map somewhere themself (a search, a
 * city filter, "near me", a card, a pan or a pinch: `moved`), so a list that
 * arrives late never pulls the map away from what they chose.
 */
export function visitorMapStep(s: {
  visitor: boolean; fitted: boolean; ready: boolean; moved: boolean;
  pins: readonly { lat: number; lng: number }[];
}): { latch: boolean; region: MapRegion | null } {
  if (!s.visitor || s.fitted || !s.ready) return { latch: false, region: null };
  if (s.moved) return { latch: true, region: null };
  const region = visitorMapRegion(s.pins);
  return region ? { latch: true, region } : { latch: false, region: null };
}
