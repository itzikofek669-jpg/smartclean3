import * as Notifications from 'expo-notifications';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { addressText } from './addressText';
import { trLang, trNow } from './trNow';
import { logError } from './logError';

/**
 * "Cleaning tomorrow — <name>": the reminder a client's own phone rings at
 * 10:00 on the day before a cleaning both sides have agreed to. Of a Sunday's that
 * is Shabbat: at nine in the evening, as it is out (Ofek, 2.1.2027: "why are there
 * pushes on Shabbat"). The server does the same for the website (worker/notify.js tellDayBefore).
 *
 * It was set the moment the client ordered, and never touched again: "cleaning
 * tomorrow" rang for a request nobody had answered, and a cleaning given
 * another day (lib/rescheduleOneOff) kept the old day and hour. Since 23.12.2026
 * it follows the booking itself, as the bookings' listener tells it
 * (app/_layout.tsx sync): set once the booking is confirmed, moved when it is
 * given another time — also when there was no reminder to move, because the old
 * day was too near or had already rung — and off once it is cancelled. All of
 * it happens when the app hears of it, the next time it is open, as with the
 * booking's event in the phone's calendar. While it is closed, the push of a
 * cancellation or of an approved move takes the wrong day off
 * (lib/calendarTask).
 *
 * Under the booking's own identifier, so that it can be found.
 */

interface DayBefore { id: string; bookingDate: string; startTime: string; name: string; address: string; rings?: number }
/** What the listener hands over: a booking as it is stored. */
interface Agreed { id?: unknown; bookingDate?: unknown; startTime?: unknown; cleanerName?: unknown }

export const dayBeforeId = (bookingId: string) => `daybefore-${bookingId}`;

/** `hour` o'clock on the day before; null when the date cannot be read. */
function eveAt(bookingDate: string, hour: number): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bookingDate);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1, hour, 0, 0, 0) : null;
}
/** 10:00 on the day before, and 21:00 when that is a Saturday. */
function ringsAt(bookingDate: string): Date | null {
  const ten = eveAt(bookingDate, 10);
  return ten?.getDay() === 6 ? eveAt(bookingDate, 21) : ten;
}
const stillToRing = (bookingDate: string) => (ringsAt(bookingDate)?.getTime() ?? 0) > Date.now();

// One at a time, in the order asked for: a booking moved twice in a row must
// end on the last of the two, whichever answer comes back first.
let line: Promise<void> = Promise.resolve();
function inTurn(job: () => Promise<void>): Promise<void> {
  line = line.then(job).catch(err => logError('dayBeforeReminder', err));
  return line;
}

/**
 * Are alerts on for this account? Switched off: no reminder either — the only
 * push that still comes is a cancelled booking (Ofek, 30.11.2026). A profile
 * that could not be read is not a yes: the next look asks again.
 */
async function alertsOn(): Promise<boolean> {
  const me = await getDoc(doc(db, 'users', auth.currentUser?.uid || '_')).catch(() => null);
  return !!me && me.data()?.pushOptOut !== true;
}

/** This booking's reminder with these words, in place of any it has. */
async function put(r: DayBefore, title: string, body: string): Promise<void> {
  const identifier = dayBeforeId(r.id);
  await Notifications.cancelScheduledNotificationAsync(identifier);
  const at = ringsAt(r.bookingDate);
  if (!at || !stillToRing(r.bookingDate)) return;
  // Never the system's question from here: nobody pressed anything.
  if ((await Notifications.getPermissionsAsync()).status !== 'granted') return;
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title,
      body,
      sound: true,
      data: { type: 'day_before', bookingId: r.id, bookingDate: r.bookingDate, startTime: r.startTime, name: r.name, address: r.address, rings: at.getTime() },
    },
    // With its type: a trigger that says only `date` is refused by
    // expo-notifications (scheduleNotificationAsync parseTrigger), and the
    // empty catch around the old call hid that no reminder was ever set.
    // The channel is the app's own on Android (lib/notifChannels).
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: 'default' },
  });
}

/** Ordering asks for permission, as it always did. The reminder waits for the provider's yes. */
export async function askToRemind(): Promise<void> {
  try {
    if (await alertsOn()) await Notifications.requestPermissionsAsync();
  } catch (err) { logError('dayBeforeReminder:ask', err); }
}

// Where each booking stands, as the listener last said it: null once it is
// cancelled. Every booking is told on every change to any of them, so one look
// at the phone's list answers for all (`news`). Kept, for alerts that are
// switched back on.
interface Stand { bookingDate: string; startTime: string; name: string; address: Promise<string> }
const told = new Map<string, Stand | null>();
let news = false;

