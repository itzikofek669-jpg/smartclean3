import React, { useEffect, useMemo, useState } from 'react';
import { View, ScrollView, TouchableOpacity, Platform, StatusBar, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { topInset } from '../lib/topInset';
import { mapHeight } from '../lib/wide';
import { useLanguage, T, useAppColors } from '../lib/LanguageContext';
import { useTheme } from '../lib/ThemeContext';
import { FREE_TEAL } from '../lib/FreeSlotSheet';
import { roomsWords, type Rooms } from '../lib/rooms';
import { settleWords } from '../lib/settleWords';
import { israelNow } from '../lib/urgentRequest';
import { CITY_COORDS } from '../lib/jobUtils';
import { MAP_STYLE_LIGHT, MAP_STYLE_DARK } from '../lib/mapStyle';
import { trNow, trLang, isRtlNow } from '../lib/trNow';
import { BTN } from '../lib/buttonStyles';
import { createS, JobMapMarker, cityShown } from './home';
import { TEXT } from '../lib/textColors';

// "נותן שירות?" on the visitor's home (Ofek, 22.12.2026, as on the website's
// /providers): a sample of the providers' own home — the board of cleanings
// with made-up jobs, inert — behind a window that says why to join, with "המשך
// להרשמה" (sign-up, the provider's role chosen) and "חזרה". Nothing here reads
// the database or the server. A signed-in user never stands here: the layout
// sends them on (lib/authRoute).

const NOOP = () => {};
// The badge's top (10) and height, with a little air under it.
const BADGE_ROOM = 64;
// The service names as the board shows them: no emoji.
const EMOJI = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu;
const NETANYA = CITY_COORDS['נתניה'] ?? { lat: 32.329, lng: 34.857 };

type SampleJob = {
  id: string; urgent: boolean; svc: string; plus: number; time: string; hours: number; rooms: Rooms;
  total: number; perHour: number; km: number; name: number; apt?: boolean; lat: number; lng: number;
};
// The website's ProviderPreview sample, day for day: today, tomorrow, the day after.
const SAMPLE_JOBS: SampleJob[] = [
  { id: 's1', urgent: true,  svc: 'ניקיון רגיל', plus: 0, time: '16:00', hours: 2, rooms: '1-2', total: 240, perHour: 120, km: 0.6, name: 1, lat: NETANYA.lat + 0.012, lng: NETANYA.lng + 0.008 },
  { id: 's2', urgent: false, svc: 'ניקוי עמוק',  plus: 1, time: '09:00', hours: 4, rooms: '4',   total: 400, perHour: 100, km: 3,   name: 2, apt: true, lat: NETANYA.lat - 0.018, lng: NETANYA.lng + 0.02 },
  { id: 's3', urgent: false, svc: 'ניקיון רגיל', plus: 2, time: '12:00', hours: 3, rooms: '4',   total: 300, perHour: 100, km: 5,   name: 3, apt: true, lat: NETANYA.lat + 0.03,  lng: NETANYA.lng + 0.03 },
];

export default function ProvidersPreview() {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const router = useRouter();
  const { t, lang, flipSide } = useLanguage();
  const tw = t as any;
  const C = useAppColors();
  const s = createS(C);
  const { dark: themeDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  // The "my location" dot is drawn once and then left alone, as on home.
  const [dotTracks, setDotTracks] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setDotTracks(false), 2500);
    return () => clearTimeout(id);
  }, []);

  const now = useMemo(() => israelNow(), []);
  const ddmm = (plus: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + plus);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  };
  const names = String(tw.provSampleNames ?? 'מיכל א.|שירן ד.|אבי ג.|נועה ל.').split('|').map(x => x.trim()).filter(Boolean);
  const nameAt = (i: number) => names[i % Math.max(1, names.length)] || '';
  const svc = (k: string) => String((t.types as any)?.[k] || k).replace(EMOJI, '').trim();
  const town = cityShown('נתניה', trLang());
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const why: { icon: React.ComponentProps<typeof MaterialIcons>['name']; title: string; sub: string }[] = [
    { icon: 'cleaning-services', title: tw.provWhy1Title ?? 'ניקיונות באזור שלך', sub: tw.provWhy1Sub ?? 'עבודות מחכות בלוח, ולוקחים רק מה שמתאים' },
    { icon: 'notifications-active', title: tw.provWhy2Title ?? 'התראה על ניקיון דחוף', sub: tw.provWhy2Sub ?? 'כשלקוח באזור שלך צריך היום או מחר ניקיון מסוג שמתאים לך' },
    { icon: 'event-available', title: tw.provWhy3Title ?? 'המחיר והשעות שלך', sub: tw.provWhy3Sub ?? 'וכל עבודה נכנסת ליומן עבודה מסודר' },
    { icon: 'star', title: tw.provWhy4Title ?? 'לקוחות מוצאים אותך', sub: tw.provWhy4Sub ?? 'במפה, וכל ביקורת טובה מחזקת את הדירוג' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: C.bluePale }}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* The sample: the provider's home as it is, nothing in it answers. */}
      <View style={{ flex: 1 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ backgroundColor: '#FFFFFF', flexShrink: 0, paddingTop: topInset(insets) }}>
          <View style={s.header}>
            <View style={[s.headerLogoRow, { gap: 4, alignItems: 'stretch' }, flipSide && { flexDirection: 'row-reverse' }]}>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, flexDirection: 'row', gap: 4, alignItems: 'stretch', paddingVertical: 2 }}>
                <View style={[s.hdrBtn, s.hdrBtnLight, { width: 40 }]}>
                  <T style={s.msgIconText} maxFontSizeMultiplier={1.2}>💬</T>
                </View>
                <View style={[s.hdrBtn, { backgroundColor: FREE_TEAL, flexShrink: 1 }]}>
                  <T style={s.hdrBtnText} numberOfLines={2} maxFontSizeMultiplier={1.1}>{tw.freeBtnShort ?? tw.freeBtn ?? 'התפנה לי מקום'}</T>
                </View>
              </View>
              <View style={{ width: 36, alignItems: 'center', justifyContent: 'center' }}>
                <Image source={require('../assets/images/logo-trimmed.png')} style={{ width: 36, height: 30 }} contentFit="contain" />
              </View>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, flexDirection: 'row', justifyContent: flipSide ? 'flex-start' : 'flex-end' }}>
                <View style={[s.hdrBtn, s.hdrBtnLight, { flexShrink: 0, paddingHorizontal: 12, marginVertical: 2 }]}>
                  <T style={[s.hdrBtnText, { color: C.blueDark }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{trNow('wordMenu')}</T>
                </View>
              </View>
            </View>
            <View style={{ flexDirection: flipSide ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
              <View style={[s.hdrBtn, { backgroundColor: C.blue, paddingHorizontal: 16 }]}>
                <T style={s.hdrBtnText} numberOfLines={1} maxFontSizeMultiplier={1.2}>{tw.boardHelpBtn ?? 'הסבר'}</T>
              </View>
              <View style={[s.searchWrap, { flex: 1 }, flipSide && { flexDirection: 'row-reverse' }]}>
                <T style={[s.searchInput, { color: C.textSub, textAlign: isRtlNow() ? 'right' : 'left' }]} numberOfLines={1}>{t.searchPlaceholder}</T>
              </View>
            </View>
          </View>
        </View>

        <View style={[s.mapWrap, { height: mapHeight(winW, winH, true) }]}>
          <MapView
            style={s.map}
            provider={(Platform.OS === 'ios' && Constants.appOwnership === 'expo') ? undefined : PROVIDER_GOOGLE}
            customMapStyle={themeDark ? MAP_STYLE_DARK : MAP_STYLE_LIGHT}
            userInterfaceStyle={themeDark ? 'dark' : 'light'}
            initialRegion={{ latitude: NETANYA.lat + 0.005, longitude: NETANYA.lng + 0.012, latitudeDelta: 0.09, longitudeDelta: 0.09 }}
            scrollEnabled={false}
            zoomEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
            toolbarEnabled={false}
            zoomControlEnabled={false}
            showsUserLocation={false}
            showsMyLocationButton={false}
          >
            {SAMPLE_JOBS.map(j => (
              <JobMapMarker key={j.id} id={j.id} lat={j.lat} lng={j.lng} urgent={j.urgent} isSel={false} onPick={NOOP} />
            ))}
            <Marker coordinate={{ latitude: NETANYA.lat, longitude: NETANYA.lng }} anchor={{ x: 0.5, y: 0.5 }} flat tracksViewChanges={dotTracks} zIndex={999}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(255,138,0,0.25)', alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#FF8A00', borderWidth: 2, borderColor: '#fff' }} />
              </View>
            </Marker>
          </MapView>
        </View>

        <ScrollView style={s.list} contentContainerStyle={{ padding: 10, gap: 10, paddingBottom: insets.bottom + 24 }} scrollEnabled={false}>
          <View style={s.nextJobCard}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <T style={s.nextJobLabel}>{tw.nextJobLabel ?? 'העבודה הבאה שלך'}</T>
              <View style={s.nextJobStatus}><T style={s.nextJobStatusText}>{tw.activeStatus ?? 'בתהליך'}</T></View>
            </View>
            <T style={s.nextJobWhen}>{`${isRtlNow() ? '' : '\u200E'}${t.urgentToday} · 19:30 · ${settleWords(lang).hours(3)}`}</T>
            <T style={s.nextJobWhat} numberOfLines={2}>{[svc('ניקיון רגיל'), town, nameAt(0)].join(' · ')}</T>
            <T style={s.nextJobOpen}>{tw.nextJobOpen ?? 'לפרטי ההזמנה ←'}</T>
          </View>
          <T style={{ fontSize: 18, fontWeight: '900', color: C.textDark, textAlign: 'right' }}>{tw.jobBoardTitle ?? 'ניקיונות שמחכים לך'}</T>

          {SAMPLE_JOBS.map(j => (
            <View key={j.id} style={[
              s.jobCard,
              j.urgent && { borderColor: '#7C3AED', borderWidth: 3, backgroundColor: '#EDE9FE', shadowColor: '#7C3AED', shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 },
            ]}>
              <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                  <T style={s.jobTitle}>{svc(j.svc)}</T>
                  {j.urgent && (
                    <View style={s.jobUrgentBadge}>
                      <T style={s.jobUrgentBadgeText}>{tw.urgentBadge ?? 'דחוף'}</T>
                    </View>
                  )}
                </View>
                <View style={{ alignItems: 'flex-start' }}>
                  <T style={[s.jobPrice, j.urgent && { color: '#6D28D9' }]}>{tw.totalShort ?? 'סה"כ'} ₪{j.total}</T>
                  <T style={s.jobPerHour}>₪{j.perHour} {t.perHourShort}</T>
                </View>
              </View>
              <View style={{ marginTop: 7, gap: 5 }}>
                <View style={s.jobFactRow}>
                  <View style={s.jobFact}><T style={s.jobFactText}>{'\u200E'}{ddmm(j.plus)} · {j.time}</T></View>
                  <View style={s.jobFact}><T style={s.jobFactText}>{settleWords(lang).hours(j.hours)}</T></View>
                  <View style={s.jobFact}><T style={s.jobFactText}>{roomsWords(lang).tag(j.rooms)}</T></View>
                  {!j.urgent && (
                    <View style={s.jobFact}><T style={s.jobFactText}>{j.apt ? (tw.aptBuildingLabel ?? 'דירה') : (tw.privateHouseLabel ?? 'בית פרטי')}</T></View>
                  )}
                </View>
                <View style={s.jobFactRow}>
                  <View style={s.jobFact}>
                    <T style={s.jobFactText}>{`${town}${isRtlNow() ? '' : '\u200E'} · ${j.km < 1 ? '\u2066<1\u2069' : j.km} ${trNow('kmUnit')}`}</T>
                  </View>
                  <View style={s.jobFact}><T style={s.jobFactText}>{nameAt(j.name)}</T></View>
                </View>
              </View>
              <View style={{ flexDirection: 'row-reverse', gap: 6, marginTop: 9 }}>
                <View style={[s.jobBtn, s.jobBtnPrimary]}>
                  <T style={s.jobBtnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{tw.claimJobBtn ?? 'קח את העבודה'}</T>
                </View>
                <View style={[s.jobBtn, s.jobBtnGhost]}>
                  <T style={s.jobBtnGhostText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{tw.chatBeforeBtn ?? 'צ\'אט עם הלקוח'}</T>
                </View>
                <View style={[s.jobBtn, s.jobBtnDismiss]}>
                  <MaterialIcons name="close" size={20} color={C.textSub} />
                </View>
              </View>
            </View>
          ))}
        </ScrollView>
      </View>

      {/* Why join, over the sample. Not a Modal, so the badge can sit above it;
          nothing closes it but "חזרה" (and Android back, which is the same).
          Its top clears the badge, so a tall window on a small phone scrolls
          under it rather than hiding it. */}
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingTop: insets.top + BADGE_ROOM, paddingBottom: insets.bottom + 16 }}>
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 560, maxHeight: winH - insets.top - BADGE_ROOM - insets.bottom - 16, backgroundColor: '#FFFFFF', borderRadius: 24, overflow: 'hidden' }}>
          <ScrollView contentContainerStyle={{ paddingTop: 24, paddingHorizontal: 20, paddingBottom: 20 }}>
            <T accessibilityRole="header" style={{ fontSize: 22, fontWeight: '900', color: '#264A6E', textAlign: 'center' }}>{tw.provJoinTitle ?? 'הרשמה כנותן שירות'}</T>
            <T style={{ fontSize: 15, fontWeight: '700', color: TEXT.lightBlue, textAlign: 'center', marginTop: 6, marginBottom: 16 }}>{tw.provJoinSub ?? 'למה כדאי להירשם'}</T>
            <View style={{ gap: 14, marginBottom: 16 }}>
              {why.map(w => (
                <View key={w.icon} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 14 }}>
                  <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#E6F1FB', alignItems: 'center', justifyContent: 'center' }}>
                    <MaterialIcons name={w.icon} size={24} color="#185FA5" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontSize: 16, fontWeight: '900', color: '#264A6E', textAlign: 'right' }}>{w.title}</T>
                    <T style={{ fontSize: 14, color: '#475569', lineHeight: 20, textAlign: 'right' }}>{w.sub}</T>
                  </View>
                </View>
              ))}
            </View>
            <T style={{ backgroundColor: '#D1FAE5', borderWidth: 1.5, borderColor: '#6EE7B7', color: '#065F46', fontSize: 15, fontWeight: '800', borderRadius: 12, padding: 12, textAlign: 'center', marginBottom: 14, overflow: 'hidden' }}>
              {tw.provFreeLine ?? 'ההרשמה בחינם, וכל התשלום עובר אליך'}
            </T>
            <View style={{ flexDirection: 'row-reverse', gap: 12 }}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/register', params: { role: 'cleaner' } })}
                style={{ ...BTN, flex: 1, backgroundColor: '#185FA5' }}>
                <T style={{ color: '#fff', fontSize: 15, fontWeight: '800', textAlign: 'center' }}>{tw.provContinueBtn ?? 'המשך להרשמה'}</T>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={goBack}
                style={{ ...BTN, flex: 1, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#185FA5' }}>
                <T style={{ color: '#185FA5', fontSize: 15, fontWeight: '800', textAlign: 'center' }}>{trNow('wordBack')}</T>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>

      {/* What this is: a sample, above everything. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 10, alignSelf: 'center', maxWidth: winW - 24, backgroundColor: '#0F2A4A', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 18, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 8 }}>
        <T style={{ color: '#fff', fontSize: 14, fontWeight: '800', textAlign: 'center' }}>{tw.provPreviewBadge ?? 'תצוגה לדוגמה: המסך של נותני השירות'}</T>
      </View>
    </View>
  );
}
