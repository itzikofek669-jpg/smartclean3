import React from 'react';
import { View } from 'react-native';
import { T, useLanguage } from './LanguageContext';
import { quietNoteKey, quietNoteText } from './urgentNight';
import { israelNow } from './urgentRequest';
import { useNow } from './useNow';

/**
 * "No alerts are sent now" (Ofek, 2.1.2027), under the day and hour of the three forms: an
 * urgent request, another date, and an order to one provider (`her`). In the quiet hours
 * alone, and not when she would be rung at this moment (lib/urgentNight quietNoteKey); on a
 * holiday, that it is one, and until when. It scrolls with the form: in the foot, at large
 * text, it left a sixth of the screen for the form (31.12.2026). As the website's
 * components/QuietNote.
 */
export function QuietNote({ day, at, her }: { day: string; at?: string; her?: Parameters<typeof quietNoteKey>[2] }) {
  const { t, textScale } = useLanguage();
  const now = israelNow(new Date(useNow()));
  const slot = { dateStr: day, startTime: at }, key = quietNoteKey(slot, now, her);
  if (!key) return null;
  return (
    <View style={{ backgroundColor: '#EEF2FF', borderWidth: 1, borderColor: '#C7D2FE', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
      <T style={{ fontSize: 13, color: '#3730A3', lineHeight: 20 * textScale, textAlign: 'right' }}>{quietNoteText(key, t as any, now, her, slot)}</T>
    </View>
  );
}
