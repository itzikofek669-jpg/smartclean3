/**
 * "סימנו ששילמת", "הדירוג נשלח": the home screen's green line (its Toast), for
 * the bookings and for a chat — a window of its own, so it draws its own. A few
 * seconds, and read out. The website's is components/NoteToast.tsx.
 */
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T } from './LanguageContext';
import { TEXT } from './textColors';

export function NoteToast({ text, onGone }: { text: string; onGone: () => void }) {
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!text) return;
    const id = setTimeout(onGone, 3000);
    return () => clearTimeout(id);
    // Each text its own time: `onGone` is a fresh closure on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  if (!text) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute', bottom: insets.bottom + 70, start: 20, end: 20, zIndex: 9999,
        backgroundColor: TEXT.green, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 18, elevation: 12,
        shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10,
      }}
    >
      <T style={{ fontSize: 14, fontWeight: '700', color: '#fff', textAlign: 'right' }}>{text}</T>
    </View>
  );
}
