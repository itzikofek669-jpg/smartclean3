/**
 * What a client is told of the alerts in the quiet hours: every night from 20:00 to 08:00,
 * from Friday at 16:00 to Sunday at 08:00, and on a holiday (lib/quietHours). Each answer
 * is a key of the dictionary, or null when there is nothing to say.
 *
 * SHARED: byte-identical in the app (lib/urgentNight.ts) and on the website
 * (src/lib/urgentNight.ts). Pure: no Firebase, no React.
 */
import { alertsBackTo } from './chatHours';
import { workDaysFromAvailability } from './cleanerTraits';
import { daysAhead, holidayNow, quietHours, ringsNow, momentWords, type MomentTexts, type RingHours } from './quietHours';
import { israelNow, urgentPushQuiet, urgentRingsInMorning } from './urgentRequest';

export interface NightSlot { dateStr?: string; startTime?: string }

/**
 * The line of the "when" card's purple row, from 20:00 to 08:00. In a holiday's silence none:
 * "the others from 08:00" is not so then, and the form says it (quietNoteKey). `now` is Israel's
 * wall clock (israelNow), here and below.
 */
export function nightRowKey(slot: NightSlot, now: Date = israelNow()): 'whenUrgentRowQuiet' | 'whenUrgentRowQuietEarly' | null {
  if (!urgentPushQuiet(now) || holidayNow(now)) return null;
  return urgentRingsInMorning(slot, now) ? 'whenUrgentRowQuiet' : 'whenUrgentRowQuietEarly';
}

/** …Order: to one provider, who sees it in her list. …Job: to whoever it suits, on the board. …Holiday: of either, in a holiday's silence. Its words: quietNoteText. */
export type QuietNoteKey = 'quietNoteOrder' | 'quietNoteJob' | 'quietNoteHoliday';

/**
 * The note that no alerts are sent now (Ofek, 2.1.2027; his words): under the day and hour
 * of a form, once an urgent request is sent and nobody was rung, and on its card.
 *
 *   • Only in the quiet hours. In a holiday's silence of any request, for then nothing goes out.
 *   • Not of a cleaning on a Saturday while alerts about it go out: that Friday from 16:00
 *     to 20:00, and that Saturday from 08:00 to 20:00.
 *   • Of an order to one provider (`her`), only when she would not be rung at this moment;
 *     to one who did not set that she works on Saturdays no alert about a Saturday goes out.
 */
export function quietNoteKey(
  slot: NightSlot | null | undefined,
  now: Date = israelNow(),
  her?: RingHours | null,
): QuietNoteKey | null {
  if (holidayNow(now)) return 'quietNoteHoliday';
  if (!quietHours(now)) return null;
  const date = String(slot?.dateStr ?? '');
  const h = now.getHours();
  const today = now.getDay();
  const goesOut = (today === 5 && h >= 16 && h < 20 && daysAhead(date, now) === 1) || (today === 6 && h >= 8 && h < 20 && daysAhead(date, now) === 0);
  if (her === undefined) return goesOut ? null : 'quietNoteJob';
  if (ringsNow(her, now, date) || (goesOut && workDaysFromAvailability(her?.availability).includes(6))) return null;
  return 'quietNoteOrder';
}

/** The words of a note (lib/translations), of a holiday with when the alerts come back. */
export interface QuietNoteTexts extends MomentTexts { quietNoteOrder: string; quietNoteJob: string; quietNoteHoliday: string; quietNoteHolidayJob: string }

/**
 * The note itself, ready to be shown. Of a request to whoever it suits `her` is undefined, as in
 * quietNoteKey; of one provider the alerts
 * come back as her own hours have it, for the day and hour that are asked for (`slot`). "Nobody was rung, for it is the quiet hours" (lib/urgentRequest
 * urgentAlertOutcome) is 'quietNoteJob', and in a holiday's silence says the holiday too.
 */
export function quietNoteText(key: QuietNoteKey, t: QuietNoteTexts, now: Date = israelNow(), her?: RingHours | null, slot?: NightSlot): string {
  if (key !== 'quietNoteHoliday' && !holidayNow(now)) return t[key];
  return (her === undefined ? t.quietNoteHolidayJob : t.quietNoteHoliday).replace('{until}', momentWords(alertsBackTo(her, now, slot?.dateStr ? { bookingDate: slot.dateStr, startTime: slot.startTime } : undefined), now, t, true));
}

/**
 * The note on the card of a request that waits: of one that was sent in the quiet hours,
 * until they are over — in the morning whoever it suits is rung. Not of a corrected one
 * that somebody was rung for already.
 */
export function quietWaitKey(
  r: NightSlot & { createdAt?: unknown; alertedBefore?: unknown } | null | undefined,
  now: Date = new Date(),
): QuietNoteKey | null {
  const sentMs = Date.parse(String(r?.createdAt ?? ''));
  if (!r || !Number.isFinite(sentMs)) return null;
  if (Array.isArray(r.alertedBefore) && r.alertedBefore.length) return null;
  const at = israelNow(now);
  // Since it was sent, at each eight in the morning: the quiet ends at no other hour, and on a holiday at none.
  let then = israelNow(new Date(sentMs));
  do {
    if (!quietNoteKey(r, then)) return null;
    then = new Date(then.getFullYear(), then.getMonth(), then.getDate() + (then.getHours() < 8 ? 0 : 1), 8);
  } while (then <= at);
  return quietNoteKey(r, at);
}
