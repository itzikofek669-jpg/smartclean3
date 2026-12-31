import { isRtlNow, trNow } from '../lib/trNow';
import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text,  TouchableOpacity, StyleSheet,
  SafeAreaView, StatusBar, KeyboardAvoidingView, Keyboard, Platform, Alert, ScrollView, Modal, Image, useWindowDimensions,
} from 'react-native';
import TextInput from '../lib/DirTextInput';
import { useRouter } from 'expo-router';
import { signInWithEmailAndPassword } from 'firebase/auth';
import * as SecureStore from 'expo-secure-store';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { logError } from '../lib/logError';
import { sendResetMail } from '../lib/resetMail';
import { useLanguage, T, useAppColors, AppColors, rtlRows } from '../lib/LanguageContext';
import { Lang } from '../lib/translations';
import { BTN, BTN_SM } from '../lib/buttonStyles';
import HeaderButton from '../lib/HeaderButton';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { topInset } from '../lib/topInset';
import { formCol } from '../lib/wide';
import { useWindowBar } from '../lib/ownWindow';

function createS(c: AppColors) {
  return StyleSheet.create({
    wrap:         { flex: 1, backgroundColor: c.white },
    hero:         { alignItems: 'center', paddingTop: 0, paddingBottom: 0, backgroundColor: c.white, position: 'relative' },
    // Back to the visitor's home, where the sign-in was asked for (as register's).
    backBtn:      { position: 'absolute', top: 16, start: 16, zIndex: 2 },
    logo:         { fontSize: 44, marginBottom: 6 },
    title:        { fontSize: 32, fontWeight: '900', color: c.white, letterSpacing: -1 },
    subtitle:     { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 4 },

    langBtn:      { ...BTN_SM, flexDirection: 'row', gap: 8, marginTop: 14, backgroundColor: c.blueLight, paddingHorizontal: 16, borderWidth: 1.5, borderColor: c.blueBorder },
    langBtnFlag:  { fontSize: 18 },
    langBtnLabel: { fontSize: 14, fontWeight: '700', color: c.blue },
    langBtnArrow: { fontSize: 10, color: c.textSub, marginStart: 2 },

    langOverlay:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 32 },
    langMenu:         { backgroundColor: c.white, borderRadius: 20, width: '100%', maxWidth: 320, overflow: 'hidden' },
    langMenuTitle:    { fontSize: 15, fontWeight: '900', color: c.textDark, padding: 18, paddingBottom: 12, textAlign: 'center', borderBottomWidth: 1, borderBottomColor: c.blueBorder },
    langMenuItem:     { flexDirection: 'row', alignItems: 'center', padding: 16, paddingHorizontal: 20, gap: 14, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    langMenuItemActive: { backgroundColor: c.blueLight },
    langMenuFlag:     { fontSize: 26 },
    langMenuName:     { flex: 1, fontSize: 16, fontWeight: '600', color: c.textDark },
    langMenuNameActive: { color: c.blue, fontWeight: '800' },
    langMenuCheck:    { fontSize: 18, color: c.blue, fontWeight: '900' },

    card:         { backgroundColor: c.white, borderTopStartRadius: 32, borderTopEndRadius: 32, flex: 1 },
    cardTitle:    { fontSize: 22, fontWeight: '800', color: c.textDark, marginBottom: 20, textAlign: 'center' },
    field:        { marginBottom: 16 },
    label:        { fontSize: 13, fontWeight: '700', color: c.textDark, marginBottom: 8, textAlign: 'right' },
    input:        { backgroundColor: c.blueLight, borderRadius: 12, padding: 14, fontSize: 15, color: c.textDark, borderWidth: 1, borderColor: c.blueBorder },
    btn:          { ...BTN, backgroundColor: c.blue, marginTop: 8 },
    btnText:      { fontSize: 15, fontWeight: '800', color: c.white, textAlign: 'center' },
    divider:      { flexDirection: 'row', alignItems: 'center', marginVertical: 20, gap: 12 },
    dividerLine:  { flex: 1, height: 1, backgroundColor: c.blueBorder },
    dividerText:  { fontSize: 13, color: c.textSub, fontWeight: '600' },
    registerBtn:  { ...BTN, borderWidth: 1.5, borderColor: c.blue, marginBottom: 12 },
    registerBtnText: { fontSize: 15, fontWeight: '800', color: c.blue, textAlign: 'center' },

    socialRow:         { flexDirection: 'row', gap: 12, marginBottom: 16 },
    socialBtnTextGoogle:   { fontSize: 13, fontWeight: '700', color: '#3C4043' },
    socialBtnTextFacebook: { fontSize: 13, fontWeight: '700', color: c.white },
    googleIcon:   { fontSize: 16, fontWeight: '900', color: '#4285F4' },
    facebookIcon: { fontSize: 18, fontWeight: '900', color: c.white },
  });
}

