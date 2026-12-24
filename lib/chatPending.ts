/**
 * A chat message that has not left the device yet (24.12.2026).
 *
 * SHARED: byte-identical in the app (lib/chatPending.ts) and on the website
 * (src/lib/chatPending.ts). Pure, and imports nothing.
 *
 * Written with no reception it was drawn as any sent message; the app was
 * closed, the message was gone, and the other side never got it. `pending` is
 * the document's own `metadata.hasPendingWrites`, on a listener asked with
 * `{ includeMetadataChanges: true }`. It is sent by itself when the connection
 * is back: never send it again.
 */
export interface PendingRow {
  pending?: boolean;
  /** When it was written, ISO, on this device. */
  createdAt?: unknown;
}

/** On a good line a message is on its way for a moment: nothing is said before this. */
export const PENDING_SHOW_MS = 2000;

/** Say "waiting to be sent" under this message? */
export function waitsToSend(m: PendingRow | null | undefined, now: number = Date.now()): boolean {
  if (!m?.pending) return false;
  const at = typeof m.createdAt === 'string' ? Date.parse(m.createdAt) : NaN;
  // The clock moved back since: say it, rather than never.
  return !Number.isFinite(at) || at > now || now - at >= PENDING_SHOW_MS;
}

/** In how many ms the next line is due, for one timer; null when none is. */
export function nextWaitIn(list: readonly PendingRow[], now: number = Date.now()): number | null {
  let best: number | null = null;
  for (const m of list) {
    if (!m.pending || waitsToSend(m, now)) continue;
    const left = Math.max(50, Date.parse(String(m.createdAt)) + PENDING_SHOW_MS - now);
    if (best === null || left < best) best = left;
  }
  return best;
}

/** Is anything still waiting, whatever its age? The website asks before the tab is closed. */
export function anyPending(list: readonly PendingRow[]): boolean {
  return list.some((m) => m.pending === true);
}
