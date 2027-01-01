/**
 * The client's own card at the head of the home screen (Ofek, 23.12.2026): the
 * cleaning that was booked, with "pay" and "rate" on it. Before the job both
 * are grey and say when they open; after it the card turns amber and stays until
 * the client did both. Which jobs, in what order and what is open is decided in
 * lib/jobBanner.ts; here it is only drawn. The website's is
 * components/JobBanner.tsx, with the same props and words; here the file cannot
 * be called that: on a Mac './JobBanner' and './jobBanner' are one name.
 */
import React, { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { bookingHours, daysFromToday, notOverYet } from './bookingSlot';
import { cityNamesFor } from './cityNames';
import { bannerDay, bannerJobs, type BannerJob, type StepState } from './jobBanner';
import { formatJobDate, stripEmoji } from './jobUtils';
import { T, useLanguage } from './LanguageContext';
import { logError } from './logError';
import { PayAsked } from './PayAsked';
import type { PayAt } from './PaySheet';
import { amountDue, askedNow } from './payWays';
import { settleWords } from './settleWords';

export interface JobBannerProps {
  bookings: readonly any[];
  now: Date;
  lang: string;
  /** `at`: from the line about a request of hers, to its own part of the payment sheet. */
  onPay: (b: any, at?: PayAt) => void;
  onRate: (b: any) => void;
  onOpen: (b: any, section: 'active' | 'history') => void;
  onNoShow: (b: any) => Promise<void>;
}

/** "24/12", as the provider's own card writes a day; '' when there is none. */
export const shortDay = (ymd: unknown): string => formatJobDate(String(ymd || '')).replace(/\/\d{4}$/, '');

/** Which of the two tabs of "my bookings" this job is in now — the profile's own rule (pastAndOver). */
export function sectionOf(b: any, now: Date): 'active' | 'history' {
  if (b?.status === 'done') return 'history';
  const days = daysFromToday(b, now);
  return days !== null && days < 0 && !notOverYet(b, now) ? 'history' : 'active';
}

type CardProps = Omit<JobBannerProps, 'bookings'> & { job: BannerJob<any>; toggle?: React.ReactNode };

function BannerCard({ job, now, lang, onPay, onRate, onOpen, onNoShow, toggle }: CardProps) {
  const { t, isRTL, textScale } = useLanguage();
  const w = settleWords(lang);
  const { b, stage, waits, pay, rate } = job;
  // Why the grey button does nothing: said under the buttons, on a press.
  const [asked, setAsked] = useState<'pay' | 'rate' | null>(null);
  const [noShow, setNoShow] = useState<'closed' | 'ask' | 'saving' | 'failed'>('closed');
  const saving = useRef(false);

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
  const what = [String(b.cleanerName || ''), service, town].filter(Boolean).map((x) => `\u2068${x}\u2069`).join(' · ');
  const left = !waits ? '' : pay === 'done' ? w.leftRate : rate === 'done' ? w.leftPay : w.leftBoth;
  const due = amountDue(b);
  // She asked for it in Bit or PayBox: the client is led to that request, and
  // "pay" is not offered beside it (lib/PayAsked, 24.12.2026).
  const asks = pay === 'now' ? askedNow(b) : null;
  const hint = asked === 'pay' && pay === 'later' ? w.payLater : asked === 'rate' && rate === 'later' ? w.rateLater : '';

  const text = waits ? '#042C53' : '#0C447C';
  const open = () => onOpen(b, sectionOf(b, now));

  const step = (which: 'pay' | 'rate', state: StepState, label: string, act: () => void) => {
    const box = [bs.step, state === 'done' ? bs.stepDone : state === 'later' ? bs.stepLater : bs.stepOpen];
    const words = <T style={[bs.stepText, { color: state === 'done' ? '#065F46' : state === 'later' ? '#475569' : '#fff' }]}>{state === 'done' ? `${side}✓ ${label}` : label}</T>;
    if (state === 'done') return <View style={box} accessible accessibilityLabel={label}>{words}</View>;
    return (
      <TouchableOpacity activeOpacity={0.85} accessibilityRole="button" accessibilityHint={state === 'later' ? (which === 'pay' ? w.payLater : w.rateLater) : undefined}
        onPress={state === 'now' ? act : () => setAsked(which)} style={box} hitSlop={state === 'later' ? { top: 3, bottom: 3 } : undefined}>
        {words}
      </TouchableOpacity>
    );
  };

  const didNotHappen = async () => {
    if (saving.current) return;
    saving.current = true;
    setNoShow('saving');
    try {
      await onNoShow(b);
      setNoShow('closed'); // the card itself goes with the booking's new field
    } catch (err) {
      logError('jobBanner:noShow', err);
      setNoShow('failed');
    }
    saving.current = false;
  };

  // The way to the booking, at the end of the shortest line there is: "still to pay
  // and rate", or the names when nothing is said there.
  const short = !asks && !!left;
  const details = (
    <TouchableOpacity accessibilityRole="button" onPress={open} hitSlop={{ top: 12, bottom: 4, left: 10, right: 10 }} style={{ flexShrink: 0 }}>
      <T style={bs.link}>{(t as any).nextJobOpen}</T>
    </TouchableOpacity>
  );

  return (
    // Not one element to a screen reader: the buttons inside would be out of its reach.
    <Pressable accessible={false} onPress={open} style={[bs.card, waits ? bs.cardWaits : bs.cardGoes]}>
      <View style={bs.row}>
        <T style={[bs.label, { color: text }]}>{w.title}</T>
        <View style={bs.pill}><T style={bs.pillText}>{w[stage]}</T></View>
      </View>
      <T style={[bs.when, { color: text }]}>{side}{when}</T>
      <View style={bs.line}>
        {/* Its room grows with the letters, as on the website: in large text the link kept its place beside it, and half a long name was cut (1.1.2027). */}
        {!!what && <T style={[bs.what, { flexBasis: 170 * textScale, color: text }]} numberOfLines={2}>{side}{what}</T>}
        {!short && details}
      </View>
      {asks
        ? <PayAsked asked={asks} banner={{ look: bs, text }} onPaid={() => onPay(b, 'paid')} onOther={() => onPay(b, 'ways')} />
        : short && (
          <View style={[bs.line, { marginTop: 4 }]}>
            <T style={[bs.left, bs.leftShort, { color: text }]}>{left}</T>
            {details}
          </View>
        )}
      {/* A press between the buttons stays here: only the card's own lines open the booking. */}
      <View onStartShouldSetResponder={() => true}>
      <View style={bs.steps}>
        {!asks && step('pay', pay, pay === 'done' ? w.paid : b.clientPaidAt && due > 0 ? w.payRest(due) : w.pay(due), () => onPay(b))}
        {step('rate', rate, rate === 'done' ? w.rated(Number(b.cleanerRating)) : w.rate, () => onRate(b))}
      </View>
      {!!hint && <T accessibilityLiveRegion="polite" style={[bs.hint, { color: text }]}>{hint}</T>}
      {(job.mayBeNoShow || toggle) && (
        <View style={bs.foot}>
          {job.mayBeNoShow && <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: noShow !== 'closed' }} disabled={noShow === 'saving'}
            onPress={() => setNoShow(noShow === 'closed' ? 'ask' : 'closed')} hitSlop={{ top: 8, bottom: 10, left: 10, right: 10 }} style={{ flexShrink: 1 }}>
            <T style={[bs.link, { color: '#475569', fontWeight: '600' }]}>{w.noShow}</T>
          </TouchableOpacity>}
          {toggle}
        </View>
      )}
      {job.mayBeNoShow && noShow !== 'closed' && (
        <View style={bs.ask}>
          <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '700', lineHeight: 20, textAlign: 'right', color: text }}>{w.noShowAsk}</T>
          <View style={[bs.steps, { marginTop: 8 }]}>
            <TouchableOpacity accessibilityRole="button" disabled={noShow === 'saving'} onPress={didNotHappen} style={[bs.step, bs.stepOpen, noShow === 'saving' && { opacity: 0.6 }]}>
              <T style={[bs.stepText, { color: '#fff' }]}>{w.noShowYes}</T>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" disabled={noShow === 'saving'} onPress={() => setNoShow('closed')} style={[bs.step, bs.stepPlain, noShow === 'saving' && { opacity: 0.6 }]}>
              <T style={[bs.stepText, { color: '#185FA5' }]}>{w.back}</T>
            </TouchableOpacity>
          </View>
          {noShow === 'failed' && <T accessibilityLiveRegion="polite" style={{ fontSize: 13, fontWeight: '700', textAlign: 'right', color: '#B91C1C', marginTop: 6 }}>{w.markFailed}</T>}
        </View>
      )}
      </View>
    </Pressable>
  );
}

