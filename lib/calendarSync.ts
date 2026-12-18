// Device-calendar sync for confirmed bookings.
//
// A booking is written to the phone's calendar only once BOTH sides are in:
// the client created it and the cleaner approved it (status === 'confirmed').
// Both roles call this, so each party ends up with the job in their own calendar.
//
// Everything here is best-effort. Calendar access is a privilege the user can
// refuse, and a cleaning is still perfectly valid without a calendar entry — so
// no failure in this module is ever allowed to break the booking flow.

// expo-calendar 57 החליף את ה-API הראשי. הייבוא מ-'expo-calendar' מחזיר מאז את
// ה-API החדש, וכל קריאה לשיטה הישנה — getCalendarsAsync, createEventAsync,
// requestCalendarPermissionsAsync — נזרקת עם ההודעה
// "Import the legacy API from expo-calendar/legacy".
//
// כלומר סנכרון היומן היה שבור לגמרי מאז שדרוג ה-SDK, לא רק רועש: כל הוספה וכל
// מחיקה נכשלו, וזה מה שהחזיר 'error' והקפיץ "ההזמנה לא נוספה ליומן" בכל כניסה.
// נקודת הכניסה legacy היא מסלול התאימות הרשמי של הספרייה, וכל השיטות שבשימוש
// כאן קיימות בה.
import * as Calendar from 'expo-calendar/legacy';
import * as SecureStore from 'expo-secure-store';
import { Alert, AppState, Linking, Platform } from 'react-native';
import { useEffect, useState } from 'react';
import { logError } from './logError';
import { auth } from './firebase';
// The slot arithmetic lives on its own so it can be tested without a device —
// it is the part that has already put an event on the wrong day. See
// lib/bookingSlot.ts.
import { startDateOf, endDateOf } from './bookingSlot';
import { fetchDetailsWhenReadable } from './bookingDetails';
import { trNow, trLang } from './trNow';
import translations from './translations';
import { stripEmoji } from './jobUtils';

/**
 * A booking's service as the reader names it: the type is stored in Hebrew
 * ("ניקיון כללי + חלונות"), and the event went into everyone's calendar that
 * way (15.12.2026). Unknown names stay as stored.
 */
function serviceTitle(raw: string): string {
  const types = ((translations as any)[trLang()]?.types ?? {}) as Record<string, string>;
  return raw.split(' + ').map((k) => stripEmoji(types[k] ?? k) || k).join(' + ');
}

/**
 * SecureStore key holding the created event id for a booking, per signed-in user.
 *
 * The uid matters. Both parties sync the SAME booking id, so a key of just
 * `cal_evt_{bookingId}` is one slot shared by two people. On a device where both
 * roles are used — a tester, or a cleaner who also books cleanings — whoever
 * synced first left the key behind and the second was told `already-synced`:
 * no event, no permission prompt, and nothing on screen, because that result is
 * deliberately silent. Cancellation had the mirror image, the first remover
 * clearing the key out from under the second.
 *
 * Falls back to `anon` when signed out, which only happens on paths that have
 * already checked for a user.
 */
/**
 * @param forUid pass explicitly when the caller cannot rely on `auth.currentUser`
 *   — a background task runs in a fresh JS context where auth persistence has
 *   not been restored yet, and `currentUser` is null there for a moment. Reading
 *   it anyway would silently key on `anon`, find no stored event, and report a
 *   clean no-op while the entry stayed in the calendar. Same shape as the role
 *   bug in lib/resolveRole: null means "not loaded yet", not "nobody".
 */
const evtKey = (bookingId: string, forUid?: string) =>
  `cal_evt_${forUid ?? auth.currentUser?.uid ?? 'anon'}_${bookingId}`;

export interface CalendarBooking {
  id: string;
  bookingDate?: string;   // YYYY-MM-DD
  startTime?: string;     // HH:mm
  hours?: number;
  address?: string;
  serviceType?: string;
  cleanerName?: string;
  clientName?: string;
}

