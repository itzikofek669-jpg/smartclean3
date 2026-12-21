/**
 * Whether the reader agreed to automatic chat translation, in the app.
 *
 * Kept with the private half of the profile (users/{uid}/private/profile,
 * autoTranslate), so one answer holds on every device and on the website, and
 * nobody else reads it. Followed live from the first message that could be
 * translated until the account changes: turned off on the website, an app that
 * is open stops sending too (review 20.12.2026). `undefined` until it is known,
 * and nothing is sent or offered meanwhile.
 */
import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { onSnapshot, setDoc } from 'firebase/firestore';
import { auth } from './firebase';
import { logError } from './logError';
import { privateProfileRef } from './privateProfile';
import { translator } from './translateMessage';

let account: string | null | undefined;
let agreed: boolean | undefined;
/** Something on screen depended on the answer, in this account. */
let wanted = false;
let stop: (() => void) | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;

/**
 * Whose "off" has not reached the server yet. Firestore keeps an unsent write
 * only while the app runs: pressed with no signal and the app then closed, it
 * was lost, and the next start went on sending (review 20.12.2026). Only the
 * "off": a lost "yes" is asked again, and a kept one could undo a later "off".
 */
const UNSENT_OFF = 'amc.translateOffUnsent';

const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const put = (v: boolean | undefined) => {
  if (v === agreed) return;
  agreed = v;
  listeners.forEach((f) => f());
};

let starting = false;
async function follow(): Promise<void> {
  const uid = account;
  if (!uid || !wanted || stop || starting) return;
  if (retry) { clearTimeout(retry); retry = null; }
  starting = true;
  const unsent = await AsyncStorage.getItem(UNSENT_OFF).catch(() => null);
  starting = false;
  // Another account meanwhile: its own turn.
  if (uid !== account) { void follow(); return; }
  // Before the listener: it then sees this write over the server's older "yes".
  if (unsent === uid) sendOff(uid).catch((err) => logError('translateConsent:resend', err));
  stop = onSnapshot(
    privateProfileRef(uid),
    // "From the server" is itself a change to be told of: the answer that there
    // is none yet counts only then.
    { includeMetadataChanges: true },
    (snap) => {
      const v = snap.data()?.autoTranslate;
      if (typeof v === 'boolean') put(v);
      else if (!snap.metadata.fromCache) put(false);
    },
    (err) => {
      logError('translateConsent:follow', err);
      stop = null;
      retry = setTimeout(() => { void follow(); }, 30_000);
    },
  );
}

/** "Off", remembered on the phone until the server has it, or has refused it. */
async function sendOff(uid: string): Promise<void> {
  const noted = AsyncStorage.setItem(UNSENT_OFF, uid).catch(() => {});
  try {
    await setDoc(privateProfileRef(uid), { autoTranslate: false }, { merge: true });
  } finally {
    await noted;
    await AsyncStorage.removeItem(UNSENT_OFF).catch(() => {});
  }
}

/**
 * Save the answer. It holds here at once, offline too: the listener above sees
 * the phone's own write before the server does. Throws when the server refuses
 * it, and the listener goes back to what was.
 */
export async function setTranslateConsent(yes: boolean): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  try {
    if (!yes) { await sendOff(uid); return; }
    await AsyncStorage.removeItem(UNSENT_OFF).catch(() => {});
    await setDoc(privateProfileRef(uid), { autoTranslate: true }, { merge: true });
  } catch (err) {
    logError('translateConsent', err);
    throw err;
  }
}

/** The reader's answer; `needed` once something on screen depends on it. */
export function useTranslateConsent(needed: boolean): boolean | undefined {
  const value = useSyncExternalStore(subscribe, () => agreed);
  useEffect(() => { if (needed) { wanted = true; void follow(); } }, [needed, value]);
  return value;
}

/**
 * Every answer of the sign-in listener (app/_layout): when the account is gone
 * or another, its answer and the translations of its chats go from this phone —
 * also when the session ended by itself, not only through "log out".
 */
export function translateAccount(uid: string | null): void {
  if (uid === account) return;
  const first = account === undefined;
  account = uid;
  stop?.();
  stop = null;
  if (retry) { clearTimeout(retry); retry = null; }
  put(undefined);
  if (!uid || !first) void translator.forget();
  // A screen that stayed up through the change still needs the answer.
  if (wanted) void follow();
}
