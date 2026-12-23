/**
 * The one window a client rates a cleaning in (23.12.2026): from the banner, the
 * push, the history card and by itself at entry. It took the place of the
 * "mandatory review" of the home screen and of the stars-only window of the
 * bookings. The website's is components/RateWindow.tsx, with the same props.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, TouchableOpacity, View } from 'react-native';
import TextInput from './DirTextInput';
import { SettleSheet } from './SettleSheet';
import { jobGone } from './bookingSlot';
import { BTN } from './buttonStyles';
import { bannerDay } from './jobBanner';
import { shortDay } from './ClientJobBanner';
import { T, useAppColors, useLanguage } from './LanguageContext';
import { logError } from './logError';
import { TEXT_FACE } from './PlainText';
import { AlreadyRatedError, submitReview } from './reviews';
import { settleWords } from './settleWords';
import { useAnimatedValues } from './useAnimatedValue';

export interface RateWindowProps {
  /** As it is now (lib/liveJob), not as it was at the press. */
  b: any;
  onClose: () => void;
  /** "Later"; the same as closing when it is not given. */
  onLater?: () => void;
  /** Sent. The caller closes it, as in the next one. */
  onDone: (stars: number) => void;
  /** Rated meanwhile from another device: to be said on the screen. The same as closing when it is not given. */
  onAlready?: () => void;
  /** The home screen shows it only in its turn (useWindowQueue); elsewhere it is up while mounted. */
  visible?: boolean;
  onShow?: () => void;
}

/** How long a rating waits for its answer: on a bad line it may never come, and the window must not stay locked. */
const SEND_WAIT_MS = 20000;

function Stars({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled: boolean }) {
  const C = useAppColors();
  const { t, lang, highContrast } = useLanguage();
  const scales = useAnimatedValues(5, 1);
  const press = (i: number) => {
    onChange(i + 1);
    Animated.sequence([
      Animated.timing(scales[i], { toValue: 1.3, duration: 120, useNativeDriver: true }),
      Animated.spring(scales[i], { toValue: 1, useNativeDriver: true }),
    ]).start();
  };
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={settleWords(lang).rateTitle} style={{ flexDirection: 'row-reverse', justifyContent: 'center', gap: 6, marginVertical: 10 }}>
      {[0, 1, 2, 3, 4].map(i => (
        <TouchableOpacity key={i} disabled={disabled} onPress={() => press(i)} accessibilityRole="radio" accessibilityLabel={String((t as any).starsOutOfAria ?? '{n} מתוך 5').replace('{n}', String(i + 1))}
          accessibilityState={{ checked: i + 1 === value, disabled }} hitSlop={{ top: 6, bottom: 6, left: 3, right: 3 }}>
          {/* With the phone's largest text the row was wider than the phone, and stars 1 and 5 were off it. */}
          <Animated.Text maxFontSizeMultiplier={1.1} style={{ ...TEXT_FACE, fontSize: 44, lineHeight: 52, color: i < value ? '#F59E0B' : highContrast ? C.grayBorder : '#D1D5DB', transform: [{ scale: scales[i] }] }}>{highContrast && i >= value ? '☆' : '★'}</Animated.Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

export function RateWindow({ b, onClose, onLater, onDone, onAlready, visible, onShow }: RateWindowProps) {
  const C = useAppColors();
  const { t, lang, isRTL } = useLanguage();
  const w = settleWords(lang);
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [already, setAlready] = useState(false);
  // Two presses in the same frame both read `sending` as false.
  const busy = useRef(false);
  const [now] = useState(() => new Date());

  const day = bannerDay(b, now);
  const when = day ? w[day] : shortDay(b?.bookingDate);
  const later = () => { if (!busy.current) (onLater ?? onClose)(); };

  // Rated on the website or another phone, called off or gone, while it is open or
  // waits its turn: it goes, with what was picked in it (spec 5.3). Not for the
  // score its own rating brings back before the answer does. Waiting behind
  // another window it goes without a word.
  const rated = Number(b?.cleanerRating) > 0;
  const over = rated || jobGone(b);
  useEffect(() => {
    if (!over || sending || already) return;
    if (rated && visible !== false) (onAlready ?? onClose)();
    else onClose();
    // On the news alone: the callers' closures are fresh on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, sending]);

  const send = async () => {
    if (busy.current || stars < 1) return;
    busy.current = true;
    setSending(true); setFailed(false);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        submitReview({ cleanerId: String(b?.cleanerId ?? ''), bookingId: String(b?.id ?? ''), rating: stars, text }),
        new Promise((_, no) => { timer = setTimeout(() => no(new Error('no answer')), SEND_WAIT_MS); }),
      ]);
      onDone(stars);
    } catch (err) {
      // Rated on another device before this one heard of it: said here, and nothing was written.
      if (err instanceof AlreadyRatedError) setAlready(true);
      else { logError('rateWindow:send', err); setFailed(true); }
    }
    clearTimeout(timer);
    busy.current = false;
    setSending(false);
  };

  return (
    <SettleSheet visible={visible} onShow={onShow} onBack={already ? onClose : later} onBackdrop={already ? onClose : text.trim() ? undefined : later}>
      <T accessibilityRole="header" style={{ fontSize: 18, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>{w.rateTitle}</T>
      <T style={{ fontSize: 14, fontWeight: '700', color: '#475569', textAlign: 'center', marginTop: 2, marginBottom: 4 }}>
        {isRTL ? '\u200F' : '\u200E'}{[b?.cleanerName ? `\u2068${b.cleanerName}\u2069` : '', when].filter(Boolean).join(' · ')}
      </T>
      {already ? (
        <>
          <View style={{ backgroundColor: '#EEF5FC', borderRadius: 12, padding: 12, marginTop: 12 }}>
            <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '600', lineHeight: 21, color: '#042C53', textAlign: 'center' }}>{w.rateAlready}</T>
          </View>
          <TouchableOpacity accessibilityRole="button" onPress={onClose} style={{ ...BTN, minHeight: 50, marginTop: 14, backgroundColor: C.blue }}>
            <T style={{ color: '#fff', fontSize: 17, fontWeight: '900', textAlign: 'center' }}>{t.closeBtn}</T>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <Stars value={stars} onChange={setStars} disabled={sending} />
          <TextInput
            style={{ borderWidth: 1.5, borderColor: C.blueBorder, borderRadius: 12, minHeight: 84, padding: 10, fontSize: 14, color: C.textDark, textAlignVertical: 'top', textAlign: 'right' }}
            placeholder={w.rateText}
            placeholderTextColor="#64748B"
            accessibilityLabel={w.rateText}
            value={text}
            onChangeText={setText}
            maxLength={2000}
            editable={!sending}
            multiline
          />
          {failed && <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '700', color: '#B91C1C', textAlign: 'center', marginTop: 10 }}>{w.rateFailed}</T>}
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: stars < 1 || sending, busy: sending }} disabled={stars < 1 || sending} onPress={send}
            style={{ ...BTN, minHeight: 50, marginTop: 14, backgroundColor: C.blue, opacity: stars < 1 || sending ? 0.5 : 1 }}>
            <T style={{ color: '#fff', fontSize: 17, fontWeight: '900', textAlign: 'center' }}>{sending ? '…' : w.rateSend}</T>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={sending} onPress={later} style={{ alignItems: 'center', paddingVertical: 12 }}>
            <T style={{ fontSize: 14, fontWeight: '700', color: '#475569', textAlign: 'center' }}>{w.later}</T>
          </TouchableOpacity>
        </>
      )}
    </SettleSheet>
  );
}

export default RateWindow;
