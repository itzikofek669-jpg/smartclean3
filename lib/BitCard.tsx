import { doc, onSnapshot } from 'firebase/firestore';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { T } from './LanguageContext';
import { PaySheet } from './PaySheet';
import { bitJobIds, bitJobOf, bitLineAmount, chatRows } from './bitLine';
import { BTN } from './buttonStyles';
import { shapeJob } from './docShape';
import { auth, db } from './firebase';
import { payOffered } from './jobBanner';
import { logError } from './logError';
import { amountDue } from './payWays';
import { settleWords } from './settleWords';
import { trLang, trNow } from './trNow';
import { useNow } from './useNow';

/**
 * The Bit lines of one chat (lib/bitLine): the bookings they are about, live, for
 * both sides; the messages to draw (`rows`); and the payment sheet, opened from a
 * card (`pay`). The sheet is the chat's own and not the card's: a booking called
 * off meanwhile takes its card away, and the sheet is what says so. Draw `sheet`
 * inside the chat's own Modal, which iOS draws it over; beside it, it would not open.
 *
 * `chat`: the chat on screen, '' when none (as in lib/useVoicePlayer). When it
 * closes, or a push turns the window into another one (lib/openChat), the sheet
 * goes with it: it is about the last one's booking.
 */
export function useBitCards(messages: any[], chat: string, onNote?: (msg: string) => void) {
  const [jobs, setJobs] = useState<ReadonlyMap<string, any>>(new Map());
  // The booking the sheet was opened on; it is given the live one.
  const [paying, setPaying] = useState<any>(null);
  useEffect(() => () => setPaying(null), [chat]);
  const ids = bitJobIds(messages).join(',');
  useEffect(() => {
    if (!ids) return;
    const put = (id: string, job: any) => setJobs(cur => new Map(cur).set(id, job));
    const stops = ids.split(',').map(id => onSnapshot(
      doc(db, 'bookings', id),
      // Gone: called off, for a sheet that is open on it (lib/bookingSlot jobGone).
      snap => put(id, snap.exists() ? { ...shapeJob(snap.data()), id: snap.id } : { id, status: 'cancelled' }),
      err => {
        put(id, null);
        // The rules close a cancelled booking to its provider: nothing went wrong.
        if ((err as { code?: string })?.code !== 'permission-denied') logError('bitCard:booking', err);
      },
    ));
    return () => stops.forEach(stop => stop());
  }, [ids]);
  const rows = useMemo(() => chatRows(messages, jobs), [messages, jobs]);
  const sheet = paying ? (
    <PaySheet
      b={jobs.get(paying.id) ?? paying}
      onClose={() => setPaying(null)}
      onMarked={(msg) => { setPaying(null); onNote?.(msg); }}
      // "Ask in the chat" only closes it: this is that chat.
      onChat={() => setPaying(null)}
    />
  ) : null;
  return { rows, jobOf: (m: any) => jobs.get(bitJobOf(m)), pay: setPaying, sheet };
}

/**
 * One Bit line of a chat, by its booking (`job`) as it is now and not by what is
 * written on it: a chat's list has it only when there is something to say
 * (useBitCards `rows`).
 *
 * "Pay" on it opens the payment sheet of its booking, as the banner and the
 * booking's own card do (23.12.2026). Only the payer's, and only while the
 * booking can be paid (lib/jobBanner payOffered). Nothing the card itself carries
 * is opened: either side can write one, with any link (audit 22.11.2026).
 *
 * `selecting`: messages are being picked, and a press on the card is a pick.
 */
export function BitCard({ m, job, selecting = false, onPay }: {
  m: any; job: any; selecting?: boolean;
  /** The payer's own chats; without it, as in the provider's, there is no button. */
  onPay?: (job: any) => void;
}) {
  'use no memo';
  const nowMs = useNow();
  const amount = bitLineAmount(m, job);
  if (amount === null) return null;
  const w = settleWords(trLang());
  const pay = !!onPay && job.clientUid === auth.currentUser?.uid && payOffered(job, new Date(nowMs));
  return (
    <View style={s.card}>
      <T style={s.title}>{trNow('payBit')}</T>
      <T style={[s.amount, !pay && { marginBottom: 0 }]}>₪{amount}</T>
      {pay && (
        <TouchableOpacity style={s.btn} accessibilityRole="button" disabled={selecting} onPress={() => onPay(job)}>
          <T style={s.btnText}>{job.clientPaidAt ? w.payRest(amountDue(job)) : w.pay(amountDue(job))}</T>
        </TouchableOpacity>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card:    { backgroundColor: '#EEF6FF', borderRadius: 14, padding: 14, marginVertical: 4, borderWidth: 1.5, borderColor: '#3B82F6', minWidth: 160, alignItems: 'center' },
  title:   { fontSize: 13, fontWeight: '700', color: '#1D4ED8', marginBottom: 4, textAlign: 'center' },
  amount:  { fontSize: 24, fontWeight: '900', color: '#1D4ED8', marginBottom: 10, textAlign: 'center' },
  btn:     { ...BTN, backgroundColor: '#185FA5', paddingHorizontal: 20 },
  btnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' },
});
