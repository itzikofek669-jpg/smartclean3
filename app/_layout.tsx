import React, { useEffect, useMemo, useState, useRef } from 'react';
import { AppState, Platform, View, StyleSheet, Alert, LogBox, useWindowDimensions } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { doc, getDoc, collection, query, where, onSnapshot, runTransaction } from 'firebase/firestore';
import { keepPhoneToken, cannotRing, tellCalendar } from '../lib/pushTokenStore';
import { phoneIsMine, unlinkOver, unlinkPhone } from '../lib/phoneUnlink';
import { auth, db } from '../lib/firebase';
import { getActiveChat } from '../lib/chatPresence';
import { openChatFor } from '../lib/openChat';
import { bookingRoute, jobAskOf } from '../lib/pushRoute';
import { iconBadge, iconBadgeAgain, unreadChats } from '../lib/iconBadge';
import { logError } from '../lib/logError';
import { loadDemoMode } from '../lib/demoMode';
import { fetchDetailsWhenReadable } from '../lib/bookingDetails';
import { putBlocks } from '../lib/chatBlock';
import { shapeChat, shapeJob } from '../lib/docShape';
import { tellBlocks } from '../lib/useBlocks';
import { tellCleanings } from '../lib/useCleaningsWith';
import { addBookingToCalendar, removeBookingFromCalendar, calendarSyncMessage, hasWarnedCalendar, markCalendarWarned, onCalendarGranted, onCalendarKept, tidyCalendar } from '../lib/calendarSync';
// Imported for its side effect as well as the helper: the background task is
// defined at module scope there, and a cold start triggered by a push must find
// it already defined. See lib/calendarTask.ts.
import { registerCalendarPushTask } from '../lib/calendarTask';
import { followDayBefore, dropDayBefore } from '../lib/dayBeforeReminder';
import { LanguageProvider, useAppColors, useLanguage, useStartPrefsReady } from '../lib/LanguageContext';
import { columnWidth, MID } from '../lib/wide';
import { useRealWindow } from '../lib/realWindow';
import { tellSystemTop, useWindowBar } from '../lib/ownWindow';
import { ThemeProvider } from '../lib/ThemeContext';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts, NotoSansDevanagari_400Regular } from '@expo-google-fonts/noto-sans-devanagari';
import ErrorBoundary from '../lib/ErrorBoundary';
import LocationGate from '../lib/LocationGate';
import EmailVerifyGate from '../lib/EmailVerifyGate';
import VersionGate from '../lib/VersionGate';
import { trNow } from '../lib/trNow';
import { anyUnsaved } from '../lib/unsaved';
import { translateAccount } from '../lib/translateConsent';
import { setupNotificationChannels, ensureNotificationChannels } from '../lib/notifChannels';
import { authRedirect, isAdminEmail } from '../lib/authRoute';
import { signUpHeld, useSignUpHeld } from '../lib/signUpHold';
import { clearIntent, keepIntentsOn, recallIntent } from '../lib/guestIntent';
import { askRate } from '../lib/rateAsk';
import { tellUrgentNews } from '../lib/urgentNews';
import { askJob } from '../lib/jobNewsAsk';
import { listAnswer } from '../lib/listAnswer';
import { notify, tellUntold } from '../lib/notify';
import { neverSent, dropUnsent } from '../lib/unsentBooking';
import { addCancelSeen, CANCEL_SEEN_MS, cancelReadReport, cancelSeenKey, missedCancels, readCancelSeen } from '../lib/missedCancels';
import { whenInFront } from '../lib/inFront';
import { alertQueue } from '../lib/alertQueue';

// Hide the Expo Go push-notification warnings (remote push isn't supported in
// Expo Go since SDK 53; works in a real build). Avoids the red error overlay.
LogBox.ignoreLogs([
  /expo-notifications/i,
  'Android Push notifications',
  '`expo-notifications` functionality is not fully supported in Expo Go',
]);

// ── הגדרת התנהגות כשהאפליקציה פתוחה בפורגראונד ─────────────────────────────
// להודעות צ'אט: בפורגראונד לא מציגים באנר מערכת — הפופ-אפ הפנימי (Firestore) מטפל,
// כדי שתהיה רק הקפצה אחת. ברקע המערכת ממילא מציגה את הפוש כרגיל.
//
// ועל הצ'אט שכבר פתוח על המסך — כלום: לא צליל, לא רשימה, לא תג. ההודעה כבר
// מולך. השרת ממילא לא שולח במקרה הזה (lib/chatPresence), וזה הגיבוי לפוש
// שיצא לפני שהנוכחות נרשמה, או מבילד ישן ששולח ישירות.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = (notification?.request?.content?.data ?? {}) as any;
    const isMessage = data.type === 'message';
    const inThisChat = isMessage && !!data.chatId && data.chatId === getActiveChat();
    return {
      shouldShowAlert:  !isMessage,
      shouldShowBanner: !isMessage,
      shouldShowList:   !inThisChat,
      shouldPlaySound:  !inThisChat,
      shouldSetBadge:   !inThisChat,
    };
  },
});

// An alert with no buttons of its own gets "OK" in the app's language. Android
// draws its default button in English whatever the screen says, so every one of
// the ~200 single-button alerts ended in "OK" in Hebrew too (audit 22.11.2026).
{
  const nativeAlert = Alert.alert.bind(Alert);
  (Alert as any).alert = (title: string, message?: string, buttons?: any[], options?: any) =>
    nativeAlert(title, message, buttons && buttons.length ? buttons : [{ text: trNow('okBtn') }], options);
}

// ── ערוצי ההתראות באנדרואיד — נוצרים מיד אם חסרים, ושמם מתעדכן לשפה שנבחרה (LayoutDirection) ──
ensureNotificationChannels();

// An order kept on this device while its mail was read: read now, before Auth answers (lib/guestIntent).
keepIntentsOn(SecureStore);

/** Alerts of the app are off in the phone's own settings, all or one kind: the server is told (lib/pushTokenStore, 24.12.2026). */
const phoneIsSilent = (uid: string) => cannotRing(uid, async () => (await Notifications.getPermissionsAsync()).status === 'denied')
  .catch(err => logError('layout:pushSilent', err));

