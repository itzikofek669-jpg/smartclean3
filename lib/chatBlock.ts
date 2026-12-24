/**
 * A block between two accounts (24.12.2026), kept on their chat thread:
 * `chats/{pair}.blockedBy`, whoever of the two has blocked the other. Every screen
 * of both products already listens to the reader's threads, so nothing more is
 * read. The rules refuse a message, a request and a job between the two by the
 * same field (firestore.rules pairIsOpen); the server leaves them out of a push.
 *
 * Pure. Threads as lib/docShape shapeChat gives them.
 */
export type Block = 'none' | 'mine' | 'other';

interface Thread { participants: readonly string[]; blockedBy: readonly string[] }

/** The thread of two accounts: their ids, sorted, joined by "_". The rules read it so. */
export const pairId = (a: string, b: string): string => [a, b].sort().join('_');

/** Is the thread blocked, and by this reader? Theirs first: only they can lift it. */
export function blockOf(blockedBy: readonly string[], me: string): Block {
  return blockedBy.length === 0 ? 'none' : blockedBy.includes(me) ? 'mine' : 'other';
}

const otherIn = (t: Thread, me: string): string => t.participants.find((p) => p !== me) ?? '';

/** Everyone this reader does not see in a list, and is not seen by: a block counts both ways round. */
export function hiddenUids(threads: readonly Thread[], me: string): Set<string> {
  return new Set(threads.filter((t) => t.blockedBy.length > 0).map((t) => otherIn(t, me)).filter(Boolean));
}

/**
 * The blocks the server may not have heard of: this reader's own, with a request
 * between the two still waiting. The server ends those (worker/notify.js
 * pair_blocked), and a report lost with the connection left them to be approved.
 */
export function blocksUntold(threads: readonly Thread[], bookings: readonly { status?: unknown; clientUid?: unknown; cleanerId?: unknown }[], me: string): string[] {
  const waits = new Set(bookings.filter((b) => b.status === 'pending' && b.clientUid && b.cleanerId)
    .map((b) => pairId(String(b.clientUid), String(b.cleanerId))));
  return threads.filter((t) => t.blockedBy.includes(me)).map((t) => pairId(me, otherIn(t, me))).filter((id) => waits.has(id));
}
