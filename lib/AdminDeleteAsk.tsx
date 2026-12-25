import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, TouchableOpacity, View } from 'react-native';
import { T } from './LanguageContext';
import { BTN, BTN_TEXT } from './buttonStyles';
import { countComing, deleteUser } from './adminActions';
import { deleteAskText, deletedText, type Deleted } from './adminBlock';
import { logError } from './logError';
import { trNow } from './trNow';

type Step = 'count' | 'countFailed' | 'ask' | 'busy' | Deleted;

/**
 * Before an account is deleted (24.12.2026): how many cleanings it still has ahead,
 * and that they will be called off. All of it is the server's (the website's
 * worker/notify.js admin_delete); pressed again, it goes on from where it stopped.
 * The website's admin page asks the same (components/AdminDeleteAsk).
 */
export function AdminDeleteAsk({ uid, name, C, onClose }: {
  uid: string; name: string;
  C: { card: string; text: string; sub: string; blue: string; border: string; red: string };
  onClose: () => void;
}) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const [step, setStep] = useState<Step>('count');
  const [n, setN] = useState(0);
  const wait = step === 'count' || step === 'busy';
  // Not closed while it is being done: the answer belongs on this window.
  const close = () => { if (step !== 'busy') onClose(); };

  const count = useCallback(() => {
    countComing(uid).then((c) => { setN(c); setStep('ask'); })
      .catch((err) => { logError('admin:countComing', err); setStep('countFailed'); });
  }, [uid]);
  useEffect(() => { count(); }, [count]);
  const remove = () => { setStep('busy'); void deleteUser(uid).then(setStep); };

  const button = (label: string, onPress: () => void, main?: boolean) => (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} style={{ ...BTN, backgroundColor: main ? C.red : 'transparent' }}>
      <T style={{ ...BTN_TEXT, textAlign: 'center', color: main ? '#fff' : C.sub }}>{label}</T>
    </TouchableOpacity>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View style={{ width: '100%', maxWidth: 420, backgroundColor: C.card, borderRadius: 16, padding: 20, gap: 10 }}>
          {wait
            ? <ActivityIndicator color={C.blue} style={{ marginVertical: 16 }} />
            : <T accessibilityLiveRegion="polite" style={{ fontSize: 16, fontWeight: '700', color: C.text, textAlign: 'center', lineHeight: 23, marginBottom: 6 }}>
                {step === 'countFailed' ? trNow('blockCountFailed') : step === 'ask' ? deleteAskText(name, n) : deletedText(step)}
              </T>}
          {step === 'ask' && button('מחיקה', remove, true)}
          {step === 'countFailed' && button(trNow('tryAgainBtn'), () => { setStep('count'); count(); }, true)}
          {typeof step === 'object' && step.state === 'failed' && button(trNow('tryAgainBtn'), remove, true)}
          {step !== 'busy' && button(trNow(typeof step === 'object' ? 'closeBtn' : 'cancel'), close)}
        </View>
      </View>
    </Modal>
  );
}
