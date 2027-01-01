import React from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import { T, useAppColors } from './LanguageContext';
import { bubbleTime } from './bubbleTime';

/**
 * When a message was sent (lib/bubbleTime): the last line inside a text bubble, or
 * right under a photo, a recording and a Bit card. In every chat of the app
 * (24.12.2026); only the approval screen had it, without the day.
 */
export function ChatTime({ at, style }: { at: unknown; style?: StyleProp<TextStyle> }) {
  const C = useAppColors();
  const time = bubbleTime(at);
  if (!time) return null;
  return <T style={[{ fontSize: 10, color: C.textSub, marginTop: 2 }, style]}>{time}</T>;
}
/** Inside a coloured bubble. 0.75 was under 4.5:1 on its blue (1.1.2027). */
export const CHAT_TIME_ON_COLOR: TextStyle = { color: 'rgba(255,255,255,0.8)' };
