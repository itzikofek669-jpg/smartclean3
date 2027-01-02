/**
 * What a client is told of the alerts in the quiet hours: every night from 20:00 to 08:00,
 * and from Friday at 16:00 to Sunday at 08:00 (lib/cleanerTraits quietHours). Each answer
 * is a key of the dictionary, or null when there is nothing to say.
 *
 * SHARED: byte-identical in the app (lib/urgentNight.ts) and on the website
 * (src/lib/urgentNight.ts). Pure: no Firebase, no React.
 */
import { daysAhead, quietHours, ringsNow, workDaysFromAvailability } from './cleanerTraits';
import { israelNow, urgentPushQuiet, urgentRingsInMorning } from './urgentRequest';

export interface NightSlot { dateStr?: string; startTime?: string }

/** The line of the "when" card's purple row, from 20:00 to 08:00. `now` is Israel's wall clock (israelNow), here and below. */
export function nightRowKey(slot: NightSlot, now: Date = israelNow()): 'whenUrgentRowQuiet' | 'whenUrgentRowQuietEarly' | null {
  if (!urgentPushQuiet(now)) return null;
  return urgentRingsInMorning(slot, now) ? 'whenUrgentRowQuiet' : 'whenUrgentRowQuietEarly';
}

/** …Order: to one provider, who sees it in her list. …Job: to whoever it suits, on the board. */
export type QuietNoteKey = 'quietNoteOrder' | 'quietNoteJob';

/**
 * The note that no alerts are sent now (Ofek, 2.1.2027; his words): under the day and hour
 * of a form, once an urgent request is sent and nobody was rung, and on its card.
 *
 *   • Only in the quiet hours.
 *   • Not of a cleaning on a Saturday while alerts about it go out: that Friday from 16:00
 *     to 20:00, and that Saturday from 08:00 to 20:00.
 *   • Of an order to one provider (`her`), only when she would not be rung at this moment;
 *     to one who did not set that she works on Saturdays no alert about a Saturday goes out.
 */
export function quietNoteKey(
  slot: NightSlot | null | undefined,
  now: Date = israelNow(),
  her?: Parameters<typeof ringsNow>[0],
): QuietNoteKey | null {
  if (!quietHours(now)) return null;
  const date = String(slot?.dateStr ?? '');
  const h = now.getHours();
  const today = now.getDay();
  const goesOut = (today === 5 && h >= 16 && h < 20 && daysAhead(date, now) === 1) || (today === 6 && h >= 8 && h < 20 && daysAhead(date, now) === 0);
  if (her === undefined) return goesOut ? null : 'quietNoteJob';
  if (ringsNow(her, now, date, slot?.startTime) || (goesOut && workDaysFromAvailability(her?.availability).includes(6))) return null;
  return 'quietNoteOrder';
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
  // Since it was sent, at each eight in the morning: the quiet ends at no other hour.
  let then = israelNow(new Date(sentMs));
  do {
    if (!quietNoteKey(r, then)) return null;
    then = new Date(then.getFullYear(), then.getMonth(), then.getDate() + (then.getHours() < 8 ? 0 : 1), 8);
  } while (then <= at);
  return quietNoteKey(r, at);
}
