import React from 'react';
import { View, useWindowDimensions, type TextStyle, type ViewStyle } from 'react-native';
import { T, useLanguage } from './LanguageContext';

/** Smaller than this and a note is not read: it takes a second line instead. */
const SMALLEST = 10;
/** How wide a letter is beside its height, on the average, in the phones' own Hebrew letters and a little over it. */
const LETTER = 0.47;
/** On both sides of it together. */
const EDGES = 16;

/**
 * A note of a sentence or two (lib/ChatNote, lib/HolidayStrip), centred, on one line (Ofek,
 * 2.1.2027: "תראה לי שיהיה בשורה אחת"): where it is a little too long for that, in letters a
 * little smaller. Where it would take letters nobody reads — another language, a narrow phone
 * with large text — in its own size, each sentence on a line of its own. Read aloud as one, and with
 * `status` by itself as it comes. It stands where the height is the screen's, so its letters
 * grow with a phone's to a measure. As the website's components/Sentences.
 */
export function Sentences({ text, size, letters, style, hidden = false, status = false }: {
  text: string; size: number; letters: TextStyle; style: ViewStyle; hidden?: boolean; status?: boolean;
}) {
  const { textScale } = useLanguage();
  const { width, fontScale } = useWindowDimensions();
  // What one line has room for, in the size that T and the phone make larger.
  const fits = Math.floor(((width - EDGES) * 10) / (text.length * LETTER) / (textScale * Math.min(Math.max(fontScale, 1), 1.3))) / 10;
  const letter = fits < size && fits >= SMALLEST ? fits : size;
  return (
    <View accessible accessibilityLabel={text} accessibilityLiveRegion={status ? 'polite' : 'none'} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', columnGap: 4, ...style }}>
      {text.replace(/([.\u0964]) /g, '$1\n').split('\n').map((s, i) => (
        <T key={i} maxFontSizeMultiplier={1.3} style={{ fontSize: letter, lineHeight: Math.round(size * 1.4) * textScale, textAlign: 'center', ...letters }}>{s}</T>
      ))}
    </View>
  );
}
