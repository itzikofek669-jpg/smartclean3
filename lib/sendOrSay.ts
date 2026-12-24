import { Alert } from 'react-native';
import { withSlowNotice } from './slowAnswer';
import { SAVE_WAIT_MS } from './statusChange';
import { trNow } from './trNow';

/**
 * A save of something that is no booking: free hours, the diary, a report, a photo
 * (24.12.2026). With no reception it stood on "saving" for good, with no word. Said
 * once after SAVE_WAIT_MS, and the button stays off: the write is still on its way,
 * and a second press would make a second one. As on the website (lib/unsent).
 */
export const sendOrSay = <R,>(work: Promise<R>): Promise<R> =>
  withSlowNotice(SAVE_WAIT_MS, work, () => Alert.alert('', trNow('saveNoNet')));
