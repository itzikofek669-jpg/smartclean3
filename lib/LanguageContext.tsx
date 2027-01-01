import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { setTrLang } from './trNow';
import { TEXT_FACE } from './PlainText';
import { useLangSync } from './langSync';
import { Text as RNText, TextProps, StyleSheet as RNStyleSheet, Platform, Settings, I18nManager } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from './firebase';
import { guessLang, langAfterSignIn } from './deviceLang';
import translations, { Lang, Translations } from './translations';
import { TEXT } from './textColors';

export type TextScale = 1 | 1.15 | 1.3;

type LanguageContextType = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Translations;
  isRTL: boolean;
  flipSide: boolean;
  setFlipSide: (v: boolean) => void;
  textScale: TextScale;
  setTextScale: (v: TextScale) => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
};

const VALID_LANGS: Lang[] = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];
const STORAGE_KEY    = 'app_lang';
const FLIP_KEY       = 'flip_side';
const SCALE_KEY      = 'text_scale';
const CONTRAST_KEY   = 'high_contrast';
/**
 * Set while the language on screen is the phone's guess, cleared once a pick or
 * a sign-in saves one (setLang). A launch that closed before the profile
 * answered left no saved language, and the next one — signed in, so "used here
 * before" — opened in Hebrew, not a guess, and useLangSync wrote Hebrew over
 * the account's own language (review 21.12.2026).
 */
const GUESS_KEY      = 'lang_guess_open';

/**
 * The phone's languages, the one it shows first (lib/deviceLang decides).
 *
 * iPhone: its own list of languages (AppleLanguages, from RN's Settings).
 * Not Intl there: it reads NSLocale.currentLocale, whose language follows the
 * app's own localisations (app.json "locales" has no Hebrew and no Arabic), so
 * a Hebrew iPhone could read as English. Android: the language it is set to,
 * as Android names it ('iw_IL' for Hebrew on many phones), Intl if missing.
 * Neither seen on a device yet (21.12.2026): nothing readable means Hebrew.
 */
function phoneLocales(): unknown[] {
  try {
    if (Platform.OS === 'ios') {
      const list = Settings.get('AppleLanguages');
      return Array.isArray(list) ? list : [];
    }
    const id = (I18nManager.getConstants() as { localeIdentifier?: string | null }).localeIdentifier;
    return [id || Intl.DateTimeFormat().resolvedOptions().locale];
  } catch {
    return [];
  }
}

/**
 * Has anyone used the app on this phone before? The phone's language is a
 * guess for a first launch only: everyone else opens in Hebrew, as always,
 * until they pick another. Besides a saved language (read by the caller): the
 * email of the last sign-in (it stays after a sign-out), a session still signed in, and the first-run
 * help and the calendar question that everyone reaching the home screen is
 * shown. On an iPhone what SecureStore keeps (the keychain) outlives a
 * reinstall too.
 */
async function usedHereBefore(): Promise<boolean> {
  const [email, calendar, help, signedIn] = await Promise.all([
    SecureStore.getItemAsync('remember_email').catch(() => null),
    SecureStore.getItemAsync('cal_perm_asked').catch(() => null),
    AsyncStorage.multiGet(['am-help-seen-client', 'am-help-seen-cleaner']).catch(() => []),
    auth.authStateReady().then(() => !!auth.currentUser, () => false),
  ]);
  return !!email || !!calendar || help.some(([, v]) => v != null) || signedIn;
}

type StartPrefs = { lang: Lang; guessed: boolean; flip: boolean; scale: TextScale | null; contrast: boolean };
let startPrefs: StartPrefs | null = null;
let startLoad: Promise<void> | null = null;
let changedPrefs: Partial<StartPrefs> = {};

/**
 * What was changed since the app opened. Android draws the app anew inside the
 * same run when the phone's text size changes: the provider then starts from
 * startPrefs again, and with the launch's values the screen went back to the
 * previous language while trNow stayed in the picked one (22.12.2026).
 */
function keepPrefs(p: Partial<StartPrefs>): void {
  changedPrefs = { ...changedPrefs, ...p };
  if (startPrefs) startPrefs = { ...startPrefs, ...p };
}

/**
 * What the app opens with — the language, and whether it is only the phone's
 * guess (lib/deviceLang) — read once, before the first frame. It used to be
 * read after it: everything was drawn in Hebrew, right to left, and switched
 * once storage answered.
 */