export function JobBanner({ bookings, now, lang, ...on }: JobBannerProps) {
  const [all, setAll] = useState(false);
  // One reading of the clock for everything on the card.
  const jobs = useMemo(() => bannerJobs(bookings, now), [bookings, now]);
  const w = settleWords(lang);
  if (!jobs.length) return null;
  const rest = jobs.length - 1;
  const shown = all ? jobs : jobs.slice(0, 1);
  return (
    <View style={{ gap: 8, marginBottom: 8 }}>
      {shown.map((job, i) => (
        <BannerCard key={String(job.b.id)} job={job} now={now} lang={lang} {...on}
          toggle={i === 0 && rest > 0 ? (
            <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: all }} onPress={() => setAll(!all)} hitSlop={{ top: 6, bottom: 10, left: 10, right: 10 }} style={{ flexShrink: 1 }}>
              <T style={[bs.link, job.mayBeNoShow && { textAlign: 'left' }]}>{all ? w.less : w.more(rest)}</T>
            </TouchableOpacity>
          ) : undefined} />
      ))}
    </View>
  );
}

// Fixed colours, as on the blue "when" card under it: the high-contrast palette
// turns text and borders black, and the two states would look alike.
const bs = StyleSheet.create({
  card:      { borderRadius: 16, borderWidth: 1.5, paddingTop: 9, paddingBottom: 10, paddingHorizontal: 12, gap: 2, elevation: 1, shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  cardGoes:  { backgroundColor: '#E6F1FB', borderColor: '#185FA5' },
  cardWaits: { backgroundColor: '#FFF8E6', borderColor: '#F59E0B' },
  row:       { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label:     { flexShrink: 1, fontSize: 13, fontWeight: '800', textAlign: 'right' },
  pill:      { backgroundColor: '#F59E0B', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3 },
  pillText:  { color: '#042C53', fontSize: 11, fontWeight: '900' },
  when:      { fontSize: 19, fontWeight: '900', textAlign: 'right' },
  // Who, what and where, with the way to the booking at the end of the same line: a lower
  // banner leaves room for more providers under it (Ofek, 30.12.2026). Where the words
  // are long the link goes under them, as it stood before.
  line:      { flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 10, rowGap: 4 },
  what:      { flexGrow: 1, flexShrink: 1, flexBasis: 170, fontSize: 14, fontWeight: '600', textAlign: 'right' },
  left:      { fontSize: 14, fontWeight: '800', textAlign: 'right', marginTop: 4 },
  // …with the link beside it.
  leftShort: { flexGrow: 1, flexShrink: 1, marginTop: 0 },
  steps:     { flexDirection: 'row-reverse', gap: 8, marginTop: 7 },
  step:      { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 6 },
  stepOpen:  { backgroundColor: '#185FA5' },
  // Lower to the eye; its hitSlop keeps the finger's 44.
  stepLater: { backgroundColor: '#E2E8F0', minHeight: 38 },
  stepDone:  { backgroundColor: '#D1FAE5' },
  // Its border is taken off the padding of `step`: beside a filled one, both are equal halves.
  stepPlain: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#B5D4F4', paddingHorizontal: 6.5, paddingVertical: 4.5 },
  stepText:  { fontSize: 14, fontWeight: '800', textAlign: 'center' },
  // Two links side by side, apart by what their hitSlops take. One under the other in the
  // longer languages they made the commonest banner a line higher than a cleaning that
  // still goes on: there each of them goes on to a second line of its own (1.1.2027).
  foot:      { flexDirection: 'row-reverse', justifyContent: 'space-between', columnGap: 20, marginTop: 8 },
  ask:       { marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(4,44,83,0.15)' },
  link:      { fontSize: 13, fontWeight: '700', color: '#185FA5', textAlign: 'right' },
  hint:      { fontSize: 12.5, fontWeight: '700', textAlign: 'right', marginTop: 6 },
});

export default JobBanner;
