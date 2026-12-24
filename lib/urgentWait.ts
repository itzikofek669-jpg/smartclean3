/**
 * The client's urgent requests that are still waiting for a provider: which
 * ones, and what each is called.
 *
 * Until 23.12.2026 it showed only as the waiting line under the home screen's
 * "מתי צריך ניקיון?" card. Ofek, 23.12.2026: it is the first row of "פעילות"
 * in the client's bookings as well (app/profile.tsx). One condition and one
 * title for the two places, so they never disagree about whether a request is
 * out or what it says.
 *
 * The same as the website's lib/whenCard (urgentWaitsOf, urgentWaitTitle,
 * dayPhrase), where the home page's line and components/ClientBookings read
 * them — KEEP THE TWO IN STEP.
 *
 * Pure: no Firebase, no React — test/urgentWait.test.mjs runs it in plain node.
 */
import { isUrgentRequestLive, slotOf } from './urgentRequest';

/** The client's own urgent request that is out, as its waiting line names it. */
export interface UrgentWait { id: string; dateStr?: string; startTime?: string; createdAt?: string; expiresAt?: string }

/**
 * The urgent requests a client has out, waiting for a provider: of his own
 * requests still `open`, those that are live (lib/urgentRequest
 * isUrgentRequestLive: the expiry and the hour asked for are both ahead), the
 * nearest hour first. As many as he sent, for hours that do not clash (Ofek,
 * 24.12.2026; it was one at a time until then): a row for each in his bookings,
 * and the nearest on the home screen (urgentWaitOf).
 *
 * Taken by a provider, cancelled or lapsed, a request is no longer `open` or
 * no longer live, and the line and the row let go of it together.
 */
export function urgentWaitsOf<R extends UrgentWait>(open: readonly R[], now: Date): R[] {
  const hour = (r: R) => slotOf(r) ?? Infinity;   // one whose hour cannot be read comes last
  return open
    .filter((r) => isUrgentRequestLive(r, now))
    .sort((a, b) => (hour(a) === hour(b) ? String(b.createdAt || '').localeCompare(String(a.createdAt || '')) : hour(a) - hour(b)));
}

/** The nearest of them, or null: the one the home screen shows. With `id`, that one alone, if it is still out. */
export function urgentWaitOf<R extends UrgentWait>(open: readonly R[], now: Date, id = ''): R | null {
  return urgentWaitsOf(open, now).find((r) => !id || r.id === id) ?? null;
}

/** The texts the title is built from (lib/translations: the "when" card's, and the urgent form's name). */
export interface UrgentWaitTexts {
  whenDayToday?: string;
  whenDayTomorrow?: string;
  whenDayOn?: string;
  dayNamesShort?: string[];
  whenUrgentWait?: string;
  helpUrgentTitle?: string;
}

/** `YYYY-MM-DD` of a Date's own (local) fields. */
const ymdOf = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** "מחר", "היום", or "ביום ה׳ 24/12" — for a sentence. As the "when" card says a day. */
export function urgentDayPhrase(ymd: string, now: Date, t: UrgentWaitTexts): string {
  if (ymd === ymdOf(now)) return t.whenDayToday ?? 'היום';
  if (ymd === ymdOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))) return t.whenDayTomorrow ?? 'מחר';
  const [y, m, day] = ymd.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, day || 1);
  return String(t.whenDayOn ?? 'ביום {wd}׳ {dm}')
    .replace('{wd}', String(t.dayNamesShort?.[d.getDay()] ?? ''))
    .replace('{dm}', `${d.getDate()}/${d.getMonth() + 1}`);
}

/**
 * What the waiting request is called: "ניקיון דחוף, מחר ב-12:00" — its own day
 * and hour. With no day or hour to read, the urgent form's plain name.
 */
export function urgentWaitTitle(
  wait: { dateStr?: string; startTime?: string } | null | undefined,
  now: Date,
  t: UrgentWaitTexts,
): string {
  return wait?.dateStr && wait.startTime
    ? String(t.whenUrgentWait ?? 'ניקיון דחוף, {day} ב-{at}').replace('{day}', urgentDayPhrase(wait.dateStr, now, t)).replace('{at}', wait.startTime)
    : (t.helpUrgentTitle ?? 'ניקיון דחוף');
}

/**
 * How long the bookings' row may wait for the home screen to open the urgent
 * window it asked for.
 *
 * "עריכה או ביטול" on the row leads back to the home screen, where the urgent
 * window lives. That screen reads the request again and waits its turn among
 * its own windows before it opens, so the ask is kept until then. Not for
 * ever: left standing, it would open the window by itself on the next request
 * sent from that screen, minutes later.
 */
export const URGENT_WAIT_ASK_MS = 20_000;

/** Is an ask made at `askedAt` (0: none) still to be acted on at `nowMs`? */
export function urgentWaitAskStands(askedAt: number, nowMs: number): boolean {
  return askedAt > 0 && nowMs >= askedAt && nowMs - askedAt < URGENT_WAIT_ASK_MS;
}

/**
 * The ask itself, from the bookings' row to the home screen (23.12.2026).
 *
 * It used to travel as a route parameter on a home screen opened anew
 * (router.replace), which left the home screen already there mounted
 * underneath with what it knew of the request, and all its listeners (review
 * 23.12.2026). The row now goes BACK to the home screen that is there, and
 * the ask waits here for the home screen that comes to the front to take.
 * Not a route parameter any more: one stays on the home screen's route until
 * somebody takes it off again, and says nothing of when it was pressed. Here
 * it is kept with its time, which the limit above is counted from.
 *
 * One at a time and taken once: whoever takes it leaves nothing behind, so a
 * second home screen, or the same one focused again, finds no ask.
 */
let asked: { at: number; id: string } | null = null;

/** The bookings' row of request `id` asks for the urgent window, at `nowMs`. */
export function askUrgentWait(nowMs: number, id: string): void {
  asked = { at: nowMs, id };
}

/**
 * The ask, handed over once: when it was made and for which request, or null
 * when there is none or it no longer stands (urgentWaitAskStands). Either way
 * none is left.
 */
export function takeUrgentWaitAsk(nowMs: number): { at: number; id: string } | null {
  const ask = asked;
  asked = null;
  return ask && urgentWaitAskStands(ask.at, nowMs) ? ask : null;
}
