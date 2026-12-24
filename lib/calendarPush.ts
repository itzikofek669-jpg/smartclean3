/**
 * What a silent push is asking the device to do about its calendar.
 *
 * A cancelled booking has to come out of BOTH parties' calendars, but only the
 * person who pressed cancel is in the app at that moment — the other side used
 * to keep a confirmed cleaning in their calendar, alarm and all, until they
 * next opened the app. A cancellation made on the website cleared nobody's,
 * because a browser cannot touch a device calendar at all.
 *
 * So the server sends a data-only push and the device does the removal. This
 * module is the part of that with no I/O in it: read an untrusted payload,
 * decide what it authorises, and say no to everything else. Kept separate so it
 * can be tested — the task around it needs a real device and cannot be.
 *
 * The payload is not trusted. It arrives from the network, and the only thing
 * it is allowed to cause is the removal of an event this device created for a
 * booking, for the user it names. A push that names a different user removes
 * nothing: the stored event ids are keyed per uid, and the mismatch means the
 * push was meant for a different account on a shared device.
 */

/** A booking whose calendar entry should be removed, for a specific user. */
export interface CalendarRemoval {
  bookingId: string;
  /** Whose calendar entry — the stored event ids are keyed per user. */
  uid: string;
}

/** The `data` block of an incoming push, as it arrives: anything at all. */
export type PushPayload = Record<string, unknown> | null | undefined;

/**
 * Read a removal instruction out of a push payload, or null if there is none.
 *
 * Null is the answer for anything unexpected — a different notification type, a
 * missing id, a payload that is not an object. Acting on a malformed push is
 * strictly worse than ignoring it: nothing here is urgent enough to guess.
 */
export function readCalendarRemoval(data: PushPayload): CalendarRemoval | null {
  if (!data || typeof data !== 'object') return null;
  // Both spellings. `booking_cancelled` is what the apps have sent on the
  // visible cancellation notification since long before this existed, and
  // reusing that push is what makes this work without a Cloud Function — the
  // project is on the Spark plan and cannot deploy one (see the website's
  // src/lib/features.ts). `booking-cancelled` was the spelling of a Cloud
  // Function that never went live and was removed; still accepted, harmlessly.
  if (data.type !== 'booking_cancelled' && data.type !== 'booking-cancelled') return null;

  const bookingId = typeof data.bookingId === 'string' ? data.bookingId.trim() : '';
  const uid = typeof data.uid === 'string' ? data.uid.trim() : '';
  if (!bookingId || !uid) return null;

  return { bookingId, uid };
}

/**
 * Every booking a push takes out of the calendar: the one it names, and for
 * visits of a regular cleaning called off together (series_cancel, 17.12.2026)
 * the rest of them, in `bookingIds` — comma-separated, at most 30. Each id is
 * checked as one; anything else in the list is dropped, never guessed at.
 */
export function readCalendarRemovals(data: PushPayload): CalendarRemoval[] {
  const first = readCalendarRemoval(data);
  if (!first) return [];
  const out: CalendarRemoval[] = [first];
  const more = (data as Record<string, unknown>).bookingIds;
  if (typeof more === 'string') {
    for (const raw of more.split(',').slice(0, 30)) {
      const id = raw.trim();
      if (/^[A-Za-z0-9_-]{1,120}$/.test(id) && !out.some(r => r.bookingId === id)) out.push({ bookingId: id, uid: first.uid });
    }
  }
  return out;
}

/**
 * A booking given another time, both sides agreed: `bookingDate` and `startTime`
 * are the new ones. `uid`: whose phone it is for — the stored event ids are
 * keyed per user; a push of a server before 24.12.2026 names nobody.
 */
export interface BookingMove { bookingId: string; bookingDate: string; startTime: string; uid?: string }

/**
 * The bookings an approved move's push says were moved (reschedule_answer,
 * 23.12.2026): `moved` is "<id> <YYYY-MM-DD>", comma-separated, at most 30 — a
 * regular cleaning moved "from now on" moves several — and `startTime` the hour
 * of all of them. Each is checked by itself, and anything else is dropped. It
 * can only move what this phone already has: a reminder (lib/dayBeforeReminder)
 * and, for the user it names, an event (lib/calendarSync moveInCalendar).
 */
export function readBookingMoves(data: PushPayload): BookingMove[] {
  if (!data || typeof data !== 'object' || data.type !== 'booking_confirmed' || typeof data.moved !== 'string') return [];
  const startTime = typeof data.startTime === 'string' ? data.startTime.trim() : '';
  if (!/^\d{1,2}:\d{2}$/.test(startTime)) return [];
  const uid = typeof data.uid === 'string' ? data.uid.trim() : '';
  return data.moved.split(',').slice(0, 30)
    .map(raw => /^([A-Za-z0-9_-]{1,120}) (\d{4}-\d{2}-\d{2})$/.exec(raw.trim()))
    .flatMap(m => (m ? [{ bookingId: m[1], bookingDate: m[2], startTime, ...(uid ? { uid } : {}) }] : []));
}

/** What was sent as JSON text, read; anything else as it is. */
function opened(x: unknown): any {
  if (typeof x !== 'string') return x;
  try { return JSON.parse(x); } catch { return undefined; }
}

/**
 * Dig the notification's own `data` block out of what a background task is
 * handed.
 *
 * The installed library (expo-notifications 57: RemoteMessageSerializer.java,
 * BackgroundEventTransformer.swift) hands over the message as it came, and what
 * our server sent is packed inside its `data`: as JSON text in `dataString`, on
 * both systems, and in `body`, as text on Android and as an object on an iPhone.
 * Neither was looked into, so no push ever took an event out or moved one while
 * the app was closed (24.12.2026). It differs by platform and has moved around
 * between versions, so the shapes of before are accepted too, and the choice is
 * made here, where it can be tested, instead of inside the task where it cannot.
 *
 * Only what the server packed is opened. The `body` of a notification is the
 * words on the screen, and a chat message may be written to read like a
 * cancellation; a block with a type of its own is the whole message, whatever
 * is in it.
 *
 * On Android a tap on a notification comes here as well (`actionIdentifier`), a
 * day late perhaps, and would put the event back on the hour of then. The app is
 * opening, and reads the booking itself.
 *
 * Unknown shape means null, and null means do nothing.
 */
export function extractPushData(taskData: unknown): PushPayload {
  const seen = new Set<unknown>();
  let node: any = taskData;
  const ours = (x: any) => typeof x?.type === 'string' && typeof x.bookingId === 'string';

  // Walk the known nestings, deepest-first, without looping forever on a
  // self-referential object.
  for (let i = 0; i < 6; i += 1) {
    if (!node || typeof node !== 'object' || seen.has(node)) return null;
    seen.add(node);

    // A payload that already carries our marker is the answer.
    if (ours(node)) return node as Record<string, unknown>;
    if (typeof node.type === 'string' || 'actionIdentifier' in node) return null;

    const content = node.request?.content ?? node.notification?.request?.content ?? node.content;
    const packed = opened(content ? content.dataString
      : typeof node.data?.type === 'string' ? undefined
        : node.data?.dataString ?? node.data?.body);
    if (packed && typeof packed === 'object') return ours(packed) ? packed as Record<string, unknown> : null;

    const next = content?.data ?? node.notification?.data ?? node.data;

    if (next === undefined || next === node) return null;
    node = next;
  }
  return null;
}
