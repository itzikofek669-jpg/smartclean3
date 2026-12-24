import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { chatNameOf } from './chatName';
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
