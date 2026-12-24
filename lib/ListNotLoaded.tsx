import React from 'react';
import { TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { T, useAppColors } from './LanguageContext';
import { BTN_SM } from './buttonStyles';
import { trNow } from './trNow';

/**
 * In place of "nothing here yet" when the list did not load (lib/listLoad):
 * one line and "try again", which has to listen anew. As on the website.
 */
export function ListNotLoaded({ text, onAgain, style }: { text?: string; onAgain: () => void; style?: StyleProp<ViewStyle> }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  return (
    <View style={[{ alignItems: 'center', paddingVertical: 20, paddingHorizontal: 16, gap: 10 }, style]}>
      <T style={{ fontSize: 14, lineHeight: 20, color: C.textSub, textAlign: 'center' }}>{text ?? trNow('listNotLoaded')}</T>
      <TouchableOpacity accessibilityRole="button" onPress={onAgain} style={{ ...BTN_SM, backgroundColor: C.blue, paddingHorizontal: 20 }}>
        <T style={{ color: '#fff', fontSize: 13, fontWeight: '800', textAlign: 'center' }}>{trNow('tryAgainBtn')}</T>
      </TouchableOpacity>
    </View>
  );
}
