import React from 'react';
import { Platform, Text as RNText, TextProps } from 'react-native';

/**
 * The typeface every label names on Android.
 *
 * React Native measures a label with the system's default typeface, but draws
 * it from the TextView's own — which "bold text", or a font chosen in a
 * Samsung's settings, replaces. The letters came out wider than their box and
 * the end went missing: "מתי צריך ניקיון?" showed "מתי צריך", "חיפה" showed
 * "חיפ" (22.12.2026, two phones side by side). Named, both sides take the same
 * one. "am-default" is Android's own default typeface, registered at start by
 * plugins/withSystemTypeface.js, so every weight looks as it did.
 */
export const TEXT_FACE = Platform.OS === 'android' ? { fontFamily: 'am-default' } : null;

/** React Native's Text with that typeface, for the few labels outside `T`. */
export function PlainText({ style, ...props }: TextProps) {
  return <RNText style={TEXT_FACE ? [TEXT_FACE, style] : style} {...props} />;
}
