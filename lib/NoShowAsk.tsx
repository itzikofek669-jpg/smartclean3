/**
 * "הניקיון לא התקיים?" on the booking's own card, and its question (lib/jobBanner
 * mayBeNoShow says when). On the home screen's banner until 1.1.2027, which is gone by
 * the next day. Nothing is sent to her. A transaction, so offline it is refused and
 * said, not left waiting. The website's is components/NoShowAsk.tsx.
 */
import React, { useRef, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { doc, runTransaction } from 'firebase/firestore';
import { bs } from './ClientJobBanner';
import { db } from './firebase';
import { T, useAppColors } from './LanguageContext';
import { logError } from './logError';
import { settleWords } from './settleWords';

export function NoShowAsk({ b, lang }: { b: any; lang: string }) {
  const C = useAppColors();
  const w = settleWords(lang);
  const [at, setAt] = useState<'closed' | 'ask' | 'saving' | 'failed'>('closed');
  const saving = useRef(false);

  const mark = async () => {
    if (saving.current) return;
    saving.current = true;
    setAt('saving');
    try {
      await runTransaction(db, async (tx) => { tx.update(doc(db, 'bookings', b.id), { clientNoShowAt: new Date().toISOString() }); });
      setAt('closed'); // this goes with the booking's new field
    } catch (err) {
      logError('noShowAsk:mark', err);
      setAt('failed');
    }
    saving.current = false;
  };

  const btn = (label: string, look: object, color: string, act: () => void) => (
    <TouchableOpacity accessibilityRole="button" disabled={at === 'saving'} onPress={act} hitSlop={{ top: 4, bottom: 4 }} style={[bs.step, look, at === 'saving' && { opacity: 0.6 }]}>
      <T style={[bs.stepText, { color }]}>{label}</T>
    </TouchableOpacity>
  );
  return (
    <View>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: at !== 'closed' }} disabled={at === 'saving'}
        onPress={() => setAt(at === 'closed' ? 'ask' : 'closed')} hitSlop={{ top: 8, bottom: 10, left: 10, right: 10 }} style={{ alignSelf: 'flex-end' }}>
        <T style={[bs.link, { color: C.textSub, fontWeight: '600' }]}>{w.noShow}</T>
      </TouchableOpacity>
      {at !== 'closed' && (
        <View style={{ marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.blueBorder }}>
          <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '700', lineHeight: 20, textAlign: 'right', color: C.textDark }}>{w.noShowAsk}</T>
          <View style={[bs.steps, { marginTop: 4 }]}>
            {btn(w.noShowYes, bs.stepOpen, '#fff', mark)}
            {btn(w.back, bs.stepPlain, '#185FA5', () => setAt('closed'))}
          </View>
          {at === 'failed' && <T accessibilityLiveRegion="polite" style={{ fontSize: 13, fontWeight: '700', textAlign: 'right', color: '#B91C1C', marginTop: 2 }}>{w.markFailed}</T>}
        </View>
      )}
    </View>
  );
}

export default NoShowAsk;
