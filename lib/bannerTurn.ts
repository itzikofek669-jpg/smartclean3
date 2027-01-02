import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bannerJob, type BannerFields, type BannerJob } from './jobBanner';

/**
 * How long a cleaning that is over stays on the client's banner (Ofek, 2.1.2027): "do
 * not hide the banner as the cleaning ends. Let the client still pay and rate through it
 * the first time he comes in after it, and then move to the next cleaning"; "if he
 * first comes in only the day after, he still sees it once, and it changes after a little".
 *
 * So its turn is an hour (Ofek, later that day; it was two minutes), from the first time he
 * comes in and it is there, whether he stays or comes again. In the middle of paying or rating
 * it waits for him, and he has an hour more as he is back. Nothing ahead: then there is none.
 * Paid and rated, it goes at once (bannerJob). What was left waits on its card in the history.
 * One that ended before his eyes has not had that first time yet: it starts with the next.
 * A moment does not count as either: he is there once he has been for a few seconds.
 *
 * Kept on the device, by the account: on another one of his it has a turn of its own.
 *
 * SHARED: byte-identical in the app (lib/bannerTurn.ts) and on the website
 * (src/lib/bannerTurn.ts).
 */
export const TURN_MS = 60 * 60_000;

/** He came in, or saw it going on: not for the moment before a chat opens over it, nor by what was on the screen until the news came. */
const SEEN_MS = 4_000;
/** So long the device has to say what it kept; then, as with nothing kept. */
const READ_MS = 1_000;

/**
 * A turn is of one end. Booked for three hours it was over at twelve and had its turn; then she
 * asked for one more, or only then began: it ends again, and he is to pay and rate after that.
 */
export const turnKey = (b: BannerFields): string => `${b.id ?? ''}:${Number(b.hours) || 0}${b.startedAt ? ':s' : ''}`;

/** By turnKey: when its turn began; or one of the two below. */
export type Turns = Readonly<Record<string, number>>;
/** It had its turn. */
export const OVER = 0;
/** He is paying or rating: no time goes by. Found so as he comes in — his phone closed the app behind Bit — it starts again. */
export const WAITS = -1;
/** So many are kept, the last ones. */
const KEPT = 40;

/** What is left of a turn that began at `began`; 0 when it is over, and when the device's clock was moved back. */
export function turnLeft(began: number, now: number): number {
  const left = began + TURN_MS - now;
  return left > 0 && left <= TURN_MS ? left : 0;
}

/** As it was kept, with those whose time has gone by since; whatever is not that reads as nothing. */
export function readTurns(raw: unknown, now: number): Turns {
  try {
    const o: unknown = typeof raw === 'string' ? JSON.parse(raw) : null;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    return Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v >= WAITS).slice(-KEPT)
      .map(([id, v]) => [id, v > 0 && !turnLeft(v, now) ? OVER : v]));
  } catch { return {}; }
}

export interface TurnStore {
  read: (who: string) => Promise<string | null> | string | null;
  write: (who: string, text: string) => unknown;
}

/**
 * The job on the banner now, or null: none, or not known yet what had its turn.
 * `inFront`: is the home screen what he looks at? `busy`: is the payment or the rating
 * open? `store` must be one and the same from draw to draw.
 */
export function useBannerTurn<B extends BannerFields>({ who, bookings, now, inFront, busy, store }: {
  who: string; bookings: readonly B[]; now: Date; inFront: boolean; busy: boolean; store: TurnStore;
}): BannerJob<B> | null {
  const [kept, setKept] = useState<{ who: string; at: Turns } | null>(null);
  useEffect(() => {
    let here = true;
    // What he did while it was not known yet stays.
    const know = (raw: unknown) => { if (here) setKept((k) => ({ who, at: { ...readTurns(raw, Date.now()), ...(k?.who === who ? k.at : {}) } })); };
    const late = setTimeout(() => know(null), READ_MS);
    void (async () => {
      let raw: unknown = null;
      try { raw = await store.read(who); } catch { /* as with nothing kept */ }
      clearTimeout(late);
      know(raw);
    })();
    return () => { here = false; clearTimeout(late); };
  }, [who, store]);
  const at = kept && kept.who === who ? kept.at : null;

  const put = useCallback((key: string, v: number) => {
    setKept((k) => {
      if (!k || k.who !== who || k.at[key] === v) return k;
      const { [key]: _was, ...others } = k.at;
      return { who, at: Object.fromEntries([...Object.entries(others), [key, v]].slice(-KEPT)) };
    });
  }, [who]);
  const wrote = useRef<Turns | null>(null);
  useEffect(() => {
    if (!at || wrote.current === at) return;
    const first = wrote.current === null;
    wrote.current = at;
    if (first && !Object.keys(at).length) return;
    try { void Promise.resolve(store.write(who, JSON.stringify(at))).catch(() => {}); } catch { /* not kept: one more turn another time */ }
  }, [at, who, store]);

  const job = useMemo(() => (at ? bannerJob(bookings, now, (b) => at[turnKey(b)] === OVER) : null), [at, bookings, now]);
  const key = job ? turnKey(job.b) : '';
  const ended = job?.stage === 'over' || job?.stage === 'finished';
  const turn = at && key ? at[key] : undefined;

  // Those he saw before they were over, since he came in.
  const watched = useRef(new Set<string>());
  useEffect(() => {
    if (!inFront) { watched.current.clear(); return; }
    if (!key) return;
    if (ended && busy) { put(key, WAITS); return; }
    if (ended && turn === undefined && watched.current.has(key)) return;
    const began = ended && turn !== undefined && turn !== WAITS;
    const left = began ? turnLeft(turn, Date.now()) : SEEN_MS;
    if (!left) { put(key, OVER); return; }
    const timer = setTimeout(() => {
      if (!ended) watched.current.add(key);
      else put(key, began ? OVER : Date.now() - SEEN_MS);
    }, left);
    return () => clearTimeout(timer);
  }, [inFront, key, ended, busy, turn, put]);

  return job;
}
