/**
 * Until when a line of a chat rings the other side, and when it will again (Ofek, 2.1.2027):
 * "שהצדדים ידעו עד מתי יכולים לענות לצד השני". The small note at the bottom of a chat between a
 * client and a provider; each reads of the other. Nothing is blocked by it: a line is always
 * sent, and waits for its alert.
 *
 * As the server rings (worker/quietTimes.js mayRing, 'other'): a client by day alone; a provider
 * in her hours (lib/quietHours ringsNow), from Friday at 16:00 to the end of Saturday only of
 * somebody she has a cleaning with on that evening, that Saturday or that Sunday; nobody in a
 * holiday's silence; and a provider between 22:00 and 08:00, whatever her hours, by nobody she has
 * neither written to nor a booking with (worker/notify.js strangers). The website's test/chatHours.test.mjs holds the two alike, over more than a
 * year of quarters of an hour.
 *
 * SHARED: byte-identical in the app (lib/chatHours.ts) and on the website
 * (src/lib/chatHours.ts). Pure: no Firebase, no React. `now` is Israel's wall clock
 * (lib/urgentRequest israelNow).
 */
import { workDaysFromAvailability, workingHoursVerdict } from './cleanerTraits';
import { isHoliday } from './holidays';
import { SWITCH_UNTIL, alertsBack, clockOf, dayNumber, daysAhead, holidayNow, momentWords, quietHours, ringsNow, weekdayOfDay, type HolidayTexts, type Moment, type RingHours } from './quietHours';
import { hourOfTime } from './urgentRequest';

/** Whoever reads the line: a client, or a provider by her profile. */
export type ChatReader = 'client' | RingHours;

/** A cleaning these two have with each other, as it is stored. How long it is changes nothing. */
export interface ChatCleaning { bookingDate?: unknown; startTime?: unknown; status?: unknown }

/** `rings`: a line written now rings, and so on until `until`. Else the first moment at which it will, null when none is known; `holiday`: because of one. */
export type ChatHours = { rings: true; until: Moment } | { rings: false; next: Moment | null; holiday: boolean };

/** Asked for, agreed, or done that day; one that is off lets nobody through. */
const STANDS: readonly unknown[] = ['pending', 'confirmed', 'onway', 'active', 'done'];
/** How far ahead it is looked for: the server lets go of a line that waited for a week and a day. */
const DAYS = 8;

/** Nobody she does not know rings a provider from, and until. */
const NIGHT_FROM = 22, NIGHT_UNTIL = 8;

const SUN = 0, FRI = 5, SAT = 6;
/** When a cleaning of the two starts; `asked`: she has not answered it. */
interface Start extends Moment { asked: boolean }
const before = (a: Moment, day: number, hour: number): boolean => a.day < day || (a.day === day && a.hour < hour);

const wallOf = (at: Moment): Date => new Date(1970, 0, 1 + at.day, Math.floor(at.hour), Math.round((at.hour % 1) * 60));

/** Does a line that is written at `since` ring at `at`, as far as can be told `now`? `starts`: when the cleanings of the two start; `met`: they know each other (chatHours). */
function rings(at: Moment, since: Moment, now: Moment, who: ChatReader, starts: readonly Start[], met: boolean): boolean {
  const t = wallOf(at);
  if (who === 'client') return !quietHours(t);
  if (!met && (at.hour >= NIGHT_FROM || at.hour < NIGHT_UNTIL)) return false;
  const d = weekdayOfDay(at.day);
  // Of today, and on a Friday and a Saturday until that Sunday. (A request that nobody answered
  // is none any more once its hour has come.)
  const near = starts.filter((s) => s.day >= at.day && s.day <= at.day + (d === FRI ? 2 : d === SAT ? 1 : 0)
    && !(s.asked && before(now, s.day, s.hour) && !before(at, s.day, s.hour)));
  const weekend = d === SAT || (d === FRI && at.hour >= 16);
  return (ringsNow(who, t) && (!weekend || near.length > 0)) || afterSaturday(at, since, who, near);
}
/**
 * One who works on Saturdays, and what came when her hours of that day were over: of a cleaning
 * of the next morning before nine, at 20:00; of one on that Sunday, on it at 08:00.
 */
function afterSaturday(at: Moment, since: Moment, who: RingHours, near: readonly Start[]): boolean {
  const t = wallOf(at), d = weekdayOfDay(at.day);
  if (holidayNow(t) || !workDaysFromAvailability(who.availability).includes(SAT)) return false;
  if ((d === SAT || isHoliday(at.day)) && at.hour >= 20 && at.hour < 21) return before(since, at.day, 20) && near.some((s) => s.day === at.day + 1 && s.hour < 9);
  return d === SUN && !quietHours(t) && before(since, at.day, 8) && near.some((s) => s.day === at.day);
}

const momentAt = (now: Date): Moment => ({ day: dayNumber(now), hour: now.getHours() + now.getMinutes() / 60 });
/** When it starts; none when that cannot be read. */
const startOf = (c: ChatCleaning, now: Date): Start[] => [{ day: dayNumber(now) + daysAhead(c.bookingDate, now), hour: hourOfTime(String(c.startTime ?? '')), asked: c.status === 'pending' }]
  .filter((s) => Number.isFinite(s.day) && s.hour < 24);
/** One on every morning that is looked at. */
const everyMorning = (from: Moment): Start[] => Array.from({ length: DAYS + 3 }, (_, n) => ({ day: from.day + n, hour: 8, asked: false }));

