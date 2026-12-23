import { doc, onSnapshot } from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { T } from './LanguageContext';
import { PaySheet } from './PaySheet';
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
 * Bit's own address, bare: what a booking's line in the chat carries, as the
 * rules ask of it. Not opened from here since 23.12.2026 — it is Bit's
 * marketing page. The links used to carry ?amount=…&phone=…, which Bit never
 * took: every one of them opened the bank's "page not available" (checked
 * 20.12.2026). The card says the amount.
 */
export const BIT_URL = 'https://www.bitpay.co.il/';

/** The booking a Bit card is about: a document id, nothing else. */
const jobIdOf = (id: unknown): string => (typeof id === 'string' && /^[\w-]{1,200}$/.test(id) ? id : '');

/**
 * The line a booking paid with Bit leaves in the chat. It carries an amount and
 * no `text`, so every chat but the provider card's own drew it as an empty
 * bubble — the client could not pay from "Messages", the provider saw a blank
 * line under the booking (found 20.12.2026).
 *
 * "Pay" on it opens the payment sheet of its booking, as the banner and the
 * booking's own card do (23.12.2026). Only the payer's, and only while the
 * booking — read live, nothing is said before it is here — can be paid
 * (lib/jobBanner payOffered). Nothing the card itself carries is opened: either
 * side can write one, with any link (audit 22.11.2026). The sheet is a Modal
 * inside the chat's own, which iOS draws over it; beside it, it would not open.
 *
 * `follow`: false for an old card in a long chat — each one followed is a read.
 * `selecting`: messages are being picked, and a press on the card is a pick.
 */
export function BitCard({ m, mine, follow = true, selecting = false, onNote }: {
  m: { amount?: unknown; bookingId?: unknown }; mine: boolean; follow?: boolean; selecting?: boolean;
  /** "Marked as paid": the chat's own line says it (lib/NoteToast), as on the website. */
  onNote?: (msg: string) => void;
}) {
  'use no memo';
  const jobId = mine && follow ? jobIdOf(m.bookingId) : '';
  const [job, setJob] = useState<any>(null);
  // The booking the sheet was opened on; it is given the live one (`job`).
  const [paying, setPaying] = useState<any>(null);
  const nowMs = useNow();
  useEffect(() => {
    if (!jobId) return;
    return onSnapshot(
      doc(db, 'bookings', jobId),
      snap => setJob(snap.exists() ? { ...shapeJob(snap.data()), id: snap.id } : null),
      err => { logError('bitCard:booking', err); setJob(null); },
    );
  }, [jobId]);

  const w = settleWords(trLang());
  const pay = !!jobId && !!job && job.id === jobId && job.clientUid === auth.currentUser?.uid && payOffered(job, new Date(nowMs));
  return (
    <View style={s.card}>
      <T style={s.title}>{trNow('payBit')}</T>
      <T style={[s.amount, !pay && { marginBottom: 0 }]}>₪{Number(m.amount) || 0}</T>
      {pay && (
        <TouchableOpacity style={s.btn} accessibilityRole="button" disabled={selecting} onPress={() => setPaying(job)}>
          <T style={s.btnText}>{job.clientPaidAt ? w.payRest(amountDue(job)) : w.pay(amountDue(job))}</T>
        </TouchableOpacity>
      )}
      {paying && (
        <PaySheet
          b={job?.id === paying.id ? job : paying}
          onClose={() => setPaying(null)}
          onMarked={(msg) => { setPaying(null); onNote?.(msg); }}
          // "Ask in the chat" only closes it: this is that chat.
          onChat={() => setPaying(null)}
        />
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
