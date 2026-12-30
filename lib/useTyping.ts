import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { typedSince, typingUntil, typingWriter } from './typing';

const NOBODY = { chatId: '', since: null as number | null };

/**
 * "מקליד…" in the chat on screen (lib/typing), both ways, as on the website
 * (src/hooks/useTyping). `shown`: the other side is typing now. `typed`: every
 * change a person made in the writing line. `sent`: the message left.
 *
 * `chatId` is '' while no chat is on screen. `open`: there is somebody there to
 * write to, and nobody blocked anybody. `begun`: a message of the thread is at the
 * server; before it there is no thread to write under. `theirs`: the other side's
 * messages in it, null until they are loaded; one more, and the word goes at once.
 *
 * Rules that do not know of it yet refuse the reading. Nobody is told, and then
 * nothing is written either.
 */
export function useTyping(chatId: string, otherUid: string,
  { open, begun, theirs }: { open: boolean; begun: boolean; theirs: readonly { createdAt?: unknown }[] | null }) {
  const on = open && !!chatId && !!otherUid;
  // The chat it is said of: another one opened in the same window starts without it.
  // `since`: by a stamp that was there before the chat was opened, and its time.
  const [shown, setShown] = useState(NOBODY);
  const seenAt = useRef(-Infinity);
  // The last answer came from the server. The app asks nobody else whether it is
  // online, and a stamp written without a line would arrive later, as if somebody
  // typed then.
  const line = useRef(false);

  useEffect(() => {
    const myUid = auth.currentUser?.uid;
    if (!on || !myUid || myUid === otherUid) return;
    let at: number | null = null;
    // The first one, and the first after the line was down or the app was away, may
    // be an old one: a phone asleep hears of it hours later.
    let first = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    seenAt.current = -Infinity;
    const stop = onSnapshot(doc(db, 'chats', chatId, 'typing', otherUid), { includeMetadataChanges: true }, (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      line.current = !snap.metadata.fromCache;
      if (!line.current) { first = true; return; }
      const was = at;
      const old = first;
      at = snap.data()?.at?.toMillis?.() ?? null;
      first = false;
      if (at === was) return;
      const now = Date.now();
      const left = typingUntil(at, now, old, seenAt.current) - now;
      clearTimeout(timer);
      setShown(left > 0 ? { chatId, since: old ? at : null } : NOBODY);
      if (left > 0) timer = setTimeout(() => setShown(NOBODY), left);
    }, () => { line.current = false; });
    const away = AppState.addEventListener('change', () => { first = true; });
    return () => { stop(); away.remove(); clearTimeout(timer); line.current = false; setShown(NOBODY); };
  }, [chatId, otherUid, on]);

  // A message of theirs, and not the ones that were there when the chat was opened.
  const count = theirs && theirs.length;
  const had = useRef<{ chatId: string; n: number | null }>({ chatId: '', n: null });
  useEffect(() => {
    const was = had.current.chatId === chatId ? had.current.n : null;
    had.current = { chatId, n: count ?? was };
    if (was === null || count === null || count <= was) return;
    seenAt.current = Date.now();
    setShown(NOBODY);
  }, [chatId, count]);

  const writer = useMemo(
    () => typingWriter(() => setDoc(doc(db, 'chats', chatId, 'typing', auth.currentUser?.uid ?? ''), { at: serverTimestamp() })),
    [chatId],
  );
  return {
    shown: !!chatId && shown.chatId === chatId && (shown.since === null || typedSince(shown.since, theirs)),
    typed: (text: string) => { if (on && begun && line.current) writer.typed(text); },
    sent: writer.sent,
  };
}
