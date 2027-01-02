import React from 'react';
import { View, type TextStyle, type ViewStyle } from 'react-native';
import { T, useLanguage } from './LanguageContext';

/**
 * A note of a sentence or two (lib/ChatNote, lib/HolidayStrip), centred: on one line when there
 * is room for it, else each sentence begins a line of its own. Read aloud as one, and with
 * `status` by itself as it comes. It stands where the height is the screen's, so its letters
 * grow with a phone's to a measure. As the website's components/Sentences.
 */
export function Sentences({ text, size, letters, style, hidden = false, status = false }: {
  text: string; size: number; letters: TextStyle; style: ViewStyle; hidden?: boolean; status?: boolean;
}) {
  const { textScale } = useLanguage();
  return (
    <View accessible accessibilityLabel={text} accessibilityLiveRegion={status ? 'polite' : 'none'} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', columnGap: 4, ...style }}>
      {text.replace(/([.\u0964]) /g, '$1\n').split('\n').map((s, i) => (
        <T key={i} maxFontSizeMultiplier={1.3} style={{ fontSize: size, lineHeight: Math.round(size * 1.4) * textScale, textAlign: 'center', ...letters }}>{s}</T>
      ))}
    </View>
  );
}
