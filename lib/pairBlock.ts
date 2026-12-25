import { arrayRemove, arrayUnion, doc, getDoc, runTransaction, type Transaction } from 'firebase/firestore';
import { blockTold, PairBlockedError, pairId } from './chatBlock';
import { shapeChat } from './docShape';
import { db } from './firebase';
import { notify } from './notify';
import { threadNames } from './sendChatLine';

/** Inside the transaction that would tie two accounts together: their thread, as it is now, has no block. The rules refuse it too, with no word why. */
export async function needOpenPair(tx: Transaction, a: string, b: string): Promise<void> {
  if (!a || !b) return;
  if (shapeChat((await tx.get(doc(db, 'chats', pairId(a, b)))).data()).blockedBy.length) throw new PairBlockedError();
}

const nameIn = (uid: string): Promise<string> => getDoc(doc(db, 'users', uid)).then((s) => String(s.data()?.name || ''), () => '');

/**
 * Block the other side of a chat, or lift one's own block (24.12.2026). Saved or
 * failed, never waiting to be sent: a transaction. On a thread already blocked by
 * the other side the rules take no other field with it. The website's is
 * lib/chat setBlocked.
 */
export async function setBlocked(myUid: string, otherUid: string, on: boolean): Promise<void> {
  const chatId = pairId(myUid, otherUid);
  const thread = doc(db, 'chats', chatId);
  const names = on ? threadNames({ [myUid]: await nameIn(myUid), [otherUid]: await nameIn(otherUid) }) : {};
  // The listener shows it before the answer is here: not told to the server twice (lib/useBlocks).
  if (on) blockTold(chatId, Date.now());
  await runTransaction(db, async (tx) => {
    if ((await tx.get(thread)).exists()) tx.update(thread, { blockedBy: on ? arrayUnion(myUid) : arrayRemove(myUid) });
    else if (on) tx.set(thread, { participants: [myUid, otherUid].sort(), ...names, blockedBy: [myUid] });
  });
  // What still waits for an answer between the two ends there.
  if (on) void notify({ event: 'pair_blocked', chatId });
}
