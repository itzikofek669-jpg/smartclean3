/**
 * "נשלחה אליך בקשת תשלום ב-Bit על ₪270" (Ofek, 24.12.2026): she sent it from her
 * own Bit or PayBox, and the client only approves it there. "Pay" beside it was an
 * offer to pay twice. One piece for the banner and for the payment sheet, so the
 * two never say different things. The website's is components/PayAsked.tsx.
 *
 * It opens the app itself: never her personal link, which starts another payment,
 * and nothing is copied. "I paid" is the sheet's own question and save.
 */
import React, { useState } from 'react';
import { Linking, TouchableOpacity, View, type TextStyle, type ViewStyle } from 'react-native';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { logError } from './logError';
import { askAddress, type PayAsked as Asked } from './payWays';
import { payLook } from './settleParts';
import { settleWords } from './settleWords';

export interface PayAskedProps {
  /** The request that stands: lib/payWays askedNow. */
  asked: Asked;
  /** On the banner: its card's own styles and text colour (lib/ClientJobBanner). Left out: in the payment sheet. */
  banner?: { look: Record<'steps' | 'step' | 'stepOpen' | 'stepPlain' | 'foot', ViewStyle> & Record<'left' | 'stepText' | 'link' | 'hint', TextStyle>; text: string };
  /** The sheet's question is up, in the place of the two buttons under "open Bit". */
  asking?: boolean;
  /** "I paid" is being saved. */
  busy?: boolean;
  onPaid: () => void;
  onOther: () => void;
}

export function PayAsked({ asked, banner, asking = false, busy = false, onPaid, onOther }: PayAskedProps) {
  const C = useAppColors();
  const { lang } = useLanguage();
  const w = settleWords(lang);
  const [openFailed, setOpenFailed] = useState(false);
  const words = w.askedLine(asked.way, asked.amount);
  const open = () => {
    setOpenFailed(false);
    Linking.openURL(askAddress(asked.way)!).catch(() => { logError('payAsked:open', new Error(`did not open: ${asked.way}`)); setOpenFailed(true); });
  };

  if (banner) {
    const { look: s, text } = banner;
    return (
      <>
        <T style={[s.left, { color: text }]}>{words}</T>
        {/* A press between the buttons stays here, as on the rest of the card. */}
        <View onStartShouldSetResponder={() => true}>
          <View style={s.steps}>
            <TouchableOpacity activeOpacity={0.85} accessibilityRole="button" onPress={open} style={[s.step, s.stepOpen]}>
              <T style={[s.stepText, { color: '#fff' }]}>{w.openApp(asked.way)}</T>
            </TouchableOpacity>
            <TouchableOpacity activeOpacity={0.85} accessibilityRole="button" onPress={onPaid} style={[s.step, s.stepPlain]}>
              <T style={[s.stepText, { color: '#185FA5' }]}>{w.iPaid}</T>
            </TouchableOpacity>
          </View>
          {openFailed && <T accessibilityLiveRegion="polite" style={[s.hint, { color: '#B91C1C' }]}>{w.openFailed}</T>}
          <View style={s.foot}>
            <TouchableOpacity accessibilityRole="button" onPress={onOther} hitSlop={{ top: 8, bottom: 10, left: 10, right: 10 }}>
              <T style={s.link}>{w.askedOther}</T>
            </TouchableOpacity>
          </View>
        </View>
      </>
    );
  }
  const { quiet, line, note, wayBtn, wayText, mainBtn, mainText } = payLook(C);
  return (
    <>
      <View style={note}><T style={{ ...line, textAlign: 'center' }}>{words}</T></View>
      <TouchableOpacity activeOpacity={0.85} accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={open} style={wayBtn(true)}>
        <T style={wayText(true)}>{w.openApp(asked.way)}</T>
      </TouchableOpacity>
      {openFailed && <View style={{ ...note, backgroundColor: '#FEF2F2' }}><T accessibilityLiveRegion="polite" style={{ ...line, color: '#991B1B' }}>{w.openFailed}</T></View>}
      {!asking && (
        <>
          <TouchableOpacity accessibilityRole="button" onPress={onPaid} style={{ ...mainBtn, marginTop: 14 }}>
            <T style={mainText}>{w.iPaid}</T>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={onOther} hitSlop={{ top: 4, bottom: 4 }} style={{ alignItems: 'center', paddingVertical: 10, marginTop: 6 }}>
            <T style={quiet}>{w.askedOther}</T>
          </TouchableOpacity>
        </>
      )}
    </>
  );
}

export default PayAsked;
