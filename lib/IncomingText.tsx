import React from 'react';
import { Alert, TouchableOpacity, View, type StyleProp, type TextStyle } from 'react-native';
import { T, useLanguage } from './LanguageContext';
import { useAutoTranslation, wantsTranslation } from './chatTranslate';
import { setTranslateConsent, useTranslateConsent } from './translateConsent';
import { translator } from './translateMessage';

/**
 * A message the other side wrote, in every chat of the app: in the reader's
 * language when it came in another alphabet (lib/chatTranslate, Ofek
 * 20.12.2026), with the original a tap away.
 *
 * The first time it offers: the message leaves for another company to be
 * translated, so she is told which and agrees once (Apple 5.1.2(i)). From then
 * on it is automatic, and the profile turns it off.
 *
 * `recent`: among its chat's last TRANSLATE_LAST messages, which are translated
 * on their own; an older one waits for a tap.
 */
export function IncomingText({ chatId, messageId, text, recent, style, spoken }: {
  chatId: string; messageId: string; text: string; recent: boolean; style: StyleProp<TextStyle>;
  /** The words on screen as a screen reader says them: with who wrote them (lib/chatAria). */
  spoken?: (shown: string) => string;
}) {
  const { t: tBase, lang } = useLanguage();
  const t = tBase as any;
  const agreed = useTranslateConsent(wantsTranslation(text, lang));
  const { shown, note, press } = useAutoTranslation(translator, chatId, messageId, text, lang, agreed, recent);
  if (!note) return <T style={style} accessibilityLabel={spoken?.(shown)}>{shown}</T>;

  const ask = () => Alert.alert(t.trTitle, t.trAskBody, [
    { text: t.trAskNo, style: 'cancel' },
    { text: t.trAskYes, onPress: () => { setTranslateConsent(true).catch(() => Alert.alert(t.error)); } },
  ]);
  const label = {
    ask: t.translateBtn,
    translate: t.translateBtn,
    waiting: t.trWaiting,
    none: t.trNone,
    translated: `${t.translatedAuto} · ${t.showOriginal}`,
    original: t.showTranslation,
  }[note];
  const line: StyleProp<TextStyle> = [style, { opacity: 0.85, fontSize: 11, lineHeight: 15, fontWeight: '700', marginTop: 4 }];
  return (
    <View>
      <T style={style} accessibilityLabel={spoken?.(shown)}>{shown}</T>
      {note === 'waiting' || note === 'none'
        ? <T style={line}>{label}</T>
        : (
          <TouchableOpacity onPress={note === 'ask' ? ask : press} hitSlop={10} accessibilityRole="button">
            <T style={[line, { textDecorationLine: 'underline' }]}>{label}</T>
          </TouchableOpacity>
        )}
    </View>
  );
}
