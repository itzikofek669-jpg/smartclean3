/**
 * Wait for a save no longer than `ms`. On a line that is connected and gives no
 * answer — a train's, a hotel's — it may never say how it ended, and the window
 * stood on "…" with no word and no way out (review 24.12.2026). What was begun
 * is not stopped and may still land, so what is saved this way must be safe to
 * send again (lib/payWays paidAnswer, lib/reviews submitReview).
 */
export function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('no answer')), ms); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
