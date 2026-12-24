import React from 'react';
import { View } from 'react-native';
import { T } from './LanguageContext';
import { statusColors } from './statusPill';

/**
 * The state pill of a booking, one shape on the card, in its details window and in the
 * list of past bookings, which drew it in three sizes: the website's .status-pill
 * (24.12.2026). "Paid" is in the colours of "done", "not marked" in those of "pending".
 *
 * `said`: a sentence and not a word ("no answer in time"). It may take a second line
 * beside the service's name, and a full round is not for two lines (.pill-said).
 */
export function StatePill({ status, words, said = false }: { status: string; words: string; said?: boolean }) {
  const { bg, text } = statusColors(status);
  return (
    <View style={{ backgroundColor: bg, borderRadius: said ? 12 : 999, paddingHorizontal: 10, paddingVertical: 4, flexShrink: said ? 1 : 0 }}>
      <T style={{ fontSize: 11.5, fontWeight: '800', color: text, textAlign: 'center' }}>{words}</T>
    </View>
  );
}
