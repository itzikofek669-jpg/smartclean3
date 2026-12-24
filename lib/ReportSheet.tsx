import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, TextInput, TouchableOpacity, View } from 'react-native';
import { addDoc, collection } from 'firebase/firestore';
import { auth, db } from './firebase';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { BTN, BTN_TEXT } from './buttonStyles';
import { logError } from './logError';
import { notify } from './notify';
import { CHAT_WHY, REVIEW_WHY, reportDoc, type ReportAbout, type ReportWhy } from './reportKinds';
import { sendOrSay } from './sendOrSay';
import { trNow } from './trNow';

/**
 * Report a review, or the other side of a chat (24.12.2026): one reason, a few
 * words if wanted, and it is sent. Which review or chat goes with it, so the
 * management does not look for it by a name. The website's twin is
 * components/ReportSheet. Drawn inside the window it opens from: an iPhone
 * refuses a second Modal beside an open one.
 *
 * `onBlock`: "block as well", after a report from a chat.
 */
export function ReportSheet({ about, onClose, onBlock }: { about: ReportAbout; onClose: () => void; onBlock?: () => void }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t: tBase, isRTL } = useLanguage();
  const t = tBase as any;
  const C = useAppColors();
  const [why, setWhy] = useState<ReportWhy | null>(null);
  const [more, setMore] = useState('');
  const [step, setStep] = useState<'ask' | 'busy' | 'failed' | 'sent'>('ask');
  const busy = step === 'busy';
  // Not closed while it is being sent: the answer belongs on this window.
  const close = () => { if (!busy) onClose(); };
  const chat = about.type === 'chat';

  const send = async () => {
    const me = auth.currentUser?.uid;
    if (!why || !me || busy) return;
    setStep('busy');
    try {
      const saved = await sendOrSay(addDoc(collection(db, 'reports'), reportDoc(about, why, more, me, new Date().toISOString())));
      void notify({ event: 'report_filed', reportId: saved.id });
      setStep('sent');
    } catch (err) {
      logError('reportSheet:send', err);
      setStep('failed');
    }
  };

  const button = (label: string, onPress: () => void, look: 'main' | 'line' | 'plain', bg = C.blue) => (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} disabled={busy} style={{ ...BTN, backgroundColor: look === 'main' ? bg : 'transparent', borderWidth: look === 'line' ? 1.5 : 0, borderColor: C.blueBorder }}>
      <T style={{ ...BTN_TEXT, textAlign: 'center', color: look === 'main' ? C.white : look === 'line' ? C.blue : C.textSub }}>{label}</T>
    </TouchableOpacity>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 420, maxHeight: '92%', backgroundColor: C.white, borderRadius: 16, overflow: 'hidden' }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, gap: 8 }}>
            <T accessibilityRole="header" style={{ fontSize: 16, fontWeight: '900', color: C.textDark, textAlign: 'center', marginBottom: 6 }}>
              {chat ? trNow('repChatTitle', { name: about.target }) : t.repReviewTitle}
            </T>
            {step === 'sent' ? (
              <>
                <T accessibilityLiveRegion="polite" style={{ fontSize: 15, fontWeight: '700', color: C.textDark, textAlign: 'center', lineHeight: 22, marginBottom: 6 }}>{chat ? t.repChatSent : t.repReviewSent}</T>
                {!!onBlock && button(t.repAlsoBlock, onBlock, 'line')}
                {button(t.closeBtn, onClose, 'main')}
              </>
            ) : (
              <>
                {(chat ? CHAT_WHY : REVIEW_WHY).map((k) => (
                  <TouchableOpacity key={k} accessibilityRole="button" accessibilityState={{ selected: why === k }} onPress={() => setWhy(k)}
                    style={{ minHeight: 44, justifyContent: 'center', backgroundColor: why === k ? C.blue : C.white, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1.5, borderColor: why === k ? C.blue : C.grayBorder }}>
                    <T style={{ fontSize: 15, fontWeight: '700', color: why === k ? C.white : C.textDark }}>{t[k]}</T>
                  </TouchableOpacity>
                ))}
                <TextInput
                  style={{ backgroundColor: C.white, borderRadius: 10, padding: 12, fontSize: 14, color: C.textDark, borderWidth: 1, borderColor: C.grayBorder, minHeight: 76, textAlignVertical: 'top' }}
                  accessibilityLabel={t.repMore} placeholder={t.repMore} placeholderTextColor={C.textSub} textAlign={isRTL ? 'right' : 'left'}
                  value={more} maxLength={2000} onChangeText={setMore} multiline
                />
                {chat && <T style={{ fontSize: 12, color: C.textSub, lineHeight: 18 }}>{t.repChatNote}</T>}
                {step === 'failed' && <T accessibilityLiveRegion="assertive" style={{ fontSize: 13, fontWeight: '700', color: '#B91C1C', textAlign: 'center' }}>{t.reportSendError}</T>}
                <TouchableOpacity accessibilityRole="button" onPress={() => { void send(); }} disabled={!why || busy} style={{ ...BTN, marginTop: 4, backgroundColor: why ? '#EF4444' : '#94A3B8' }}>
                  <T style={{ ...BTN_TEXT, textAlign: 'center', color: C.white }}>{busy ? '...' : t.reportSubmit}</T>
                </TouchableOpacity>
                {button(t.cancel, close, 'plain')}
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** "Report", at the end of a review somebody else wrote. */
export function ReportReview({ r, cleanerId, cleanerName }: { r: any; cleanerId: string; cleanerName: string }) {
  const { t } = useLanguage();
  const C = useAppColors();
  const [open, setOpen] = useState(false);
  const me = auth.currentUser?.uid;
  // With no id it is one of the demo cards.
  if (!me || !r?.id || r.authorId === me) return null;
  return (
    <>
      <TouchableOpacity accessibilityRole="button" hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }} onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
        <T style={{ fontSize: 12, fontWeight: '700', color: C.textSub, textDecorationLine: 'underline' }}>{(t as any).repLink}</T>
      </TouchableOpacity>
      {open && <ReportSheet onClose={() => setOpen(false)}
        about={{ type: 'review', target: cleanerName, targetUid: String(r.authorId || ''), cleanerId, reviewId: String(r.id) }} />}
    </>
  );
}