/**
 * Pick a calendar the user can actually see, and that we may write to.
 *
 * Writability alone is not enough, and that cost a whole round of debugging.
 * An Android phone carries several writable calendars, and the first one is
 * usually a local, unsynced account — id "1" on the device this was traced on.
 * Events written there are created perfectly: the API returns an id, the sync
 * reports 'added', and the entry never appears in the user's calendar app,
 * because that app does not display that calendar. From the outside it is
 * indistinguishable from a booking that never synced at all.
 *
 * So `isVisible` is the property that matters most, and it is checked before
 * anything else. Ordering after that goes from the strongest signal of "this
 * is the calendar this person lives in" to the weakest.
 */
async function writableCalendarId(): Promise<string | null> {
  const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = cals.filter(c => c.allowsModifications);
  if (writable.length === 0) return null;

  if (Platform.OS === 'ios') {
    try {
      const def = await Calendar.getDefaultCalendarAsync();
      if (def?.id && writable.some(c => c.id === def.id)) return def.id;
    } catch (_) { /* fall through to the heuristics below */ }
  }

  // isVisible is undefined on platforms that do not report it; treat only an
  // explicit false as hidden, so a missing field never empties the list.
  const shown = writable.filter(c => (c as any).isVisible !== false);
  const pool = shown.length > 0 ? shown : writable;

  const synced = pool.filter(c => (c as any).isSynced !== false);
  const google = synced.filter(c => String(c.source?.type ?? '').includes('google'));

  const pick =
    // the account's own calendar: its owner is the account itself
    google.find(c => (c as any).ownerAccount && (c as any).ownerAccount === c.source?.name)
    ?? google.find(c => (c as any).isPrimary)
    ?? google[0]
    ?? synced.find(c => (c as any).isPrimary)
    // anything but the local phone account, which is the trap above
    ?? synced.find(c => c.source?.isLocalAccount !== true)
    ?? synced[0]
    ?? pool[0];

  return pick.id;
}

/** Marks that we've already offered calendar access once on this install. */
const ASKED_KEY = 'cal_perm_asked';

/**
 * Ask for calendar access once, shortly after sign-in, instead of ambushing the
 * user mid-flow.
 *
 * The permission used to be requested at the moment a cleaner approved a
 * booking — which can be hours later, with the phone in a pocket. A system
 * dialog that appears then is easy to miss or dismiss reflexively, and Android
 * stops asking after two dismissals, so one badly-timed prompt can disable the
 * feature permanently and invisibly.
 *
 * Asked here, with a sentence of context first, the user knows what they are
 * agreeing to and finds out immediately whether it worked.
 *
 * Deliberately best-effort and non-blocking:
 *  - only when the status is still `undetermined`, so we never re-prompt
 *    someone who already decided, in either direction;
 *  - only once per install, even if they choose "later" — the booking flow
 *    still asks if it comes to that, so nothing is lost by not nagging;
 *  - never awaited by the caller, so a slow dialog can't hold up sign-in.
 */
