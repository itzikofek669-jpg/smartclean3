/**
 * A save that may wait for a connection (24.12.2026). Firestore keeps a write
 * made with no reception and its promise stays open until the connection is
 * back: it is neither saved nor refused, and pressing again makes a second one.
 * `slow` is called once if there is no answer in `ms`; the answer itself, or
 * the refusal, still arrives as ever, however late.
 */
export function withSlowNotice<T>(ms: number, work: Promise<T>, slow: () => void): Promise<T> {
  const id = setTimeout(slow, ms);
  return work.finally(() => clearTimeout(id));
}
