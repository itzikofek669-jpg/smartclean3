/**
 * What is said of the alert of an urgent request at night (30.12.2026): between
 * 20:00 and 08:00 nobody is rung, and one that starts at 09:00 or later rings
 * from 08:00 on, each provider once her own day begins (lib/urgentRequest
 * urgentRingsInMorning). So the words go by the hour chosen. Each answer is a
 * key of the dictionary, null by day.
 *
 * SHARED: byte-identical in the app (lib/urgentNight.ts) and on the website
 * (src/lib/urgentNight.ts). Pure: no Firebase, no React.
 */
import { israelNow, urgentPushQuiet, urgentRingsInMorning } from './urgentRequest';

export interface NightSlot { dateStr?: string; startTime?: string }

/** The line of the "when" card's purple row. `now` is Israel's wall clock (israelNow), here and below. */
export function nightRowKey(slot: NightSlot, now: Date = israelNow()): 'whenUrgentRowQuiet' | 'whenUrgentRowQuietEarly' | null {
  if (!urgentPushQuiet(now)) return null;
  return urgentRingsInMorning(slot, now) ? 'whenUrgentRowQuiet' : 'whenUrgentRowQuietEarly';
}

export type NightAlertKey = 'urgentAlertQuietHours' | 'urgentAlertQuietEarly';

/**
 * The line of the form, before it is sent. None over the correction of a request
 * that somebody was rung for already (`rung`), as on its card (nightWaitKey):
 * they are not rung again.
 */
export function nightFormKey(slot: NightSlot, now: Date = israelNow(), rung = false): NightAlertKey | null {
  if (rung || !urgentPushQuiet(now)) return null;
  return urgentRingsInMorning(slot, now) ? 'urgentAlertQuietHours' : 'urgentAlertQuietEarly';
}

/**
 * What is said once it went out in the quiet hours (urgentAlertOutcome
 * 'quiet-hours'). The server may say so with this device's clock a little behind
 * it or ahead, still by day: then it is the end of the day nearer to it.
 */
export function nightSentKey(slot: NightSlot, now: Date = israelNow()): NightAlertKey {
  let at = now;
  if (!urgentPushQuiet(at)) {
    at = new Date(now);
    if (now.getHours() < 14) at.setHours(7, 59, 0, 0); else at.setHours(20, 0, 0, 0);
  }
  return nightFormKey(slot, at) ?? 'urgentAlertQuietEarly';
}

/**
 * The line of the card of a request that waits, by the moment it was sent. "From
 * 08:00 an alert goes out" is said until then and not after; that nobody is rung
 * for it, for as long as it waits. Not of a corrected one that somebody was rung
 * for already.
 */
export function nightWaitKey(
  r: NightSlot & { createdAt?: unknown; alertedBefore?: unknown } | null | undefined,
  now: Date = new Date(),
): NightAlertKey | null {
  const sentMs = Date.parse(String(r?.createdAt ?? ''));
  if (!r || !Number.isFinite(sentMs)) return null;
  if (Array.isArray(r.alertedBefore) && r.alertedBefore.length) return null;
  const key = nightFormKey(r, israelNow(new Date(sentMs)));
  if (key !== 'urgentAlertQuietHours') return key;
  return urgentPushQuiet(israelNow(now)) && now.getTime() - sentMs < 13 * 3600_000 ? key : null;
}