export async function primeCalendarPermission(): Promise<void> {
  try {
    if (await SecureStore.getItemAsync(ASKED_KEY).catch(() => null)) return;

    const { status } = await Calendar.getCalendarPermissionsAsync();
    if (status !== 'undetermined') {
      // Already granted or already refused — record it so we stop checking.
      await SecureStore.setItemAsync(ASKED_KEY, '1').catch(() => {});
      return;
    }

    const proceed = await new Promise<boolean>(resolve => {
      Alert.alert(
        trNow('calSyncTitle'),
        trNow('calSyncBody'),
        [
          { text: trNow('notNowBtn'), style: 'cancel', onPress: () => resolve(false) },
          { text: trNow('okBtn'), onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });

    // Recorded either way: someone who said "not now" should not be asked again
    // on every launch.
    await SecureStore.setItemAsync(ASKED_KEY, '1').catch(() => {});
    if (proceed) await Calendar.requestCalendarPermissionsAsync();
    // Into the shared reading now, not only at the next return to the app:
    // a yes here writes in the bookings already confirmed (review 18.12.2026).
    await refreshCalendarAccess();
  } catch (err) {
    logError('calendarSync:prime', err);
  }
}

/**
 * SecureStore key marking that this booking's sync failure has been reported.
 *
 * Scoped by uid and by role for the same reason evtKey is (see above): both
 * parties sync the SAME booking id. A key of just `cal_warned_{bookingId}` was
 * one slot shared by two people, so on a device where both roles are used the
 * client's warning silenced the cleaner's — and after a sign-out the next
 * account inherited the previous one's marks.
 */
const warnKey = (bookingId: string, role: string) =>
  `cal_warned_${auth.currentUser?.uid ?? 'anon'}_${role}_${bookingId}`;

/**
 * האם כבר סיפרנו למשתמש הזה על כישלון הסנכרון של ההזמנה הזו.
 *
 * הסנכרון רץ מחדש בכל עליית אפליקציה, וכישלון הוא בדרך כלל מצב קבוע: יומן שלא
 * ניתן לכתוב אליו, הרשאה שנשללה, שגיאה שחוזרת על עצמה. הדגל שהיה קודם היה
 * משתנה מקומי בתוך ה-effect, כלומר הוא אופס בכל פתיחה — ולכן אותה הזמנה
 * הקפיצה את אותה הודעה בכל כניסה לאפליקציה, בלי סוף.
 *
 * הבדיקה והסימון הופרדו בכוונה. קודם הייתה כאן פונקציה אחת שגם בדקה וגם
 * סימנה, והקורא היה יכול לוותר על ההודעה *אחרי* שהסימון כבר נכתב (הזמנה אחרת
 * זכתה במרוץ על דגל הריצה) — כלומר האסימון נשרף בלי שאיש ראה הודעה, וההזמנה
 * הזו לא תדווח לעולם. עכשיו הסימון נכתב רק כשההודעה באמת מוצגת.
 *
 * כשל באחסון נופל למצב "עוד לא הוזהר": הודעה כפולה עדיפה על אזהרה שנעלמת.
 */
export async function hasWarnedCalendar(bookingId: string, role: string): Promise<boolean> {
  if (!bookingId) return true;
  try {
    return (await SecureStore.getItemAsync(warnKey(bookingId, role))) != null;
  } catch {
    return false;
  }
}

/** מסמן שההודעה על ההזמנה הזו כבר הוצגה. נקרא רק אחרי שהיא באמת הוצגה. */
export async function markCalendarWarned(bookingId: string, role: string): Promise<void> {
  if (!bookingId) return;
  try {
    await SecureStore.setItemAsync(warnKey(bookingId, role), new Date().toISOString());
  } catch (err) {
    // אחסון לא זמין — הדגל של הקורא עדיין מגביל לפעם אחת בריצה הזו.
    logError('calendarSync:markWarned', err);
  }
}

/**
 * A message worth showing the user, or '' when the outcome needs no comment.
 *
 * Only the two causes a person can actually act on get surfaced. 'already-synced'
 * is the common case and must stay silent; 'bad-slot' and 'no-id' are our bugs,
 * not theirs, and go to logError instead.
 */
export function calendarSyncMessage(r: CalendarSyncResult): string {
  if (r === 'denied') {
    return trNow('calErrDenied');
  }
  if (r === 'no-calendar') {
    return trNow('calErrNoCalendar');
  }
  if (r === 'error') {
    return trNow('calErrGeneric');
  }
  return '';
}

/**
 * Why a sync attempt ended. Every one of these used to be an undifferentiated
 * `false`, which is why a client reporting "nothing happened" could not be
 * told apart from six different causes — including two the user can fix
 * themselves (a refused permission, a phone with no writable calendar).
 */
export type CalendarSyncResult =
  | 'added'
  | 'already-synced'
  | 'no-id'
  | 'bad-slot'        // date/time not in the expected format
  | 'denied'          // user refused, or permission previously denied
  | 'declined'        // said "not now" to the offer: no system dialog, no warning
  | 'no-calendar'     // no writable calendar on the device (no account synced)
  | 'error';

/**
 * Bookings currently mid-sync on this device.
 *
 * The stored key alone is not enough. Between reading it and writing it there
 * are three awaits — a permission prompt among them — and several callers fire
 * on the same status change at once: the root listener for the client, the root
 * listener for the cleaner, and the confirm handler acting directly. All three
 * read "no key", all three create an event, and the booking lands in the
 * calendar two or three times. Only the last id gets stored, so cancelling then
 * removes one and leaves the rest behind for good.
 *
 * A promise per booking collapses those callers onto one attempt: whoever
 * arrives second awaits the first instead of racing it.
 */
const inFlight = new Map<string, Promise<CalendarSyncResult>>();

/**
 * Add a confirmed booking to the device calendar.
 *
 * Idempotent across both repeats and concurrency: the created event id is
 * stored per booking and per user, and simultaneous callers share one attempt.
 */
export async function addBookingToCalendar(
  b: CalendarBooking,
  opts: { role: 'client' | 'cleaner'; title?: string; notes?: string } = { role: 'client' },
): Promise<CalendarSyncResult> {
  if (!b?.id) return 'no-id';
  const key = evtKey(b.id);
  const running = inFlight.get(key);
  if (running) return running;

  const attempt = addBookingToCalendarInner(b, opts, key)
    .finally(() => { inFlight.delete(key); });
  inFlight.set(key, attempt);
  return attempt;
}

async function addBookingToCalendarInner(
  b: CalendarBooking,
  opts: { role: 'client' | 'cleaner'; title?: string; notes?: string },
  key: string,
): Promise<CalendarSyncResult> {
  try {
    const start = startDateOf(b);
    const end   = endDateOf(b);

    // Already synced? Bail before prompting for permission — unless the
    // booking has moved since (a visit of a regular cleaning given a new time,
    // reschedule_answer 17.12.2026): then the event moves with it. `_at` holds
    // the times the event was written with. An event written before `_at` was
    // kept has none: its own start in the calendar is read instead — taken as
    // current, an event moved meanwhile stayed on the old time for good
    // (review 18.12.2026).
    const existing = await SecureStore.getItemAsync(key).catch(() => null);
    if (existing) {
      if (!start || !end) return 'already-synced';
      const sig = `${start.toISOString()}|${end.toISOString()}`;
      const was = await SecureStore.getItemAsync(`${key}_at`).catch(() => null);
      if (was === sig) return 'already-synced';
      const { status } = await Calendar.getCalendarPermissionsAsync();
      if (status !== 'granted') return 'already-synced';
      let moved = !!was;
      if (!was) {
        try {
          const evt = await Calendar.getEventAsync(existing);
          const at = evt?.startDate ? new Date(evt.startDate as any).getTime() : NaN;
          const until = evt?.endDate ? new Date(evt.endDate as any).getTime() : NaN;
          moved = Number.isFinite(at) && (at !== start.getTime() || (Number.isFinite(until) && until !== end.getTime()));
        } catch {
          // Gone from the calendar: nothing to move.
          moved = false;
        }
      }
      if (moved) {
        try {
          await Calendar.updateEventAsync(existing, { startDate: start, endDate: end });
        } catch (err) {
          // Deleted from the calendar by its owner: nothing to move.
          logError('calendarSync:move', err);
        }
      }
      await SecureStore.setItemAsync(`${key}_at`, sig).catch(() => {});
      return 'already-synced';
    }
    if (!start || !end) return 'bad-slot';

    // Never the system dialog from here. Every sync on every launch asked
    // again, so "not now" — and Android's first refusal — was followed by the
    // system prompt on the next start: asked twice, and more. Access is asked
    // for once, with a sentence of context, by primeCalendarPermission.
    const { status } = await Calendar.getCalendarPermissionsAsync();
    if (status === 'undetermined') return 'declined';
    if (status !== 'granted') return 'denied';

    // Since 9.11.2026 the cleaner reads the address only once the booking is
    // confirmed — so the copy she approved from has none. It is readable now
    // (the approve write came first); fetch it, or the event has no location.
    if (!b.address && b.id) {
      const det = await fetchDetailsWhenReadable({ id: b.id, status: (b as { status?: string }).status });
      if (det.address) b = { ...b, address: det.address };
    }

    // A phone with no account synced has no writable calendar at all. Nothing
    // the app can do about it, but the user can — so say so rather than
    // vanishing.
    const calendarId = await writableCalendarId();
    if (!calendarId) return 'no-calendar';

    const other = opts.role === 'cleaner' ? b.clientName : b.cleanerName;
    const title = opts.title
      ?? `${b.serviceType ? serviceTitle(b.serviceType) : trNow('cleaningDefault')}${other ? ` — ${other}` : ''}`;

    const eventId = await Calendar.createEventAsync(calendarId, {
      title,
      startDate: start,
      endDate: end,
      location: b.address || undefined,
      notes: opts.notes ?? 'A&M Clean',
      timeZone: 'Asia/Jerusalem',
      alarms: [{ relativeOffset: -60 }],   // remind an hour before
    });

    if (eventId) {
      await SecureStore.setItemAsync(key, String(eventId)).catch(() => {});
      await SecureStore.setItemAsync(`${key}_at`, `${start.toISOString()}|${end.toISOString()}`).catch(() => {});
      return 'added';
    }
    return 'error';
  } catch (err) {
    // Never let a calendar problem surface as a booking failure — but do not
    // lose the evidence either. A silently swallowed throw here is what made
    // this whole path undiagnosable from a user's "nothing happened".
    logError('calendarSync:add', err);
    return 'error';
  }
}

/**
 * Remove a previously synced event (booking cancelled). Silently does nothing
 * if we never created one.
 */
export async function removeBookingFromCalendar(
  bookingId: string,
  b?: CalendarBooking,
  opts: { sweep?: boolean; uid?: string } = {},
): Promise<void> {
  try {
    const key = evtKey(bookingId, opts.uid);
    const id = await SecureStore.getItemAsync(key).catch(() => null);
    // No stored event means this device never added one for the booking —
    // nothing to remove.
    if (id) {
      // The key is only dropped once the event is actually gone. It used to
      // be deleted regardless: a failed delete then left the entry sitting
      // in the calendar with nothing left pointing at it, so no later
      // cancellation could ever find it again.
      let deleted = false;
      try {
        await Calendar.deleteEventAsync(id);
        deleted = true;
      } catch (err) {
        logError('calendarSync:delete', err);
      }
      if (deleted) {
        await SecureStore.deleteItemAsync(key).catch(() => {});
        await SecureStore.deleteItemAsync(`${key}_at`).catch(() => {});
      }
    }

    // The sweep is OFF unless asked for, and that default matters.
    //
    // It exists to catch duplicates left by a race that older builds had, and
    // it identifies events by start minute alone — it cannot tell which booking
    // an event belongs to. Run it on every snapshot, as the root listener did,
    // and every past cancellation keeps re-sweeping its old slot: book the same
    // hour again later and the new event is created and then deleted moments
    // afterwards by the ghost of the cancelled one.
    //
    // So it runs only on a genuine transition to cancelled, once, and never
    // again for that booking.
    if (!opts.sweep || !b) return;
    const start = startDateOf(b);
    const end   = endDateOf(b);
    if (!start || !end) return;

    const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const ids = cals.filter(c => c.allowsModifications).map(c => c.id);
    if (ids.length === 0) return;

    const events = await Calendar.getEventsAsync(ids, start, end);
    for (const e of events) {
      if ((e as any)?.notes !== 'A&M Clean') continue;
      if (new Date(e.startDate as any).getTime() !== start.getTime()) continue;
      await Calendar.deleteEventAsync(e.id).catch(() => {});
    }
  } catch (err) {
    logError('calendarSync:remove', err);
  }
}

// ─── Calendar access, as the booking cards show it (Ofek 18.12.2026) ─────────
//
// With access, every confirmed booking goes into the phone's calendar by itself
// (the listeners in app/_layout), so a card needs no button. Without it nothing
// does — so the card offers "add to calendar", and one tap asks for access and
// puts every booking in, not only the one tapped. The cards, the profile switch
// and the listeners share this one reading of the permission.

/** null until the permission has been read once. */
export type CalendarAccess = 'granted' | 'off' | null;

let access: CalendarAccess = null;
const accessSubs = new Set<(a: CalendarAccess) => void>();
const grantedSubs = new Set<() => void>();
let watchingAppState = false;

/** Read once more on every return to the app: access is also given (or taken)
 *  in the system settings, and the cards should follow without a restart. */
function watchAppState(): void {
  if (watchingAppState) return;
  watchingAppState = true;
  AppState.addEventListener('change', st => { if (st === 'active') void refreshCalendarAccess(); });
}

export async function refreshCalendarAccess(): Promise<CalendarAccess> {
  try {
    const { status } = await Calendar.getCalendarPermissionsAsync();
    const next: CalendarAccess = status === 'granted' ? 'granted' : 'off';
    const was = access;
    access = next;
    if (was !== next) {
      accessSubs.forEach(f => f(next));
      // Turned on while the app runs — the card's button, the profile switch,
      // or the system settings and back: the bookings already there go into
      // the calendar now, not at the next launch.
      if (next === 'granted' && was === 'off') grantedSubs.forEach(f => f());
    }
  } catch (err) {
    logError('calendarSync:access', err);
  }
  return access;
}

/** Called each time access goes from off to on while the app runs. */
export function onCalendarGranted(f: () => void): () => void {
  grantedSubs.add(f);
  watchAppState();
  void refreshCalendarAccess();
  return () => { grantedSubs.delete(f); };
}

export function useCalendarAccess(): CalendarAccess {
  const [a, setA] = useState<CalendarAccess>(access);
  useEffect(() => {
    accessSubs.add(setA);
    watchAppState();
    setA(access);
    void refreshCalendarAccess();
    return () => { accessSubs.delete(setA); };
  }, []);
  return a;
}

/**
 * The card's "add to calendar" and the profile switch: asks for access, and
 * where the system will not ask again (refused for good on Android, denied on
 * iOS) offers its settings page, the only way left. On success every confirmed
 * booking is written in (onCalendarGranted, in app/_layout).
 */
let enabling: Promise<boolean> | null = null;

export function enableCalendarSync(): Promise<boolean> {
  // One request at a time: a quick double tap made a second one (rejected on
  // Android, a second "open settings" alert on iOS — review 18.12.2026).
  if (!enabling) enabling = enableCalendarSyncOnce().finally(() => { enabling = null; });
  return enabling;
}

async function enableCalendarSyncOnce(): Promise<boolean> {
  try {
    const { status, canAskAgain } = await Calendar.requestCalendarPermissionsAsync();
    const granted = status === 'granted';
    if (!granted && !canAskAgain) {
      Alert.alert(trNow('calSectionTitle'), trNow('calBlockedMsg'), [
        { text: trNow('cancel'), style: 'cancel' },
        { text: trNow('openSettingsBtn'), onPress: () => { Linking.openSettings().catch(() => {}); } },
      ]);
    }
    await refreshCalendarAccess();
    return granted;
  } catch (err) {
    logError('calendarSync:enable', err);
    return false;
  }
}
