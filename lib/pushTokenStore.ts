import { doc, deleteField, getDoc, runTransaction, setDoc } from 'firebase/firestore';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { db } from './firebase';
import { logError } from './logError';
import { alertsAreHeard } from './notifChannels';
import { within } from './within';

/**
 * Where this device's push token lives from now on: `pushTokens/{uid}`,
 * readable by its owner and an admin and by nobody else.
 *
 * The token used to live only on the public profile, and every push was sent
 * from the sender's phone straight to Expo, which asks for no credentials — so
 * any account could list every cleaner's token and push them anything. Pushes
 * are moving to the notification server (the website's worker/notify.js),
 * which reads this collection with its own service account after checking the
 * sender is really a party to the event.
 *
 * Phase D (Ofek, 11.11.2026): the profile's `pushToken` is no longer written —
 * this collection is the only copy, the notification server reads nothing
 * else, and a launch clears a token an older build left on the profile.
 */
export const pushTokenRef = (uid: string) => doc(db, 'pushTokens', uid);

export const pushTokenDoc = (token: string) => ({
  token,
  updatedAt: new Date().toISOString(),
  platform: Platform.OS,
});

/** The token this phone put there for this account; 'none' once it is known to hold none, 'unsure' when whose the stored one is was not known. */
const tokKey = (uid: string) => `push_tok_${uid}`;
/** How often the phone says that the app was open here (`appSeen`). */
const SEEN_EVERY_MS = 12 * 3600e3;
const saidLately = (seen: unknown): boolean => { const ago = Date.now() - Date.parse(String(seen ?? '')); return ago >= 0 && ago < SEEN_EVERY_MS; };

/**
 * Now, as `appSeen` holds it. On an iPhone the same moment with "+00:00" for its
 * "Z": by that the notification server knows a build that takes the number off its
 * icon (lib/iconBadge). An older one never does, and is sent none (worker/notify.js).
 */
const seenNow = (): string => { const at = new Date().toISOString(); return Platform.OS === 'ios' ? at.replace('Z', '+00:00') : at; };

// One at a time: a launch and a return to the app can both be at it, and one
// that takes the token out must not run over one that has just put it in. But
// not for ever: a save begun as the line fell, of an account signed out since,
// never ends, and the next account on this phone got no alerts (24.12.2026).
const TURN_MS = 10_000;
let turn: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(f: () => Promise<T>): Promise<T> => {
  const next = within(TURN_MS, turn).catch(() => {}).then(f);
  turn = next.catch(() => {});
  return next;
};

/**
 * This phone's token, there and up to date, and that the app was open here
 * (`appSeen`, 24.12.2026). With the app and the website on one phone every alert
 * came twice; the notification server keeps the phone's browser silent only when
 * the app surely rings: a token AND `appSeen` of the last two weeks (the
 * website's lib/phoneBrowser appRings). A token alone does not say so — Expo
 * takes a push for a phone whose owner switched the app's alerts off in the
 * phone's own settings, and nobody hears it (cannotRing below). So `appSeen` is
 * not said, and is taken back, while one kind of alert is off or silent there.
 *
 * `appSeen` is a write of its own, after the token's: rules that do not know the
 * field refuse the whole write, and the phone would stop getting alerts. Throws
 * only when the token itself was not written.
 */
export const keepPhoneToken = (uid: string, token: string): Promise<void> => inTurn(async () => {
  const ref = pushTokenRef(uid);
  // Written only when it is not already this phone's: this runs every time the
  // app comes back to the front.
  const cur = (await getDoc(ref).catch(() => null))?.data();
  if (cur?.token !== token) await setDoc(ref, pushTokenDoc(token), { merge: true });
  try {
    await SecureStore.setItemAsync(tokKey(uid), token);
    if (!(await alertsAreHeard().catch(() => false))) await takeSeenBack(uid, { token });
    else if (cur?.token !== token || !saidLately(cur?.appSeen)) await setDoc(ref, { appSeen: seenNow() }, { merge: true });
  } catch (err) {
    logError('pushTokenStore:seen', err);
  }
});

/** "The app rings here" is taken back; the token stays. Only while the stored token is the one `of` speaks of. */
const takeSeenBack = (uid: string, of: { token?: string; platform?: string }) => runTransaction(db, async (tx) => {
  const ref = pushTokenRef(uid);
  const d = (await tx.get(ref)).data();
  if (d?.appSeen === undefined || !d.token) return;
  if ((of.token === undefined || d.token === of.token) && (of.platform === undefined || d.platform === of.platform)) tx.update(ref, { appSeen: deleteField() });
});

/**
 * The phone's own settings do not let the app alert, all of it or one kind: the
 * word that the app rings is taken back, or the server would count on a phone
 * that stays silent and keep its browser silent too. The token stays. Alerts
 * allowed again in the settings then ring at once, before the app is opened, and
 * the silent pushes that keep the calendar go on arriving (review 24.12.2026).
 *
 * With nothing kept here — the app just installed, or a build before this one —
 * the word may be another phone's of this account. Taken back once, and only when
 * the alerts were refused here (`denied`, asked when its turn comes): that phone
 * says it again when it is opened.
 */
