import { auth } from './firebase';
import { blockWith } from './chatBlock';
import { formatJobDate } from './jobUtils';
import { logError } from './logError';
import { notify } from './notify';
import { sendChatLine } from './sendChatLine';
import { trNow } from './trNow';

/**
 * Once an approval was saved: the push, and a line in the client's chat. From
 * wherever she approved — the approval in the chat itself sent the push alone
 * (24.12.2026) — and on the website the same (src/lib/chat.ts tellApproved).
 * Never throws: the booking is approved whatever becomes of these.
 */
export async function tellApproved(b: any): Promise<void> {
  const myUid = auth.currentUser?.uid;
  if (!b?.id || !myUid) return;
  // The server reads the booking after the write, so the day and hour in the push
  // are the ones that were saved; it drops a second one for the same booking.
  void notify({ event: 'booking_confirmed', bookingId: b.id });
  // Nothing is written between two with a block between them (lib/chatBlock): the push is the word.
  if (!b.clientUid || blockWith(b.clientUid) !== 'none') return;
  try {
    // One line for an approval, however often it is told: at a fixed id.
    await sendChatLine({
      id: `approved_${b.id}`, myUid, myName: '', otherUid: b.clientUid, otherName: '',
      // The date as people write it, 29/12/2026, and not as it is stored (24.12.2026).
      text: trNow('approvedMsg', { date: formatJobDate(String(b.bookingDate || '')), time: b.startTime || '' }), auto: true,
    });
  } catch (err) { logError('tellApproved', err); }
}

/**
 * She offered another hour for a request she has not approved (24.12.2026): the
 * push says so, and the booking's card holds the answer. In the chat as well, for
 * a client whose app is too old to show it there. One line an offer, at its key;
 * as the website's (src/lib/chat.ts). Never throws.
 */
export async function tellOffered(b: { clientUid?: string }, key: string, date: string, time: string): Promise<void> {
  const myUid = auth.currentUser?.uid;
  if (!myUid || !b.clientUid || blockWith(b.clientUid) !== 'none') return;
  try {
    await sendChatLine({
      id: `offer_${key}`, myUid, myName: '', otherUid: b.clientUid, otherName: '',
      text: trNow('rqChatLine', { date: formatJobDate(date), time }), auto: true,
    });
  } catch (err) { logError('tellOffered', err); }
}
