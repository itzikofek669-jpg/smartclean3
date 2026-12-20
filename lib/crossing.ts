/**
 * Two things at the same moment (simulation of 3,000 people, 20.12.2026).
 * Shared: lib/crossing.ts in the app, src/lib/crossing.ts on the website.
 */

/** How long one approval waits for the one before it: offline, a write never answers. */
const PATIENCE_MS = 15000;
let last: Promise<void> = Promise.resolve();

/**
 * One approval after the other. Each looks for another job at its hour and then
 * writes; a provider who approved two requests for the same hour one after the
 * other on a slow line had both looks done before either write, and two clients
 * were promised the same hour.
 */
export function takeTurn<T>(work: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const patience = new Promise<void>((r) => { timer = setTimeout(r, PATIENCE_MS); });
  const mine = Promise.race([last, patience]).then(() => { clearTimeout(timer); return work(); });
  last = mine.then(() => undefined, () => undefined);
  return mine;
}

/**
 * Run a transaction again when somebody else's write landed between its read
 * and its own. The rules check a rating against the count that stands now, so
 * the loser of two ratings in the same moment is refused ("permission-denied"),
 * which the SDK does not retry as it does its own conflicts — and that rating
 * was left out of the provider's average for good. A real refusal is refused
 * again, about a second later.
 */
export async function whenCrossed<T>(work: () => Promise<T>, tries = 3): Promise<T> {
  for (let n = 1; ; n++) {
    try {
      return await work();
    } catch (err) {
      const code = String((err as { code?: unknown } | null)?.code ?? '');
      if (n >= tries || !/permission-denied|failed-precondition|aborted/.test(code)) throw err;
      await new Promise((r) => setTimeout(r, n * 250 + Math.random() * 250));
    }
  }
}
