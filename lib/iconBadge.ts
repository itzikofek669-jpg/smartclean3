import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { logError } from './logError';

/**
 * The number on the app's icon, on an iPhone: conversations with something unread
 * (24.12.2026). The server puts it on the alert of a message (worker/notify.js
 * `badge`), and the app sets it right as they are read.
 *
 * Never on Android: there expo-notifications answers a 0 by taking every alert of the
 * app off the screen, a new booking and an urgent job among them.
 */
let known: number | null = null;

export const unreadChats = (chats: { unreadBy: string[]; deletedFor: string[] }[], uid: string): number =>
  chats.filter((c) => c.unreadBy.includes(uid) && !c.deletedFor.includes(uid)).length;

/** Put what is known on the icon, if it says something else. */
export async function iconBadgeAgain(): Promise<void> {
  if (Platform.OS !== 'ios' || known === null) return;
  try {
    // Only then: on an iPhone from before iOS 16 a 0 takes the alerts off the screen too.
    if (await Notifications.getBadgeCountAsync() !== known) await Notifications.setBadgeCountAsync(known);
  } catch (err) { logError('iconBadge', err); }
}

export function iconBadge(n: number): Promise<void> {
  known = n;
  return iconBadgeAgain();
}
