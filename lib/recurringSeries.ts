/**
 * A regular cleaning — "כל שבוע" / "כל חודש" — as a series the provider
 * approves once (Ofek, 17.12.2026).
 *
 * Before, a regular booking was a single booking: the next visit was created
 * only when the provider ended the current one (lib/endJob, `<id>-next`), sent
 * to her for approval every time, and nothing ahead of it was in anyone's
 * diary or held anyone's hours. The dates a client picked in the app's
 * calendar were saved and never booked.
 *
 * Now: when she approves the first visit, the notify server (worker/notify.js
 * ensureSeries) books the next ones — SERIES_AHEAD of them — as confirmed
 * bookings, `<head>-s<i>`, each holding her hours. After every visit one more
 * is added at the end, so the series always reaches the same distance ahead.
 * A date she already has work at is skipped, and she is shown which before she
 * approves. Either side can call off one visit, several, or the whole series.
 *
 * Shared by both products and the server, byte for byte
 * (scripts/shared-hash.mjs): the dates the client is shown, the ones the
 * provider approves and the ones the server books must be the same dates.
 * No imports, so the server can bundle it and the tests can run it.
 */

export type Recurring = 'once' | 'weekly' | 'monthly';

/** How many visits after the first one are booked ahead. */
export const SERIES_AHEAD: Record<'weekly' | 'monthly', number> = { weekly: 8, monthly: 3 };

/**
 * The National Insurance Institute on employing a worker at home: a regular
 * cleaning may make the client an employer, and the booking form says so before
 * it is sent (25.12.2026). In Hebrew: the page the authority keeps up to date.
 */
export const EMPLOYER_INFO_URL = 'https://www.btl.gov.il/Insurance/National%20Insurance/type_list/House_keeper/Pages/default.aspx';

/** Is this a regular cleaning at all? */
export function isRecurring(r: unknown): r is 'weekly' | 'monthly' {
  return r === 'weekly' || r === 'monthly';
}

/** The id of the i-th visit after the first one. */
export function seriesVisitId(headId: string, i: number): string {
  return `${headId}-s${i}`;
}

/**
 * The series a booking belongs to: its own id for the first visit of a
 * regular cleaning, the first visit's for every one after it. Null for a
 * one-time booking.
 */
export function seriesIdOf(b: { id?: string; seriesId?: unknown; recurring?: unknown } | null | undefined): string | null {
  if (!b) return null;
  if (typeof b.seriesId === 'string' && b.seriesId) return b.seriesId;
  return isRecurring(b.recurring) && b.id ? b.id : null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function utcDay(date: string): Date | null {
  const m = ISO_DAY.exec(String(date ?? '').trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[0] ? null : d;
}

/**
 * The date of the i-th visit of a series whose first visit is on `start`
 * (YYYY-MM-DD), i = 0 being the first itself.
 *
 * Weekly: seven days on, every time.
 *
 * Monthly: the same weekday in the same week of the month — the fourth
 * Wednesday, then the fourth Wednesday of the next month. The same calendar
 * date would move the visit to another weekday every month, onto days she
 * does not work and onto Saturdays; thirty days on drifts the same way. A
 * fifth weekday a month does not have becomes that month's last one.
 *
 * Plain calendar arithmetic in UTC: a date, not an instant, so no clock
 * change can move it.
 */
export function seriesDate(start: string, recurring: unknown, i: number): string | null {
  const d0 = utcDay(start);
  if (!d0 || !Number.isInteger(i) || i < 0) return null;
  if (recurring === 'weekly') return new Date(d0.getTime() + i * 7 * DAY_MS).toISOString().slice(0, 10);
  if (recurring !== 'monthly') return i === 0 ? d0.toISOString().slice(0, 10) : null;
  const weekday = d0.getUTCDay();
  const nth = Math.floor((d0.getUTCDate() - 1) / 7);
  const first = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + i, 1));
  const y = first.getUTCFullYear();
  const mo = first.getUTCMonth();
  let day = 1 + ((weekday - first.getUTCDay() + 7) % 7) + nth * 7;
  const daysInMonth = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  if (day > daysInMonth) day -= 7;
  return new Date(Date.UTC(y, mo, day)).toISOString().slice(0, 10);
}

/**
 * The visits after the first, from index `from` on, `count` of them:
 * [{ i, date }]. What the client is shown on the form and the provider before
 * she approves — the same list the server books.
 */
export function seriesDates(start: string, recurring: unknown, count: number, from = 1): { i: number; date: string }[] {
  const out: { i: number; date: string }[] = [];
  if (!isRecurring(recurring)) return out;
  for (let i = from; i < from + count; i++) {
    const date = seriesDate(start, recurring, i);
    if (date) out.push({ i, date });
  }
  return out;
}

/** "HH:MM" as minutes since midnight, or null. */
export function minutesOfTime(t: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t ?? '').trim());
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v >= 0 && v < 24 * 60 ? v : null;
}

/** A window she is busy for: a date and minutes since midnight. */
export interface BusyWindow { date: string; s: number; e: number }

/**
 * Which of `dates` clash with something she already has — a booking or a
 * private visit from her work diary — at [startTime, startTime + hours).
 * Returns the clashing dates. A window with no date or bad minutes is ignored.
 *
 * On one line of minutes across the days, as windowsOverlap reads them: a job
 * that runs past midnight is stored under the day it starts, with its end past
 * 1440 (lib/bookingActions busySlotOf). Compared within its own date only, a
 * 20:00 job of twelve hours left the next morning's 07:00 free for a visit,
 * and a visit running past midnight missed her job the next morning (21.12.2026).
 */
