import { auth } from './firebase';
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
  if (!b.clientUid) return;
  try {
    // One line for an approval, however often it is told: at a fixed id.
    await sendChatLine({
      id: `approved_${b.id}`, myUid, myName: '', otherUid: b.clientUid, otherName: '',
      text: trNow('approvedMsg', { date: b.bookingDate || '', time: b.startTime || '' }), auto: true,
    });
  } catch (err) { logError('tellApproved', err); }
}
