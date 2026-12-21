/**
 * Chat translation in the app: the shared logic (chatTranslate.ts, the same
 * file on the website) with the app's way of reaching the notification server,
 * and of keeping what it translated (AsyncStorage).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from './firebase';
import { NOTIFY_URL } from './notify';
import { createTranslator } from './chatTranslate';
import { logError } from './logError';

const STORE_KEY = 'amc.chatTranslations';

export const translator = createTranslator(async (body) => {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) return { status: 401, data: null };
  // 30 seconds at most: a connection that hangs leaves the original showing.
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  try {
    const res = await fetch(`${NOTIFY_URL}/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    const data: unknown = await res.json().catch(() => null);
    // 503 "translation off" is an answer; any other 5xx, Cloudflare's own 503 included, is a fault.
    const off = res.status === 503 && (data as { error?: unknown } | null)?.error === 'translation off';
    if (res.status >= 500 && !off) logError('translate', new Error(`translate ${res.status}`));
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}, {
  load: () => AsyncStorage.getItem(STORE_KEY),
  save: (v) => AsyncStorage.setItem(STORE_KEY, v),
});