function settle(): Promise<void> {
  return inTurn(async () => {
    if (!news) return;
    news = false;
    const set = new Map((await Notifications.getAllScheduledNotificationsAsync()).map(n => [n.identifier, n]));
    const due: { id: string; now: Stand; was: Partial<DayBefore> }[] = [];
    // First whatever must not ring, before anything is read: a cancelled
    // booking's, and one for a day or an hour the booking has left.
    for (const [id, now] of Array.from(told)) {
      const has = set.get(dayBeforeId(id));
      const was = (has?.content?.data ?? {}) as Partial<DayBefore>;
      // One set before 2.1.2027 does not say when it rings: at ten, on a Saturday too.
      const stands = !!has && !!now && was.bookingDate === now.bookingDate && was.startTime === now.startTime
        && (was.rings ?? eveAt(now.bookingDate, 10)?.getTime()) === ringsAt(now.bookingDate)?.getTime();
      if (has && !stands) await Notifications.cancelScheduledNotificationAsync(dayBeforeId(id));
      if (!now) told.delete(id);
      // Set already, or its hour has gone. One set without its address (it
      // could not be read then) is looked at again.
      else if (!(stands && was.address) && stillToRing(now.bookingDate)) due.push({ id, now, was });
    }
    if (!due.length || !(await alertsOn())) return;
    for (const { id, now, was } of due) {
      const address = was.address || await now.address;
      const name = now.name || trNow('providerWord');
      await put({ id, bookingDate: now.bookingDate, startTime: now.startTime, name, address },
        trNow('reminderTomorrowTitle', { name }),
        // No address to say: the hour alone.
        trNow('reminderTomorrowBody', { time: now.startTime, address: addressText(address, trLang()) }).replace(/\s*·\s*$/, ''));
    }
  });
}

/**
 * A confirmed booking of this client's as it stands now: one reminder, on the
 * day before it. `full`: the booking with its private half, where the address is.
 */
export function followDayBefore(b: Agreed, full: Promise<{ address?: unknown }>): Promise<void> {
  const address = full.then(f => String(f?.address ?? ''), () => '');
  const bookingDate = String(b.bookingDate ?? '');
  const startTime = String(b.startTime ?? '').trim();
  if (!b.id || !startTime || !ringsAt(bookingDate)) return Promise.resolve();
  told.set(String(b.id), { bookingDate, startTime, name: String(b.cleanerName ?? ''), address });
  news = true;
  return settle();
}

/** A cancelled booking: its reminder does not ring. */
export function dropDayBefore(bookingId: string): Promise<void> {
  told.set(bookingId, null);
  news = true;
  return settle();
}

/** Alerts switched back on (lib/pushSwitch): the reminders that went off with them come back. */
export function restoreDayBefore(): Promise<void> {
  news = true;
  return settle();
}

/**
 * An approved move, told by its push while the app is closed (lib/calendarTask):
 * the reminder this phone has rings for the new day, in the words it was set
 * with — the language and the account are not known in that moment. A phone with
 * none gets none here; the app sets it when it is next open.
 */
export function moveDayBefore(m: { bookingId: string; bookingDate: string; startTime: string }): Promise<void> {
  // The app may be alive behind another one, its listener asleep: what it last
  // heard is older than this, and must not put the old day back.
  const stood = told.get(m.bookingId);
  if (stood) told.set(m.bookingId, { ...stood, bookingDate: m.bookingDate, startTime: m.startTime });
  return inTurn(async () => {
    const has = (await Notifications.getAllScheduledNotificationsAsync()).find(n => n.identifier === dayBeforeId(m.bookingId));
    const was = (has?.content?.data ?? {}) as Partial<DayBefore>;
    if (!has || !was.startTime || (was.bookingDate === m.bookingDate && was.startTime === m.startTime)) return;
    await put({ id: m.bookingId, bookingDate: m.bookingDate, startTime: m.startTime, name: String(was.name || ''), address: String(was.address || '') },
      String(has.content.title ?? ''),
      // The hour comes before the address in every language.
      String(has.content.body ?? '').replace(was.startTime, m.startTime));
  });
}

/** Signing out: this account's reminders do not ring for whoever uses the phone next. */
export function forgetDayBefore(): Promise<void> {
  told.clear();
  return inTurn(() => Notifications.cancelAllScheduledNotificationsAsync());
}