/** The first moment after `from`, of those at which ringing may begin or end, that `is` true of. */
function firstAfter(from: Moment, who: ChatReader, starts: readonly Start[], is: (m: Moment) => boolean): Moment | null {
  for (let day = from.day; day <= from.day + DAYS; day++) {
    const hers = who === 'client' ? null : workingHoursVerdict(who.availability, weekdayOfDay(day), 0, 0, who.availabilitySet === true);
    const hours = [...new Set([0, NIGHT_UNTIL, 16, 20, SWITCH_UNTIL, NIGHT_FROM, hers?.start ?? 0, hers?.end ?? 0, ...starts.filter((s) => s.asked && s.day === day).map((s) => s.hour)])].sort((a, b) => a - b);
    for (const hour of hours) {
      const m = hour < 24 ? { day, hour } : { day: day + 1, hour: hour - 24 };
      if (before(from, m.day, m.hour) && is(m)) return m;
    }
  }
  return null;
}

/**
 * Does a line to `who` ring now, and until when; or when will it? Null when that cannot be said:
 * her profile is not read yet (`who`), or her answer turns on the cleanings of the two and these
 * are not (`cleanings`; those of today and the ten days after it are enough, and more do no harm),
 * or on whether she knows who writes: she wrote in this chat, or there is any booking between them
 * (`met`; null: not known).
 */
export function chatHours(now: Date, who: ChatReader | null | undefined, cleanings: readonly ChatCleaning[] | null | undefined, met: boolean | null = true): ChatHours | null {
  if (!who) return null;
  const from = momentAt(now);
  const of = (starts: readonly Start[], known: boolean): ChatHours | null => {
    if (!rings(from, from, from, who, starts, known)) return { rings: false, next: firstAfter(from, who, starts, (m) => rings(m, from, from, who, starts, known)), holiday: holidayNow(now) };
    const until = firstAfter(from, who, starts, (m) => !rings(m, m, from, who, starts, known));
    return until && { rings: true, until };
  };
  // Not read: what is so with none of them and with one on every morning is so with whatever there is.
  const sets: Start[][] = cleanings || who === 'client'
    ? [(cleanings ?? []).filter((c) => STANDS.includes(c.status)).flatMap((c) => startOf(c, now))]
    : [[], everyMorning(from)];
  const answers = sets.flatMap((starts) => (met === null ? [true, false] : [met]).map((known) => of(starts, known)));
  return answers.every((x) => JSON.stringify(x) === JSON.stringify(answers[0])) ? answers[0] : null;
}

/** Does she know who writes: she wrote here (`wrote`; null: the messages are not read yet), or there is any booking between them, one that is off too. Null: not known. */
export function metBefore(wrote: boolean | null, cleanings: readonly ChatCleaning[] | null | undefined): boolean | null {
  return wrote || (cleanings && cleanings.length > 0) ? true : cleanings && wrote === false ? false : null;
}

/**
 * When the alerts of `who` come back after the holiday that `now` is in the silence of: of a
 * provider, as her own hours have it. `order`: about an order to her, for that day and hour;
 * without it, the first that an order or a line of a chat may ring her, of a Saturday she works
 * on too. (One of her cleanings that is called off may ring before it.)
 */
export function alertsBackTo(who: ChatReader | null | undefined, now: Date, order?: ChatCleaning): Moment {
  if (!who || who === 'client') return alertsBack(now);
  const from = momentAt(now), starts = order ? startOf(order, now) : everyMorning(from);
  const is = (m: Moment) => (order
    // (At 20:00 an order is told on a Saturday alone, and a line of a chat on any holiday.)
    ? ringsNow(who, wallOf(m), String(order.bookingDate)) || ((m.hour < 20 || weekdayOfDay(m.day) === SAT) && afterSaturday(m, from, who, starts))
    : rings(m, from, from, who, starts, true) || afterSaturday(m, from, who, starts));
  return firstAfter(from, who, [], is) ?? alertsBack(now);
}

/**
 * The strip on the home screen, of a client and of a provider (`who`: her hours), in a holiday's
 * silence; null at any other time. Ofek, 2.1.2027: "אפשר בחגים עבריים לציין שחג ולכן אין פושים אך
 * עדין ניתן לראות ולהגיב בכניסה לאתר או אפליקציה".
 */
export function holidayStrip(now: Date, who: ChatReader, t: HolidayTexts): string | null {
  return holidayNow(now) ? (who === 'client' ? t.holidayClient : t.holidayProvider).replace('{until}', momentWords(alertsBackTo(who, now), now, t, true)) : null;
}

/** The texts of the note (lib/translations chatRingsUntil and those after it). */
export interface ChatHoursTexts extends HolidayTexts { chatRingsUntil: string; chatQuietNow: string; chatQuietNext: string }

/** The note at the bottom of the chat, ready to be shown; null: nothing is said (chatHours). */
export function chatNote(now: Date, who: ChatReader | null | undefined, cleanings: readonly ChatCleaning[] | null | undefined, t: ChatHoursTexts, met: boolean | null = true): string | null {
  const it = chatHours(now, who, cleanings, met);
  if (!it) return null;
  if (it.rings) return t.chatRingsUntil.replace('{time}', clockOf(it.until.hour));
  if (!it.next) return t.chatQuietNow;
  // (Whom it is about is the other side: of a client, a provider reads it.)
  return it.holiday ? (who === 'client' ? t.holidayProvider : t.holidayClient).replace('{until}', momentWords(it.next, now, t, true)) : t.chatQuietNext.replace('{when}', momentWords(it.next, now, t));
}
