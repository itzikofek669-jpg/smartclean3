/**
 * When no alert rings, and whom one may ring all the same (Ofek, 2.1.2027): every night, the
 * weekend and a holiday; and until when a holiday's silence lasts, in words.
 *
 * Apart from lib/cleanerTraits since the holidays came into it: the notification server reads
 * that file under plain Node, and so it may import nothing. The server holds the same rule
 * (worker/quietTimes.js) and has the last word.
 *
 * SHARED: byte-identical in the app (lib/quietHours.ts) and on the website
 * (src/lib/quietHours.ts). Pure: no Firebase, no React. `now` is Israel's wall clock
 * (lib/urgentRequest israelNow), here and below.
 */
import { isOnShiftNow, workDaysFromAvailability } from './cleanerTraits';
import { holidaySilence, isHoliday } from './holidays';

/** The day of `now`, counted from 1970, as lib/holidays counts them. */
export function dayNumber(now: Date): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
}

/** Is it a holiday's silence, from its eve at 16:00 until 20:00 on it, in which nothing rings anybody, whatever hours they set? */
export function holidayNow(now: Date): boolean {
  return holidaySilence(dayNumber(now), now.getHours());
}

/**
 * The quiet hours: every night from 20:00 to 08:00, from Friday at 16:00 to Sunday at 08:00,
 * and a holiday's silence (holidayNow). What rings in them all the same is the rule of
 * ringsNow, for a provider; in a holiday's silence, nothing.
 */
export function quietHours(now: Date): boolean {
  const day = now.getDay();
  const h = now.getHours();
  return day === 6 || h < 8 || h >= (day === 5 ? 16 : 20) || holidayNow(now);
}

/** The switch "alerts outside my working hours" (`pushOffHours`) lets them through in the evening until this hour, and never later (Ofek, 2.1.2027). */
export const SWITCH_UNTIL = 21;

/**
 * May an order or a request about another day ring her on Friday from 16:00 and on Saturday,
 * in hours she set or by the switch? Ofek, 2.1.2027: of that Saturday's work, and of that same
 * Friday evening's, she is rung then; and on the Saturday of any work on the Sunday after it
 * ("על הזמנה ביום ראשון, כל יום ראשון בלבד").
 */
const SATURDAY_OTHER_DAYS = false;

/** How many days after the day of `now` a date (YYYY-MM-DD) is; NaN when it cannot be read. */
export function daysAhead(date: unknown, now: Date): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ''));
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000 - dayNumber(now) : NaN;
}

/** What is read of a provider's profile before her phone is rung. */
export interface RingHours { availability?: unknown; availabilitySet?: unknown; pushOffHours?: unknown }

/**
 * May a push ring this provider now, about a job on `jobDate` (YYYY-MM-DD; none: about no
 * job)? By Ofek's rule of 2.1.2027:
 *
 *   By day, inside the hours of today, or at any hour with the switch (`pushOffHours`).
 *   In the quiet hours (quietHours), inside the hours she set for today: until 22:00 or
 *   23:00, from 06:00, Friday until 20:00, Saturday. With the switch, in the evening until
 *   21:00; on Friday from 16:00 and on Saturday from 08:00 only if she set Saturday too.
 *   From Friday at 16:00 to Sunday, of no other day's job (SATURDAY_OTHER_DAYS).
 *   A job on a Saturday, at no hour to one who did not set Saturday.
 *   In a holiday's silence, at no hour and about no job.
 *
 * Who never set her hours has none in the quiet hours, and is on by day as ever. What both
 * products ask before ringing her about urgent work (lib/urgentReach), and before they say
 * that an order will ring nobody now (lib/urgentNight). The server holds the same.
 */
export function ringsNow(c: RingHours | null | undefined, now: Date = new Date(), jobDate?: string): boolean {
  if (holidayNow(now)) return false;
  const today = now.getDay();
  const h = now.getHours() + now.getMinutes() / 60;
  const set: number[] = workDaysFromAvailability(c?.availability);
  const ahead = jobDate === undefined ? NaN : daysAhead(jobDate, now);
  if (Number.isFinite(ahead) && (((today + ahead) % 7) + 7) % 7 === 6 && !set.includes(6)) return false;
  const inHers = isOnShiftNow(true, c?.availability, c?.availabilitySet === true, now);
  const anyHour = c?.pushOffHours === true;
  if (!quietHours(now)) return inHers || anyHour;
  const shabbat = today === 6 || (today === 5 && h >= 16);
  if (shabbat && !SATURDAY_OTHER_DAYS && jobDate !== undefined && ahead !== 0 && ahead !== 1) return false;
  if (inHers && set.includes(today)) return true;
  return anyHour && h >= 8 && h < SWITCH_UNTIL && (!shabbat || set.includes(6));
}

// ── A moment, in words ───────────────────────────────────────────────────────

/** An hour of a day on Israel's clock: the day counted from 1970 (dayNumber), the hour as a number (9.5 is 09:30). */
export interface Moment { day: number; hour: number }

/** Which day of the week a day counted from 1970 is, 0 = Sunday. (The first was a Thursday.) */
export const weekdayOfDay = (day: number): number => (((day + 4) % 7) + 7) % 7;

/** The words of a moment (lib/translations MOMENT), with {time} in them; the days from Sunday on, `momentUntil` as they stand after "until". */
export interface MomentTexts { momentToday: string; momentTomorrow: string; momentOn: string[]; momentUntil: string[] }

/** 9.5 → "09:30". */
export function clockOf(hour: number): string {
  const min = Math.round(hour * 60);
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** "היום ב-09:00", "מחר ב-08:00", or "ביום ראשון ב-08:00" — for a sentence; `until`: after "עד", "יום ראשון ב-08:00". */
export function momentWords(m: Moment, now: Date, t: MomentTexts, until = false): string {
  const ahead = m.day - dayNumber(now);
  const words = ahead === 0 ? t.momentToday : ahead === 1 ? t.momentTomorrow : (until ? t.momentUntil : t.momentOn)[weekdayOfDay(m.day)];
  return words.replace('{time}', clockOf(m.hour));
}

/** When the alerts come back after the holiday that `now` is in the silence of: at 08:00 of the next day that is neither a Saturday nor a holiday. */
export function alertsBack(now: Date): Moment {
  let day = dayNumber(now) + 1;
  while (weekdayOfDay(day) === 6 || isHoliday(day)) day++;
  return { day, hour: 8 };
}

/** A text of a holiday, with when the alerts come back in the place of {until}. */
export const withAlertsBack = (text: string, now: Date, t: MomentTexts): string => text.replace('{until}', momentWords(alertsBack(now), now, t, true));

/** What a client reads on a holiday, and what a provider does: each about the other (lib/translations). */
export interface HolidayTexts extends MomentTexts { holidayClient: string; holidayProvider: string }

/**
 * The strip on the home screen, of a client and of a provider, in a holiday's silence; null at
 * any other time. Ofek, 2.1.2027: "אפשר בחגים עבריים לציין שחג ולכן אין פושים אך עדין ניתן
 * לראות ולהגיב בכניסה לאתר או אפליקציה".
 */
export function holidayStrip(now: Date, who: 'client' | 'cleaner', t: HolidayTexts): string | null {
  return holidayNow(now) ? withAlertsBack(who === 'client' ? t.holidayClient : t.holidayProvider, now, t) : null;
}
