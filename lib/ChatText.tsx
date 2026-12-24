import React from 'react';
import { Alert, Clipboard, Linking, type StyleProp, type TextStyle } from 'react-native';
import { T, useAppColors } from './LanguageContext';
import { chatParts } from './chatLinks';
import { logError } from './logError';
import { settleWords } from './settleWords';
import { trLang, trNow } from './trNow';

/**
 * The words of a message, in every chat of the app: a web address and a phone number
 * in them are pressed (lib/chatLinks), and holding a finger on a message copies it
 * (24.12.2026). As on the website.
 *
 * `copy`: the message as it was written, when what is on screen is its translation.
 * `onHold` and `onTap` are of a chat that picks messages (app/messages.tsx): there the
 * row itself hears the rest of the message, and a link has to pass its own on.
 */
export function ChatText({ text, copy = text, style, accessibilityLabel, onHold, onTap }: {
  text: string; copy?: string; style: StyleProp<TextStyle>; accessibilityLabel?: string;
  onHold?: () => void; onTap?: () => void;
}) {
  const hold = onHold ?? (() => {
    const w = settleWords(trLang());
    Alert.alert('', copy, [{ text: trNow('cancel'), style: 'cancel' }, { text: w.copy, onPress: () => Clipboard.setString(copy) }]);
  });
  const parts = chatParts(text);
  return (
    <T style={style} accessibilityLabel={accessibilityLabel} onLongPress={onHold ? undefined : hold}>
      {!parts.some((p) => p.url) ? text : parts.map((p, i) => (p.url ? (
        // The two signs hold a number together, left to right, inside a line of Hebrew.
        <T key={i} style={{ textDecorationLine: 'underline' }} accessibilityRole="link" onLongPress={hold}
          onPress={onTap ?? (() => { Linking.openURL(p.url!).catch((err) => logError('chat:link', err)); })}>{`\u2066${p.text}\u2069`}</T>
      ) : <T key={i}>{p.text}</T>))}
    </T>
  );
}

/** In place of the writing line: the account on the other side was deleted (lib/useChatMessages `gone`). */
export function ChatGone() {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  return <T style={{ fontSize: 13, fontWeight: '700', color: C.textSub, textAlign: 'center', padding: 14 }}>{trNow('chatGone')}</T>;
}
