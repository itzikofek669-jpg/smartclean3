import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, TouchableOpacity, View } from 'react-native';
import { T } from './LanguageContext';
import { BTN, BTN_TEXT } from './buttonStyles';
import { cancelComing, countComing, setUserBlocked, tellBlocked } from './adminActions';
import { logError } from './logError';
import { trNow } from './trNow';

type Step = 'count' | 'countFailed' | 'ask' | 'busy' | 'done' | 'cancelFailed';

/**
 * Before an account is blocked (24.12.2026): how many cleanings it still has
 * ahead, and whether to call them off and tell the other side, or only to block.
 * With none ahead it is the question there always was. The website's admin page
 * asks the same (components/AdminBlockAsk).
 *
 * The block is written first and stands by itself: cancelling is the server's
 * (worker/notify.js admin_block), and when it does not answer that is said, with
 * a way to try again.
 */
export function AdminBlockAsk({ uid, name, C, onClose, onFailed }: {
  uid: string; name: string;
  C: { card: string; text: string; sub: string; blue: string; border: string; red: string };
  onClose: () => void; onFailed: (e: unknown) => void;
}) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const [step, setStep] = useState<Step>('count');
  const [n, setN] = useState(0);
  const [cancelled, setCancelled] = useState(0);
  const busy = step === 'busy';
  // Not closed while it is being written: the answer belongs on this window.
  const close = () => { if (!busy) onClose(); };

  const count = useCallback(() => {
    countComing(uid).then((c) => { setN(c); setStep('ask'); })
      .catch((err) => { logError('admin:countComing', err); setStep('countFailed'); });
  }, [uid]);
  useEffect(() => { count(); }, [count]);

  const cancelThem = async () => {
    setStep('busy');
    const c = await cancelComing(uid);
    if (c === null) { setStep('cancelFailed'); return; }
    setCancelled(c);
    setStep('done');
  };
  const block = async (withCancel: boolean) => {
    setStep('busy');
    try {
      await setUserBlocked(uid, true);
    } catch (e) {
      onFailed(e);
      onClose();
      return;
    }
    if (withCancel) { await cancelThem(); return; }
    tellBlocked(uid);
    onClose();
  };

  const text = step === 'countFailed' ? trNow('blockCountFailed')
    : step === 'cancelFailed' ? trNow('blockCancelFailed')
    : step === 'done' ? trNow('blockedCancelled', { n: cancelled })
    : n === 0 ? `האם לחסום את ${name}?`
    : trNow(n === 1 ? 'blockAskCancelOne' : 'blockAskCancel', { name, n });
  const button = (label: string, onPress: () => void, look: 'main' | 'line' | 'plain') => (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={onPress}
      style={{ ...BTN,
        backgroundColor: look === 'main' ? C.red : 'transparent',
        borderWidth: look === 'line' ? 1.5 : 0, borderColor: C.border }}
    >
      <T style={{ ...BTN_TEXT, textAlign: 'center', color: look === 'main' ? '#fff' : look === 'line' ? C.text : C.sub }}>{label}</T>
    </TouchableOpacity>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View style={{ width: '100%', maxWidth: 420, backgroundColor: C.card, borderRadius: 16, padding: 20, gap: 10 }}>
          {step === 'count' || busy
            ? <ActivityIndicator color={C.blue} style={{ marginVertical: 16 }} />
            : <T accessibilityLiveRegion="polite" style={{ fontSize: 16, fontWeight: '700', color: C.text, textAlign: 'center', lineHeight: 23, marginBottom: 6 }}>{text}</T>}
          {step === 'ask' && n > 0 && (
            <>
              {button(trNow('blockAndCancel'), () => { void block(true); }, 'main')}
              {button(trNow('blockOnly'), () => { void block(false); }, 'line')}
            </>
          )}
          {step === 'ask' && n === 0 && button('לחסום', () => { void block(false); }, 'main')}
          {step === 'countFailed' && (
            <>
              {button(trNow('tryAgainBtn'), () => { setStep('count'); count(); }, 'main')}
              {button(trNow('blockOnly'), () => { void block(false); }, 'line')}
            </>
          )}
          {step === 'cancelFailed' && button(trNow('tryAgainBtn'), () => { void cancelThem(); }, 'main')}
          {!busy && button(trNow(step === 'done' || step === 'cancelFailed' ? 'closeBtn' : 'cancel'), close, 'plain')}
        </View>
      </View>
    </Modal>
  );
}
