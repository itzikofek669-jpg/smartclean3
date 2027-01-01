import { Alert } from 'react-native';
import type { HoursTakenError } from './herHours';
import { trNow } from './trNow';

/** Her hours are not free for the job she approves (lib/herHours). Her own block is said as that, and not as a job she has (2.1.2027). */
export function sayTaken(err: HoursTakenError): void {
  if (err.why === 'blocked') Alert.alert('', trNow('hoursBlockedMsg'));
  else Alert.alert(trNow('error'), trNow(err.why === 'booked' ? 'overlapConfirmMsg' : 'overlapCheckFailed'));
}
