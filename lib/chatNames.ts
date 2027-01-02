import { doc, getDoc, getDocFromServer } from 'firebase/firestore';
import { db } from './firebase';
import { chatNameOf, isDemoId } from './chatName';
import { logError } from './logError';
import type { RingHours } from './quietHours';

/** Read once while the app runs: a list of chats asks for each of its names. */
const known = new Map<string, string>();

/** The name read before, or undefined. */
export const knownChatName = (uid: string): string | undefined => known.get(uid);

/**
 * The other side's name, from their profile (rules in lib/chatName). '' when they
 * have none; null when it was not read, to be asked for again another time.
 */
export async function readChatName(uid: string, stored?: string): Promise<string | null> {
  if (!uid) return '';
  const had = known.get(uid);
  if (had) return had;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    const name = chatNameOf(uid, snap.exists() ? snap.data() : null, stored);
    if (name) known.set(uid, name);
    return name;
  } catch (err) {
    logError('chat:name', err);
    return null;
  }
}

/** The other side's account, as it was when the chat was opened. Who they are, and when alerts ring them (lib/chatHours). */
export interface ChatSide extends RingHours { role?: unknown; blocked?: unknown }

/**
 * The account on the other side of this chat; 'gone' when it was deleted, and null when
 * that is not known. Only on the server's own word that there is none: with no connection,
 * or an answer that did not come, it is as before (24.12.2026). A demonstration provider
 * never had one.
 */
export async function chatSide(chatId: string, myUid: string): Promise<ChatSide | 'gone' | null> {
  const uid = chatId.startsWith(`${myUid}_`) ? chatId.slice(myUid.length + 1) : chatId.slice(0, -myUid.length - 1);
  if (!uid || isDemoId(uid)) return null;
  try {
    const snap = await getDocFromServer(doc(db, 'users', uid));
    return snap.exists() ? snap.data() as ChatSide : 'gone';
  } catch {
    return null;
  }
}
