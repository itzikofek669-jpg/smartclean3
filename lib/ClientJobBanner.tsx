/**
 * The client's own card at the head of the home screen (Ofek, 23.12.2026): the
 * cleaning that was booked, with "pay" and "rate" on it. Before the job both
 * are grey and say when they open. Three low rows, one card or none. Over, it stays
 * from his first time in after it, for an hour, and then the next one is here (Ofek,
 * 2.1.2027; lib/bannerTurn): from then on both are on the booking's card in the
 * history. Which job it is and what is open
 * is decided in lib/jobBanner.ts; here it is only drawn. The website's is
 * components/JobBanner.tsx, with the same props and words; here the file cannot
 * be called that: on a Mac './JobBanner' and './jobBanner' are one name.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useBannerTurn, type TurnStore } from './bannerTurn';
import { bookingHours, daysFromToday, notOverYet } from './bookingSlot';
import { cityNamesFor } from './cityNames';
import { bannerDay, type BannerJob, type StepState } from './jobBanner';
import { formatJobDate, stripEmoji } from './jobUtils';
import { T, useLanguage } from './LanguageContext';
import { amountDue } from './payWays';
import { settleWords } from './settleWords';
import { useAppShown } from './useAppShown';

export interface JobBannerProps {
  /** Whose they are: what had its turn on the banner is kept by it (lib/bannerTurn). */
  who: string;
  bookings: readonly any[];
  now: Date;
  lang: string;
  /** Is the home screen the one in front? */
  front: boolean;
  /** Is the payment or the rating open? */
  busy: boolean;
  onPay: (b: any) => void;
  onRate: (b: any) => void;
  onOpen: (b: any, section: 'active' | 'history') => void;
}

/** "24/12", as the provider's own card writes a day; '' when there is none. */
export const shortDay = (ymd: unknown): string => formatJobDate(String(ymd || '')).replace(/\/\d{4}$/, '');

/** Which of the two tabs of "my bookings" this job is in now — the profile's own rule (pastAndOver). */
export function sectionOf(b: any, now: Date): 'active' | 'history' {
  if (b?.status === 'done') return 'history';
  const days = daysFromToday(b, now);
  return days !== null && days < 0 && !notOverYet(b, now) ? 'history' : 'active';
}

function BannerCard({ job, now, lang, onPay, onRate, onOpen }: Omit<JobBannerProps, 'who' | 'bookings' | 'front' | 'busy'> & { job: BannerJob<any> }) {
  const { t, isRTL, textScale } = useLanguage();
  const { width, fontScale } = useWindowDimensions();
  const w = settleWords(lang);
  const { b, stage, pay, rate } = job;
  // Why the grey button does nothing: said under the buttons, on a press.
  const [asked, setAsked] = useState<'pay' | 'rate' | null>(null);
  // Half a narrow phone does not hold the longest word of the largest letters: one
  // button under the other there, as the website's wrap by themselves.
  const stacked = width / (fontScale * textScale) < 240;

  // A line that opens with a digit or a foreign name still runs in the screen's direction.
  const side = isRTL ? '\u200F' : '\u200E'; // the line's own side, in every language: one made only of
  // isolated names (below) has none, and came out with the town first (24.12.2026)
  const day = bannerDay(b, now);
  const when = [day ? w[day] : shortDay(b.bookingDate), String(b.startTime || ''), w.hours(bookingHours(b))].filter(Boolean).join(' · ');
  const keys: string[] = Array.isArray(b.serviceTypes) && b.serviceTypes.length ? b.serviceTypes : b.serviceType ? String(b.serviceType).split(' + ') : [];
  const service = keys.map((k) => stripEmoji(String((t.types as Record<string, string>)[k] || k)).trim()).filter(Boolean).join(' + ');
  // The town only: the street is behind "details".
  const city = String(b.addrCity || '');
  const town = lang === 'he' ? city : cityNamesFor(lang)[city] || city;
  const what = [service, town].filter(Boolean).map((x) => `\u2068${x}\u2069`).join(' · ');
  const due = amountDue(b);
  const hint = asked === 'pay' && pay === 'later' ? w.payLater : asked === 'rate' && rate === 'later' ? w.rateLater : '';

  const text = '#0C447C';
  const open = () => onOpen(b, sectionOf(b, now));

  const step = (which: 'pay' | 'rate', state: StepState, label: string, act: () => void) => {
    const box = [bs.step, stacked && { flexBasis: '100%' as const }, state === 'done' ? bs.stepDone : state === 'later' ? bs.stepLater : bs.stepOpen];
    const words = <T style={[bs.stepText, { color: state === 'done' ? '#065F46' : state === 'later' ? '#475569' : '#fff' }]}>{state === 'done' ? `${side}✓ ${label}` : label}</T>;
    if (state === 'done') return <View style={box} accessible accessibilityLabel={label}>{words}</View>;
    return (
      <TouchableOpacity activeOpacity={0.85} accessibilityRole="button" accessibilityHint={state === 'later' ? (which === 'pay' ? w.payLater : w.rateLater) : undefined}
        onPress={state === 'now' ? act : () => setAsked(which)} style={box} hitSlop={{ top: 4, bottom: 4 }}>
        {words}
      </TouchableOpacity>
    );
  };

  return (
    // Not one element to a screen reader: the buttons inside would be out of its reach.
    <Pressable accessible={false} onPress={open} style={bs.card}>
      <View style={bs.line}>
        <T accessibilityLabel={`${w.title}: ${when}`} style={[bs.when, { color: text }]}>{side}{when}</T>
        <View style={bs.pill}><T style={bs.pillText}>{w[stage]}</T></View>
      </View>
      <View style={[bs.line, { columnGap: 5 }]}>
        {/* The name runs in its own direction: one too long for the card loses its end. In the
            line's, a Hebrew name on an English screen lost its first letters (1.1.2027). */}
        {!!b.cleanerName && (
          <View style={bs.who}>
            <T style={[bs.what, { color: text }]} numberOfLines={1}>{String(b.cleanerName)}</T>
            {!!what && <T accessible={false} importantForAccessibility="no" style={[bs.what, { flexShrink: 0, color: text }]}>·</T>}
          </View>
        )}
        {!!what && <T style={[bs.what, { flexGrow: 1, color: text }]}>{side}{what}</T>}
        <TouchableOpacity accessibilityRole="button" onPress={open} style={{ flexShrink: 0 }}>
          <T style={[bs.link, { fontSize: 12.5 }]}>{(t as any).nextJobOpen}</T>
        </TouchableOpacity>
      </View>
      {/* A press between the buttons stays here: only the card's own lines open the booking. */}
      <View onStartShouldSetResponder={() => true}>
        <View style={bs.steps}>
          {step('pay', pay, pay === 'done' ? w.paid : b.clientPaidAt && due > 0 ? w.payRest(due) : w.pay(due), () => onPay(b))}
          {step('rate', rate, rate === 'done' ? w.rated(Number(b.cleanerRating)) : w.rate, () => onRate(b))}
        </View>
        {!!hint && <T accessibilityLiveRegion="polite" style={[bs.hint, { color: text }]}>{hint}</T>}
      </View>
    </Pressable>
  );
}