// ── רישום push token ושמירה ב-Firestore ──────────────────────────────────────
async function registerPushToken(uid: string, waitedForProfile = false, quiet = false) {
  // Remote push was removed from Expo Go on ANDROID in SDK 53 —
  // getExpoPushTokenAsync throws there. On iOS Expo Go still supports it:
  // expo-notifications only logs a warning (see its warnOfExpoGoPushUsage, which
  // throws for Platform.OS === 'android' and nothing else). Skipping Expo Go on
  // both platforms meant an iPhone running Expo Go could never register, and
  // the "turn on" button in the profile reported a bare "no token" error.
  if (Constants.appOwnership === 'expo' && Platform.OS === 'android') return;
  await unlinkOver();
  try {
    // The user's own decision comes first, before the OS permission is even
    // consulted. Turning notifications off in the profile screen only cleared
    // `pushToken`, and this function — which runs on launch and on every auth
    // change — saw the OS permission still granted, fetched a fresh token and
    // wrote it straight back. Push resumed, and because the toggle reads its
    // state once on mount it still showed "off". There was no way to turn
    // notifications off from inside the app at all.
    const meSnap = await getDoc(doc(db, 'users', uid)).catch(() => null);

    // A brand-new account: auth fires the moment the account exists, but
    // registration writes the profile document only after the avatar upload.
    // The token write below is an update, so it failed "not found" — logged,
    // never retried, because this now runs once per account rather than on
    // every navigation. New cleners with photos were the most exposed, and they
    // are the ones who need urgent-job pushes. Wait for the document once.
    if (meSnap && !meSnap.exists() && !waitedForProfile) {
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; off(); clearTimeout(timer); resolve(); } };
        const off = onSnapshot(doc(db, 'users', uid), (s) => { if (s.exists()) finish(); }, finish);
        const timer = setTimeout(finish, 120_000);
      });
      return registerPushToken(uid, true, quiet);
    }
    if (meSnap?.exists() && meSnap.data()?.pushOptOut === true) {
      // The calendar task is independent of whether this device wants push
      // ALERTS: it consumes silent data messages. Registering it here means a
      // user who declined notifications still gets a cancelled booking removed
      // from their calendar in the background.
      await registerCalendarPushTask().catch(() => {});
      // Alerts off still lets one push through — a cancelled booking (Ofek,
      // 30.11.2026; the notification server filters the rest by pushOptOut) —
      // so the address it goes to is kept current. Never a permission prompt
      // here, and the opt-out itself is left as it is.
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') { await phoneIsSilent(uid); return; }
      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ??
        (Constants as any).easConfig?.projectId ??
        Constants.expoConfig?.slug;
      if (!projectId) return;
      const offToken = (await Notifications.getExpoPushTokenAsync({ projectId }))?.data;
      if (!offToken) return;
      await keepPhoneToken(uid, offToken).then(() => { void phoneIsMine(uid); }).catch(err => logError('layout:pushTokenOff', err));
      return;
    }
    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    // `quiet` is the refresh on coming back to the app: it never raises the
    // system prompt, it only re-registers a phone that already has permission.
    if (existing !== 'granted' && !quiet) {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      // Same reasoning: no token to receive alerts with, but the background
      // task still has work to do. It used to sit behind this return, so
      // anyone who declined the prompt never got background calendar removal.
      await registerCalendarPushTask().catch(() => {});
      await phoneIsSilent(uid);
      return;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as any).easConfig?.projectId ??
      Constants.expoConfig?.slug;

    if (!projectId) return;

    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenData?.data;
    if (!token) return;

    // Written in a transaction that re-reads the opt-out. The flag was read
    // above, then getExpoPushTokenAsync took its time — and "notifications off"
    // from another device landing in that gap left { pushOptOut: true,
    // pushToken: <live token> }. Every sender reads only pushToken, so pushes
    // kept coming while the toggle said off.
    const wrote = await runTransaction(db, async (tx) => {
      const ref = doc(db, 'users', uid);
      const cur = await tx.get(ref);
      if (!cur.exists() || cur.data()?.pushOptOut === true) return false;
      // Phase D (Ofek, 11.11.2026): the token lives only in the private copy
      // below. One left on the public profile by an older build is cleared —
      // anyone could read it there.
      if (cur.data()?.pushToken) tx.update(ref, { pushToken: '' });
      return true;
    });
    // And the private copy the notification server reads — see
    // lib/pushTokenStore. Separately and best effort, never in the transaction
    // above: until the rules that open `pushTokens` are deployed this write is
    // refused, and inside the transaction it took the profile write down with
    // it, so the device stopped registering at all.
    if (wrote) await keepPhoneToken(uid, token).then(() => { void phoneIsMine(uid); }).catch(err => logError('layout:pushTokenPrivate', err));

    // Only once a token exists: the background task has nothing to receive
    // before the server can address this device. Registering it here also means
    // it re-registers after a reinstall, when the OS has forgotten the task.
    await registerCalendarPushTask();
  } catch (err) {
    // Was an empty catch, which is how this could be broken for months without
    // a trace. On Android the usual cause is FCM not being configured in the
    // build at all — no google-services.json — and the throw is the only thing
    // that says so.
    logError('push:register', err);
  }
}

/** `YYYY-MM-DD` as day-first `DD/MM/YYYY`, the order Hebrew readers expect. */
function formatCancelDate(iso: string): string {
  const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
}

