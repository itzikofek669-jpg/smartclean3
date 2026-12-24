// Android notification channels. Their names show in the phone's notification
// settings, so they follow the language the user picked (15.12.2026: they were
// Hebrew for everyone). Sound, vibration and importance are fixed once a
// channel exists; its name is not, so calling this again renames it. No `sound` is
// given: a channel then has the phone's own. 'default' was looked for among the
// app's files and logged as an error; null would be a silent channel (24.12.2026).
//
// 'default' is where most pushes go (worker/notify.js: channelId ?? 'default').
// The app never made it, so Android put them in expo-notifications' fallback
// channel, "Miscellaneous" in English for everyone. It is made here with that
// channel's importance (HIGH, BaseNotificationBuilder.kt), so pushes behave
// as they did — only the name is new.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const NAMES: Record<string, { general: string; messages: string; urgent: string }> = {
  he: { general: 'התראות', messages: 'הודעות', urgent: 'ניקיון דחוף' },
  en: { general: 'Notifications', messages: 'Messages', urgent: 'Urgent cleaning' },
  ru: { general: 'Уведомления', messages: 'Сообщения', urgent: 'Срочная уборка' },
  ar: { general: 'الإشعارات', messages: 'الرسائل', urgent: 'تنظيف عاجل' },
  fr: { general: 'Notifications', messages: 'Messages', urgent: 'Ménage urgent' },
  hi: { general: 'सूचनाएँ', messages: 'संदेश', urgent: 'तत्काल सफ़ाई' },
  uk: { general: 'Сповіщення', messages: 'Повідомлення', urgent: 'Термінове прибирання' },
};

const IDS = ['default', 'messages', 'urgent'];

export function setupNotificationChannels(lang: string): void {
  if (Platform.OS !== 'android') return;
  const n = NAMES[lang] ?? NAMES.he;
  Notifications.setNotificationChannelAsync('default', {
    name:              n.general,
    importance:        Notifications.AndroidImportance.HIGH,
  }).catch(() => {});

  Notifications.setNotificationChannelAsync('messages', {
    name:              n.messages,
    importance:        Notifications.AndroidImportance.MAX,
    vibrationPattern:  [0, 250, 250, 250],
    enableLights:      true,
    lightColor:        '#185FA5',
  }).catch(() => {});

  // ── ערוץ ניקיון דחוף — צבע אדום בולט, רטט חזק, אור אדום ──
  Notifications.setNotificationChannelAsync('urgent', {
    name:              n.urgent,
    importance:        Notifications.AndroidImportance.MAX,
    vibrationPattern:  [0, 400, 200, 400, 200, 400],
    enableLights:      true,
    lightColor:        '#FF1744',
    enableVibrate:     true,
  }).catch(() => {});
}

/**
 * Is an alert of the app heard on this phone (24.12.2026)? "Allowed" speaks of the
 * app as a whole: a long press on an alert turns off, or silences, one channel of
 * the three, and the permission still says granted. Someone rung twice does just
 * that. On an iPhone it is the sound, or the alerts, switched off one by one.
 */
export async function alertsAreHeard(): Promise<boolean> {
  const { status, ios } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return false;
  if (Platform.OS !== 'android') return ios?.allowsSound !== false && ios?.allowsAlert !== false;
  const have = await Promise.all(IDS.map((id) => Notifications.getNotificationChannelAsync(id)));
  // The app makes all three HIGH or MAX; below DEFAULT nothing sounds.
  return have.every((c) => !c || c.importance >= Notifications.AndroidImportance.DEFAULT);
}

/**
 * At start-up, before the saved language has loaded: make any channel that is
 * missing, and leave the others' names alone. Renaming them to Hebrew here put
 * a Russian reader's channels back in Hebrew whenever the app woke in the
 * background, where nothing renames them back (review, 16.12.2026).
 */
export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const have = await Promise.all(IDS.map((id) => Notifications.getNotificationChannelAsync(id)));
    if (have.some((c) => !c)) setupNotificationChannels('he');
  } catch {
    setupNotificationChannels('he');
  }
}
