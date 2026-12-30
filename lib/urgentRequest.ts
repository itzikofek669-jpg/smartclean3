/**
 * When an urgent request is still live, and when it may be deleted.
 *
 * These were two questions being answered by one expression, differently, in
 * five places. `!r.expiresAt || parse(r.expiresAt) > now` in two of them treated
 * a request with no expiry as live; `!r.expiresAt || parse(r.expiresAt) <= now`
 * in two others treated it as expired AND deleted it; a fifth required the field
 * and hid the request without it. An unparseable timestamp inverted all of them
 * at once, because both `NaN > now` and `NaN <= now` are false.
 *
 * So one legacy document without the field showed on both job boards, was
 * invisible in the app's urgent popup, and was deleted out from under all of
 * them the moment its owner opened their dashboard.
 *
 * Splitting the two questions is what makes them answerable:
 *
 *   • Showing a request we cannot bound is wrong — it might have lapsed weeks
 *     ago and a cleaner would be told to hurry.
 *   • Deleting a request we cannot bound is worse, and irreversible. The
 *     timestamp is our own bug; the client's request is real. Deletion requires
 *     a timestamp that actually parses and has actually passed.
 *
 * Kept identical between the two products — shared-files.sha256 covers it.
 */

export interface ExpirableRequest {
  /** ISO 8601. Written by both products since urgent requests existed. */
  expiresAt?: string | null;
  /** The slot the client asked for, Israel's time: YYYY-MM-DD and HH:MM. */
  dateStr?: string | null;
  startTime?: string | null;
}

let ilClock: Intl.DateTimeFormat | undefined;

/** What Israel's clocks show at an instant, second included, as Date.UTC reads it; the device's own where Intl cannot say. */
function israelShows(d: Date): number {
  try {
    ilClock ??= new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jerusalem', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const parts = ilClock.formatToParts(d);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const at = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
    if (!Number.isNaN(at)) return at;
  } catch {
    // The device's clock, as before.
  }
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
}

/**
 * When Israel's clocks show a day and an hour (`wall`: the two as Date.UTC reads
 * them), in ms. The same as lib/bookingSlot israelInstant, which says why it is
 * here twice; a test holds the two alike (25.12.2026).
 */
export function israelInstant(wall: number): number {
  const summer = wall - 3 * 3600000;
  return israelShows(new Date(summer)) === wall ? summer : wall - 2 * 3600000;
}

/**
 * When the requested slot starts, or null when it cannot be read. On Israel's
 * clock whatever the device's is: `expiresAt` is written by it, and a request
 * sent from a phone on India's time left the boards three and a half hours
 * before its hour (25.12.2026).
 */
export function slotOf(r: ExpirableRequest | null | undefined): number | null {
  const d = typeof r?.dateStr === 'string' ? r.dateStr : '';
  const s = typeof r?.startTime === 'string' ? r.startTime : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{2}:\d{2}$/.test(s)) return null;
  const wall = Date.parse(`${d}T${s}:00Z`);
  // 30 February rolls over to a real day of March in some engines.
  return Number.isNaN(wall) || new Date(wall).toISOString().slice(0, 16) !== `${d}T${s}` ? null : israelInstant(wall);
}

/** Milliseconds since the epoch, or null when the value is not a real instant. */
export function expiryOf(r: ExpirableRequest | null | undefined): number | null {
  const raw = r?.expiresAt;
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const t = Date.parse(raw);
  return Number.isNaN(t) ? null : t;
}

/**
 * Should this request be shown to anyone?
 *
 * No usable expiry means no: an unbounded request is one nobody can say is
 * still wanted.
 */
export function isUrgentRequestLive(
  r: ExpirableRequest | null | undefined,
  now: Date = new Date(),
): boolean {
  const t = expiryOf(r);
  if (t === null || t <= now.getTime()) return false;
  // Nor once the hour it asks for has gone. A request a cleaner hands back gets a
  // fresh window of at least an hour, so one released after its slot read as
  // live for that hour — on both boards and claimable — and the pending booking
  // the claim made was swept straight back as "your cleaner cancelled".
  const start = slotOf(r);
  return start === null || start > now.getTime();
}