export default function RootLayout() {
  const router   = useRouter();
  const segments = useSegments();
  const [ready,  setReady]  = useState(false);
  const [fontsLoaded, fontError] = useFonts({ NotoSansDevanagari_400Regular });
  // The language the app opens in, read before anything is drawn (lib/LanguageContext).
  const prefsReady = useStartPrefsReady();
  // The Stack is drawn only once all three are in. Whatever navigates waits for
  // this, not for `ready` alone: a redirect before the Stack is there throws
  // ("Attempted to navigate before mounting the Root Layout component").
  const shown = ready && prefsReady && (!!fontsLoaded || !!fontError);
  const readyRef = useRef(false); // ref לגישה בטוחה מתוך callbacks
  // `shown`, for the listener of a push tap: it is set up once, before the screens are.
  const shownRef = useRef(false);
  const pendingNavRef  = useRef<any>(null);   // ניווט מפוש שהגיע לפני מוכנות
  const launchHandledRef = useRef(false);     // טופלה ההתראה שהפעילה את האפליקציה
  // One tap acts once. The tap that opened the app can come twice: to the listener,
  // and as "the last response" that is asked for once the app is ready — which also
  // stays there for the next time it is asked. With the time it was delivered: a
  // reminder of the phone's own comes again under the same identifier.
  const handledTapRef = useRef('');
  const isNewTap = (response: any) => {
    const n = response?.notification;
    const tap = `${n?.request?.identifier ?? ''}|${n?.date ?? ''}`;
    if (tap !== '|' && tap === handledTapRef.current) return false;
    handledTapRef.current = tap;
    try { Notifications.clearLastNotificationResponse(); } catch (err) { logError('layout:clearTap', err); }
    return true;
  };

  // The screen in front, for the listeners that are set up once.
  const topRef = useRef('');
  topRef.current = String(segments[0] ?? '');
  const openChat = (cid: string, other: string) => openChatFor(router, { path: topRef.current, onScreen: getActiveChat() }, cid, other);

  // ניווט לפי סוג ההתראה
  const navForNotification = (data: any) => {
    if (!data) return;
    // The way home closes the screens over it. Something typed on one of them and not saved is asked
    // about first (lib/unsaved, 1.1.2027); whoever stays finds what the push told of waiting at home.
    const toHome = () => {
      if (!auth.currentUser) { router.navigate('/login' as any); return; }
      const go = () => router.dismissTo('/home');
      if (!anyUnsaved()) { go(); return; }
      Alert.alert(trNow('leaveAsk'), '', [
        { text: trNow('stayBtn'), style: 'cancel' },
        { text: trNow('leaveBtn'), style: 'destructive', onPress: go },
      ]);
    };
    if (data.type === 'new_booking') {
      // open the cleaner's bookings tab and the confirm modal for THIS booking
      router.push({ pathname: '/profile', params: { tab: data.tab || 'bookings', confirmBookingId: data.bookingId || '' } });
    } else if (data.type === 'id_reviewed') {
      // The provider's ID was approved, or can be sent again there (24.12.2026).
      router.push('/profile');
    } else if (data.type === 'admin_review_alert' || data.type === 'admin_report') {
      // The admins' own alert (a low review, a new report): the admin screen. Not 'admin' —
      // that is a broadcast FROM the admin to everyone, and a client tapping it
      // was sent to /admin and bounced home (review 20.12.2026).
      router.push('/admin');
    } else if (data.type === 'booking_done' && data.bookingId) {
      // The cleaning is over: its rating, in the one window there is for it, on the
      // home screen (Ofek, 23.12.2026). It led to the bookings, on the tab of the
      // active ones, where a finished job is not even listed. The ask waits for the
      // home screen to take it (lib/rateAsk) — through the sign-in too, when there
      // is nobody signed in. Back to the home screen that is there, not a second one.
      askRate(String(data.bookingId), Date.now());
      toHome();
    } else if (data.type === 'urgent_wait' || data.type === 'urgent_end') {
      // The client's own urgent request nobody has taken (24.12.2026): the
      // waiting card, or the "when" card once its hour came. Asked of the home
      // screen as the rating above is, and before the 'urgent' case below, which
      // is the provider's.
      tellUrgentNews(data.type === 'urgent_wait' ? 'wait' : 'end', Date.now());
      toHome();
    } else if (jobAskOf(data.type)) {
      // A job for another date (30.12.2026): to a provider, that one went up near her
      // (open_job); to its client, that nobody has taken it (open_job_wait, open_job_end).
      // Asked of the home screen in the same way, where the board and the job's form are.
      askJob(jobAskOf(data.type)!, data.bookingId, Date.now());
      toHome();
    } else if (typeof data.type === 'string' && data.type.startsWith('booking_')) {
      // Confirmed, handed back to the board (booking_released), claimed, on the way, started,
      // cancelled, no answer (booking_no_answer, booking_expired): that booking, in the list
      // it is in. Some had no case here, and a tap left the app on whatever screen it last
      // showed; the others opened the top of the profile (24.12.2026, lib/pushRoute).
      router.push(bookingRoute(data));
    } else if (data.type === 'extension_requested' || data.type === 'extension_answered' || data.type === 'day_before') {
      // More time: asked (the client) or answered (the provider). The job's
      // card carries the question and the answer (lib/JobExtensionUI). And the
      // phone's own "cleaning tomorrow" (lib/dayBeforeReminder, 23.12.2026):
      // that cleaning's card, with its hour, the chat and "another time".
      router.push({ pathname: '/profile', params: { section: 'active' } });
    } else if (data.type === 'urgent' || data.urgent === true) {
      // הקשה על פוש דחוף = "אני לוקח/ת" → לפרופיל → קבלה אוטומטית + מסך אישור/צ'אט (overlay מכסה את ההבזק)
      router.push({ pathname: '/profile', params: { tab: 'urgent', acceptReqId: data.requestId || '' } });
    } else if (data.type === 'message') {
      // The conversation itself, not the list above it: the chat id names both
      // sides, and the push's title is the sender's name (worker/notify.js).
      const me = auth.currentUser?.uid || '';
      const cid = String(data.chatId || '');
      const other = cid.split('_').find(x => x && x !== me) || '';
      if (cid && other) {
        // Over whatever is on screen, another chat included (lib/openChat). No name
        // from the push: its title is "💬 <name>", built for display; the chat
        // looks the name up from the profile (messages.tsx).
        openChat(cid, other);
      } else {
        router.push('/messages');
      }
    }
  };

  // Demo-cleaner opt-in is stored per device; read it once before the
  // cleaner list is built. See lib/demoMode.
  useEffect(() => { loadDemoMode(); }, []);

  // ── Auth subscription ─────────────────────────────────────────────────────
  // Mounted once. It used to depend on [segments], and useSegments() returns a
  // new object identity on every route change — so every tap between tabs tore
  // down and rebuilt this subscription, Firebase immediately re-invoked the
  // observer with the current user, and registerPushToken ran again: a native
  // token fetch and a users/{uid} write per navigation. On the free plan that
  // was the app's dominant source of writes, and it scaled with navigation
  // rather than with anyone doing anything.
  const [authUser, setAuthUser] = useState<import('firebase/auth').User | null>(null);
  const pushRegisteredFor = useRef<string | null>(null);
  // An account holds ONE push token, and this phone wrote its own only at
  // sign-in or launch. Sign in to the same account on another phone and that
  // one's token replaces it; sign out there and the token is cleared — and this
  // phone, still running, got no alert again until the app was killed and
  // reopened. A provider waiting for urgent jobs is exactly who that hits. So
  // coming back to the app registers again (quietly, and at most every ten
  // minutes): whichever phone the provider is actually holding gets the alerts.
  const pushRefreshedAt = useRef(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void tellUntold(true); // an approval the server did not hear of (lib/notify)
      const uid = auth.currentUser?.uid;
      if (!uid && readyRef.current) void unlinkPhone();
      if (!uid || pushRegisteredFor.current !== uid) return;
      void phoneIsSilent(uid); // at once: whoever has just switched the alerts off may not come back in ten minutes
      if (Date.now() - pushRefreshedAt.current < 10 * 60 * 1000) return;
      pushRefreshedAt.current = Date.now();
      void registerPushToken(uid, false, true);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    // אין כאן יותר ניתוק של חשבון שלא אומת. ניתוק בפתיחת האפליקציה הוא בדיוק
    // מה שנעל בחוץ מי שנרשם והמייל לא הגיע אליו — הוא איבד את הסשן ולא נותרה
    // לו שום דרך לבקש אותו שוב. EmailVerifyGate חוסם את המסכים במקום, מתוך
    // סשן חי שיכול לשלוח מייל חוזר ולהמשיך פנימה ברגע שהכתובת מאומתת.
    //
    // וגם אין כאן יותר התחברות אוטומטית מסיסמה שמורה: firebase.ts כבר מאתחל
    // את Auth עם getReactNativePersistence, אז הסשן שורד הפעלה מחדש בכוחות
    // עצמו. הסיסמה שנשמרה לשם כך לא קנתה כלום ונשמרה כטקסט גלוי.
    const open = () => { readyRef.current = true; setReady(true); };
    const unsubAuth = onAuthStateChanged(auth, user => {
      // Before the first screen: an order kept while its mail was read comes back
      // from the device, for this account alone, and the home screen asks for it
      // once, as it opens (lib/guestIntent, 30.12.2026). It is read since the app loaded
      // (keepIntentsOn, above), and waited for a second at the most.
      if (user) void recallIntent(user.uid).then(open);
      else open();
      setAuthUser(user);
      translateAccount(user?.uid ?? null);
      if (user) {
        void tellUntold(true);
        // פעם אחת לכל חשבון, לא בכל הרשמה מחדש של המאזין.
        // Nor before a sign-up has its profile (the effect below, lib/signUpHold).
        if (pushRegisteredFor.current !== user.uid && !signUpHeld()) {
          pushRegisteredFor.current = user.uid;
          registerPushToken(user.uid);
          // The calendar offer is made from the home screen, after the first-run
          // help and any review that is due — one window at a time.
        }
      } else {
        pushRegisteredFor.current = null;
        void unlinkPhone(); // signed out of with no connection (lib/phoneUnlink)
      }
    });
    return unsubAuth;
  }, []);

  const signingUp = useSignUpHeld();
  useEffect(() => {
    if (signingUp || !authUser || pushRegisteredFor.current === authUser.uid) return;
    pushRegisteredFor.current = authUser.uid;
    registerPushToken(authUser.uid);
  }, [signingUp, authUser]);

  // The website on this phone offers no calendar of its own while the app keeps
  // it (lib/pushTokenStore tellCalendar, 24.12.2026).
  const calendarOf = signingUp ? undefined : authUser?.uid;
  useEffect(() => {
    if (!calendarOf) return;
    return onCalendarKept(kept => { tellCalendar(calendarOf, kept).catch(err => logError('layout:calendarKept', err)); });
  }, [calendarOf]);

  // ── Auth routing ──────────────────────────────────────────────────────────
  // Only the redirect depends on the route, and a redirect is cheap.
  //
  // `ready` and not readyRef: a signed-out launch calls setAuthUser(null) on a
  // state that is already null, so React does not re-render and this effect's
  // deps never change. Its only run was the one on mount, which bailed out
  // because auth had not answered yet — and a signed-out user deep-linked to a
  // protected screen was left sitting on it. setReady(true) is the render that
  // has to bring us back here (`shown`, which follows it).
  useEffect(() => {
    if (!shown || signingUp) return;
    // '/' is the visitor's home since 22.12.2026 (the client home, signed out,
    // as on the website), and the sign-in form is '/login' — lib/authRoute.
    // Signed out from a gate's "back to sign-in": '/login' (setSignedOutTo).
    const seg0 = segments[0] as string | undefined;
    const to = authRedirect(seg0, !!authUser, isAdminEmail(authUser?.email));
    if (!to) return;
    // Nothing left under the next screen: signed in from a pushed /login, the
    // visitor's HomeScreen (map, timers) stayed mounted under /home, and an iOS
    // edge-swipe went back to it; signed out from a pushed screen, the signed-in
    // home stayed under the visitor's.
    if (router.canDismiss()) router.dismissAll();
    if (to === '/admin') clearIntent(); // an order a visitor started is a client's, never an admin's
    router.replace(to as any); // '/login' is not in the generated route types until they regenerate
  }, [shown, signingUp, authUser, segments]);

  // ── סנכרון יומן — גלובלי, בכל מסך ──────────────────────────────────────────
  //
  // This belongs at the root and nowhere else. Every calendar call used to live
  // in home.tsx or profile.tsx, which unmount the moment you navigate away — so
  // whether a booking reached the device calendar depended on which screen the
  // user happened to be looking at.
  //
  // That is why the cleaner's side always appeared to work and the client's
  // never did: a cleaner confirms FROM the profile screen, so its listener was
  // mounted by definition. The client is somewhere else entirely when their
  // cleaner approves, and a cleaner is rarely sitting on their profile when a
  // client cancels — so that removal had no path either.
  //
  // Two listeners because a user can be both parties on different bookings, and
  // Firestore has no OR across fields. Both are idempotent (see calendarSync),
  // so a booking seen by both costs nothing.
  useEffect(() => {
    let unsubClient: (() => void) | undefined;
    let unsubCleaner: (() => void) | undefined;

    // Actionable failures are worth telling the user about, but once — not once
    // per booking in the snapshot, which on a busy account would be a wall of
    // identical alerts.
    //
    // This flag alone was not enough: it lives in the effect, so it reset on
    // every launch, and a booking whose sync keeps failing (an unwritable
    // calendar, a revoked permission) re-alerted every single time the app was
    // opened. hasWarnedCalendar / markCalendarWarned remember on the device, per
    // user and per role, so each booking can produce at most one message ever;
    // this flag still caps a single run to one message across all of them.
    let warned = false;
    // Bookings whose calendar entry we have already taken out on this run.
    const removedCancelled = new Set<string>();
    // Each listener's latest bookings, to write in when calendar access arrives.
    const lastDocs: Record<'client' | 'cleaner', any[]> = { client: [], cleaner: [] };

    // One event for each cleaning (lib/calendarSync tidyCalendar): once both
    // lists have the server's answer and their events are in, and again when one
    // was written or given another time.
    const answered = new Set<'client' | 'cleaner'>();
    let tidyDue = false;
    let underway = 0;
    const tidy = (work: Promise<unknown>[], uid: string, always: boolean) => {
      if (always) tidyDue = true;
      underway++;
      void Promise.all(work).then(done => {
        underway--;
        const me = auth.currentUser?.uid;
        if (me === uid && (done.includes('moved') || done.includes('added'))) tidyDue = true;
        if (!me || !tidyDue || underway || answered.size < 2) return;
        tidyDue = false;
        void tidyCalendar(me, [...lastDocs.client, ...lastDocs.cleaner]);
      });
    };

    /** What became of its event, once that is known (`tidy`). */
    const sync = (b: any, role: 'client' | 'cleaner', initial = false): Promise<unknown> => {
      let work: Promise<unknown> = Promise.resolve();
      if (b?.status === 'confirmed') {
        // The private half first. This listener reads raw bookings, which since
        // the address split carry no street; and addBookingToCalendar dedupes
        // per booking, so an event created without a location is the one that
        // stays — on both the client's and the cleaner's device.
        const whole: Promise<any> = b.address ? Promise.resolve(b) : fetchDetailsWhenReadable(b).then(d => ({ ...b, ...d }));
        // The client's day-before reminder: set now that it is agreed, and it
        // moves with the booking (lib/dayBeforeReminder, 23.12.2026).
        if (role === 'client') void followDayBefore(b, whole);
        const added = whole.then(full => {
          // As it is now. Given another time while its address was on the way, the
          // older answer came last and put the event back on the old hour; called
          // off, or the account changed, it is not written at all.
          const now = lastDocs[role].find(x => x.id === b.id);
          return now?.status === 'confirmed' ? addBookingToCalendar({ ...full, ...now, address: full.address }, { role }) : null;
        });
        work = added.catch(() => null);
        added
          .then(async res => {
            if (!res) return;
            if (res === 'bad-slot' || res === 'no-id') {
              logError('layout:calendarSlot', { id: b.id, bookingDate: b.bookingDate, startTime: b.startTime, res });
              return;
            }
            // No access: the booking card says so with its own "add to
            // calendar" button (Ofek 18.12.2026) — a popup on top was one
            // message too many.
            if (res === 'denied') return;
            const msg = calendarSyncMessage(res);
            if (!msg) return;
            if (warned) return;
            if (await hasWarnedCalendar(String(b.id), role)) return;
            // נבדק שוב: הקריאה לאחסון היא await, והזמנה אחרת יכולה הייתה לזכות
            // במרוץ בזמן הזה.
            //
            // קודם הבדיקה הזו גם *כתבה* את הסימון, ולכן יציאה כאן שרפה את
            // האסימון של ההזמנה בלי להציג עליה שום דבר — והיא לא הייתה מדווחת
            // לעולם. הסימון נכתב עכשיו רק אחרי שההודעה יצאה בפועל, למטה.
            if (warned) return;
            warned = true;
            // Alert first, then record. The run-level flag above already stops
            // a second alert this run, so the write has nothing to guard — and
            // ordering it first reopened, narrowly, the very hole this change
            // was made to close: a booking marked as reported while nothing
            // ever reached the screen never reports again.
            Alert.alert('', msg);
            await markCalendarWarned(String(b.id), role);
          })
          .catch(err => logError('layout:calendarAdd', err));
      }
      if (b?.status === 'cancelled') {
        // Remove once per booking, not once per snapshot.
        //
        // This callback runs over every document on every snapshot, so an
        // already-cancelled booking was re-processed on every launch and every
        // change. The stray-sweep inside identifies events by start minute
        // alone, so each replay re-swept that old slot -- and a NEW booking for
        // the same hour later on was created and then deleted moments
        // afterwards by the ghost of the cancelled one. That is the "the
        // booking never reaches the calendar" report.
        //
        // The sweep is opt-in now and fires only here, the first time we see
        // this particular booking cancelled.
        if (!removedCancelled.has(b.id)) {
          removedCancelled.add(b.id);
          if (role === 'client') void dropDayBefore(b.id);
          // The sweep only for a cancellation seen happening. This set lives in
          // memory, so on every launch the whole history of cancelled bookings
          // arrived as new and each re-swept its old slot — deleting the event of
          // a later booking for the same minute, which then reported itself as
          // already synced and was never added back. A booking already cancelled
          // when the listener starts only loses its own event.
          removeBookingFromCalendar(b.id, b, { sweep: !initial })
            .catch(err => logError('layout:calendarRemove', err));
        }
      }
      return work;
    };

    /**
     * Tell the CLEANER when a client calls a booking off.
     *
     * The app had no such notice at all. The client gets a full popup when a
     * cleaner cancels (home.tsx), but the mirror case — the one that costs a
     * cleaner their afternoon — was silent: the card simply disappeared from
     * their list. The web has had this since the cancellation work; the app
     * never got it.
     *
     * Lives here rather than on the profile screen so it reaches them wherever
     * they are, and skips their own cancellations — they pressed the button.
     */
    const seenCancelled = new Set<string>();
    // One window after the other (lib/alertQueue): Android shows one at a time, and
    // of three cleanings called off she read of the last.
    const notices = alertQueue((n, closed, lost) => Alert.alert(
      n.title, n.body, [{ text: trNow('gotItBtn'), onPress: closed }], { onDismiss: lost },
    ), undefined, undefined, fn => whenInFront(fn, CANCEL_SEEN_MS));

    // Visits of a regular cleaning the client called off together
    // (series_cancel): one notice for all of them, not one per visit.
    // Gathered for a moment: the server writes them together, but they may
    // reach this listener in more than one snapshot.
    const seriesBatch = new Map<string, any[]>();
    let seriesTimer: ReturnType<typeof setTimeout> | undefined;
    const flushSeriesNotices = () => {
      seriesTimer = undefined;
      const uid = auth.currentUser?.uid ?? '';
      for (const visits of seriesBatch.values()) tellSeries(visits, uid);
      seriesBatch.clear();
    };
    const tellSeries = (visits: any[], uid: string) => {
      const sorted = [...visits].sort((a, z) => `${a.bookingDate}T${a.startTime}`.localeCompare(`${z.bookingDate}T${z.startTime}`));
      const dates = sorted.map(v => `${formatCancelDate(v.bookingDate)}${v.startTime ? ` ${v.startTime}` : ''}`).join('\n');
      notices.add({
        title: sorted.length === 1 ? trNow('serOneGone') : trNow('serNGone', { n: sorted.length }),
        body: `${sorted[0].cancelledBy === 'admin' ? byAdmin(sorted[0]) : trNow('serWhoCancelled', { name: sorted[0].clientName || trNow('clientWord') })}\n${dates}\n\n${trNow(sorted.some(v => v.seriesCancelAll === true) ? 'serEndedFreedSub' : 'serFreedSub')}`,
        read: () => readOf(uid, visits), seen: () => seenOf(uid, visits),
      });
    };
    // The management called it off, not the client (24.12.2026).
    const byAdmin = (b: any) => trNow('cancelledByMgmt', { name: b.clientName ? ` — ${b.clientName}` : '' });

    // What was told on this phone, by account (lib/missedCancels): one read or
    // write of it after another.
    let toldWork: Promise<void> = Promise.resolve();
    const withTold = (uid: string, change: (seen: string[] | null) => string[]) => {
      toldWork = toldWork.then(async () => {
        const k = cancelSeenKey(uid);
        const seen = readCancelSeen(await SecureStore.getItemAsync(k));
        await SecureStore.setItemAsync(k, JSON.stringify(change(seen)));
      }).catch(err => logError('layout:toldCancelled', err));
    };
    // Told once its window was closed, and not before: the app closed under it, it
    // is said again at the next opening.
    const told = (uid: string, rows: any[]) => withTold(uid, seen => addCancelSeen(seen, rows.map(b => String(b.id))));
    // …and of a window that named them, the server hears of it as soon as it was open
    // before her, and as it is closed: it does not ring her about them in the morning (2.1.2027).
    const seenOf = (uid: string, rows: any[]) => {
      const report = cancelReadReport(rows.map(b => b.id));
      if (report && auth.currentUser?.uid === uid) void notify(report);
    };
    const readOf = (uid: string, rows: any[]) => { void told(uid, rows); seenOf(uid, rows); };
    // The server's first answer: what was called off while the app was closed,
    // with its hour still ahead and not yet told here. It was all taken as
    // known, and she could set out for a job that was off (24.12.2026).
    const tellMissed = (rows: any[], uid: string) => withTold(uid, seen => {
      const missed = missedCancels(rows, seen);
      if (auth.currentUser?.uid !== uid) return seen ?? [];
      // The soonest cleaning is read first, and how many more there are, last.
      missed.tell.forEach(g => { if (g[0].seriesCancel) tellSeries(g, uid); else tellOne(g[0], uid); });
      if (!seen) return missed.seen;
      const inWindows = new Set(missed.tell.flat().map(b => String(b.id)));
      const unread = missed.seen.filter(id => !seen.includes(id));
      const rest = unread.filter(id => !inWindows.has(id));
      if (missed.more) {
        notices.add({ title: '', body: trNow('cancelledMoreToo', { n: missed.more }), read: () => told(uid, rest.map(id => ({ id }))) });
      }
      return missed.seen.filter(id => !unread.includes(id));
    });

    // Sent with no reception, and the app was closed before it left the phone
    // (lib/unsentBooking): the client was waiting for a cleaning nobody had heard of.
    const tellNeverSent = async (uid: string) => {
      for (const x of await neverSent(uid)) {
        if (auth.currentUser?.uid !== uid) return;
        notices.add({
          title: '',
          body: trNow(x.name ? 'bookNeverSent' : 'postNeverSent', { name: x.name, date: formatCancelDate(x.date), time: x.time }),
          read: () => { void dropUnsent(x.id); },
        });
      }
    };

    const noticeForCleaner = (b: any, first: boolean, uid: string) => {
      if (b?.status !== 'cancelled' || b?.cancelledBy === 'cleaner') return;
      if (seenCancelled.has(b.id)) return;
      seenCancelled.add(b.id);
      // The first answer is history, not news — announcing it all would replay
      // every past cancellation on every launch (tellMissed says what is not).
      if (first) return;
      if (b.seriesCancel) {
        const g = seriesBatch.get(b.seriesCancel) ?? [];
        g.push(b);
        seriesBatch.set(b.seriesCancel, g);
        if (seriesTimer) clearTimeout(seriesTimer);
        seriesTimer = setTimeout(flushSeriesNotices, 1500);
        return;
      }
      tellOne(b, uid);
    };
    const tellOne = (b: any, uid: string) => {
      const when = b.bookingDate
        ? `${formatCancelDate(b.bookingDate)}${b.startTime ? ` ${b.startTime}` : ''}`
        : '';
      notices.add({
        title: trNow('clientCancelledTitle'),
        body: (b.cancelledBy === 'admin' ? byAdmin(b) : trNow('clientCancelledBody', { name: b.clientName ? ` — ${b.clientName}` : '' }))
        + (when ? `\n${when}` : '')
        + '\n' + trNow('slotFreedInCalendar'),
        read: () => readOf(uid, [b]), seen: () => seenOf(uid, [b]),
      });
    };

    const watch = (field: 'clientUid' | 'cleanerId', role: 'client' | 'cleaner', uid: string) => {
      // This listener's own first answer is history, not news — the server's, not
      // the phone's empty copy (lib/listAnswer): opened with no reception, every
      // old cancellation opened a window once the connection was back.
      let heard = false;
      return onSnapshot(
        // No orderBy: pairing a where with an orderBy on another field needs a
        // composite index this project does not have, and the query would fail
        // outright. Order is irrelevant here anyway.
        query(collection(db, 'bookings'), where(field, '==', uid)),
        { includeMetadataChanges: true },
        snap => {
          const kind = listAnswer(heard, snap);
          if (kind === 'same') return;
          if (kind !== 'cache') heard = true;
          const first = kind === 'first';
          const work: Promise<unknown>[] = [];
          lastDocs[role] = [];
          snap.docs.forEach(d => {
            // The document's own id last: a stored `id` must not stand in for it (23.12.2026,
            // test/docIds.test.mjs).
            const b = { ...(shapeJob(d.data()) as any), id: d.id };
            lastDocs[role].push(b);
            if (kind === 'cache') return;
            work.push(sync(b, role, first));
            // Only on the cleaner's own listener — on the client's, they are
            // the one who cancelled.
            if (role === 'cleaner') noticeForCleaner(b, first, uid);
          });
          if (first) answered.add(role);
          if (kind !== 'cache') { tidy(work, uid, first); tellBlocks(role, lastDocs[role]); }
          if (kind !== 'cache' && role === 'client') tellCleanings(uid, lastDocs.client);
          if (role === 'cleaner' && first) tellMissed(lastDocs.cleaner, uid);
        },
        err => {
          logError(`layout:${role}Bookings`, err);
        },
      );
    };

    const unsubAuth = onAuthStateChanged(auth, user => {
      unsubClient?.(); unsubClient = undefined;
      unsubCleaner?.(); unsubCleaner = undefined;
      // A different account starts with a clean slate, or the previous user's
      // cancellations would be treated as already announced.
      seenCancelled.clear();
      removedCancelled.clear();
      lastDocs.client = [];
      lastDocs.cleaner = [];
      answered.clear();
      tidyDue = false;
      if (seriesTimer) clearTimeout(seriesTimer);
      seriesTimer = undefined;
      seriesBatch.clear();
      notices.clear();
      // `warned` belongs in that list too, and was missing from it. The stored
      // marks are scoped per uid (see warnKey in lib/calendarSync), but this
      // in-memory flag lives for the whole process — so after A signed out and
      // B signed in on the same device, every one of B's bookings hit
      // `if (warned) return` and B was told nothing at all. An unwritable
      // calendar is a device-level condition: it fails for both accounts, so
      // this is the ordinary case, not an edge one.
      warned = false;
      if (!user) return;
      unsubClient = watch('clientUid', 'client', user.uid);
      unsubCleaner = watch('cleanerId', 'cleaner', user.uid);
      void tellNeverSent(user.uid);
    });
    // Opened with no reception, there was nobody to ask: again when the app is back in front.
    const backInFront = AppState.addEventListener('change', state => {
      if (state === 'active' && auth.currentUser) void tellNeverSent(auth.currentUser.uid);
    });

    // Calendar access given while the app runs (a card's "add to calendar",
    // the profile switch, the system settings): the listeners above only run
    // on a change to a booking, so the bookings already here are written in
    // now — every one of them, not just the one whose button was tapped.
    const offGranted = onCalendarGranted(() => {
      // `initial`: these are bookings already here, not news (no slot sweep).
      // A cancelled one is removed again directly: its first attempt, made
      // without access, failed — and removedCancelled would skip it for good
      // (review 18.12.2026). Removing an event that is not there does nothing.
      const work: Promise<unknown>[] = [];
      (['client', 'cleaner'] as const).forEach(role => lastDocs[role].forEach(b => {
        if (b?.status === 'cancelled') {
          removeBookingFromCalendar(b.id, b, { sweep: false })
            .catch(err => logError('layout:calendarRemove', err));
        } else {
          work.push(sync(b, role, true));
        }
      }));
      tidy(work, auth.currentUser?.uid ?? '', true);
    });

    return () => { offGranted(); backInFront.remove(); unsubAuth(); unsubClient?.(); unsubCleaner?.(); };
  }, []);

  // ── פופ-אפ הודעה חדשה — גלובלי (בכל מסך), ללא תלות בהתראות פוש ──────────────
  useEffect(() => {
    let chatUnsub: (() => void) | undefined;
    const stamps: Record<string, string> = {};
    let inited = false;
    const unsubAuth = onAuthStateChanged(auth, user => {
      if (chatUnsub) { chatUnsub(); chatUnsub = undefined; }
      putBlocks('', []);
      inited = false;
      Object.keys(stamps).forEach(k => delete stamps[k]);
      if (!user) return;
      const uid = user.uid;
      const qChats = query(collection(db, 'chats'), where('participants', 'array-contains', uid));
      chatUnsub = onSnapshot(qChats, { includeMetadataChanges: true }, snap => {
        // Known is what the server first answered with, not the phone's empty copy
        // (lib/listAnswer, 24.12.2026): an old message popped up as a new one.
        const kind = listAnswer(inited, snap);
        if (kind === 'same' || kind === 'cache') return;
        // Every field at its type (lib/docShape): any account can plant a thread.
        const docs = snap.docs.map(d => ({ ...shapeChat(d.data()), id: d.id }));
        // For every list and every chat window (lib/chatBlock); a hidden thread too.
        putBlocks(uid, docs);
        void iconBadge(unreadChats(docs, uid));
        if (!inited) {
          docs.forEach((c: any) => { stamps[c.id] = c.lastMessageAt || ''; });
          inited = true;
          return;
        }
        let popped = false; // פופ-אפ אחד לכל אצווה — לא אחרי כל הודעה
        docs.forEach((c: any) => {
          const prev = stamps[c.id] || '';
          const cur  = c.lastMessageAt || '';
          stamps[c.id] = cur;
          if (!cur || cur === prev || popped) return;
          if (getActiveChat() === c.id) return;   // המשתמש כבר בצ'אט הזה — לא להקפיץ
          // An automatic message announcing something the user is already
          // being told about by a dialog. It belongs in the chat, not on top
          // of the dialog that says the same thing.
          // Only that very message: lastMessageAuto holds its time. It was a
          // `true` that nothing reset, and every later message in the chat was
          // skipped too; an old `true` is ignored now (review 20.12.2026).
          if (typeof c.lastMessageAuto === 'string' && c.lastMessageAuto === cur) return;
          const forMe     = Array.isArray(c.unreadBy) && c.unreadBy.includes(uid);
          // הודעה נכנסת בלבד — לא הודעה ששלחתי בעצמי (לפי lastSenderUid אם קיים)
          const fromOther = c.lastSenderUid ? c.lastSenderUid !== uid : forMe;
          if (forMe && fromOther) {
            popped = true;
            const otherUid  = (Array.isArray(c.participants) ? c.participants.find((p: string) => p !== uid) : '') || '';
            Alert.alert(trNow('newMsgTitle'), trNow('newMsgBody'), [
              { text: trNow('closeBtn'), style: 'cancel' },
              { text: trNow('openChatBtn'), onPress: () => {
                if (!readyRef.current) return;
                openChat(c.id, otherUid);
              } },
            ]);
          }
        });
      }, () => {});
    });
    // An alert that came meanwhile put its own number on the icon, and what it told of
    // may have been read on the website since: then no answer comes here to set it right.
    const front = AppState.addEventListener('change', st => { if (st === 'active') setTimeout(() => { void iconBadgeAgain(); }, 5000); });
    return () => { front.remove(); if (chatUnsub) chatUnsub(); unsubAuth(); };
  }, []);

  // ── מאזיני התראות — רק פעם אחת, נפרד מה-auth effect ────────────────────
  useEffect(() => {
    // לחיצה על התראה כשהאפליקציה סגורה/ברקע
    const responseSub = Notifications.addNotificationResponseReceivedListener(response => {
      try {
        if (!isNewTap(response)) return;
        const content = response.notification.request.content;
        // The title rides along: for a chat message it is the sender's name.
        const data = { ...(content.data as any), _title: content.title || '' };
        // אם האפליקציה עוד לא מוכנה (נפתחה מהלחיצה) — נשמור ונבצע כשתהיה מוכנה.
        // Until the screens are drawn, not until the sign-in is known: in between, the
        // navigation threw, and the tap — used up by then — was lost (24.12.2026).
        if (!shownRef.current) { pendingNavRef.current = data; return; }
        navForNotification(data);
      } catch (_) {}
    });

    // התראה שמגיעה כשהאפליקציה פתוחה (foreground):
    // לא מנווטים! הכל (כולל דחוף) מטופל ע"י מאזיני Firestore בזמן-אמת (home.tsx) —
    // פופ-אפ דחוף מותאם נשאר במסך הראשי, וניווט קורה רק כשלוחצים "אשר".
    const receiveSub = Notifications.addNotificationReceivedListener(() => {});

    return () => {
      responseSub.remove();
      receiveSub.remove();
    };
  }, []); // רץ רק פעם אחת!

  // כשהאפליקציה מוכנה — בצע את הניווט מהלחיצה על הפוש (גם cold start)
  useEffect(() => {
    if (!shown) return;
    shownRef.current = true;
    // 1) ניווט שנשמר ממאזין שרץ לפני מוכנות
    if (pendingNavRef.current) {
      const d = pendingNavRef.current; pendingNavRef.current = null;
      launchHandledRef.current = true;
      setTimeout(() => navForNotification(d), 350);
      return;
    }
    // 2) ההתראה שהפעילה את האפליקציה מהמצב הסגור (פעם אחת בלבד)
    if (!launchHandledRef.current) {
      launchHandledRef.current = true;
      Notifications.getLastNotificationResponseAsync().then((resp: any) => {
        if (!resp || !isNewTap(resp)) return;
        const content = resp?.notification?.request?.content;
        const data = content?.data ? { ...content.data, _title: content.title || '' } : null;
        if (data) setTimeout(() => navForNotification(data), 350);
      }).catch(() => {});
    }
  }, [shown]);

  if (!shown) return null;

  // הגבול יושב בתוך הספקים ולא מחוץ להם: מסך הקריסה צריך להיות מסוגל להציג
  // עברית בערכת הנושא של המשתמש. בלעדיו, שגיאת רינדור אחת מפרקת את כל העץ
  // ומשאירה מסך לבן שאפשר לצאת ממנו רק בסגירה כפויה של האפליקציה.
  return (
    <SafeAreaProvider>
      <View style={ls.root}>
        <ThemeProvider>
          <LanguageProvider>
            <LayoutDirection>
            <ErrorBoundary context="root">
              <WindowInsets>
              <Column>
                <Stack screenOptions={stackLook} />
              </Column>
              </WindowInsets>
              {/* אחרי ה-Stack ומעליו: מנקה בלי הרשאת מיקום מקבל נעילה על כל
                  מסך, כולל סרגל הניווט, ולא רק על המסך הראשי. בתוך הספקים כדי
                  שיוכל להציג עברית בערכת הנושא של המשתמש. */}
              <LocationGate />
              {/* מעל שער המיקום: אימות המייל הוא התנאי הבסיסי יותר. */}
              <EmailVerifyGate />
              {/* מעל הכול: גרסה שהמנהל סימן כישנה מבקשת עדכון (lib/VersionGate). */}
              <VersionGate />
            </ErrorBoundary>
            </LayoutDirection>
          </LanguageProvider>
        </ThemeProvider>
      </View>
    </SafeAreaProvider>
  );
}