const turns: TurnStore = {
  read: (who) => AsyncStorage.getItem(`bannerTurns_${who}`),
  write: (who, text) => AsyncStorage.setItem(`bannerTurns_${who}`, text),
};

export function JobBanner({ who, bookings, now, lang, front, busy, ...on }: JobBannerProps) {
  const shown = useAppShown();
  // One reading of the clock for everything on the card.
  const job = useBannerTurn({ who, bookings, now, inFront: front && shown, busy, store: turns });
  if (!job) return null;
  return (
    <View style={{ marginBottom: 8 }}>
      <BannerCard key={String(job.b.id)} job={job} now={now} lang={lang} {...on} />
    </View>
  );
}

// Fixed colours, as on the blue "when" card under it: the high-contrast palette
// turns text and borders black. The website's numbers (styles/settle.css).
export const bs = StyleSheet.create({
  card:      { backgroundColor: '#E6F1FB', borderColor: '#185FA5', borderRadius: 16, borderWidth: 1.5, paddingTop: 8, paddingBottom: 5, paddingHorizontal: 12, gap: 1, elevation: 1, shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  // The time with the state beside it, and who and where with the way to the booking: what
  // does not fit beside the first goes under it, in the longer languages and in large text.
  line:      { flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 10, rowGap: 2 },
  pill:      { flexShrink: 0, backgroundColor: '#185FA5', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 2 },
  pillText:  { color: '#fff', fontSize: 11, fontWeight: '900' },
  when:      { flexShrink: 1, fontSize: 17, fontWeight: '900', textAlign: 'right' },
  // Each in its own width, so that a word is not cut for the next one's sake; only a name
  // longer than the card ends in "…".
  who:       { flexDirection: 'row-reverse', flexShrink: 1, columnGap: 5 },
  what:      { flexShrink: 1, fontSize: 13.5, fontWeight: '600', textAlign: 'right' },
  // 36 to the eye and 44 to the finger: its hitSlop is inside this row's own edges.
  steps:     { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 1, paddingVertical: 4 },
  step:      { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 1 },
  stepOpen:  { backgroundColor: '#185FA5' },
  stepLater: { backgroundColor: '#E2E8F0' },
  stepDone:  { backgroundColor: '#D1FAE5' },
  // Its border is taken off the padding of `step`: beside a filled one, both are equal halves.
  stepPlain: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#B5D4F4', paddingHorizontal: 6.5, paddingVertical: 0 },
  stepText:  { fontSize: 14, fontWeight: '800', textAlign: 'center' },
  link:      { fontSize: 13, fontWeight: '700', color: '#185FA5', textAlign: 'right' },
  hint:      { fontSize: 12.5, fontWeight: '700', textAlign: 'right', marginTop: 2, marginBottom: 4 },
});

export default JobBanner;
