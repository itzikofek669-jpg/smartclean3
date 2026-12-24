import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { logError } from './logError';
import { notify } from './notify';
import { within } from './within';

/**
 * Signed out with no connection (24.12.2026): this phone's address stayed on the
 * account, only its owner may take it out, and the phone kept ringing with the
 * messages of whoever had signed out. So the phone itself lets go of its address
 * — by now, or at the next start with nobody signed in — and the accounts it was
 * left on are kept here, to be told to the server by whoever signs in next: that
 * one may well get the same address again.
 *
 * `off`: the phone has let go of it.
 */
interface Mark { who: string[]; off: boolean }
const KEY = 'push_unlink';

async function markNow(): Promise<Mark | null> {
  try {
    const m = JSON.parse((await SecureStore.getItemAsync(KEY)) || 'null') as Mark | null;
    return m && Array.isArray(m.who) ? m : null;
  } catch { return null; }
}

/** The address could not be taken off this account. */
export async function leftOn(uid: string): Promise<void> {
  const who = ((await markNow())?.who ?? []).filter((u) => u !== uid);
  await SecureStore.setItemAsync(KEY, JSON.stringify({ who: [...who, uid].slice(-4), off: false }));
}

let running: Promise<void> | null = null;
/**
 * Let go of this phone's address, when a sign-out left one; nothing left, nothing
 * is done. Only with nobody signed in. Expo's own registration first: left on, it
 * fetches the address again at every start of the app.
 */
export function unlinkPhone(): Promise<void> {
  running ??= (async () => {
    try {
      const m = await markNow();
      if (!m || m.off) return;
      await Notifications.setAutoServerRegistrationEnabledAsync(false);
      await Notifications.unregisterForNotificationsAsync();
      await SecureStore.setItemAsync(KEY, JSON.stringify({ ...m, off: true }));
    } catch (err) {
      logError('phoneUnlink', err);   // Android, still with no connection: at the next start
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Before an address is asked for again: one still being let go of would take the new one with it. */
export const unlinkOver = (): Promise<void> => (running ? within(20_000, running).catch(() => {}) : Promise.resolve());

/** This phone's address is `uid`'s now: off the accounts it was left on (worker/notify.js phone_moved). */
export async function phoneIsMine(uid: string): Promise<void> {
  const from = (await markNow())?.who.filter((u) => u !== uid);
  if (!from) return;
  if (from.length && !(await notify({ event: 'phone_moved', from })).ok) return;   // again at the next start
  await SecureStore.deleteItemAsync(KEY).catch((err) => logError('phoneUnlink:mark', err));
}