function loadStartPrefs(): Promise<void> {
  startLoad ??= (async () => {
    const [savedLang, savedFlip, savedScale, savedContrast, guessOpen] = await Promise.all(
      [STORAGE_KEY, FLIP_KEY, SCALE_KEY, CONTRAST_KEY, GUESS_KEY].map(k => SecureStore.getItemAsync(k).catch(() => null)),
    );
    let lang: Lang = 'he';
    let guessed = false;
    if (savedLang && VALID_LANGS.includes(savedLang as Lang)) lang = savedLang as Lang;
    // Still a guess when the last launch's was never settled (GUESS_KEY).
    else if (guessOpen || !(await usedHereBefore())) {
      lang = guessLang(phoneLocales());
      guessed = true;
      if (!guessOpen) SecureStore.setItemAsync(GUESS_KEY, '1').catch(() => {});
    }
    startPrefs = {
      lang, guessed,
      flip: savedFlip === 'true',
      scale: savedScale ? parseFloat(savedScale) as TextScale : null,
      contrast: savedContrast === 'true',
      ...changedPrefs,
    };
    setTrLang(startPrefs.lang);
  })().catch(() => {});
  return startLoad;
}

/**
 * For the root layout: true once the start preferences are read. It draws
 * nothing before, the Stack included — so no redirect runs before the Stack is
 * there (expo-router throws), and the first frame is in the language and faces
 * its way (LayoutDirection). Storage that never answers still gets the app on
 * screen after 2.5 s, in Hebrew, as it always started.
 */
export function useStartPrefsReady(): boolean {
  const [ready, setReady] = useState(() => startPrefs != null);
  useEffect(() => {
    if (ready) return;
    let alive = true;
    const late = setTimeout(() => { if (alive) setReady(true); }, 2500);
    void loadStartPrefs().then(() => { if (alive) setReady(true); });
    return () => { alive = false; clearTimeout(late); };
  }, [ready]);
  return ready;
}

