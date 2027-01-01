import { useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { ListLoad } from './listLoad';
import { logError } from './logError';

/**
 * A chat message that may never have left the phone (31.12.2026). With no
 * reception it waits in the app's memory, "waiting to be sent" under it: the app
 * was closed, it was gone, and nothing said so. As with an order (lib/unsentBooking)
 * a line about it is kept on the phone until it is answered; what an earlier run of
 * the app left there is looked for on the server when that chat is next open, and
 * the words of one that never got there stand in the chat's own line again.
 *
 * Nothing is sent from here by itself: he reads it and presses. Text only, a photo
 * or a voice note is too big to keep.
 *
 * It is kept until he has sent or erased it (1.1.2027): it was forgotten as soon as it
 * stood in the line, and a chat closed before he pressed "send" lost it after all.
 */
interface UnsentText { uid: string; chatId: string; id: string; text: string }

const KEY = 'unsent_chat_texts';
// Sent by this run of the app (still on its way, or answered), or given back by it.
const here = new Set<string>();
// One read and write of the list after another, or two of them lose one.
let work: Promise<unknown> = Promise.resolve();

async function list(): Promise<UnsentText[]> {
  const all = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]') as UnsentText[];
  return Array.isArray(all) ? all.filter(x => !!x && typeof x.id === 'string' && typeof x.text === 'string') : [];
}

function change(fn: (all: UnsentText[]) => UnsentText[]): Promise<void> {
  const next = work.then(async () => {
    const all = fn(await list().catch(() => []));
    if (all.length) await AsyncStorage.setItem(KEY, JSON.stringify(all));
    else await AsyncStorage.removeItem(KEY);
  }).catch(err => logError('unsentChat', err));
  work = next;
  return next;
}

const drop = (ids: readonly string[]) => change(all => all.filter(x => !ids.includes(x.id)));

/** Sends a text to a chat; every place that does goes through here. Throws when it was refused, as the write itself does. */
export async function sendChatText(chatId: string, message: { text: string; fromUid: string; createdAt: string; from?: 'client' | 'cleaner' }): Promise<void> {
  const ref = doc(collection(db, 'chats', chatId, 'messages'));
  here.add(ref.id);
  void change(all => [...all, { uid: message.fromUid, chatId, id: ref.id, text: message.text }]);
  // Refused: the screen gives the words back itself, with the reason.
  try { await setDoc(ref, message); } finally { void drop([ref.id]); }
}

/** This account's to this chat that an earlier run sent and the server does not have, in their order. With no answer from it, not yet. */
async function neverArrived(uid: string, chatId: string): Promise<UnsentText[]> {
  await work;
  const gone: UnsentText[] = [];
  for (const x of await list().catch(() => [])) {
    if (x.uid !== uid || x.chatId !== chatId || here.has(x.id)) continue;
    try {
      if ((await getDocFromServer(doc(db, 'chats', chatId, 'messages', x.id))).exists()) await drop([x.id]);
      else gone.push(x);
    } catch (_) { /* asked again the next time */ }
  }
  return gone;
}

/**
 * For each chat window: `chatId` '' while no chat is on screen, `load` of its
 * messages, `typed` what stands in its line and `put` what sets it. Never over
 * what is being written: it comes once the line is empty.
 */
export function useUnsentText(chatId: string, load: ListLoad, typed: string, put: (text: string) => void): void {
  const putNow = useRef(put);
  putNow.current = put;
  const empty = !typed.trim();
  // What was given back and is not sent yet, as it stands in the line now. `left`: the chat was closed on it.
  const given = useRef<{ chatId: string; ids: string[]; text: string; left: boolean } | null>(null);
  useEffect(() => {
    const g = given.current;
    if (!chatId || g?.chatId !== chatId) return;
    if (!empty) {
      // As he changes them; and opened again with the words still in its line.
      g.text = typed;
      g.left = false;
      for (const id of g.ids) here.add(id);
      return;
    }
    given.current = null;
    // Sent, or erased. Empty because the window was closed in between: given again, below.
    if (!g.left) void drop(g.ids);
  }, [chatId, empty, typed]);
  useEffect(() => () => {
    const g = given.current;
    if (!g || g.left || g.chatId !== chatId) return;
    g.left = true;
    const [id, ...rest] = g.ids;
    g.ids = [id];
    here.delete(id);
    void change(all => all.filter(x => !rest.includes(x.id)).map(x => (x.id === id ? { ...x, text: g.text } : x)));
  }, [chatId]);
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid || !chatId || load !== 'ready' || !empty) return;
    let on = true;
    void neverArrived(uid, chatId).then((all) => {
      // Another chat by now, or he has begun to write: `on` is off. Once: a second window may have asked as well.
      const back = all.filter(x => !here.has(x.id));
      if (!on || !back.length || auth.currentUser?.uid !== uid) return;
      for (const x of back) here.add(x.id);
      const text = back.map(x => x.text).join('\n');
      given.current = { chatId, ids: back.map(x => x.id), text, left: false };
      putNow.current(text);
    });
    return () => { on = false; };
  }, [chatId, load, empty]);
}