export const cannotRing = (uid: string, denied: () => Promise<boolean>): Promise<void> => inTurn(async () => {
  const kept = await SecureStore.getItemAsync(tokKey(uid));
  if (kept === 'none' || kept === 'unsure') return;
  if (kept) {
    if (!(await alertsAreHeard())) await takeSeenBack(uid, { token: kept });
    return;
  }
  if (!(await denied())) return;
  await takeSeenBack(uid, { platform: Platform.OS });
  // A registration that took more than its turn may have put a token there meanwhile.
  if (!(await SecureStore.getItemAsync(tokKey(uid)))) await SecureStore.setItemAsync(tokKey(uid), 'unsure');
});

/** The token this phone put there, for when none can be fetched (lib/signOutDevice): '' when it holds none, null when that is not known. */
export const tokenPutHere = async (uid: string): Promise<string | null> => {
  const kept = await SecureStore.getItemAsync(tokKey(uid)).catch(() => null);
  return kept === 'none' ? '' : kept === 'unsure' ? null : kept;
};

/** What this phone said of its calendar for this account: '1' the app keeps it, '0' it does not. */
const calKey = (uid: string) => `cal_said_${uid}`;

/**
 * Whether the app keeps this phone's calendar, told to the website (24.12.2026):
 * `calendar` in the same private document. Opened on the phone, the website
 * offered its own "add to calendar" beside the app's events, and a cleaning
 * stood there twice.
 *
 * A write of its own, never with the token: rules that do not know the field
 * refuse the whole write, and the phone would stop getting alerts. "No" only
 * from the phone that said yes: another one of the same account, with no
 * access to its calendar, says nothing about this one. Except once, the first
 * time a phone has nothing written here: a "yes" of this kind of phone, or with
 * no phone's token beside it, was left by an app that was removed since.
 *
 * With the app's alerts never allowed no token stands there, and the website goes by
 * `appSeen` alone (its lib/phoneBrowser appKeepsCalendar): said here then. It
 * keeps no browser silent without a token beside it.
 */
export const tellCalendar = (uid: string, on: boolean): Promise<void> => inTurn(async () => {
  const said = await SecureStore.getItemAsync(calKey(uid));
  if (!on && said === '0') return;
  const ref = pushTokenRef(uid);
  const cur = (await getDoc(ref)).data();
  const ours = on || said === '1' || !cur?.token || cur.platform === Platform.OS;
  const seen = on && !cur?.token && !saidLately(cur?.appSeen);
  if (seen || (ours && (on ? cur?.calendar !== true : cur?.calendar === true))) await setDoc(ref, { calendar: on, ...(seen ? { appSeen: seenNow() } : {}) }, { merge: true });
  await SecureStore.setItemAsync(calKey(uid), on ? '1' : '0');
});

/**
 * Take this phone's token out of the private document and leave the rest.
 *
 * The website keeps its browsers' tokens in the same document (`webToken`, `webTokens`,
 * see the site's src/lib/webPush.ts). Deleting the whole document on sign-out or on
 * "notifications off" silently cut that account's browser off too; with no
 * browser token in it the document still goes. `onlyIf`: only when the stored
 * token is this one — another phone of the same account keeps its own.
 * `appSeen` goes with the token it speaks of.
 * Every write of the phone's token is merged (`{ merge: true }`) for the same
 * reason: a plain setDoc replaced the document and dropped `webToken`.
 * In a transaction: a browser registering between the read and the delete
 * would otherwise lose the token it just wrote.
 * With it goes what this phone said of its calendar (tellCalendar) — whosever
 * the stored token is by now: signed out, the app keeps no calendar for this
 * account any more. What another phone said stays.
 */
export async function clearPhoneToken(uid: string, onlyIf?: string, onlyPlatform?: string): Promise<void> {
  const ref = pushTokenRef(uid);
  const said = (await SecureStore.getItemAsync(calKey(uid)).catch(() => null)) === '1';
  await runTransaction(db, async (tx) => {
    const cur = await tx.get(ref);
    if (!cur.exists()) return;
    const d = cur.data();
    // No token in hand (notifications switched off since): the stored one is
    // cleared when it is this kind of phone's — not another device's.
    const mine = (onlyIf === undefined || d?.token === onlyIf) && (onlyPlatform === undefined || d?.platform === onlyPlatform);
    const calendar = said && d?.calendar !== undefined;
    if (!mine && !calendar) return;
    if (d?.webToken || d?.webTokens || (!mine && d?.token) || (!calendar && d?.calendar === true)) {
      tx.update(ref, { ...(mine ? { token: deleteField(), platform: deleteField(), appSeen: deleteField() } : {}), ...(calendar ? { calendar: deleteField() } : {}) });
    } else tx.delete(ref);
  });
  await SecureStore.setItemAsync(tokKey(uid), 'none').catch(() => {});
  if (said) await SecureStore.deleteItemAsync(calKey(uid)).catch(() => {});
}
