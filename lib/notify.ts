import { auth } from './firebase';
import { logError } from './logError';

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
        | 'extension_requested' | 'extension_answered';
      bookingId: string;
    }
  | { event: 'urgent'; requestId: string; recipients: string[] }
  | { event: 'urgent_claimed'; requestId: string }
  | { event: 'message'; chatId: string }
  // A review was written: the server counts her 1–2 star reviews and tells the admins at 3 and 5.
  | { event: 'review_posted'; cleanerId: string; bookingId: string }
  | { event: 'admin_broadcast'; title: string; body: string; recipients: string[] }
  // An admin blocked a provider (23.12.2026): the server takes her off the
  // visitors' list now, not at its next build. Admins only; rings nobody.
  | { event: 'admin_block'; uid: string }
  // Visits of a regular cleaning called off, some or all (lib/recurringSeries):
  // the server cancels them, frees her hours unless she keeps them, and rings
  // the other side once. `key` makes a retry the same request.
  | { event: 'series_cancel'; seriesId: string; key: string; ids?: string[]; all?: boolean; keep?: boolean }
  // `counter`: the key of the other side's open request this one answers with another time.
  | { event: 'reschedule_ask'; bookingId: string; scope: 'one' | 'forward'; date: string; time: string; key: string; counter?: string }
  | { event: 'reschedule_answer'; bookingId: string; ok: boolean; key: string };

/**
 * Report an event. Resolves to how many phones rang and how many recipients
 * were skipped. Never throws: whatever happened already happened, whether or
 * not a phone buzzes about it.
 */
export async function notify(e: NotifyEvent): Promise<{ sent: number; skipped: number; ok?: boolean; status?: number; why?: string; note?: string; quiet?: boolean; offHours?: boolean; asked?: number; reached?: string[] }> {
  // `ok`: the server took the request — for an event that does something
  // (series_cancel), whether it was done.
  const none = { sent: 0, skipped: 0, ok: false };
  try {
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return none;
    // Once more on a server error or a dropped connection: the server gives
    // its once-only marker back when nothing went out (worker/notify.js), and
    // a confirmation or cancellation push was otherwise lost for good (audit
    // 22.11.2026). A 4xx is an answer, not a failure, and is not repeated.
    const send = () => fetch(`${NOTIFY_URL}/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(e),
    });
    let res: Response;
    try {
      res = await send();
      if (res.status >= 500) throw new Error(`notify ${res.status}`);
    } catch (err) {
      // A broadcast has no once-only key: sent again, it rings everyone twice.
      if (e.event === 'admin_broadcast') throw err;
      await new Promise((r) => setTimeout(r, 2500));
      res = await send();
    }
    if (!res.ok) {
      logError('notify', new Error(`${e.event}: ${res.status}`));
      // `why`: the server's own word for a refusal — "busy" or something changed.
      const why = (await res.json().catch(() => null))?.error;
      return { ...none, status: res.status, ...(typeof why === 'string' ? { why } : {}) };
    }
    const body = await res.json().catch(() => null);
    // `quiet`: an urgent request sent between 20:00 and 08:00 Israel time —
    // the server rang nobody on purpose (lib/urgentRequest urgentPushQuiet).
    // `offHours`: everyone asked for is off duty right now, so nobody was rung.
    // `reached`: for an urgent request, who the server actually rang; `asked`:
    // how many it meant to — those asked for, less the busy, far or off duty.
    return {
      ok: true,
      sent: Number(body?.sent) || 0,
      skipped: Number(body?.skipped) || 0,
      quiet: body?.note === 'quiet-hours',
      offHours: body?.note === 'off_hours',
      ...(typeof body?.note === 'string' ? { note: body.note } : {}),
      ...(typeof body?.asked === 'number' ? { asked: body.asked } : {}),
      ...(Array.isArray(body?.reached) ? { reached: body.reached.filter((u: unknown): u is string => typeof u === 'string') } : {}),
    };
  } catch (err) {
    logError('notify', err);
    return none;
  }
}

// The server takes at most this many recipients per broadcast request.
const BROADCAST_CHUNK = 400;

/**
 * An admin broadcast to `uids`, in as many requests as it takes. The server
 * looks up who has a phone registered; those who do not come back as skipped.
 */
export async function broadcast(title: string, body: string, uids: string[]): Promise<{ sent: number; skipped: number }> {
  // The lengths the server keeps. Cut here too: the server checks the request's
  // size before it trims, and a long text on top of 400 ids is refused.
  const t = title.trim().slice(0, 80);
  const b = body.trim().slice(0, 300);
  const all = Array.from(new Set(uids.filter(Boolean)));
  const total = { sent: 0, skipped: 0 };
  for (let i = 0; i < all.length; i += BROADCAST_CHUNK) {
    const r = await notify({ event: 'admin_broadcast', title: t, body: b, recipients: all.slice(i, i + BROADCAST_CHUNK) });
    total.sent += r.sent;
    total.skipped += r.skipped;
  }
  return total;
}
