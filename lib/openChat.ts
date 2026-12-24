import { MODAL_GONE_MS } from './useGone';

/**
 * Open a chat from outside it: a tap on a push, or "open chat" in the
 * new-message alert (24.12.2026).
 *
 * The chats of the home screen and of the profile are windows (Modal), and an
 * iPhone shows no screen above a window: the second chat opened under the first,
 * and nothing seemed to happen. So an open one closes first. On the messages
 * screen itself the chat changes in place, and no second copy of it is stacked.
 *
 * No name goes along: a push carries none, and the one stored in the thread can
 * be written by either side. The messages screen reads it from the profile.
 */
type Router = { push: (to: any) => void; setParams: (params: any) => void };

/** Each closes its own chat window, and says whether it was open. */
const windows = new Set<() => boolean>();

/** A screen with a chat window of its own. Returns the way to stop. */
export function onCloseChats(close: () => boolean): () => void {
  windows.add(close);
  return () => { windows.delete(close); };
}

/**
 * same: it is the chat on screen. params: the messages screen is in front, and
 * only changes its chat. push: from any other screen.
 */
export function howToOpen(path: string, onScreen: string | null, chatId: string): 'same' | 'params' | 'push' {
  if (chatId && onScreen === chatId) return 'same';
  return path.replace(/^\/+/, '') === 'messages' ? 'params' : 'push';
}

export function openChatFor(router: Router, at: { path: string; onScreen: string | null }, chatId: string, otherUid: string): void {
  const how = howToOpen(at.path, at.onScreen, chatId);
  if (how === 'same') return;
  const params = { openChatId: chatId, openOtherUid: otherUid };
  if (how === 'params') {
    // With the moment of the press: the params may still name this very chat, opened
    // by a push before another one was opened from the list, and nothing would change.
    router.setParams({ ...params, openOtherName: '', openAt: String(Date.now()) });
    return;
  }
  const go = () => router.push({ pathname: '/messages', params });
  let closed = false;
  for (const close of [...windows]) closed = close() || closed;
  if (closed) setTimeout(go, MODAL_GONE_MS); else go();
}
