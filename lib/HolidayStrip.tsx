import React from 'react';
import { useLanguage } from './LanguageContext';
import { holidayStrip, type ChatReader } from './chatHours';
import { Sentences } from './Sentences';
import { israelNow } from './urgentRequest';
import { useNow } from './useNow';

/**
 * "A holiday, no alerts until…" (Ofek, 2.1.2027), under the header of the home screen,
 * of a client and of a provider, for as long as a holiday's silence lasts (lib/chatHours
 * holidayStrip). Not pressed and not closed. From edge to edge, in the blue of lib/QuietNote. As
 * the website's components/HolidayStrip.
 */
export function HolidayStrip({ who }: { who: ChatReader }) {
  const { t } = useLanguage();
  const text = holidayStrip(israelNow(new Date(useNow())), who, t as any);
  return text && (
    <Sentences status text={text} size={13} letters={{ color: '#3730A3', fontWeight: '600' }}
      style={{ backgroundColor: '#EEF2FF', borderBottomWidth: 1, borderColor: '#C7D2FE', paddingHorizontal: 8, paddingVertical: 7 }} />
  );
}
