import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from './firebase';
import { logError } from './logError';
import { within } from './within';

/**
 * The notification server — the website's worker/notify.js, on Cloudflare.
 *
 * The app used to send every push itself, straight to Expo, reading the
 * recipient's token off their public profile. Expo asks for no credentials,
 * so any account could do the same with any text. Events now go here instead:
 * the server checks the sender is a party to the event, picks the recipient
 * from the document, writes the words and rings the phone — and holds a chat
 * push back when the recipient already has that conversation open.
 */
// A build for the Firebase emulator (a store build never sets
// EXPO_PUBLIC_USE_EMULATOR) talks to a local copy of the server only. With no
// address given it used to fall back to the real one, with test accounts; now
// it finds nobody at the local copy's usual port, as with no connection.
const LOCAL_NOTIFY_URL = process.env.EXPO_PUBLIC_NOTIFY_URL;
export const NOTIFY_URL =
  process.env.EXPO_PUBLIC_USE_EMULATOR === '1'
    ? (/^http:\/\/(127\.0\.0\.1|localhost|10\.0\.2\.2)(:\d+)?$/.test(LOCAL_NOTIFY_URL ?? '') ? String(LOCAL_NOTIFY_URL) : 'http://127.0.0.1:8790')
    : 'https://am-clean-notify.amclean.workers.dev';

export type NotifyEvent =
  | {
      event:
        | 'new_booking' | 'booking_confirmed' | 'booking_claimed'
        | 'booking_cancelled' | 'booking_released'
        | 'onway' | 'started' | 'ended' | 'recurring_created'
        // More time: the provider asked (rings the client), the client answered (rings her).
        | 'extension_requested' | 'extension_answered'
        // A job for another date went up on the board: the server rings whoever it suits (30.12.2026).
        | 'open_job';
      bookingId: string;
    }
  | { event: 'urgent'; requestId: string; recipients: string[] }
  | { event: 'urgent_claimed'; requestId: string }
  | { event: 'message'; chatId: string }
  // Blocked the other side of a chat (lib/pairBlock): the server ends what still waits
  // for an answer between the two. Safe to repeat (lib/chatBlock blocksUntold).
  | { event: 'pair_blocked'; chatId: string }
  // A review was written: the server counts her 1–2 star reviews and tells the admins at 3 and 5.
  | { event: 'review_posted'; cleanerId: string; bookingId: string }
  | { event: 'admin_broadcast'; title: string; body: string; recipients: string[] }
  // An admin blocked an account (23.12.2026): the server takes her off the
  // visitors' list now, not at its next build. Admins only. With
  // `cancelBookings` it also calls off that account's coming cleanings and
  // tells each other side; the answer says how many (24.12.2026).
  | { event: 'admin_block'; uid: string; cancelBookings?: boolean }
  // An admin deletes an account, or lets one that was deleted sign up again
  // (24.12.2026): the server does all of it. `wiped`: nothing is left to do.
  | { event: 'admin_delete' | 'admin_unban'; uid: string }
  // A report was sent from the menu: the admins are told one is waiting.
  | { event: 'report_filed'; reportId: string }
  // A provider sends her personal link (lib/MyLink): a visitor sees her from now, not from
  // the list's next build. Who she is, the server takes from her sign-in (1.1.2027).
  | { event: 'my_link' }
  // A photo of an ID was sent (rings the admins), and an admin approved it or turned
  // it down (rings the provider; 24.12.2026). The server reads which from the
  // profile. `submittedAt`: the photo that was looked at, so that it rings once.
  | { event: 'id_submitted' }
  | { event: 'id_reviewed'; cleanerId: string; submittedAt: string }
  // An admin deletes a review: the server works the rating, the count and the level
  // out again, and closes the report it came from. The answer: `rating`, `count`.
  | { event: 'admin_review_delete'; cleanerId: string; bookingId: string; reportId?: string }
  // Visits of a regular cleaning called off, some or all (lib/recurringSeries):
  // the server cancels them, frees her hours unless she keeps them, and rings
  // the other side once. `key` makes a retry the same request.
  | { event: 'series_cancel'; seriesId: string; key: string; ids?: string[]; all?: boolean; keep?: boolean }
  // `counter`: the key of the other side's open request this one answers with another time.
  | { event: 'reschedule_ask'; bookingId: string; scope: 'one' | 'forward'; date: string; time: string; key: string; counter?: string }
  | { event: 'reschedule_answer'; bookingId: string; ok: boolean; key: string }
  // She sent a payment request from her Bit or PayBox, or a reminder of a transfer,
  // and told the client (24.12.2026): the server notes it on the booking
  // (lib/payWays askedNow) and rings nobody. Safe to repeat.
  // The window of these cancellations was read, in hours when no alert goes out: the one
  // that waits for the morning is not sent (lib/missedCancels cancelReadReport, 2.1.2027).
  | { event: 'cancel_seen'; bookingId: string; ids: string[] }
  | { event: 'pay_asked'; bookingId: string; way: 'bit' | 'paybox' | 'bank' }
  // This phone rings for whoever is signed in, no longer for these, who signed out
  // of it with no connection (lib/phoneUnlink). Rings nobody.
  | { event: 'phone_moved'; from: string[] };