export function seriesClashes(
  dates: string[], startTime: unknown, hours: unknown, busy: BusyWindow[],
): Set<string> {
  const out = new Set<string>();
  const s = minutesOfTime(startTime);
  const h = Number(hours);
  if (s === null || !(Number.isFinite(h) && h > 0)) return out;
  const e = s + h * 60;
  const dayOf = (d: string) => { const t = utcDay(d); return t ? t.getTime() / DAY_MS : null; };
  const want = dates.map((date) => ({ date, day: dayOf(date) }));
  for (const w of busy || []) {
    if (!w) continue;
    const ws = Number(w.s);
    const we = Number(w.e);
    if (!Number.isFinite(ws) || !Number.isFinite(we)) continue;
    const wd = dayOf(w.date);
    for (const v of want) {
      // A date that cannot be read is compared with its own date alone, as before.
      const shift = v.day !== null && wd !== null ? (wd - v.day) * 1440 : (v.date === w.date ? 0 : null);
      if (shift !== null && ws + shift < e && we + shift > s) out.add(v.date);
    }
  }
  return out;
}

/** One visit of a "from now on" move: where it is, and where it would go. */
export interface ForwardVisit { id: string; date: string; oldDate: string; oldTime: string }

/**
 * A "from now on" move to `startTime`: which visits stay where they are. One
 * whose new date she is busy at stays — and keeps its old hour, which may now
 * be in the way of another visit's new one (a move of one week on, at the same
 * hour, lands each visit on the next one's old place: review 18.12.2026). So
 * the old hours of the visits that stay are counted as busy, round after round,
 * until nothing more changes. Returns the ids of the visits that stay.
 */
export function forwardKeeps(
  moving: ForwardVisit[], startTime: unknown, hours: unknown, busy: BusyWindow[],
): Set<string> {
  const kept = new Set<string>();
  const h = Number(hours);
  if (!(Number.isFinite(h) && h > 0)) return kept;
  const windows = [...(busy || [])];
  for (let round = 0; round <= moving.length; round++) {
    const clash = seriesClashes(moving.filter((m) => !kept.has(m.id)).map((m) => m.date), startTime, h, windows);
    let grew = false;
    for (const m of moving) {
      if (kept.has(m.id) || !clash.has(m.date)) continue;
      kept.add(m.id);
      grew = true;
      const s = minutesOfTime(m.oldTime);
      if (s !== null && m.oldDate) windows.push({ date: m.oldDate, s, e: s + h * 60 });
    }
    if (!grew) break;
  }
  return kept;
}

/**
 * The visits that stay where they are in a move asked for "from now on", by whose hour is
 * taken there: the provider's, or the client's own by another cleaning (`his`; worker/notify.js
 * reschedulePlan, 2.1.2027). `skip` has all of them, as a build before that reads it.
 */
export function staysFor(r: { scope?: unknown; skip?: unknown; skipHis?: unknown } | null | undefined): { his: boolean; dates: string[] }[] {
  const list = (x: unknown) => (r?.scope === 'forward' && Array.isArray(x) ? x.map(String) : []);
  const his = list(r?.skipHis);
  return [{ his: false, dates: list(r?.skip).filter((d) => !his.includes(d)) }, { his: true, dates: his }].filter((g) => g.dates.length > 0);
}

/**
 * The same, of the server's answer to the one who approved: visits that were not on the request
 * — another cleaning was booked there since (`moved:2027-01-14h,2027-01-21`; h: the client's own).
 */
export function staysNoted(note: unknown): { his: boolean; dates: string[] }[] {
  const all = /^moved:(\d{4}-\d{2}-\d{2}h?(?:,\d{4}-\d{2}-\d{2}h?)*)$/.exec(String(note ?? ''))?.[1].split(',') ?? [];
  const dates = (his: boolean) => all.filter((d) => d.endsWith('h') === his).map((d) => d.slice(0, 10));
  return [{ his: false, dates: dates(false) }, { his: true, dates: dates(true) }].filter((g) => g.dates.length > 0);
}

/** YYYY-MM-DD as DD/MM — how the visits are listed. */
export function shortDate(date: string): string {
  const m = ISO_DAY.exec(String(date ?? ''));
  return m ? `${Number(m[3])}/${Number(m[2])}` : String(date ?? '');
}

/** What endedWith looks at on a booking. */
export interface EndedVisit { status?: unknown; cancelledBy?: unknown; seriesId?: unknown; seriesCancel?: unknown; seriesCancelAll?: unknown }

/**
 * The press with which the provider ended a whole regular cleaning, for a visit
 * called off by it; '' for any other booking. That is one cancellation of hers
 * and not one for each visit ahead (Ofek, 24.12.2026): ending a single weekly
 * job cost her nine. Visits she picked one by one stay one each.
 */
export function endedWith(b: EndedVisit | null | undefined): string {
  return b?.status === 'cancelled' && b.cancelledBy === 'cleaner' && b.seriesCancelAll === true
    && typeof b.seriesId === 'string' && !!b.seriesId && typeof b.seriesCancel === 'string' && !!b.seriesCancel
    ? `${b.seriesId}|${b.seriesCancel}` : '';
}

/** The list with the visits of each such press as one. */
export function onePerEnding<T extends EndedVisit>(list: readonly T[]): T[] {
  const seen = new Set<string>();
  return list.filter((b) => {
    const key = endedWith(b);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
