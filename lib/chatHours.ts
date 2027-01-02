/**
 * Until when a line of a chat rings the other side, and when it will again (Ofek, 2.1.2027):
 * "שהצדדים ידעו עד מתי יכולים לענות לצד השני". The small note at the bottom of a chat between a
 * client and a provider; each reads of the other. Nothing is blocked by it: a line is always
 * sent, and waits for its alert.
 *
 * As the server rings (worker/quietTimes.js mayRing, 'other'): a client by day alone; a provider
 * in her hours (lib/quietHours ringsNow), from Friday at 16:00 to the end of Saturday only of
 * somebody she has a cleaning with on that evening, that Saturday or that Sunday; nobody in a
 * holiday's silence. The website's test/chatHours.test.mjs holds the two alike, over more than a
 * year of quarters of an hour.
 *
 * SHARED: byte-identical in the app (lib/chatHours.ts) and on the website
 * (src/lib/chatHours.ts). Pure: no Firebase, no React. `now` is Israel's wall clock
 * (lib/urgentRequest israelNow).
 */
import { workDaysFromAvailability, workingHoursVerdict } from './cleanerTraits';
import { isHoliday } from './holidays';
import { SWITCH_UNTIL, clockOf, dayNumber, daysAhead, holidayNow, momentWords, quietHours, ringsNow, weekdayOfDay, type Moment, type HolidayTexts, type RingHours } from './quietHours';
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

const SUN = 0, FRI = 5, SAT = 6;
const before = (a: Moment, day: number, hour: number): boolean => a.day < day || (a.day === day && a.hour < hour);

/** Does a line that is written at `since` ring at `at`? `starts`: when the cleanings of the two start. */
function rings(at: Moment, since: Moment, who: ChatReader, starts: readonly Moment[]): boolean {
  const t = new Date(1970, 0, 1 + at.day, Math.floor(at.hour), Math.round((at.hour % 1) * 60));
  if (who === 'client') return !quietHours(t);
  const d = weekdayOfDay(at.day);
  // Of today, and on a Friday and a Saturday until that Sunday.
  const near = starts.filter((s) => s.day >= at.day && s.day <= at.day + (d === FRI ? 2 : d === SAT ? 1 : 0));
  const weekend = d === SAT || (d === FRI && at.hour >= 16);
  if (ringsNow(who, t) && (!weekend || near.length > 0)) return true;
  if (holidayNow(t) || !workDaysFromAvailability(who.availability).includes(SAT)) return false;
  // One who works on Saturdays, and a line that came when her hours of that day were over: of a
  // cleaning of the next morning before nine, at 20:00; of one on that Sunday, on it at 08:00.
  if ((d === SAT || isHoliday(at.day)) && at.hour >= 20 && at.hour < 21) return before(since, at.day, 20) && near.some((s) => s.day === at.day + 1 && s.hour < 9);
  return d === SUN && !quietHours(t) && before(since, at.day, 8) && near.some((s) => s.day === at.day);
}

/** The first moment after `from`, of those at which ringing may begin or end, that `is` true of. */
function firstAfter(from: Moment, who: ChatReader, is: (m: Moment) => boolean): Moment | null {
  for (let day = from.day; day <= from.day + DAYS; day++) {
    const hers = who === 'client' ? null : workingHoursVerdict(who.availability, weekdayOfDay(day), 0, 0, who.availabilitySet === true);
    const hours = [...new Set([0, 8, 16, 20, SWITCH_UNTIL, hers?.start ?? 0, hers?.end ?? 0])].sort((a, b) => a - b);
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
 * are not (`cleanings`; those of today and the ten days after it are enough, and more do no harm).
 */
export function chatHours(now: Date, who: ChatReader | null | undefined, cleanings: readonly ChatCleaning[] | null | undefined): ChatHours | null {
  if (!who) return null;
  const from: Moment = { day: dayNumber(now), hour: now.getHours() + now.getMinutes() / 60 };
  const of = (starts: readonly Moment[]): ChatHours | null => {
    if (!rings(from, from, who, starts)) return { rings: false, next: firstAfter(from, who, (m) => rings(m, from, who, starts)), holiday: holidayNow(now) };
    const until = firstAfter(from, who, (m) => !rings(m, m, who, starts));
    return until && { rings: true, until };
  };
  if (cleanings || who === 'client') {
    return of((cleanings ?? []).filter((c) => STANDS.includes(c.status))
      .map((c) => ({ day: from.day + daysAhead(c.bookingDate, now), hour: hourOfTime(String(c.startTime ?? '')) }))
      .filter((s) => Number.isFinite(s.day) && s.hour < 24));
  }
  // Not read: what is so with none of them and with one on every morning is so with whatever there is.
  const [none, all] = [[], Array.from({ length: DAYS + 3 }, (_, n) => ({ day: from.day + n, hour: 8 }))].map(of);
  return JSON.stringify(none) === JSON.stringify(all) ? none : null;
}

/** The texts of the note (lib/translations chatRingsUntil and those after it). */
export interface ChatHoursTexts extends HolidayTexts { chatRingsUntil: string; chatQuietNow: string; chatQuietNext: string }

/** The note at the bottom of the chat, ready to be shown; null: nothing is said (chatHours). */
export function chatNote(now: Date, who: ChatReader | null | undefined, cleanings: readonly ChatCleaning[] | null | undefined, t: ChatHoursTexts): string | null {
  const it = chatHours(now, who, cleanings);
  if (!it) return null;
  if (it.rings) return t.chatRingsUntil.replace('{time}', clockOf(it.until.hour));
  if (!it.next) return t.chatQuietNow;
  // (Whom it is about is the other side: of a client, a provider reads it.)
  return it.holiday ? (who === 'client' ? t.holidayProvider : t.holidayClient).replace('{until}', momentWords(it.next, now, t, true)) : t.chatQuietNext.replace('{when}', momentWords(it.next, now, t));
}
