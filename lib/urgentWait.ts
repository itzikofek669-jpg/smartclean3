/**
 * The client's urgent request that is still waiting for a provider: which one
 * it is, and what it is called.
 *
 * Until 23.12.2026 it showed only as the waiting line under the home screen's
 * "מתי צריך ניקיון?" card. Ofek, 23.12.2026: it is the first row of "פעילות"
 * in the client's bookings as well (app/profile.tsx). One condition and one
 * title for the two places, so they never disagree about whether a request is
 * out or what it says.
 *
 * The same as the website's lib/whenCard (urgentWaitOf, urgentWaitTitle,
 * dayPhrase), where the home page's line and components/ClientBookings read
 * them — KEEP THE TWO IN STEP.
 *
 * Pure: no Firebase, no React — test/urgentWait.test.mjs runs it in plain node.
 */
import { isUrgentRequestLive } from './urgentRequest';

/** The client's own urgent request that is out, as its waiting line names it. */
export interface UrgentWait { id: string; dateStr?: string; startTime?: string; createdAt?: string; expiresAt?: string }

/**
 * The urgent request a client has out, waiting for a provider: of his own
 * requests still `open`, the one that is live (lib/urgentRequest
 * isUrgentRequestLive: its expiry and the hour it asks for are both ahead) —
 * the newest when there are several (there should be one at a time). Null when
 * there is none.
 *
 * Taken by a provider, cancelled or lapsed, the request is no longer `open` or
 * no longer live, and the line and the row let go of it together.
 */
export function urgentWaitOf<R extends UrgentWait>(open: readonly R[], now: Date): R | null {
  return open
    .filter((r) => isUrgentRequestLive(r, now))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0] ?? null;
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
 * "עריכה או ביטול" on the row leads to the home screen, where the urgent window
 * lives. That screen is new then and learns of the request a moment later, so
 * the ask is kept until it does. Not for ever: left standing, it would open the
 * window by itself on the next request sent from that screen, minutes later.
 */
export const URGENT_WAIT_ASK_MS = 20_000;

/** Is an ask made at `askedAt` (0: none) still to be acted on at `nowMs`? */
export function urgentWaitAskStands(askedAt: number, nowMs: number): boolean {
  return askedAt > 0 && nowMs >= askedAt && nowMs - askedAt < URGENT_WAIT_ASK_MS;
}
