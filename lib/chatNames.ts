import { doc, getDoc, getDocFromServer } from 'firebase/firestore';
import { db } from './firebase';
import { chatNameOf, isDemoId } from './chatName';
import { logError } from './logError';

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

/**
 * Was the account on the other side of this chat deleted? Only on the server's own
 * word that there is none: with no connection, or an answer that did not come, it is
 * as before (24.12.2026). A demonstration provider never had one.
 */
export async function chatSideGone(chatId: string, myUid: string): Promise<boolean> {
  const uid = chatId.startsWith(`${myUid}_`) ? chatId.slice(myUid.length + 1) : chatId.slice(0, -myUid.length - 1);
  if (!uid || isDemoId(uid)) return false;
  try {
    return !(await getDocFromServer(doc(db, 'users', uid))).exists();
  } catch {
    return false;
  }
}