/**
 * Report an event. Resolves to how many phones rang and how many recipients
 * were skipped. Never throws: whatever happened already happened, whether or
 * not a phone buzzes about it.
 */
export async function notify(e: NotifyEvent): Promise<{ sent: number; skipped: number; ok?: boolean; status?: number; why?: string; note?: string; quiet?: boolean; offHours?: boolean; asked?: number; reached?: string[]; cancelled?: number; wiped?: boolean; rating?: number; count?: number; left?: string[]; duplicate?: boolean }> {
  // `ok`: the server took the request — for an event that does something
  // (series_cancel), whether it was done.
  const none = { sent: 0, skipped: 0, ok: false };
  try {
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return none;
    // Kept before it is sent, not when it failed: the app is often closed the
    // moment the approval is seen.
    untoldIs(e, true);
    // Once more on a server error or a dropped connection: the server gives
    // its once-only marker back when nothing went out (worker/notify.js), and
    // a confirmation or cancellation push was otherwise lost for good (audit
    // 22.11.2026). A 4xx is an answer, not a failure, and is not repeated.
    // At most 25 seconds a try, as on the website: with no limit, a connection
    // that hung kept whoever waits for the answer waiting for minutes. The words of
    // an answer have a limit of their own: they can stop coming half way, and by
    // then its number has said already whether it was done.
    const send = () => within(25_000, fetch(`${NOTIFY_URL}/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(e),
    }));
    const read = (r: Response) => within(10_000, r.json()).catch(() => null);
    let res: Response;
    try {
      res = await send();
      if (res.status >= 500) throw new Error(`notify ${res.status}`);
    } catch (err) {
      // A broadcast has no once-only key: sent again, it rings everyone twice.
      if (e.event === 'admin_broadcast') throw err;
      // Timed out: the server may still be at it, and a second try is only refused
      // as a duplicate, losing who the first one rang (`reached`).
      if ((err as Error | null)?.message === 'no answer') throw err;
      await new Promise((r) => setTimeout(r, 2500));
      res = await send();
    }
    if (res.status < 500) untoldIs(e, false); else if (keeps(e)) againLater();
    if (!res.ok) {
      logError('notify', new Error(`${e.event}: ${res.status}`));
      // `why`: the server's own word for a refusal — "busy" or something changed.
      const why = (await read(res))?.error;
      return { ...none, status: res.status, ...(typeof why === 'string' ? { why } : {}) };
    }
    const body = await read(res);
    // `quiet`: nobody was rung for an urgent request because of the hour, by the server's
    // own clock (lib/urgentNight).
    // `offHours`: everyone asked for is off duty right now, so nobody was rung.
    // `reached`: for an urgent request, who the server actually rang; `asked`:
    // how many it meant to — those asked for, less the busy, far or off duty.
    // `left`: of a broadcast, who was not rung for want of room in one call.
    // `duplicate`: it was told of this before, and rang then.
    return {
      ok: true,
      sent: Number(body?.sent) || 0,
      skipped: Number(body?.skipped) || 0,
      quiet: body?.note === 'quiet-hours',
      offHours: body?.note === 'off_hours',
      ...(typeof body?.note === 'string' ? { note: body.note } : {}),
      ...(typeof body?.asked === 'number' ? { asked: body.asked } : {}),
      ...(typeof body?.cancelled === 'number' ? { cancelled: body.cancelled } : {}),
      ...(body?.wiped === true ? { wiped: true } : {}),
      ...(typeof body?.count === 'number' ? { count: body.count, rating: Number(body.rating) || 0 } : {}),
      ...(Array.isArray(body?.reached) ? { reached: body.reached.filter((u: unknown): u is string => typeof u === 'string') } : {}),
      ...(Array.isArray(body?.left) ? { left: body.left.filter((u: unknown): u is string => typeof u === 'string') } : {}),
      ...(body?.duplicate === true ? { duplicate: true } : {}),
    };
  } catch (err) {
    logError('notify', err);
    if (keeps(e)) { untoldIs(e, true); againLater(); }
    return none;
  }
}

// ── What the server did not hear of (24.12.2026) ────────────────────────────
// As on the website (src/lib/notify.ts). The approval itself is in the database.
// The rest of a regular cleaning, and the client's message, are made by the server
// on this report: a connection that fell at that second left the first visit
// alone, and the client told nothing. The same with a cleaning called off, an
// urgent request taken and a new booking: the other side's phone never rang. So
// these are kept on the phone and sent again — after a while, when the app is back
// in front, and at the next start (app/_layout). Safe to repeat: the server rings
// nobody twice, nor about a job whose hour is long gone (worker/notify.js lateNews).
const KEEP = ['booking_confirmed', 'booking_cancelled', 'urgent_claimed', 'new_booking'] as const;
type Kept = (typeof KEEP)[number];
const keeps = (e: NotifyEvent): boolean => (KEEP as readonly string[]).includes(e.event);
const UNTOLD_KEY = 'untold_approvals';
const UNTOLD_KEEP_MS = 3 * 86_400_000;
const AGAIN_MS = [15_000, 60_000, 5 * 60_000];
/** `event`: none on one kept by an older version, when only approvals were. */
interface Untold { uid: string; id: string; at: number; event?: Kept }
const keptAs = (x: { event?: string; id: string }) => `${x.event ?? 'booking_confirmed'}:${x.id}`;
let turn = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let telling = false;
// One read and write of the list after another, or two of them lose one.
let listWork: Promise<void> = Promise.resolve();

async function untold(): Promise<Untold[]> {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(UNTOLD_KEY)) || '[]') as Untold[];
    return Array.isArray(list) ? list.filter((x) => !!x && typeof x.id === 'string' && Date.now() - Number(x.at) < UNTOLD_KEEP_MS) : [];
  } catch { return []; }
}

/** It got there (or was answered), or not yet. */
function untoldIs(e: NotifyEvent, missed: boolean): void {
  const uid = auth.currentUser?.uid;
  if (!uid || !keeps(e)) return;
  const it = { event: e.event as Kept, id: 'requestId' in e ? e.requestId : 'bookingId' in e ? e.bookingId : '' };
  listWork = listWork.then(async () => {
    const all = await untold();
    const before = all.find((x) => keptAs(x) === keptAs(it));
    if (missed ? before : !before) return;
    const list = missed ? [...all, { ...it, uid, at: Date.now() }] : all.filter((x) => x !== before);
    if (list.length) await AsyncStorage.setItem(UNTOLD_KEY, JSON.stringify(list));
    else await AsyncStorage.removeItem(UNTOLD_KEY);
  }).catch((err) => logError('notify:untold', err));
}

function againLater(): void {
  // Every five minutes from then on: nothing tells the app that the connection is back.
  if (!timer) timer = setTimeout(() => { timer = undefined; void tellUntold(); }, AGAIN_MS[Math.min(turn++, AGAIN_MS.length - 1)]);
}

/**
 * Send again what is waiting for whoever is signed in; nothing waiting, nothing is
 * done. `fresh`: the app came to the front, or somebody signed in — the tries
 * start over.
 */
export async function tellUntold(fresh: boolean = false): Promise<void> {
  if (fresh) turn = 0;
  const uid = auth.currentUser?.uid;
  if (!uid || telling) return;
  telling = true;
  try {
    await listWork;
    for (const { event = 'booking_confirmed', ...x } of await untold()) {
      if (x.uid === uid) await notify(event === 'urgent_claimed' ? { event, requestId: x.id } : { event, bookingId: x.id });
    }
  } finally {
    telling = false;
  }
}

// The server takes at most this many recipients per broadcast request.
const BROADCAST_CHUNK = 400;

/**
 * An admin broadcast to `uids`, in as many requests as it takes. The server
 * looks up who has a phone registered; those who do not come back as skipped.
 *
 * One request rings only so many browsers (worker/notify.js MAX_WEB_PUSH), and
 * names those it had no room for (`left`): the same words go again to them alone,
 * for as long as there are fewer of them each time (24.12.2026). They were told
 * nothing, and the admin that they were "skipped".
 */
export async function broadcast(title: string, body: string, uids: string[]): Promise<{ sent: number; skipped: number }> {
  // The lengths the server keeps. Cut here too: the server checks the request's
  // size before it trims, and a long text on top of 400 ids is refused.
  const t = title.trim().slice(0, 80);
  const b = body.trim().slice(0, 300);
  const all = Array.from(new Set(uids.filter(Boolean)));
  const total = { sent: 0, skipped: 0 };
  for (let i = 0; i < all.length; i += BROADCAST_CHUNK) {
    let to = all.slice(i, i + BROADCAST_CHUNK);
    let again = 0;   // how many of `skipped` this request is for: with no answer they stay there
    while (to.length) {
      const r = await notify({ event: 'admin_broadcast', title: t, body: b, recipients: to });
      total.sent += r.sent;
      if (r.ok) total.skipped += r.skipped - again;
      const left = r.left ?? [];
      again = left.length;
      to = left.length < to.length ? left : [];
    }
  }
  return total;
}