/**
 * Did this cleaner hand the request back? Decision 9.11.2026: a cleaner who
 * released a request can't take it again, so the board hides it from her (the
 * rules refuse the claim as well). Absent on older documents = nobody.
 */
export function releasedByMe(
  r: { releasedBy?: unknown } | null | undefined,
  uid: string | null | undefined,
): boolean {
  return !!uid && Array.isArray(r?.releasedBy) && (r!.releasedBy as unknown[]).includes(uid);
}

/**
 * May this request be swept away?
 *
 * True for a request that has genuinely lapsed, AND for one whose expiry
 * cannot be read at all.
 *
 * The undateable case was excluded at first, on the reasoning that the missing
 * timestamp is our defect and the client's request is real. A review showed
 * that made things worse, not safer. Nothing displays such a request — every
 * list filters on isUrgentRequestLive, including its owner's own dashboard —
 * so the "it stays hidden until a person looks at it" escape hatch did not
 * exist. Meanwhile clientClash treats anything not cancelled, expired or
 * done as a clash — and a legacy document sits at `status: 'open'` — so an
 * invisible, undeletable request permanently blocked its own owner from posting
 * anything at that date and time, with nothing on screen to explain why and no
 * control that could clear it.
 *
 * Sweeping it is safe because only the owner ever does: both products filter
 * their sweep to `clientUid == me`, which is also the only case the Firestore
 * rules permit. So this deletes a person's own unreadable request, which is
 * exactly what used to happen before the unification and what unblocks them.
 */
export function isUrgentRequestExpired(
  r: ExpirableRequest | null | undefined,
  now: Date = new Date(),
): boolean {
  const t = expiryOf(r);
  return t === null || t <= now.getTime();
}

// ── When an urgent cleaning may start ─────────────────────────────────────────
//
// The app's picker ran to 23:30 and the website's to 23:30 as well, so a client
// could broadcast a 🚨 request for a cleaning starting at half past eleven at
// night — and every cleaner in range was woken by a high-priority push for it.
// Urgent is the one notification channel allowed to interrupt a cleaner, so the
// window it can fire for is a business rule, not a UI preference: nothing
// starts after 22:00.
//
// Lives here, in the shared file, so the two products cannot drift: the app's
// wheel, the website's stepper and both send paths read the same number.

/** Latest hour an urgent cleaning may start, local time. 22 = 22:00. */
export const URGENT_LAST_START_HOUR = 22;

/**
 * Earliest hour an urgent cleaning may start, local time. 7 = 07:00.
 *
 * Capping the evening left the night wide open: a request made at 00:10 was
 * pre-filled for 01:00 and sent, and every cleaner who never set her hours —
 * the ones worksAt deliberately keeps alertable — was woken by it. The website
 * already started its stepper at 07:00; now both products refuse earlier.
 */
export const URGENT_FIRST_START_HOUR = 7;

/** "HH:MM" → hours as a number: "21:30" → 21.5. NaN when unparseable. */
export function hourOfTime(hhmm: string | null | undefined): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? '').trim());
  if (!m) return NaN;
  return Number(m[1]) + Number(m[2]) / 60;
}

/** May an urgent cleaning start at this hour? 07:00 to 22:00, both included. */
export function urgentStartAllowed(hour: number): boolean {
  return Number.isFinite(hour) && hour >= URGENT_FIRST_START_HOUR && hour <= URGENT_LAST_START_HOUR;
}

/**
 * The first hour a form may offer for an urgent cleaning today: now plus the
 * form's lead time, rounded up to the half hour, and never before 07:00.
 */
export function urgentFirstSlot(now: Date = israelNow(), leadMinutes = 0): number {
  const mins = now.getHours() * 60 + now.getMinutes() + leadMinutes;
  return Math.max(URGENT_FIRST_START_HOUR, Math.ceil(mins / 30) * 30 / 60);
}

