import { arrayUnion, collection, doc, runTransaction } from 'firebase/firestore';
import { db } from './firebase';
import { notify } from './notify';

export interface ChatLine {
  /** The message's own document (newLineId): the same one on every try of the same line. */
  id: string;
  myUid: string;
  /** As they are in the two profiles, or '': a word that stands for a name is not stored as one. */
  myName: string;
  otherUid: string;
  otherName: string;
  text: string;
  /**
   * A line nobody typed, about something the other side is told of anyway
   * (lib/tellApproved): it rings nobody, and "new message" is not raised for it.
   */
  auto?: boolean;
}

/** What was kept in place of a name: lib/docShape drops them when a thread is read. */
const NOT_A_NAME = ['לקוח', 'נותן שירות', '...', '?'];

/**
 * The names a thread keeps, by uid. One that is not there, or was not read, is left
 * as the thread has it: "..." was stored in its place and read as the person's name
 * (24.12.2026). None at all: no field, since an empty map would take away the names
 * that are there.
 */
export function threadNames(names: Record<string, string | undefined>): { participantNames?: Record<string, string> } {
  const known = Object.entries(names).filter((n): n is [string, string] => !!n[1] && !NOT_A_NAME.includes(n[1]));
  return known.length ? { participantNames: Object.fromEntries(known) } : {};
}

/** A document id for a line about to be sent. */
export const newLineId = (): string => doc(collection(db, 'chats')).id;

/**
 * One line of text to somebody, as the messages screen sends it (app/messages.tsx
 * send): the message, the thread, the push. Throws when it was not sent. The
 * website's is lib/chat sendTextOnce.
 *
 * Safe to send again. It is a transaction on a document of its own, and not a plain
 * write: with no reception that one waits in the phone, lands later, and the second
 * press sent a second copy. Here nothing waits, and a line that did land — its
 * answer was lost on the way — is found there and not written twice.
 *
 * `gaveUp` is asked just before the write: the screen has said "not sent" by then.
 */
export async function sendChatLine({ id, myUid, myName, otherUid, otherName, text, auto = false }: ChatLine, gaveUp: () => boolean = () => false): Promise<void> {
  if (!id || !myUid || !otherUid || !text) throw new Error('sendChatLine: nobody to send to');
  const participants = [myUid, otherUid].sort();
  const chatId = participants.join('_');
  const thread = doc(db, 'chats', chatId);
  const message = doc(db, 'chats', chatId, 'messages', id);
  const last = await runTransaction(db, async (tx) => {
    const there = await tx.get(message);
    // Landed before, and its thread with it. That one may have moved on since: taken
    // back to this line, it fell down the list with an old time, and the client's
    // phone popped it up as new (24.12.2026). A push would be about the other message.
    if (there.exists()) return (await tx.get(thread)).data()?.lastMessageAt === there.data().createdAt;
    if (gaveUp()) throw new Error('sendChatLine: too late');
    // One time for the message and the thread: the push is by it (worker/notify.js).
    const now = new Date().toISOString();
    tx.set(message, { text, fromUid: myUid, createdAt: now });
    tx.set(thread, {
      participants,
      lastMessage: text,
      lastMessageAt: now,
      lastSenderUid: myUid,
      ...threadNames({ [myUid]: myName, [otherUid]: otherName }),
      unreadBy: arrayUnion(otherUid),
      // A new message brings the thread back to both, also to who had hidden it.
      deletedFor: [],
      // This very message's own time, not `true`: nothing ever set that back, and after
      // one approval no later message in the chat popped up (review 20.12.2026).
      // app/_layout, and the website, skip only the message it stamps.
      ...(auto ? { lastMessageAuto: now } : {}),
    }, { merge: true });
    return true;
  });
  if (last && !auto) void notify({ event: 'message', chatId });
}
