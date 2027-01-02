import { useEffect, useState } from 'react';
import { auth } from './firebase';
import type { ChatCleaning } from './chatHours';

/**
 * A client's cleanings with one provider, as they are stored, for the note of their chat
 * (lib/ChatNote); null until the server has spoken of them.
 *
 * Nothing is read for it: they are out of the client's bookings that the whole app listens to
 * (app/_layout), which tells them here as it tells lib/useBlocks.
 */
type Row = ChatCleaning & { cleanerId?: unknown };

let last: { uid: string; rows: readonly Row[] } = { uid: '', rows: [] };
const hearing = new Set<() => void>();

/** `uid`: whose bookings they are. Another account on this phone is not answered with them. */
export function tellCleanings(uid: string, rows: readonly Row[]): void {
  last = { uid, rows };
  hearing.forEach((fn) => fn());
}

export function useCleaningsWith(cleanerId: string): ChatCleaning[] | null {
  const [told, setTold] = useState(last);
  useEffect(() => {
    const take = () => setTold(last);
    take();
    hearing.add(take);
    return () => { hearing.delete(take); };
  }, []);
  const me = auth.currentUser?.uid;
  return me && cleanerId && told.uid === me ? told.rows.filter((b) => b.cleanerId === cleanerId) : null;
}
