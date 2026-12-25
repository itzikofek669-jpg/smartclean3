import React, { useRef, useState } from 'react';
import {
  View, StyleSheet, FlatList, useWindowDimensions,
  TouchableOpacity, SafeAreaView, StatusBar, Animated,
} from 'react-native';
import { useAnimatedValue } from '../lib/useAnimatedValue';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useLanguage, T, useAppColors } from '../lib/LanguageContext';
import { isRtlNow } from '../lib/trNow';
import { BTN } from '../lib/buttonStyles';
import { TEXT } from '../lib/textColors';
import { columnWidth, formCol } from '../lib/wide';

const SLIDES = [
  {
    emoji: '',
    bg: '#EFF6FF',
    accent: '#185FA5',
    dot: '#185FA5',
    titleKey: 'onboarding1Title',
    subKey:   'onboarding1Sub',
  },
  {
    emoji: '',
    bg: '#F0FDF4',
    accent: TEXT.green,
    dot: TEXT.green,
    titleKey: 'onboarding2Title',
    subKey:   'onboarding2Sub',
  },
  {
    emoji: '',
    bg: '#FFFBEB',
    accent: '#D97706',
    dot: '#D97706',
    titleKey: 'onboarding3Title',
    subKey:   'onboarding3Sub',
  },
];

export default function OnboardingScreen() {
  const router  = useRouter();
  const { t, highContrast } = useLanguage();
  const appC = useAppColors();
  const { width: winW } = useWindowDimensions();
  const [current, setCurrent] = useState(0);
  const listRef = useRef<FlatList>(null);
  const fadeAnim = useAnimatedValue(1);

  const finish = async () => {
    await SecureStore.setItemAsync('onboarding_done', '1');
    router.replace('/');
  };

  const goTo = (idx: number) => {
    Animated.sequence([
      Animated.timing(fadeAnim, { toValue: 0, duration: 120, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
    setCurrent(idx);
    listRef.current?.scrollToIndex({ index: idx, animated: true });
  };

  const handleNext = () => {
    if (current < SLIDES.length - 1) goTo(current + 1);
    else finish();
  };

  const slide = SLIDES[current];
  const slideBg     = highContrast ? '#FFFFFF' : slide.bg;
  const slideAccent = highContrast ? '#0040CC' : slide.accent;

  return (
    <SafeAreaView style={[s.wrap, { backgroundColor: slideBg }]}>
      <StatusBar barStyle="dark-content" backgroundColor={slideBg} />

      {/* Skip */}
      <TouchableOpacity style={s.skipBtn} onPress={finish}>
        <T style={s.skipTxt}>{t.onboardingSkip}</T>
      </TouchableOpacity>

      {/* Slides (hidden scroll, we animate via state) */}
      <FlatList
        ref={listRef}
        data={SLIDES}
        horizontal
        pagingEnabled
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => String(i)}
        style={{ flex: 0 }}
        renderItem={({ item }) => (
          <View style={{ width: columnWidth(winW), alignItems: 'center' }}>
            {/* empty, content rendered below */}
          </View>
        )}
      />

      {/* Animated content */}
      <Animated.View style={[s.content, formCol(winW), { opacity: fadeAnim }]}>
        <T style={[s.title, { color: slideAccent }]}>{(t as any)[slide.titleKey]}</T>
        <T style={[s.sub, { color: highContrast ? '#1A1A1A' : TEXT.grey }]}>{(t as any)[slide.subKey]}</T>
      </Animated.View>

      {/* Bottom */}
      <View style={[s.bottom, formCol(winW)]}>
        {/* Dots */}
        <View style={s.dotsRow}>
          {SLIDES.map((sl, i) => (
            <TouchableOpacity key={i} onPress={() => goTo(i)}>
              <Animated.View
                style={[
                  s.dot,
                  i === current
                    ? [s.dotActive, { backgroundColor: sl.dot }]
                    : s.dotInactive,
                ]}
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* Next / Start */}
        <TouchableOpacity
          style={[s.nextBtn, { backgroundColor: slideAccent }]}
          onPress={handleNext}
          activeOpacity={0.85}
        >
          <T style={s.nextTxt}>
            {/* Forward is → only in a left-to-right language; in he/ar it pointed back. */}
            {current === SLIDES.length - 1 ? t.onboardingStart : t.onboardingNext}
          </T>
        </TouchableOpacity>

        {/* A&M Clean branding */}
        <T style={s.brand}>A&M Clean</T>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  wrap:    { flex: 1 },
  skipBtn: { alignSelf: 'flex-end', paddingHorizontal: 20, paddingVertical: 16 },
  skipTxt: { fontSize: 14, color: TEXT.grey, fontWeight: '600', textAlign: 'center' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36, gap: 20 },
  title:   { fontSize: 26, fontWeight: '900', textAlign: 'center', lineHeight: 34 },
  sub:     { fontSize: 16, color: TEXT.grey, textAlign: 'center', lineHeight: 26, maxWidth: 300 },
  bottom:  { paddingHorizontal: 32, paddingBottom: 40, alignItems: 'center', gap: 20 },
  dotsRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dot:     { height: 8, borderRadius: 4 },
  dotActive:  { width: 24 },
  dotInactive:{ width: 8, backgroundColor: '#CBD5E1' },
  nextBtn: { ...BTN, width: '100%', elevation: 3, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  nextTxt: { fontSize: 17, fontWeight: '900', color: '#fff', letterSpacing: 0.3, textAlign: 'center' },
  brand:   { fontSize: 13, color: TEXT.grey, fontWeight: '600', marginTop: -8 },
});

