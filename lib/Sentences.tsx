import React, { useRef, useState } from 'react';
import { View, useWindowDimensions, type TextStyle, type ViewStyle } from 'react-native';
import { T, useLanguage } from './LanguageContext';

/** Smaller than this and a note is not read: it takes a second line instead. */
const SMALLEST = 9;
/** How wide a letter is beside its height, on the average, in the phones' own Hebrew letters: until it is measured. */
const LETTER = 0.52;
/** On both sides of it together, and between two sentences. */
const EDGES = 18, GAP = 4;

/**
 * A note of a sentence or two (lib/ChatNote, lib/HolidayStrip), centred, on one line (Ofek,
 * 2.1.2027: "תראה לי שיהיה בשורה אחת"): where it is a little too long for that, in letters a
 * little smaller. Where it would take letters nobody reads — another language, a narrow phone
 * with large text — in its own size, each sentence on a line of its own. Read aloud as one, and with
 * `status` by itself as it comes. It stands where the height is the screen's, so its letters
 * grow with a phone's to a measure. Each phone has letters of its own: once drawn, its sentences
 * are measured (2.1.2027: by the average it was two lines on a phone with wider ones). As the
 * website's components/Sentences.
 */
export function Sentences({ text, size, letters, style, hidden = false, status = false }: {
  text: string; size: number; letters: TextStyle; style: ViewStyle; hidden?: boolean; status?: boolean;
}) {
  const { textScale } = useLanguage();
  const { width, fontScale } = useWindowDimensions();
  const parts = text.replace(/([.\u0964]) /g, '$1\n').split('\n');
  // How wide they are together for each point of their size, which T and the phone make larger.
  const scale = textScale * Math.min(Math.max(fontScale, 1), 1.3), what = `${scale} ${text}`;
  const seen = useRef<{ what: string; wide: number[] }>({ what: '', wide: [] });
  const [measured, setMeasured] = useState({ what: '', wide: 0 });
  const wide = measured.what === what ? measured.wide : text.length * LETTER * scale;
  const fits = Math.floor(((width - EDGES - (parts.length - 1) * GAP) * 10) / wide) / 10;
  const letter = fits < size && fits >= SMALLEST ? fits : size;
  const drawn = (i: number, w: number) => {
    if (seen.current.what !== what) seen.current = { what, wide: [] };
    seen.current.wide[i] = w / letter;
    const all = parts.map((_, n) => seen.current.wide[n] ?? 0), sum = all.reduce((a, b) => a + b, 0);
    if (!all.every((x) => x > 0)) return;
    // Once measured it only gets smaller, where it did not fit, and so it settles: the sizes are rounded, and a phone's
    // letters are wider beside their height when they are small. Two lines stay two lines. A
    // sentence that fills the line has more of it than is seen.
    const is = all.some((x) => x * letter > width - EDGES) ? Math.max(sum, wide) * 1.1 : sum;
    if (measured.what !== what) setMeasured({ what, wide: is });
    else if (is > measured.wide && sum * letter > width - EDGES - (parts.length - 1) * GAP + 1) setMeasured({ what, wide: Math.max(is, measured.wide * 1.03) });
  };
  return (
    <View accessible accessibilityLabel={text} accessibilityLiveRegion={status ? 'polite' : 'none'} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', columnGap: GAP, ...style }}>
      {parts.map((s, i) => (
        <T key={i} onLayout={(e) => drawn(i, e.nativeEvent.layout.width)} maxFontSizeMultiplier={1.3} style={{ fontSize: letter, lineHeight: Math.round(size * 1.4) * textScale, textAlign: 'center', ...letters }}>{s}</T>
      ))}
    </View>
  );
}
