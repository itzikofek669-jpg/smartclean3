import { signOut } from 'firebase/auth';
import { doc, runTransaction } from 'firebase/firestore';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { auth, db } from './firebase';
import { clearPhoneToken, tokenPutHere } from './pushTokenStore';
import { leftOn, unlinkPhone } from './phoneUnlink';
import { logError } from './logError';
import { translator } from './translateMessage';
import { forgetDayBefore } from './dayBeforeReminder';
import { iconBadge } from './iconBadge';
import { Platform } from 'react-native';
import { clearIntent } from './guestIntent';

const within = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

/**
 * Sign out, first taking this device's push token off the account.
 *
 * Nothing cleared it. A user who logged out kept receiving pushes — chat message
 * text included — and when another account signed in on the same phone both held
 * the same token, so the first account's messages showed on the second person's
 * phone. Only a token matching this device is removed: another phone of the same
 * account keeps its own, and every device writes its token again on sign-in.
 * Best effort, and bounded — signing out must never hang on the network.
 */
export async function signOutOfDevice(): Promise<void> {
  // What they were about to order is theirs alone (lib/guestIntent, 30.12.2026):
  // before anything that waits, and before the next one in.
  clearIntent();
  const uid = auth.currentUser?.uid;
  if (uid) {
    try {
      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ??
        (Constants as any).easConfig?.projectId ??
        Constants.expoConfig?.slug;
      const perm = await Notifications.getPermissionsAsync();
      // Asked for also when alerts are off here: it names this phone, needs no
      // permission, and only what this phone put there is taken out.
      const token = projectId
        ? (await within(Notifications.getExpoPushTokenAsync({ projectId }), 4000).catch(() => null))?.data
        : undefined;
      if (token) {
        // The old copy on the profile, its own step: a failure here skipped the
        // private copy below, and the phone kept ringing (audit 22.11.2026).
        await within(runTransaction(db, async (tx) => {
          const ref = doc(db, 'users', uid);
          const cur = await tx.get(ref);
          if (cur.exists() && cur.data()?.pushToken === token) tx.update(ref, { pushToken: '' });
        }), 4000).catch(err => logError('signOutOfDevice:profile', err));
      }
      // The private copy, or the notification server keeps ringing a phone its
      // owner signed out of. Only the phone's token: the website's webToken
      // shares the document. When it could not be fetched, the one this phone
      // put there (24.12.2026). When that is not known either: with alerts off
      // here, this kind of phone's; else none, it could be another phone of the
      // account.
      const mine = token || await tokenPutHere(uid);
      const clear = mine === null && perm.status !== 'granted' ? clearPhoneToken(uid, undefined, Platform.OS)
        : clearPhoneToken(uid, mine ?? '');
      const gone = await within(clear, 4000).then(() => true, err => { logError('signOutOfDevice:private', err); return false; });
      // No connection: once signed out nobody here may write there, so the phone
      // itself lets go of its address (lib/phoneUnlink). Not when it put none there.
      if (!gone && mine !== '') {
        await leftOn(uid);
        await within(unlinkPhone(), 4000);
      }
    } catch (err) {
      logError('signOutOfDevice', err);
    }
  }
  // Translations of this account's chats, kept on the phone (lib/chatTranslate).
  await translator.forget().catch(() => {});
  // Its reminders too: "cleaning tomorrow", with this person's home address,
  // would ring for whoever signs in next (23.12.2026). Signing in sets them again.
  await within(forgetDayBefore(), 4000).catch(err => logError('signOutOfDevice:reminders', err));
  // What is on the screen already: a chat's words, a name, and the number on the icon.
  // They stayed there for whoever holds the phone next (24.12.2026). Inside a function:
  // a build where the call itself throws must sign out all the same.
  await within((async () => { await Promise.all([iconBadge(0), Notifications.dismissAllNotificationsAsync()]); })(), 4000)
    .catch(err => logError('signOutOfDevice:shown', err));
  await signOut(auth);
}