/**
 * The app is drawn right to left by hand (row-reverse, right-aligned text) on
 * the left-to-right engine. For English, Russian, French, Hindi and Ukrainian
 * the whole tree is mirrored here instead of every card being rewritten: the
 * layout follows the language (Ofek, 11.11.2026). Hebrew and Arabic: as drawn.
 */
function LayoutDirection({ children }: { children: React.ReactNode }) {
  const { isRTL, lang } = useLanguage();
  // The notification channels' names, in the language picked (lib/notifChannels).
  useEffect(() => { setupNotificationChannels(lang); }, [lang]);
  return <View style={{ flex: 1, direction: isRTL ? 'ltr' : 'rtl' }}>{children}</View>;
}

/**
 * The safe area as every screen and window reads it, with the window buttons of an iPad's
 * own window in it (lib/ownWindow). Elsewhere they are the numbers of the system.
 */
function WindowInsets({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const bar = useWindowBar();
  useEffect(() => tellSystemTop(insets.top), [insets.top]);
  const all = useMemo(() => (bar ? { ...insets, top: insets.top + bar } : insets), [insets, bar]);
  return <SafeAreaInsetsContext.Provider value={all}>{children}</SafeAreaInsetsContext.Provider>;
}

/** Every screen without a header; a personal link's route (app/n) hands over and goes, and does not slide in to slide out (1.1.2027). */
const stackLook = ({ route }: { route: { name: string } }) => ({ headerShown: false, ...(route.name.startsWith('n/') && { animation: 'none' as const }) });

/**
 * The screens, in a column in the middle of a window wider than a phone, as on the
 * website (lib/wide). The locks after it stay over the whole window.
 *
 * The same two views at every width, only dressed otherwise: a tree that changed its
 * shape at 560 would draw every screen anew when an iPad is turned or split, and a
 * half-filled form would be gone. The line at the sides is an outline and not a
 * border: a border would take its width from the column.
 */
function Column({ children }: { children: React.ReactNode }) {
  const { width: w } = useWindowDimensions();
  const { highContrast } = useLanguage();
  const c = useAppColors();
  const sides = w >= MID;
  const onWindow = useRealWindow();
  return (
    <View collapsable={false} onLayout={onWindow} style={[ls.around, sides && { backgroundColor: highContrast ? c.bg : '#CBDFF2' }]}>
      <View
        collapsable={false}
        style={[ls.column, sides && {
          maxWidth: columnWidth(w),
          outlineWidth: 1, outlineStyle: 'solid', outlineColor: highContrast ? c.blueBorder : '#B9D2EA',
        }]}
      >
        {/* A camera hole at the side of a lying foldable: the edges are measured on this column, that
            clears it already, and not on the whole window, or a strip was left and the cards were cut
            (31.12.2026). Until it has measured, it goes by the window's (the library does so itself). */}
        {Platform.OS === 'android' ? <SafeAreaProvider>{children}</SafeAreaProvider> : children}
      </View>
    </View>
  );
}

const ls = StyleSheet.create({
  root: { flex: 1, direction: 'ltr' },
  around: { flex: 1 },
  column: { flex: 1, width: '100%', alignSelf: 'center' },
});