const LANGS: { code: Lang; flag: string; label: string; nativeName: string }[] = [
  { code: 'he', flag: '🇮🇱', label: 'עב',  nativeName: 'עברית'   },
  { code: 'en', flag: '🇬🇧', label: 'EN',  nativeName: 'English'  },
  { code: 'ru', flag: '🇷🇺', label: 'РУ',  nativeName: 'Русский'  },
  { code: 'ar', flag: '🇸🇦', label: 'عر',  nativeName: 'العربية' },
  { code: 'fr', flag: '🇫🇷', label: 'FR',  nativeName: 'Français' },
  { code: 'hi', flag: '🇮🇳', label: 'हिं', nativeName: 'हिन्दी'  },
  { code: 'uk', flag: '🇺🇦', label: 'UK', nativeName: 'Українська' },
];

// ensureUserProfile נמחק. הוא לא נקרא מאף מקום — התחברות חברתית לא מחווטת,
// הכפתורים שלה לא מרונדרים — והוא כתב role: 'client' בלי תנאי, כלומר שימר
// בדיוק את הבאג ש-resolveRole קיים כדי למנוע, בקובץ ההתחברות. מי שיחווט
// התחברות חברתית יכתוב את יצירת הפרופיל דרך זרימת ההרשמה.

export default function LoginScreen() {
  const router = useRouter();
  const { t, lang, setLang, isRTL } = useLanguage();
  const C = useAppColors();
  const s = rtlRows(createS(C), isRTL, ['langBtn', 'langMenuItem', 'socialRow']);
  // React Native's SafeAreaView pads on iOS only; Android draws edge to edge,
  // so the back button moves below the status bar there itself.
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  // The system's window buttons over an iPad's own window: "back" stood under them.
  const bar = useWindowBar();
  // A lying iPad with the keyboard up: under the logo some 90 points were left for the form.
  const [kbOpen, setKbOpen] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setKbOpen(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setKbOpen(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  const noLogo = kbOpen && winW > winH;
  const backTop = Platform.OS === 'android' ? insets.top + 16 : 16;

  const [email,         setEmail]         = useState('');
  const [password,      setPassword]      = useState('');
  const [showPass,      setShowPass]      = useState(false);
  const [loading,       setLoading]       = useState(false);
  const [showLangMenu,  setShowLangMenu]  = useState(false);

  const currentLang = LANGS.find(l => l.code === lang) || LANGS[0];

  // The address of the last sign-in, filled in (Ofek, 24.12.2026). "Remember me" is
  // gone: one stays signed in until signing out, whatever was ticked, and the address
  // was forgotten at every sign-out even when it was.
  //
  // האימייל בלבד. קודם נשמרה גם הסיסמה כטקסט גלוי ב-SecureStore והוזרקה חזרה
  // לשדה — שיש לידו כפתור עין שמסיר את ההסתרה. מי שהרים טלפון לא נעול קרא
  // אותה. וזה לא קנה כלום: firebase.ts מאתחל את Auth עם
  // getReactNativePersistence, אז הסשן שורד הפעלה מחדש בלי שום סיסמה שמורה.
  useEffect(() => {
    (async () => {
      const savedEmail = await SecureStore.getItemAsync('remember_email').catch(() => null);
      // Not over what is being typed already.
      if (savedEmail) setEmail(typed => typed || savedEmail);
      // ניקוי חד-פעמי של סיסמאות שנשמרו בגרסאות קודמות.
      await SecureStore.deleteItemAsync('remember_pass').catch(() => {});
    })();
  }, []);

  const passwordRef = useRef<any>(null);
  const handleLogin = async () => {
    // A sentence, not "Email & Password" (audit 22.11.2026).
    if (!email.trim() || !password) return Alert.alert(t.error, (t as any).loginFillBoth ?? `${t.emailLabel} & ${t.passwordLabel}`);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      // חשבון לא מאומת כבר לא נזרק החוצה כאן. הניתוק הוא מה שנעל בחוץ את מי
      // שהמייל לא הגיע אליו, ומה שאילץ להקליד סיסמה מחדש אחרי האימות.
      // EmailVerifyGate חוסם את המסכים מתוך סשן חי שיכול לשלוח את המייל שוב.
      await SecureStore.setItemAsync('remember_email', email.trim()).catch(() => {});
      // אף פעם לא הסיסמה. הסשן נשמר ע"י Firebase עצמו.
      await SecureStore.deleteItemAsync('remember_pass').catch(() => {});
    } catch (e: any) {
      const msg =
        e.code === 'auth/user-not-found'      ? t.loginErrUserNotFound :
        e.code === 'auth/wrong-password'      ? t.loginErrWrongPassword :
        e.code === 'auth/invalid-email'       ? t.loginErrInvalidEmail :
        e.code === 'auth/invalid-credential'  ? t.loginErrInvalidCred :
        e.code === 'auth/too-many-requests'   ? t.loginErrTooMany :
        e.code === 'auth/network-request-failed' ? t.loginErrNetwork :
        e.code === 'auth/user-disabled'       ? t.loginErrDisabled :
        t.loginErrGeneric;
      // The reason goes to the log: a code in brackets, or the system's English, told nobody anything.
      logError('login', e);
      Alert.alert(t.error, msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.wrap}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={Platform.OS === 'android' ? topInset(insets) : 0} style={{ flex: 1, paddingTop: bar }}>

        {/* Hero */}
        <View style={[s.hero, noLogo && { minHeight: 64 }]}>
          <HeaderButton label={trNow('wordBack')} onDark={false} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={[s.backBtn, { top: backTop }]} />
          <Image
            source={require('../assets/images/logo-ui.png')}
            style={noLogo ? { width: 0, height: 0 } : { width: 300, height: 300, marginBottom: -45 }}
            resizeMode="contain"
          />
        </View>

        {/* Card */}
        <ScrollView style={s.card} keyboardShouldPersistTaps="handled">
          {/* The column on a view of its own (lib/wide, PAGE_COL). */}
          <View style={[{ padding: 28, paddingTop: 20, paddingBottom: 40 }, formCol(winW)]}>
          {/* Language button */}
          <View style={{ alignItems: 'center', marginBottom: 16 }}>
            <TouchableOpacity style={s.langBtn} onPress={() => setShowLangMenu(true)}>
              <T style={s.langBtnFlag}>{currentLang.flag}</T>
              <T style={s.langBtnLabel}>{currentLang.nativeName}</T>
            </TouchableOpacity>
          </View>

          <View style={s.field}>
            <T style={s.label}>{t.emailLabel}</T>
            <TextInput
              style={s.input}
              accessibilityLabel={t.emailLabel}
              placeholder="your@email.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholderTextColor={C.sub}
              textAlign={isRtlNow() ? 'right' : 'left'}
              // Return goes on to the password, and Return there signs in —
              // both only closed the keyboard (audit 22.11.2026).
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
          </View>

          <View style={s.field}>
            <T style={s.label}>{t.passwordLabel}</T>
            <View style={{ position: 'relative', justifyContent: 'center' }}>
              <TextInput
                style={[s.input, { paddingStart: 84 }]}
                accessibilityLabel={t.passwordLabel}
                placeholder={t.passwordHint}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPass}
                placeholderTextColor={C.sub}
                textAlign={isRtlNow() ? 'right' : 'left'}
                ref={passwordRef}
                returnKeyType="go"
                onSubmitEditing={() => { void handleLogin(); }}
              />
              <TouchableOpacity
                onPress={() => setShowPass(v => !v)}
                style={{ position: 'absolute', start: 8, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 8 }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <T style={{ fontSize: 13, fontWeight: '800', color: '#185FA5', textAlign: 'center' }}>{showPass ? trNow('wordHide') : trNow('wordShow')}</T>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity onPress={async () => {
            if (!email.trim()) return Alert.alert(t.error, t.enterEmailFirst);
            const r = await sendResetMail(email, lang);
            if (r === 'sent') return Alert.alert(t.resetSentTitle, t.resetSentMsg);
            // "Email not found" only when it is: too many tries said it too
            // (24.12.2026). As on the website.
            Alert.alert(t.error,
              r === 'unknown' ? t.emailNotFound :
              r === 'invalid' ? t.loginErrInvalidEmail :
              r === 'tooMany' ? t.loginErrTooMany :
              r === 'offline' ? t.loginErrNetwork :
              (t as any).resetNotSent);
          }} style={{ alignItems: 'flex-end', paddingVertical: 6, marginBottom: 4 }}>
            <T style={{ color: C.blue, fontSize: 13, fontWeight: '600', textAlign: 'center' }}>{t.forgotPasswordBtn}</T>
          </TouchableOpacity>

          <TouchableOpacity style={[s.btn, loading && { opacity: 0.7 }]} onPress={handleLogin} disabled={loading}>
            <T style={s.btnText}>{loading ? t.loggingIn : t.loginBtn}</T>
          </TouchableOpacity>

          <TouchableOpacity style={[s.registerBtn, { marginTop: 12 }]} onPress={() => router.push('/register')}>
            <T style={s.registerBtnText}>{t.registerLink}</T>
          </TouchableOpacity>

          </View>
        </ScrollView>

      </KeyboardAvoidingView>

      {/* Language picker modal */}
      <Modal visible={showLangMenu} transparent animationType="fade" onRequestClose={() => setShowLangMenu(false)}>
        {/* Beside the menu and not around it, as the home screen's (LangFab, 31.12.2026): around
            it, VoiceOver read the window as one button. */}
        <View style={s.langOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setShowLangMenu(false)} accessibilityRole="button" accessibilityLabel={t.closeBtn} />
          <View style={s.langMenu}>
            <T style={s.langMenuTitle}>{t.drawerLanguage}</T>
            {LANGS.map(l => (
              <TouchableOpacity
                key={l.code}
                style={[s.langMenuItem, lang === l.code && s.langMenuItemActive]}
                // At once, with no "Change the language?": before signing in
                // there is nothing to lose (Ofek, 21.12.2026). Signed in, the
                // pickers still ask (lib/confirmLang). Also for the language
                // already on screen: on a first launch that is the phone's,
                // a guess, and this makes it the one picked (lib/deviceLang).
                onPress={() => { setShowLangMenu(false); setLang(l.code); }}
                accessibilityRole="radio"
                accessibilityState={{ checked: lang === l.code }}
                accessibilityLabel={l.nativeName}
              >
                <T style={s.langMenuFlag}>{l.flag}</T>
                <T style={[s.langMenuName, lang === l.code && s.langMenuNameActive]}>{l.nativeName}</T>
                
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

