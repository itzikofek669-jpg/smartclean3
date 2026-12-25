import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDocFromServer } from 'firebase/firestore';
import { db } from './firebase';
import { logError } from './logError';
import { startDateOf } from './bookingSlot';

/**
 * A booking, a board job or an urgent request that may never have left the phone
 * (24.12.2026). With no reception it waits in the app's memory: the app was
 * closed, it was gone, and the client went on waiting for a cleaning nobody had
 * been asked for. So a line about it is kept on the phone before it is sent and
 * dropped at the answer; what is still there at the next opening is looked for on
 * the server, and the client is told of one that never got there (app/_layout).
 */
export interface Unsent {
  uid: string;
  path: 'bookings' | 'urgentRequests';
  id: string;
  /** The provider it was ordered from; '' for one sent to everybody. */
  name: string;
  date: string;
  time: string;
}

const KEY = 'unsent_bookings';
// Sent by this run of the app: still on its way, or answered. And told already.
const here = new Set<string>();
// One read and write of the list after another, or two of them lose one.
let work: Promise<unknown> = Promise.resolve();

async function list(): Promise<Unsent[]> {
  const all = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]') as Unsent[];
  return Array.isArray(all) ? all.filter(x => !!x && typeof x.id === 'string') : [];
}

function change(fn: (all: Unsent[]) => Unsent[]): Promise<void> {
  const next = work.then(async () => {
    const all = fn(await list().catch(() => []));
    if (all.length) await AsyncStorage.setItem(KEY, JSON.stringify(all));
    else await AsyncStorage.removeItem(KEY);
  }).catch(err => logError('unsentBooking', err));
  work = next;
  return next;
}

/** Before it is sent. Never stops the sending itself. */
export function keepUnsent(x: Unsent): Promise<void> {
  here.add(x.id);
  return change(all => [...all.filter(o => o.id !== x.id), x]);
}

/** It got there, it was refused with the client in front of it, or he has read that it did not. */
export function dropUnsent(id: string): Promise<void> {
  return change(all => all.filter(o => o.id !== id));
}

/**
 * This account's that were sent by an earlier run of the app and are not on the
 * server, each once. With no answer from it nothing is said: asked again later.
 */
export async function neverSent(uid: string, now: Date = new Date()): Promise<Unsent[]> {
  await work;
  const gone: Unsent[] = [];
  for (const x of await list().catch(() => [])) {
    if (x.uid !== uid || here.has(x.id)) continue;
    try {
      const there = (await getDocFromServer(doc(db, x.path, x.id))).exists();
      if (there) { await dropUnsent(x.id); continue; }
    } catch (err) {
      // The rules read the document's own fields: one that is not there is "denied".
      if ((err as { code?: string })?.code !== 'permission-denied') continue;
    }
    // An urgent request nobody took is deleted once its hour comes: past it,
    // "not there" no longer means "never sent".
    if (x.path === 'urgentRequests' && !((startDateOf({ bookingDate: x.date, startTime: x.time })?.getTime() ?? 0) > now.getTime())) { await dropUnsent(x.id); continue; }
    here.add(x.id);
    gone.push(x);
  }
  return gone;
}