/**
 * Is today already past the last urgent start?
 *
 * The first slot a form can offer is "now", rounded up to the next half hour,
 * plus the lead time of a form (`leadMinutes`: 30 in both products). When that first slot is later than 22:00
 * there is nothing left to pick today, and the form must move to tomorrow
 * rather than offer an empty wheel or a time that will be refused.
 */
export function urgentTodayClosed(now: Date = israelNow(), leadMinutes = 0): boolean {
  return urgentFirstSlot(now, leadMinutes) > URGENT_LAST_START_HOUR;
}

// ── When an urgent request may ring a phone ───────────────────────────────────
//
// Ofek, 5.11.2026: no pushes at night. A client may send an urgent request at
// any hour and it reaches the cleaners' boards at once — a cleaner who looks
// after 20:00 sees it there — but between 20:00 and 08:00 nobody's phone is
// rung for it. This is the hour the request is SENT, not the hour the cleaning
// starts (that is URGENT_FIRST/LAST_START_HOUR above).
//
// Since 30.12.2026 one that is sent at night rings in the morning: at 08:00 the
// notification server rings whoever it suits, when the request is still open and
// starts at 09:00 or later (urgentRingsInMorning below). It used to ring nobody
// at all, ever. One that starts before that is on the boards alone, as it was.
//
// The app's full-screen pop-up follows the push, as it does for every other
// rule here. The notification server enforces the same window in Israel time
// (worker/notify.js), which holds back every build that sends through it (206
// on). Builds before 206 sent to Expo directly and are only held back once
// direct Expo sends are shut (push lockdown, phase D).

/** First hour an urgent request may ring cleaners, local time. 8 = 08:00. */
export const URGENT_PUSH_FIRST_HOUR = 8;

/** Urgent requests ring cleaners until this hour, local time — 20:00 itself is quiet. */
export const URGENT_PUSH_LAST_HOUR = 20;

/** Is it the quiet part of the day, when an urgent request rings no phone? */
export function urgentPushQuiet(now: Date = israelNow()): boolean {
  const h = now.getHours() + now.getMinutes() / 60;
  return !(h >= URGENT_PUSH_FIRST_HOUR && h < URGENT_PUSH_LAST_HOUR);
}

/** The first start an alert at 08:00 still leaves time for, local time. 9 = 09:00. */
export const URGENT_MORNING_FIRST_START = 9;

/**
 * A request sent now, at night: will it ring in the morning? Yes for a start at
 * 09:00 or later of the morning that comes. Before that — 08:30, or 22:00 of the
 * evening it is sent in — it is on the boards alone. By day the answer is no: it
 * rings as it is sent. `now` is Israel's wall clock (israelNow), as above.
 *
 * What is said to the client goes by it, on the "when" card, in the form and on
 * the card of the request that waits: there by the moment it was sent.
 */
export function urgentRingsInMorning(slot: Pick<ExpirableRequest, 'dateStr' | 'startTime'>, now: Date = israelNow()): boolean {
  if (!urgentPushQuiet(now)) return false;
  const evening = now.getHours() >= URGENT_PUSH_LAST_HOUR ? 1 : 0;
  const morning = new Date(now.getFullYear(), now.getMonth(), now.getDate() + evening);
  const two = (n: number) => String(n).padStart(2, '0');
  const day = `${morning.getFullYear()}-${two(morning.getMonth() + 1)}-${two(morning.getDate())}`;
  const on = String(slot.dateStr ?? '');
  const hour = hourOfTime(slot.startTime);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || !Number.isFinite(hour)) return false;
  return on > day || (on === day && hour >= URGENT_MORNING_FIRST_START);
}

/** How long a new urgent request stays on the boards when its hour cannot be read. */
export const URGENT_TTL_MS = 2 * 60 * 60 * 1000;

/**
 * When a new urgent request stops being shown (its `expiresAt`, ISO): at the
 * hour the cleaning was asked for (Ofek, 5.11.2026), by day and at night alike.
 *
 * It used to be two hours from sending, whatever was asked. A request sent at
 * 22:00 for 09:00 — which rings no phone at night (urgentPushQuiet) — was gone
 * from every board by midnight, before any cleaner woke up to look; and one sent
 * at 10:00 for 18:00 was gone at noon, though nobody had taken it and there was
 * still time. Now it waits on the boards, and the client's waiting card with it,
 * until its hour — when isUrgentRequestLive stops showing it anyway.
 *
 * An hour that cannot be read, or one already past, falls back to the old two
 * hours rather than to a request nobody can bound.
 */
