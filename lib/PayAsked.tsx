/**
 * "נשלחה אליך בקשת תשלום ב-Bit על ₪270" (Ofek, 24.12.2026): she sent it from her
 * own Bit or PayBox, and the client only approves it there. "Pay" beside it was an
 * offer to pay twice. The payment sheet opens on it, from wherever "pay" was pressed;
 * it stood on the home screen's banner as well until 1.1.2027. The website's is
 * components/PayAsked.tsx.
 *
 * It opens the app itself: never her personal link, which starts another payment,
 * and nothing is copied. "I paid" is the sheet's own question and save.
 */
import React, { useState } from 'react';
import { Linking, TouchableOpacity, View } from 'react-native';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { logError } from './logError';
import { askAddress, type PayAsked as Asked } from './payWays';
import { payLook } from './settleParts';
import { settleWords } from './settleWords';

export interface PayAskedProps {
  /** The request that stands: lib/payWays askedNow. */
  asked: Asked;
  /** The sheet's question is up, in the place of the two buttons under "open Bit". */
  asking?: boolean;
  /** "I paid" is being saved. */
  busy?: boolean;
  onPaid: () => void;
  onOther: () => void;
}

export function PayAsked({ asked, asking = false, busy = false, onPaid, onOther }: PayAskedProps) {
  const C = useAppColors();
  const { lang } = useLanguage();
  const w = settleWords(lang);
  const [openFailed, setOpenFailed] = useState(false);
  const words = w.askedLine(asked.way, asked.amount);
  const open = () => {
    setOpenFailed(false);
    Linking.openURL(askAddress(asked.way)!).catch(() => { logError('payAsked:open', new Error(`did not open: ${asked.way}`)); setOpenFailed(true); });
  };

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
