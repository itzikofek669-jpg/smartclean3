/**
 * A block between two accounts (24.12.2026), kept on their chat thread:
 * `chats/{pair}.blockedBy`, whoever of the two has blocked the other. Every screen
 * of both products already listens to the reader's threads, so nothing more is
 * read. The rules refuse a message, a request and a job between the two by the
 * same field (firestore.rules pairIsOpen); the server leaves them out of a push.
 *
 * Threads as lib/docShape shapeChat gives them. No Firebase, no React.
 */
export type Block = 'none' | 'mine' | 'other';

interface Thread { participants: readonly string[]; blockedBy: readonly string[] }
export interface BlockedThread extends Thread { participantNames: Readonly<Record<string, string>> }

/** The thread of two accounts: their ids, sorted, joined by "_". The rules read it so. */
export const pairId = (a: string, b: string): string => [a, b].sort().join('_');

/** Raised in place of a request or a job between two who are blocked, for the words that say so. */
export class PairBlockedError extends Error {
  constructor() { super('PAIR_BLOCKED'); this.name = 'PairBlockedError'; }
}

/** Is the thread blocked, and by this reader? Theirs first: only they can lift it. */
export function blockOf(blockedBy: readonly string[], me: string): Block {
  return blockedBy.length === 0 ? 'none' : blockedBy.includes(me) ? 'mine' : 'other';
}

const otherIn = (t: Thread, me: string): string => t.participants.find((p) => p !== me) ?? '';

/** Everyone this reader does not see in a list, and is not seen by: a block counts both ways round. */
export function hiddenUids(threads: readonly Thread[], me: string): Set<string> {
  return new Set(threads.filter((t) => t.blockedBy.length > 0).map((t) => otherIn(t, me)).filter(Boolean));
}

// ── The blocks of whoever is signed in, for every screen ─────────────────────
// Put here by the one listener to their threads (the site: hooks/useConversations;
// the app: app/_layout). Before its first answer nobody is hidden: the rules decide.
interface Blocks { me: string; threads: readonly BlockedThread[]; hidden: ReadonlySet<string> }
const NONE: Blocks = { me: '', threads: [], hidden: new Set() };
let blocks = NONE;
const watchers = new Set<() => void>();
export const blocksNow = (): Blocks => blocks;
export function onBlocks(fn: () => void): () => void {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}
/** The threads as they are now. A new message is no news here: only a block made or lifted draws the lists again. */
export function putBlocks(me: string, threads: readonly BlockedThread[]): void {
  const held = me ? threads.filter((t) => t.blockedBy.length > 0) : [];
  const key = (b: Pick<Blocks, 'me' | 'threads'>) => JSON.stringify([b.me, b.threads.map((t) => [t.participants, t.blockedBy])]);
  if (key(blocks) === key({ me, threads: held })) return;
  blocks = held.length ? { me, threads: held, hidden: hiddenUids(held, me) } : { ...NONE, me };
  watchers.forEach((fn) => fn());
}
/** Is there a block between this reader and that account, as the threads were last heard? */
export function blockWith(uid: string, b: Blocks = blocks): Block {
  const t = b.threads.find((x) => otherIn(x, b.me) === uid);
  return t ? blockOf(t.blockedBy, b.me) : 'none';
}
/** Whom this reader blocked, with the name their thread has. */
export function blockedByMe(b: Blocks = blocks): { otherUid: string; stored: string }[] {
  return b.threads.filter((t) => t.blockedBy.includes(b.me)).map((t) => otherIn(t, b.me)).filter(Boolean)
    .map((uid) => ({ otherUid: uid, stored: b.threads.find((t) => otherIn(t, b.me) === uid)?.participantNames[uid] ?? '' }));
}

// The server is told of a block as it is made (worker/notify.js pair_blocked), and
// ends the requests that wait between the two. A word lost with the connection left
// them to be approved, so it is said again whenever the lists show such a pair.
const told = new Map<string, number>();
const AGAIN_MS = 60_000;
export const blockTold = (chatId: string, nowMs: number): void => { told.set(chatId, nowMs); };
/** The threads the server is to be told of now: this reader's own blocks with a request still waiting between the two. Each once a minute at most. */
export function blocksUntold(bookings: readonly { status?: unknown; clientUid?: unknown; cleanerId?: unknown }[], nowMs: number): string[] {
  const waits = new Set(bookings.filter((b) => b.status === 'pending' && b.clientUid && b.cleanerId)
    .map((b) => pairId(String(b.clientUid), String(b.cleanerId))));
  return blockedByMe().map((x) => pairId(blocks.me, x.otherUid))
    .filter((id) => waits.has(id) && nowMs - (told.get(id) ?? -Infinity) >= AGAIN_MS);
}
