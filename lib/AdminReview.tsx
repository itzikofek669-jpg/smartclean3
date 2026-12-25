import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, TouchableOpacity, View } from 'react-native';
import { doc, getDocFromServer } from 'firebase/firestore';
import { db } from './firebase';
import { T } from './LanguageContext';
import { BTN, BTN_SM, BTN_TEXT } from './buttonStyles';
import { deleteReview } from './adminActions';
import { reviewDate, shapeReview } from './docShape';
import { logError } from './logError';
import { reviewDeleteAsk, reviewGoneText, type ReviewGone } from './reportKinds';
import { SAVE_WAIT_MS } from './statusChange';
import { trNow } from './trNow';
import { within } from './within';

type Colors = { card: string; text: string; sub: string; blue: string; border: string; red: string };

/**
 * An admin deletes a review (24.12.2026). The server does it, and works the
 * rating, the count and the level out again (the website's worker/notify.js
 * admin_review_delete). The website's admin page asks the same (components/AdminReview).
 */
export function AdminReviewDelete({ review, C, onClose }: {
  review: { cleanerId: string; reviewId: string; name: string; reportId?: string }; C: Colors; onClose: () => void;
}) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const [step, setStep] = useState<'ask' | 'busy' | ReviewGone>('ask');
  const busy = step === 'busy';
  const answer = typeof step === 'object' ? step : null;
  // Not closed while it is being done: the answer belongs on this window.
  const close = () => { if (!busy) onClose(); };
  const remove = () => { setStep('busy'); void deleteReview(review).then(setStep); };
  const button = (label: string, onPress: () => void, main?: boolean) => (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} style={{ ...BTN, backgroundColor: main ? C.red : 'transparent' }}>
      <T style={{ ...BTN_TEXT, textAlign: 'center', color: main ? '#fff' : C.sub }}>{label}</T>
    </TouchableOpacity>
  );
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View style={{ width: '100%', maxWidth: 420, backgroundColor: C.card, borderRadius: 16, padding: 20, gap: 10 }}>
          {busy
            ? <ActivityIndicator color={C.blue} style={{ marginVertical: 16 }} />
            : <T accessibilityLiveRegion="polite" style={{ fontSize: 16, fontWeight: '700', color: C.text, textAlign: 'center', lineHeight: 23, marginBottom: 6 }}>
                {answer ? reviewGoneText(answer) : reviewDeleteAsk(review.name)}
              </T>}
          {step === 'ask' && button('מחיקת הביקורת', remove, true)}
          {answer?.state === 'failed' && button(trNow('tryAgainBtn'), remove, true)}
          {!busy && button(trNow(answer ? 'closeBtn' : 'cancel'), close)}
        </View>
      </View>
    </Modal>
  );
}

type Shown = { stars: number; text: string; authorName: string; at: string };

/** The review a report is about: as it stands, or the copy the server kept of one that was deleted. */
export function ReportedReview({ report, C }: { report: any; C: Colors }) {
  const cleanerId = String(report.cleanerId || ''); const reviewId = String(report.reviewId || '');
  const [live, setLive] = useState<Shown | 'loading' | 'gone' | 'failed'>('loading');
  const [asking, setAsking] = useState(false);
  const kept = report.removedReview as Shown | undefined;
  // One that was handled is not read again: its card is only a record.
  const read = !kept && !report.resolved && !!cleanerId && !!reviewId;
  useEffect(() => {
    if (!read) return undefined;
    let on = true;
    within(SAVE_WAIT_MS, getDocFromServer(doc(db, 'users', cleanerId, 'reviews', reviewId))).then((snap) => {
      if (!on) return;
      const r = shapeReview(snap.data() ?? {}) as Record<string, unknown>;
      const word = (v: unknown) => (typeof v === 'string' ? v : '');
      setLive(snap.exists() ? { stars: Number(r.stars) || 0, text: word(r.text), authorName: word(r.authorName) || word(r.name) || word(r.clientName), at: reviewDate(r)?.toISOString() ?? '' } : 'gone');
    }).catch((err) => { logError('admin:review', err); if (on) setLive('failed'); });
    return () => { on = false; };
  }, [read, cleanerId, reviewId]);

  const r = kept ?? (typeof live === 'object' ? live : null);
  const day = r?.at ? new Date(r.at) : null;
  const small = { fontSize: 12, color: C.sub, textAlign: 'right' as const };
  return (
    <View style={{ gap: 8, marginBottom: 10 }}>
      {!!r && (
        <View style={{ borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 10, gap: 4 }}>
          <T accessibilityLabel={`★ ${r.stars}`} style={{ fontSize: 13, color: '#B45309', textAlign: 'right' }}>{'★'.repeat(r.stars) + '☆'.repeat(5 - r.stars)}</T>
          {!!r.text && <T style={{ fontSize: 13, color: C.text, lineHeight: 20, textAlign: 'right' }}>{r.text}</T>}
          <T style={small}>{kept ? 'נמחקה. ' : ''}נכתבה על ידי {r.authorName || 'לקוח'}{day && !Number.isNaN(day.getTime()) ? `, ${day.toLocaleDateString('he-IL')}` : ''}</T>
        </View>
      )}
      {!kept && read && live === 'gone' && <T style={small}>הביקורת כבר לא קיימת.</T>}
      {!kept && read && live === 'failed' && <T style={small}>הביקורת לא נטענה.</T>}
      {read && (typeof live === 'object' || live === 'failed') && (
        <TouchableOpacity accessibilityRole="button" onPress={() => setAsking(true)} style={{ ...BTN_SM, borderWidth: 1, borderColor: C.red }}>
          <T style={{ fontSize: 13, fontWeight: '800', color: C.red }}>מחיקת הביקורת</T>
        </TouchableOpacity>
      )}
      {asking && <AdminReviewDelete C={C} review={{ cleanerId, reviewId, name: String(report.target || ''), reportId: report.id }} onClose={() => setAsking(false)} />}
    </View>
  );
}
