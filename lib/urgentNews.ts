/**
 * What a push about the client's urgent request asks the home screen to show
 * (24.12.2026, worker/notify.js):
 *
 *   'wait'  nobody has taken it and its hour is near: the waiting card, saying
 *           what can still be done.
 *   'end'   its hour came and nobody took it: the "when" card, saying so.
 *
 * The same way as lib/rateAsk: the ask waits here for the home screen to take
 * it, and `onUrgentNews` tells one that is already in front, which gets no
 * focus event. Pure: no Firebase, no React.
 */
export type UrgentNews = 'wait' | 'end';

/** Long enough for a sign-in on the way. */
export const URGENT_NEWS_MS = 30 * 60000;

let told: { kind: UrgentNews; at: number } | null = null;
const listeners = new Set<() => void>();

export function tellUrgentNews(kind: UrgentNews, nowMs: number): void {
  told = { kind, at: nowMs };
  listeners.forEach((fn) => fn());
}

/** Handed over once; '' when there is none or it is too old. */
export function takeUrgentNews(nowMs: number): UrgentNews | '' {
  const n = told;
  told = null;
  return n && nowMs >= n.at && nowMs - n.at < URGENT_NEWS_MS ? n.kind : '';
}

/** Hear of it while already in front. Returns the way to stop. */
export function onUrgentNews(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