export function urgentExpiresAt(now: Date, dateStr: string, startTime: string): string {
  const start = slotOf({ dateStr, startTime });
  return new Date(start !== null && start > now.getTime() ? start : now.getTime() + URGENT_TTL_MS).toISOString();
}

/** What an edited request carries over from the one it replaces. */
export interface UrgentEditContext {
  /** Everyone who was already alerted about this request, in any of its versions. */
  alerted: string[];
  /** The ids this request has had, oldest first — the last one is the request being edited. */
  chain: string[];
}

const stringsOf = (v: unknown): string[] =>
  (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && !!x);

/**
 * An urgent request that is edited stays out until the corrected one is sent,
 * which takes its place in one write (24.12.2026). To the
 * cleaners it is the same request with different details, not a second call:
 * whoever was alerted the first time is not alerted again — the change simply
 * shows on the request. This reads, from the request being replaced, who that
 * was and which request the corrected one continues.
 *
 * `pushedCleaners` is who was actually rung, and `alertedBefore` who had been
 * rung for the versions before it — counted on its own too, in case the write
 * that folds it into `pushedCleaners` never landed. A request sent before
 * either field existed has only `notifiedCleaners`, everyone it reached; they
 * stand in.
 */
export function urgentEditContext(
  id: string,
  old: {
    pushedCleaners?: unknown; notifiedCleaners?: unknown; alertedBefore?: unknown;
    editChain?: unknown;
  } | null | undefined,
): UrgentEditContext {
  const rung = Array.isArray(old?.pushedCleaners) ? stringsOf(old?.pushedCleaners) : stringsOf(old?.notifiedCleaners);
  return {
    alerted: Array.from(new Set([...stringsOf(old?.alertedBefore), ...rung])),
    chain: [...stringsOf(old?.editChain), id].slice(-20),
  };
}

/**
 * Who to ring for a request, given who would be rung for a new one (`ring`)
 * and — when it is an edit — who was alerted already.
 *
 *   push    — the cleaners to alert now: nobody twice, and at most `limit`
 *             (what one call to the notification server carries).
 *   alerted — everyone alerted so far, to store on the request for the next edit.
 */
export function urgentPushPlan(
  ring: readonly string[],
  edit: UrgentEditContext | null | undefined,
  limit = 500,
): { push: string[]; alerted: string[] } {
  const before = Array.from(new Set(edit?.alerted ?? []));
  const push = Array.from(new Set(ring)).filter((uid) => !before.includes(uid)).slice(0, limit);
  return { push, alerted: before.concat(push).slice(-2000) };
}

/**
 * Who counts as alerted once the push was attempted. The newly rung only when
 * the server rang somebody (`sent`): a push that failed outright alerted no
 * one, and the corrected request is then their first alert, not a repeat.
 *
 * `reached`, when the server says who it rang: only those of the newly asked.
 * It leaves out providers who are off duty right now, and counting them as
 * alerted cost them both the push and the pop-up when the request was later
 * corrected during their hours.
 */
export function urgentAlertedAfter(
  plan: { push: string[]; alerted: string[] },
  edit: UrgentEditContext | null | undefined,
  sent: number,
  reached?: readonly string[] | null,
): string[] {
  const before = Array.from(new Set(edit?.alerted ?? []));
  if (!(sent > 0)) return before;
  if (!reached) return plan.alerted;
  const rung = new Set(reached);
  return before.concat(plan.push.filter((uid) => rung.has(uid) && !before.includes(uid))).slice(-2000);
}

