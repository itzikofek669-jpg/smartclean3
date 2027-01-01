import { Alert } from 'react-native';
import type { HoursTakenError } from './herHours';
import { trNow } from './trNow';

/** Her hours are not free for the job she approves (lib/herHours): said as the approval window and the chat always said it. */
export function sayTaken(err: HoursTakenError): void {
  if (err.why === 'blocked') Alert.alert('', trNow('alreadyBookedThenMsg'));
  else Alert.alert(trNow('error'), trNow(err.why === 'booked' ? 'overlapConfirmMsg' : 'overlapCheckFailed'));
}
