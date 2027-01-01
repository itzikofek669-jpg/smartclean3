/**
 * The visitor's provider list and "who is free then", fetched (the app's port
 * of the website's src/lib/publicProviders and src/hooks/usePublicProviders).
 * The pure half — the address guard, the parsers, the mapping and the cache —
 * is lib/publicData.
 *
 * Only the visitor's home calls these (app/index → HomeScreen visitor). Signed
 * in, the home screen reads the profiles itself, bookings included.
 *
 * The app sends no Origin: it is no browser, and faking the website's would make
 * the server answer it as one. It names itself with X-AM-Client instead, which
 * the server takes only from a request with no Origin (worker/notify.js).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { LINK_AGAIN_MS, findPublic } from './linkAsk';
import { logError } from './logError';
import {
  publicBase, parseProviders, parseFree, freeQuery, makeFreeCache, getPublicJson, freeView,
  type AppCleaner, type PublicFree, type FetchLike, type FreeGot,
} from './publicData';

/** Back in front after this long, the list is read again (its green dots follow the clock). */
const REFRESH_MS = 5 * 60_000;

function getJson(path: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
  // Read as written: Expo inlines only this static form. Throws on a bad
  // address in an emulator build, which the hooks report as a failure.
  let base: string;
  try {
    base = publicBase({
      useEmulator: process.env.EXPO_PUBLIC_USE_EMULATOR,
      notifyUrl: process.env.EXPO_PUBLIC_NOTIFY_URL,
      emulatorHost: process.env.EXPO_PUBLIC_EMULATOR_HOST,
    });
  } catch (e) { return Promise.reject(e); }
  // The fetch, its timeout and what each failure means: lib/publicData (tested in node).
  return getPublicJson(base + path, { fetchImpl: fetch as unknown as FetchLike }, signal);
}

// Once per run of the app: coming back to the visitor's home shows the list at once.
let kept: { at: number; cleaners: AppCleaner[] } | null = null;
let inflight: Promise<AppCleaner[]> | null = null;

function load(): Promise<AppCleaner[]> {
  inflight ??= getJson('/public/providers')
    .then((body) => {
      const r = parseProviders(body);
      kept = { at: Date.now(), cleaners: r.cleaners };
      return r.cleaners;
    })
    .finally(() => { inflight = null; });
  return inflight;
}

/**
 * The provider of a personal link, for a visitor (1.1.2027, lib/linkAsk findPublic): from the
 * same list. With her id the server looks for her past its own copy; an older one, which does
 * not know the word, answers with the list as it has it.
 */
export const linkedPublic = (id: string, still: () => boolean): Promise<AppCleaner | null> => findPublic(
  id, () => (kept ? Promise.resolve(kept.cleaners) : load()),
  () => getJson(`/public/providers?with=${id}`).then((body) => parseProviders(body).cleaners),
  still, () => new Promise((go) => { setTimeout(go, LINK_AGAIN_MS); }),
);

/**
 * The providers a visitor sees — read once per run, and again when the app or
 * the visitor's home comes back to the front after five minutes
 * (`refreshIfStale`). `wanted` false (anyone signed in) reads nothing at all. A
 * failed read with a list already on screen keeps the list; `error` only when
 * no list ever came. `loaded` once an answer came, even an empty one.
 */
export function usePublicProviders(wanted: boolean) {
  const [cleaners, setCleaners] = useState<AppCleaner[]>(() => kept?.cleaners ?? []);
  const [loading, setLoading] = useState(() => wanted && !kept);
  const [loaded, setLoaded] = useState(() => !!kept);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const run = useCallback((quiet: boolean) => {
    if (!quiet) { setLoading(true); setError(null); }
    load().then((list) => {
      if (!mounted.current) return;
      setCleaners(list);
      setLoaded(true);
      setError(null);
    }).catch((e) => {
      if (!mounted.current) return;
      logError('public:providers', e);
      if (!kept) setError(String((e as { message?: string })?.message || 'failed'));
    }).finally(() => { if (mounted.current) setLoading(false); });
  }, []);

  useEffect(() => {
    if (!wanted) return;
    // A fetch from outside React; `loading` turns on as it starts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!kept || attempt > 0) run(!!kept);
  }, [wanted, attempt, run]);

  const refreshIfStale = useCallback(() => {
    if (wanted && kept && Date.now() - kept.at > REFRESH_MS) run(true);
  }, [wanted, run]);

  useEffect(() => {
    if (!wanted) return undefined;
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refreshIfStale(); });
    return () => sub.remove();
  }, [wanted, refreshIfStale]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { cleaners, loading: wanted && loading, loaded, error, retry, refreshIfStale };
}

const freeCache = makeFreeCache();

/**
 * "Who is free then" for the visitor's "when" card: the server's answer for
 * that day, start hour and length (ids only), asked 400 ms after the last
 * change and kept for a minute. `pending` until it is in; `failed` when the
 * server did not answer — never read as "nobody is free".
 *
 * While the next answer is on its way, `value` is the last one that came (the
 * list stays, dimmed, under "בודקים מי פנוי…"). Null only before any answer at
 * all, and when this one failed.
 */
export function usePublicFree(q: { ymd: string; h: number; n: number } | null) {
  const key = q ? `${q.ymd}|${q.h}|${q.n}` : '';
  const [got, setGot] = useState<FreeGot | null>(null);
  const [last, setLast] = useState<PublicFree | null>(null);
  const [attempt, setAttempt] = useState(0);
  const ymd = q?.ymd ?? '';
  const h = q?.h ?? 0;
  const n = q?.n ?? 0;

  useEffect(() => {
    if (!key) return undefined;
    const hit = freeCache.get(ymd, h, n, Date.now());
    // A kept answer: at once, with no wait and no fetch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (hit) { setGot({ key, value: hit }); setLast(hit); return undefined; }
    const ctrl = new AbortController();
    const id = setTimeout(() => {
      getJson(freeQuery(ymd, h, n), ctrl.signal)
        .then((body) => {
          const value = parseFree(body);
          freeCache.set(ymd, h, n, value, Date.now());
          if (!ctrl.signal.aborted) { setGot({ key, value }); setLast(value); }
        })
        .catch((e) => {
          if (ctrl.signal.aborted) return;
          logError('public:free', e);
          setGot({ key, failed: true });
        });
    }, 400);
    return () => { clearTimeout(id); ctrl.abort(); };
  }, [key, ymd, h, n, attempt]);

  const retry = useCallback(() => { setGot(null); setAttempt((x) => x + 1); }, []);
  // A question answered in the last minute (back to a day, hour or length
  // already asked) is answered now, on this render: not "בודקים מי פנוי…" and a
  // dimmed list for the frame before the effect catches up.
  // eslint-disable-next-line react-hooks/purity
  const hit = key ? freeCache.get(ymd, h, n, Date.now()) : null;
  return { ...freeView(key, got, last, hit), retry };
}