const LanguageContext = createContext<LanguageContextType>({
  lang: 'he',
  setLang: () => {},
  t: translations.he,
  isRTL: true,
  flipSide: false,
  setFlipSide: () => {},
  textScale: 1,
  setTextScale: () => {},
  highContrast: false,
  setHighContrast: () => {},
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // Read before the root layout draws anything (useStartPrefsReady); the
  // defaults only if storage did not answer in time.
  const [lang,         setLangState]         = useState<Lang>(() => startPrefs?.lang ?? 'he');
  const [flipSide,     setFlipSideState]     = useState(() => startPrefs?.flip ?? false);
  const [textScale,    setTextScaleState]    = useState<TextScale>(() => startPrefs?.scale ?? 1);
  const [highContrast, setHighContrastState] = useState(() => startPrefs?.contrast ?? false);
  const [langLoaded,   setLangLoaded]          = useState(() => startPrefs != null);
  // The phone's language on a first launch (lib/deviceLang): shown, not saved,
  // until a pick or a sign-in settles it. Meanwhile the profile is not written:
  // a guess must not replace the language an account already has.
  const [guessed,      setGuessed]             = useState(() => startPrefs?.guessed ?? false);
  const picked = useRef(false);
  useLangSync(lang, langLoaded && !guessed);

  useEffect(() => {
    if (langLoaded) return;
    // Storage answered after the app was already on screen.
    void loadStartPrefs().then(() => {
      const p = startPrefs;
      if (p && !picked.current) {
        setLangState(p.lang);
        setTrLang(p.lang);
        setGuessed(p.guessed);
      }
      if (p?.flip) setFlipSideState(true);
      if (p?.scale) setTextScaleState(p.scale);
      if (p?.contrast) setHighContrastState(true);
      setLangLoaded(true);
    });
  }, [langLoaded]);

  const setLang = (l: Lang) => {
    picked.current = true;
    setGuessed(false);
    setLangState(l);
    setTrLang(l);
    keepPrefs({ lang: l, guessed: false });
    // The guess is settled once the language is saved, not before (GUESS_KEY).
    SecureStore.setItemAsync(STORAGE_KEY, l).then(() => SecureStore.deleteItemAsync(GUESS_KEY)).catch(() => {});
  };

  // Signed in with the language still a guess: the account's own takes over
  // (langAfterSignIn), and is saved here as if picked. A snapshot, not one
  // read: mid sign-up the account exists before its profile, and the profile
  // brings the language the form was filled in. Picking a language first ends
  // this, and nothing is changed.
  useEffect(() => {
    if (!guessed) return;
    let stopDoc: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(auth, (user) => {
      stopDoc?.();
      stopDoc = undefined;
      if (!user) return;
      const stop = onSnapshot(doc(db, 'users', user.uid), (snap) => {
        if (!snap.exists()) return;
        stop();
        if (picked.current) return;
        setLang(langAfterSignIn(snap.data()) ?? startPrefs?.lang ?? 'he');
      }, () => { /* offline or refused: the guess stays until the next sign-in */ });
      stopDoc = stop;
    });
    return () => { stopAuth(); stopDoc?.(); };
  }, [guessed]);

  const setFlipSide = (v: boolean) => {
    setFlipSideState(v);
    keepPrefs({ flip: v });
    SecureStore.setItemAsync(FLIP_KEY, v ? 'true' : 'false').catch(() => {});
  };

  const setTextScale = (v: TextScale) => {
    setTextScaleState(v);
    keepPrefs({ scale: v });
    SecureStore.setItemAsync(SCALE_KEY, String(v)).catch(() => {});
  };

  const setHighContrast = (v: boolean) => {
    setHighContrastState(v);
    keepPrefs({ contrast: v });
    SecureStore.setItemAsync(CONTRAST_KEY, v ? 'true' : 'false').catch(() => {});
  };

  return (
    <LanguageContext.Provider value={{
      lang, setLang,
      t: translations[lang],
      isRTL: lang === 'he' || lang === 'ar',
      flipSide, setFlipSide,
      textScale, setTextScale,
      highContrast, setHighContrast,
    }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

/** מכפיל גודל גופן לפי הגדרת הנגישות */
export function useFS() {
  const { textScale } = useContext(LanguageContext);
  return (base: number) => Math.round(base * textScale);
}

/**
 * T — רכיב Text שמכפיל fontSize אוטומטית לפי textScale מהקונטקסט.
 * משמש במקום <Text> בכל האפליקציה — כל שאר ה-props עוברים ישירות.
 *
 * בעברית ובערבית טקסט בלי textAlign משלו מיושר לימין. האפליקציה לא קוראת ל-
 * I18nManager.forceRTL, ולכן ברירת המחדל של RN הייתה שמאל: כרטיסים שלמים
 * (תאריך, סוג הניקיון, פירוט, כתובת) נראו משמאל לימין. טקסט מקונן בתוך T אחר
 * לא מקבל יישור — ב-iOS היישור של התו הראשון בפסקה קובע לכל הפסקה, וכותרת
 * ממורכזת עם מילה מודגשת בתחילתה הייתה זזה לימין.
 */
const InsideText = createContext(false);

export function T({ style, children, ...props }: TextProps) {
  const { textScale, lang } = useContext(LanguageContext);
  const nested = useContext(InsideText);
  const needsDevanagari = lang === 'hi' &&
    typeof children === 'string' &&
    /[ऀ-ॿ]/.test(children);
  // On Android every label names its typeface (lib/PlainText.tsx says why). A
  // piece inside another keeps the one around it.
  const hiFont = needsDevanagari ? { fontFamily: 'NotoSansDevanagari_400Regular' } : nested ? null : TEXT_FACE;
  const flat: any = style ? RNStyleSheet.flatten(style) ?? {} : {};
  // Every language. In the five left-to-right ones the root is mirrored
  // (LayoutDirection in app/_layout.tsx) and Android swaps a Text's left and
  // right under it — so Hebrew's 'right' comes out left there, and text with
  // no alignment of its own (which would start from the mirrored right) is
  // given the same 'right' to land on the left.
  const rtlAlign = !nested && flat.textAlign == null ? { textAlign: 'right' as const } : null;

  // הינדי: הקטנת פונט אוטומטית אם הטקסט לא מתאים לכפתור
  // Labels only. Given to every Hindi text, it cut each paragraph after its
  // second line: the support's answers, the explanations (20.12.2026).
  const hiAdjust = needsDevanagari && !props.numberOfLines && children.length <= 32 && !children.includes('\n')
    ? { adjustsFontSizeToFit: true, numberOfLines: 2, minimumFontScale: 0.65 }
    : {};

  const inner = nested ? children : <InsideText.Provider value>{children}</InsideText.Provider>;
  if (textScale === 1) return <RNText style={[hiFont, style, rtlAlign]} {...hiAdjust} {...props}>{inner}</RNText>;
  const scaled = flat.fontSize != null
    ? { ...flat, ...hiFont, ...rtlAlign, fontSize: Math.round(flat.fontSize * textScale) }
    : { ...flat, ...hiFont, ...rtlAlign };
  return <RNText style={scaled} {...hiAdjust} {...props}>{inner}</RNText>;
}

/**
 * שורות (flexDirection: 'row') בגיליון סגנונות — בעברית ובערבית הפוכות, כדי שהפריט
 * הראשון יעמוד מימין. האפליקציה לא מפעילה RTL של המערכת, ולכן כל שורה שלא הופכים
 * נשארת משמאל לימין. מקבלים רק את המפתחות שצריך: יש שורות שכבר נכתבו הפוכות.
 */
export function rtlRows<S extends Record<string, any>>(styles: S, _isRTL: boolean, keys: (keyof S)[]): S {
  // Always: the app is laid out right to left, and the five left-to-right
  // languages get the whole tree mirrored at the root (LayoutDirection in
  // app/_layout.tsx) — flipping here too would undo it.
  const out: any = { ...styles };
  for (const k of keys) {
    if (out[k] && out[k].flexDirection === 'row') out[k] = { ...out[k], flexDirection: 'row-reverse' };
  }
  return out;
}

/**
 * צבעי ניגודיות גבוהה — שחור על לבן (WCAG AAA ≥ 7:1)
 * לא "מצב לילה" — רקע בהיר עם טקסט כהה וגבולות שחורים בולטים
 */
export const HC = {
  bg:      '#FFFFFF',   // רקע לבן נקי
  card:    '#F0F0F0',   // כרטיסים — אפור בהיר
  text:    '#000000',   // טקסט שחור מלא
  sub:     '#1A1A1A',   // טקסט משני — כמעט שחור
  border:  '#000000',   // גבול שחור עבה
  blue:    '#0040CC',   // כחול כהה — ניגודיות גבוהה על לבן
  red:     '#B30000',   // אדום כהה
  green:   '#005C00',   // ירוק כהה
};

export function useHighContrast() {
  const { highContrast } = useContext(LanguageContext);
  return highContrast;
}

export type AppColors = {
  blue: string; blueDark: string; blueLight: string; bluePale: string;
  blueBorder: string; textDark: string; textMid: string; textSub: string;
  /** `green` is for dots, borders and switches; `greenText` for green words, and for the ground under white ones. */
  green: string; greenText: string; greenBg: string; gold: string; orange: string; orangeBg: string;
  white: string; grayBg: string; grayBorder: string; error: string;
  bg: string; card: string;
  // shorthand aliases
  text: string; sub: string;
};

const NORMAL_COLORS: AppColors = {
  blue:       '#185FA5',
  blueDark:   '#0D4F96',
  blueLight:  '#E6F1FB',
  bluePale:   '#FAF7F2',
  blueBorder: '#B5D4F4',
  textDark:   '#042C53',
  textMid:    TEXT.midBlue,
  textSub:    TEXT.lightBlue,
  green:      '#10B981',
  greenText:  TEXT.green,
  greenBg:    '#D1FAE5',
  gold:       '#F59E0B',
  orange:     '#F97316',
  orangeBg:   '#FEF3C7',
  white:      '#FFFFFF',
  grayBg:     '#F1F5F9',
  grayBorder: '#E2EAF3',
  error:      '#DC2626',   // words, and the ground under white ones, as on the website: #EF4444 was 3.8 on white (1.1.2027)
  bg:         '#FAF7F2',
  card:       '#FFFFFF',
  text:       '#042C53',
  sub:        TEXT.lightBlue,
};

const HC_COLORS: AppColors = {
  blue:       '#0040CC',
  blueDark:   '#002080',
  blueLight:  '#FFFFFF',
  bluePale:   '#FFFFFF',
  blueBorder: '#000000',
  textDark:   '#000000',
  textMid:    '#000000',
  textSub:    '#1A1A1A',
  green:      '#005C00',
  greenText:  '#005C00',
  greenBg:    '#CCFFCC',
  gold:       '#7A4800',
  orange:     '#7A2E00',
  orangeBg:   '#FFE0CC',
  white:      '#FFFFFF',
  grayBg:     '#FFFFFF',
  grayBorder: '#000000',
  error:      '#B30000',
  bg:         '#FFFFFF',
  card:       '#F0F0F0',
  text:       '#000000',
  sub:        '#1A1A1A',
};

export function useAppColors(): AppColors {
  const { highContrast } = useContext(LanguageContext);
  return highContrast ? HC_COLORS : NORMAL_COLORS;
}
