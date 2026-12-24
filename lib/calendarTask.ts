/**
 * Take a cancelled cleaning out of the device calendar, and move one that was
 * given another time, without the app being opened.
 *
 * The device calendar can only be written by a process on that device holding
 * calendar permission — no server can reach into it. So a cancellation reached
 * the other party's calendar only when they next opened the app, and until then
 * their phone still showed a confirmed cleaning, with its alarm. A cancellation
 * made on the website cleared nobody's calendar at all, because a browser has no
 * access to one either.
 *
 * A data-only push (sent with the cancellation push by the notification
 * server, the website repo's worker/notify.js) wakes this task and it does
 * the removal. Limits worth knowing, because
 * this is an improvement and not a guarantee:
 *
 *   • Android runs this reliably in the background, but Doze and the aggressive
 *     battery managers some vendors ship can delay or drop it.
 *   • iOS throttles silent pushes and does not deliver them at all while the app
 *     is force-quit from the app switcher.
 *
 * In both cases the existing on-launch sync is still there and still catches
 * whatever the push missed. Nothing here replaces it.
 *
 * The task must be DEFINED at module scope and this module imported for its side
 * effect before any notification is handled — see app/_layout.tsx. Defining it
 * inside a component would register it too late in a cold background start.
 */
import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import { removeBookingFromCalendar, moveInCalendar } from './calendarSync';
import { readCalendarRemovals, readBookingMoves, extractPushData } from './calendarPush';
import { dropDayBefore, moveDayBefore } from './dayBeforeReminder';
import { logError } from './logError';

export const CALENDAR_PUSH_TASK = 'calendar-remove-on-cancel';

TaskManager.defineTask(CALENDAR_PUSH_TASK, async ({ data, error }) => {
  if (error) {
    logError('calendarTask:delivery', error);
    return;
  }
  const push = extractPushData(data);
  // Several at once for visits of a regular cleaning called off together.
  const removals = readCalendarRemovals(push);
  // The phone's own "cleaning tomorrow" is not left to ring for a day the
  // cleaning was moved from, or for one that was called off (23.12.2026). First:
  // the calendar below may take its time, or be refused.
  const moves = readBookingMoves(push);
  for (const move of moves) await moveDayBefore(move);
  for (const removal of removals) await dropDayBefore(removal.bookingId);
  // The events of an approved move go to the new time now: until the app was
  // next opened the phone's calendar held the old one, alarm and all (24.12.2026).
  if (moves.length) await moveInCalendar(moves);
  // Not for us — a chat push, a broadcast, anything else. Silence is correct.
  for (const removal of removals) {
    try {
      // The uid comes from the payload rather than from auth.currentUser: this
      // runs in a fresh JS context where auth persistence has not been restored,
      // so currentUser is null for a moment and the stored event ids are keyed
      // per user. Reading it anyway would look like a clean no-op while the entry
      // stayed in the calendar.
      await removeBookingFromCalendar(removal.bookingId, undefined, { uid: removal.uid });
    } catch (err) {
      logError('calendarTask:remove', err);
    }
  }
});

/**
 * Ask the OS to deliver background notifications to the task above.
 *
 * Safe to call repeatedly. Failure is not worth surfacing to the user: it costs
 * the promptness of the removal, not the removal itself, which the on-launch
 * sync still performs.
 */
export async function registerCalendarPushTask(): Promise<void> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(CALENDAR_PUSH_TASK)) return;
    await Notifications.registerTaskAsync(CALENDAR_PUSH_TASK);
  } catch (err) {
    logError('calendarTask:register', err);
  }
}
