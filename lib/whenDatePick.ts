/**
 * "תאריך אחר" on the home screen's "when" card (Ofek, 22.12.2026): a day picked
 * in its calendar no longer turns the card on. "ניקיון בזמן שלך" opens on that
 * day straight away, with the start and the length worked out here — the
 * client changes them in the form, where they are now the first row.
 *
 * Pure, so it can be tested (test/whenDatePick.test.mjs). The website's card
 * opens its post window on the same day, hour and length — KEEP THE TWO IN STEP.
 */

/** The start a picked day opens on, when that day allows it. */
export const DATE_PICK_HOUR = 10;
/** And its length, while no number of rooms is remembered (lib/homeRooms). */
export const DATE_PICK_HOURS = 2;

/**
 * The start hour and the length for a calendar day.
 *
 * `range` is the day's board range (the card's whenRangeOf for a calendar day:
 * 06:00–20:00, today from its first whole hour at least half an hour ahead).
 * Every day, today included, opens on 10:00 moved into that range, so today is
 * on its first open hour only once 10:00 has passed. Until 22.12.2026 today
 * always opened on its first hour: at 07:40 the app said 09:00 and the website
 * (calendarPostStart, the same clamp with no case for today) said 10:00.
 * The length is two hours, or what the rooms the client pressed last fill in
 * (`hours`, 23.12.2026), and start + length never runs past midnight: with the
 * last start at 20:00 the longest of those, five hours, opens as four.
 */
export function datePickStart(range: { lo: number; hi: number }, hours: number = DATE_PICK_HOURS): { h: number; n: number } {
  const h = Math.min(range.hi, Math.max(range.lo, DATE_PICK_HOUR));
  const n = Math.max(1, Math.min(hours, Math.floor(24 - h)));
  return { h, n };
}

/** Said of a piece of the screen: where its top is in the window, and how high it is. */
interface Measured { measureInWindow: (say: (x: number, y: number, width: number, height: number) => void) => void }

/**
 * The day was chosen and the card grew: in large letters, on a small phone or under the
 * banner of a cleaning, the purple row it leads to came below the screen, and nobody knew
 * that it was there (1.1.2027). The list goes up by what is missing of it, and stays where
 * it is when all of the row is seen. The website's is WhenCard's scrollIntoView.
 */
export function bringUp(row: Measured | null, list: Measured | null | undefined, scrolled: number, scrollTo: (offset: number) => void): void {
  row?.measureInWindow((_x, y, _w, height) => list?.measureInWindow((_lx, top, _lw, high) => {
    const below = y + height + 10 - (top + high);
    if (height > 0 && high > 0 && below > 0) scrollTo(scrolled + below);
  }));
}
