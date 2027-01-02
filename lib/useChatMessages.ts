import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { arrayRemove, collection, doc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { hasNewFromThem } from './ChatWaiting';
import { chatNews } from './chatAria';
import { chatSide, type ChatSide } from './chatNames';
import { chatText } from './chatPhoto';
import { isAnswer, listWatch, type ListLoad } from './listLoad';
import { logError } from './logError';
import { trNow } from './trNow';

const NONE: any[] = [];

/**
 * The messages of one chat, live, for every chat window of the app
 * (24.12.2026). There were five listeners, each with rules of its own: on some
 * the first message of an empty chat stayed unread though it was on screen, on
 * one nothing was ever marked, and an error looked like a chat with no messages.
 *
 * Read is: the window opened, a message of the other side's came while the app
 * is in front, and the app came back to the front with the chat on screen.
 * Android keeps the listener running in the background, where a message is not
 * read (audit 22.11.2026).
 *
 * `chatId` is '' while no chat is on screen. While a window slides away it has
 * no chat any more and still shows the last one: `shownId`. `onMore` runs when
 * there are more messages than there were, the first ones included, and never
 * for an answer that only says "yours was sent" (lib/ChatWaiting). `load` is
 * lib/listLoad's; `again` listens anew.
 *
 * `who`: the other side, as the screen names them. A message of theirs that comes
 * while the chat is on screen is said aloud with it, to whoever uses a screen
 * reader (lib/chatAria).
 *
 * `gone`: the other side's account was deleted, and nobody will read what is written
 * here. `side`: that account, read once as the chat opens; null until it is known
 * (lib/chatNames chatSide).
 */
export function useChatMessages(chatId: string, who: string, onMore?: () => void) {
  // With the chat they belong to: another one opened in the same window still
  // held the last one's for a moment, under its own chat id.
  const [got, setGot] = useState<{ chatId: string; list: any[] }>({ chatId: '', list: NONE });
  const [load, setLoad] = useState<{ chatId: string; state: ListLoad }>({ chatId: '', state: 'wait' });
  const [tries, setTries] = useState(0);
  const [side, setSide] = useState<{ chatId: string; is: ChatSide | 'gone' } | null>(null);
  const more = useRef(onMore);
  const name = useRef(who);
  useEffect(() => { more.current = onMore; name.current = who; });

  useEffect(() => {
    const myUid = auth.currentUser?.uid;
    if (!chatId || !myUid) return;
    const markRead = () => { updateDoc(doc(db, 'chats', chatId), { unreadBy: arrayRemove(myUid) }).catch(() => {}); };
    markRead();
    setLoad({ chatId, state: 'wait' });
    const watch = listWatch((state) => setLoad({ chatId, state }));
    const news = chatNews(myUid);
    let had = 0;
    const q = query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      // The document's own id last: the other side writes the message, and two with
      // one stored `id` broke the keyed list (23.12.2026, test/docIds.test.mjs).
      const list = snap.docs.map((d) => {
        const m: any = d.data();
        // A picture deleted since: said in words, here for every chat of the app.
        return { ...m, ...(m.photoGone === true ? { text: chatText(m, trNow('photoGone')) } : {}), id: d.id, pending: d.metadata.hasPendingWrites };
      });
      setGot({ chatId, list });
      watch.heard(snap);
      // Not from the phone's own empty copy: the whole thread would come after it as news.
      const words = isAnswer(snap) ? news(list, name.current) : '';
      if (words && AppState.currentState === 'active') AccessibilityInfo.announceForAccessibility(words);
      if (hasNewFromThem(snap, myUid) && AppState.currentState === 'active') markRead();
      if (snap.size > had) more.current?.();
      had = snap.size;
    }, (err) => { logError('chat:messages', err); watch.lost(); });
    const front = AppState.addEventListener('change', (st) => { if (st === 'active') markRead(); });
    return () => { watch.stop(); unsub(); front.remove(); };
  }, [chatId, tries]);

  useEffect(() => {
    const myUid = auth.currentUser?.uid;
    if (!chatId || !myUid) return;
    let on = true;
    void chatSide(chatId, myUid).then((is) => { if (on && is) setSide({ chatId, is }); });
    return () => { on = false; };
  }, [chatId]);

  const shownId = chatId || got.chatId;
  const other = !!shownId && side?.chatId === shownId ? side.is : null;
  return {
    shownId,
    messages: got.chatId === shownId ? got.list : NONE,
    load: load.chatId === shownId ? load.state : ('wait' as ListLoad),
    again: () => setTries((n) => n + 1),
    gone: other === 'gone',
    side: other === 'gone' ? null : other,
  };
}