/**
 * What to tell the client about the alert once a request is out — it used to
 * say nothing, and "sent" on the screen with no phone ringing anywhere looked
 * like a fault whatever the reason was.
 *
 *   'sent'      — the server rang `sent` phones.
 *   'edited'    — a corrected request with nobody new to ring: whoever was
 *                 alerted before sees the change, without a second alert.
 *   'off-hours' — the request is on cleaners' boards, but none of them works
 *                 at that hour, so no phone was rung. (Also a corrected
 *                 request whose earlier versions rang nobody either.)
 *   'no-device' — every cleaner asked for has no phone registered for alerts,
 *                 or has switched them off (`skipped` covers them all).
 *   'failed'    — phones should have rung and none did, for any other reason
 *                 (the server could not be reached, or refused).
 *   'quiet-hours' — sent between 20:00 and 08:00 (urgentPushQuiet): it is on
 *                 the cleaners' boards, and no phone rings at night. Whether
 *                 one will in the morning is urgentRingsInMorning.
 *   null        — not known yet.
 *
 * `asked` is how many cleaners the server was asked to ring now, `skipped`
 * how many of them it reported having no device to ring, `alertedBefore`
 * how many were rung for earlier versions of the request (0 for one that is
 * not an edit), and `quiet` whether it went out in the quiet hours — by this
 * device's clock, or because the server said so.
 */
export function urgentAlertOutcome(
  asked: number,
  sent: number | null,
  alertedBefore: number,
  skipped = 0,
  quiet = false,
): 'sent' | 'edited' | 'off-hours' | 'no-device' | 'failed' | 'quiet-hours' | null {
  if (quiet) return alertedBefore > 0 ? 'edited' : 'quiet-hours';
  if (!(asked > 0)) return alertedBefore > 0 ? 'edited' : 'off-hours';
  if (sent === null) return null;
  if (sent > 0) return 'sent';
  // A corrected request whose newcomers could not be rung: the cleaners who
  // were alerted before still see the change, which is what matters to say.
  if (alertedBefore > 0) return 'edited';
  return skipped >= asked ? 'no-device' : 'failed';
}

/**
 * Is a request its cleaner walked away from out again, for others to take?
 *
 * A cleaner who rejects or cancels an urgent booking puts its request back to
 * `open` with a fresh window (the app's lib/urgentRelease, the website's
 * cleanerActions). The client's "your booking was cancelled" notice says it
 * was posted again — but only when it was:
 *
 *   true  — open and still live: it is on the other cleaners' boards.
 *   false — over: cancelled, expired, deleted, or its hour has gone.
 *   null  — still held (`taken`). The release is a second write, after the
 *           cancellation that raises the notice, and may not have landed yet —
 *           or another cleaner has taken it already. Nothing to announce.
 */
export function urgentBackOut(
  r: (ExpirableRequest & { status?: string | null }) | null | undefined,
  now: Date = new Date(),
): boolean | null {
  if (!r) return false;
  if (r.status === 'taken') return null;
  return r.status === 'open' && isUrgentRequestLive(r, now);
}

/**
 * The id of the booking an urgent claim creates: the request's and the
 * claimer's. firestore.rules allows exactly this id, so one claim can make one
 * booking — with any id, a single claiming commit could put as many confirmed
 * bookings as it liked into the client's account (audit 22.11.2026).
 */
export function urgentBookingId(requestId: string, cleanerUid: string): string {
  return `${requestId}_${cleanerUid}`;
}

/**
 * The wall clock in Israel, as a Date whose local fields read it — for the
 * quiet-hours check. The device's own clock answered it, so a phone set to
 * another time zone decided 08:30 in Israel was 06:30, never called the server
 * and rang nobody (audit 22.11.2026). The server checks Israel time as well.
 *
 * And for every "today", "tomorrow" and "this hour has passed" beside a job
 * (25.12.2026): its day and hour are Israel's. Only its fields are read; as an
 * instant it is off by the difference between the two clocks, so it is never
 * compared with startDateOf, nor stored.
 */
export function israelNow(d: Date = new Date()): Date {
  const at = new Date(israelShows(d));
  if (Number.isNaN(at.getTime())) return d;
  return new Date(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate(), at.getUTCHours(), at.getUTCMinutes(), at.getUTCSeconds());
}
