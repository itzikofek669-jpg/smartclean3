import React, { useEffect, useState } from 'react';
import { TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { T, useAppColors } from './LanguageContext';
import { trNow, trLang, isRtlNow } from './trNow';
import translations from './translations';
import { logError } from './logError';
import { useNow } from './useNow';
import { israelNow } from './urgentRequest';
import { blocksAhead, timeOfMinutes, minutesOfTime, todayYmd, weekdayOf, type DiaryEntry, type DiaryVisit } from './workDiary';

/** "היום 09:00–12:00", "ג׳ 09:00–12:00" — in the reader's language. */
function blockWhen(v: DiaryVisit, now: Date): string {
  const L = trLang();
  const short = String((translations as any)[L]?.dayNamesShort?.[weekdayOf(v.date)] ?? '');
  const day = v.date === todayYmd(now) ? trNow('diaryToday') : L === 'he' ? `${short}׳` : short;
  // One unit, left to right: in Hebrew and Arabic the range read backwards.
  return `${day} \u2066${v.startTime}\u2060–\u2060${timeOfMinutes(minutesOfTime(v.startTime) + v.hours * 60)}\u2069`;
}

/**
 * One quiet line above a provider's active bookings (Ofek, 20.12.2026): the
 * nearest hours she blocked this week, and a way to them in the diary. Only
 * she sees it. Nothing is drawn until her blocks have arrived, nor when there
 * are none ahead. The website shows the same: components/BlockedHoursLine.tsx.
 */
export function BlockedHoursLine({ uid }: { uid: string }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  const router = useRouter();
  const now = israelNow(new Date(useNow()));
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(collection(db, 'users', uid, 'diary'),
      snap => setEntries(snap.docs.map(d => ({ ...(d.data() as any), id: d.id }))),
      err => logError('blockedLine:diary', err));
  }, [uid]);
  const ahead = blocksAhead(entries, now);
  if (!ahead) return null;
  const line = trNow('blockedLine', { when: blockWhen(ahead.next, now) }) + (ahead.more ? ` ${trNow('blockedMore', { n: ahead.more })}` : '');
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${line}. ${trNow('blockedToDiary')}`}
      activeOpacity={0.8}
      onPress={() => router.push({ pathname: '/diary', params: { day: ahead.next.date } } as any)}
      style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: '#ECEBE6', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12, marginBottom: 12 }}
    >
      <MaterialIcons name="lock-outline" size={17} color="#3F3E3A" />
      <T style={{ flex: 1, fontSize: 13, lineHeight: 19, fontWeight: '600', color: '#3F3E3A', textAlign: 'right' }}>{line}</T>
      <T style={{ fontSize: 13, fontWeight: '800', color: C.blue }}>{trNow('blockedToDiary')} {isRtlNow() ? '\u200E‹' : '\u200E›'}</T>
    </TouchableOpacity>
  );
}
