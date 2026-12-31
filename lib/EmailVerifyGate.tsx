import React, { useCallback, useEffect, useRef, useState } from 'react';
import { signOutOfDevice } from './signOutDevice';
import { AppState, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { onAuthStateChanged, type User } from 'firebase/auth';
import * as SecureStore from 'expo-secure-store';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { mustVerifyEmail, sendVerificationEmail } from './emailVerification';
import { useLanguage, T, useAppColors } from './LanguageContext';
import { formCol } from './wide';
import { BACK_ARROW } from './BackIcon';
import { logError } from './logError';
import { BTN } from './buttonStyles';
import { useCoverScreen } from './screenCover';
import { setSignedOutTo } from './authRoute';
import { useSignUpHeld } from './signUpHold';
import { fixEmail } from './fixEmail';
import { keepIntent } from './guestIntent';
import { notSavedText } from './statusChange';
import TextInput from './DirTextInput';

/**
 * מחזיק חשבון שלא אומת בפתח — בלי לנתק אותו.
 *
 * הגרסה הראשונה ניתקה את החשבון החדש מיד אחרי ההרשמה. זה היה שגוי בשלוש דרכים,
 * וכולן צצו ברגע שמשתמש אמיתי ניסה:
 *
 *  - כשהמייל לא הגיע, החשבון פשוט ננעל בחוץ. אין סשן, אין שליחה חוזרת, אין דרך
 *    חזרה. שליחה שנכשלה הפכה לחשבון מת.
 *  - אחרי אישור המייל, המשתמש נזרק למסך הכניסה להקליד מייל וסיסמה שהזין דקה
 *    וחצי קודם.
 *  - יציאה מהאפליקציה מיד אחרי הרשמה נקראת כקריסה, לא ככלל.
 *
 * הישארות מחובר פותרת את שלושתן. הסשן עצמו לא שווה כלום — כל מסך חסום מאחורי
 * השער הזה, וחוקי Firestore מעולם לא העניקו דבר עבור "מחובר" בלבד — אבל הוא מה
 * שמאפשר לשלוח את המייל שוב ולהיכנס ישר פנימה ברגע שהכתובת מאומתת.
 */
export default function EmailVerifyGate() {
  const { t, lang, isRTL } = useLanguage();
  const C = useAppColors();
  const col = formCol(useWindowDimensions().width);
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [unverified, setBlocked] = useState(() => !!auth.currentUser && mustVerifyEmail(auth.currentUser));
  // Not over the sign-up form while the profile is still being saved (lib/signUpHold).
  const blocked = !useSignUpHeld() && unverified;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  // "The address is wrong? Fix it" (lib/fixEmail, 24.12.2026), under the address.
  const [fixOpen, setFixOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [pass, setPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [fixErr, setFixErr] = useState('');
  // Changed, and the sign-in after it did not go through: the way on is the sign-in form.
  const [signInWith, setSignInWith] = useState('');
  // While it runs nothing reloads the user: the change ends the session, and a reload of
  // an ended one signs the person out in the middle. Held on after an unclear answer too.
  const fixing = useRef(false);
  const reloading = useRef<Promise<unknown> | null>(null);
  const passRef = useRef<any>(null);

  useEffect(() => onAuthStateChanged(auth, u => {
    setUser(u);
    setBlocked(!!u && mustVerifyEmail(u));
    setNote('');
    // Another account, or none: nothing of the one before it stays on this screen.
    fixing.current = false;
    setFixOpen(false); setPass(''); setFixErr(''); setSignInWith('');
  }), []);

  /**
   * אימות נעשה בדפדפן, מחוץ לאפליקציה — לכן בודקים מחדש בכל חזרה לחזית.
   * `asked`: the button was pressed, and it answers; the button looked dead (24.12.2026).
   */
  const recheck = useCallback(async (asked = false) => {
    const u = auth.currentUser;
    if (!u || fixing.current) return;
    const wasBlocked = mustVerifyEmail(u);
    if (asked) { setBusy(true); setNote(''); }
    try {
      // הדגל צרוב באסימון, ולכן לחיצה על הקישור בדפדפן לא משנה כאן דבר עד רענון.
      await (reloading.current = u.reload());
      const still = mustVerifyEmail(u);
      setBlocked(still);
      // Flip the profile flag here, the instant verification is detected.
      //
      // It used to happen only on the home screen, which made a cleaner's
      // visibility to clients depend on her reopening the app after clicking
      // the link. Verify in a desktop browser, never reopen — and the account
      // is verified as far as Auth is concerned while the document still says
      // false, so she is filtered out of every client's list and search with
      // nothing to explain it. This is the moment we know, and she is signed
      // in, so it is also the moment we are allowed to write it.
      // Only when this gate was actually holding someone. Writing on every
      // foreground transition meant an account verified months ago re-wrote the
      // same value each time the app was opened.
      if (!still && wasBlocked) {
        // A fresh token first: the rules accept emailVerified: true only from a
        // token that says so, and the one in use predates the click. On the
        // profile that is there: a sign-up cut in the middle has none, and one
        // made of this flag alone would stand in its place (24.12.2026).
        u.getIdToken(true)
          .then(() => updateDoc(doc(db, 'users', u.uid), { emailVerified: true }))
          .catch(err => logError('EmailVerifyGate/flagVerified', err));
      }
      // Deliberately silent when still unverified: this runs every few seconds,
      // and a message that reappears on its own reads as a repeating failure.
      // The explicit button reports; the poll just waits.
      if (!still) setNote('');
      else if (asked) setNote((t as any).verifyEmailNotYet);
    } catch (err) {
      logError('EmailVerifyGate/reload', err);
      if (asked) setNote((t as any)[notSavedText(err) || 'verifyEmailNotYet']);
    } finally { if (asked) setBusy(false); }
  }, [t]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => { if (s === 'active') void recheck(); });
    return () => sub.remove();
  }, [recheck]);

  // While this screen is up, keep asking. The link is confirmed in a browser,
  // and coming back to a screen that still says "not verified" — with a button
  // to press — reads as though nothing happened. Polling lets the app open
  // itself the moment the address goes through, which is what the returning
  // user expects. Only runs while blocked, so it costs nothing otherwise.
  useEffect(() => {
    if (!blocked) return;
    const id = setInterval(() => { void recheck(); }, 4000);
    return () => clearInterval(id);
  }, [blocked, recheck]);

  // The order they came for waits with them at this door, on the device too: the
  // mail is read in another app, and this one may be closed meanwhile
  // (lib/guestIntent, 30.12.2026). Signed in and not signed up now, the same.
  const heldUid = blocked ? user?.uid : undefined;
  useEffect(() => { if (heldUid) keepIntent(heldUid); }, [heldUid]);

  // Home is mounted under this gate — see lib/screenCover.
  useCoverScreen('email', blocked && !!user);

  if (!blocked || !user) return null;

  const tt = t as any;

  /**
   * Open the inbox, not a blank compose window.
   *
   * `mailto:` opens a new message, which is not where the confirmation link is.
   * Android's own way to reach whatever mail app the person actually uses is
   * the APP_EMAIL category; Gmail's scheme is tried first because it is the
   * common case, and mailto: stays as the last resort so the button always
   * does something.
   */
  const openInbox = async () => {
    const targets = Platform.OS === 'android'
      ? ['googlegmail://', 'intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.APP_EMAIL;end', 'mailto:']
      : ['message://', 'googlegmail://', 'mailto:'];
    for (const url of targets) {
      try {
        if (await Linking.canOpenURL(url)) { await Linking.openURL(url); return; }
      } catch (_) { /* try the next one */ }
    }
    Linking.openURL('mailto:').catch(() => {});
  };

  /**
   * Sign out. The address stays for the sign-in form (app/login, 24.12.2026).
   * To the sign-in form, as the button says and as the website's gate does —
   * not the visitor's home, where '/' leads since 22.12.2026 (lib/authRoute).
   */
  const leave = async () => {
    await SecureStore.deleteItemAsync('remember_pass').catch(() => {});
    setSignedOutTo('/login');
    await signOutOfDevice().catch(() => { setSignedOutTo(null); });
  };

  const resend = async () => {
    setBusy(true); setNote('');
    try {
      await sendVerificationEmail(user, lang);
      setNote(tt.verifyEmailResent || 'שלחנו מייל אימות חדש.');
    } catch (err) {
      logError('EmailVerifyGate/resend', err);
      setNote(tt.verifyEmailSendFailed
        || 'לא הצלחנו לשלוח את מייל האימות. לחצו על שליחה שוב — ואם זה נמשך, פנו לתמיכה.');
    } finally { setBusy(false); }
  };

  const closeFix = () => { fixing.current = false; setFixOpen(false); setPass(''); setFixErr(''); };
  const openFix = () => { setNewEmail(user.email ?? ''); setShowPass(false); setNote(''); setFixErr(''); setFixOpen(true); };

  const fix = async () => {
    if (busy) return;
    if (!newEmail.trim() || !pass) { setFixErr(tt.loginFillBoth); return; }
    const email = newEmail.trim().toLowerCase();
    setBusy(true); setFixErr('');
    fixing.current = true;
    await reloading.current?.catch(() => {});
    const r = await fixEmail(email, pass).catch(() => 'failed' as const);
    // The one the sign-in form opens with from now on.
    if (r === 'done' || r === 'signIn') await SecureStore.setItemAsync('remember_email', email).catch(() => {});
    if (r === 'done') {
      // The same account, and a new object of it: Auth does not say so (lib/fixEmail).
      setUser(auth.currentUser);
      closeFix();
      try {
        await sendVerificationEmail(auth.currentUser!, lang);
        setNote(tt.fixEmailDone);
      } catch (err) {
        logError('EmailVerifyGate/fixSend', err);
        setNote(tt.fixEmailNotSent);
      }
      setBusy(false);
      return;
    }
    setBusy(false);
    if (r === 'same') { closeFix(); void resend(); return; }
    if (r === 'verified') { closeFix(); void recheck(true); return; }
    if (r === 'signIn') { setFixOpen(false); setPass(''); setSignInWith(email); return; }
    fixing.current = r === 'offline' || r === 'failed';
    setFixErr(r === 'invalid' ? tt.regErrInvalidEmail
      : r === 'password' ? tt.errWrongPassword
      : r === 'tooManyTries' ? tt.loginErrTooMany
      : tt[r === 'taken' ? 'fixEmailTaken' : r === 'tooMany' ? 'fixEmailTooMany' : r === 'offline' ? 'stNoNet' : 'fixEmailFailed']);
  };

  // The way out. Before the address could be put right here, a typo — yosi@gmial.com —
  // left a person facing a screen whose only actions all send mail to an inbox nobody
  // owns; and this overlay covers every screen, on each launch.
  const wayOut = (
    <TouchableOpacity style={s.linkBtn} disabled={busy && fixOpen} onPress={leave}>
      <T style={[s.linkText, { color: C.blue }]}>{tt.backToLogin || 'חזרה להתחברות'}</T>
    </TouchableOpacity>
  );

  if (signInWith) {
    return (
      <View style={[s.overlay, { backgroundColor: C.white }]}>
        <T style={[s.title, { color: C.textDark }, col]}>{tt.verifyEmailTitle || 'אימות כתובת המייל'}</T>
        <T style={[s.body, { color: C.textSub, marginBottom: 4 }, col]} accessibilityLiveRegion="polite">{tt.fixEmailSignIn}</T>
        <T style={[s.email, { color: C.textDark }, col]}>{signInWith}</T>
        {wayOut}
      </View>
    );
  }

  if (fixOpen) {
    const input = [s.input, { backgroundColor: C.blueLight, borderColor: C.blueBorder, color: C.textDark }];
    return (
      <View style={[s.overlay, { backgroundColor: C.white, padding: 0, alignItems: 'stretch' }]}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={s.form} keyboardShouldPersistTaps="handled">
            {/* The column on a view of its own (lib/wide, PAGE_COL). */}
            <View style={[{ padding: 32 }, col]}>
            <T style={[s.title, { color: C.textDark }]}>{tt.verifyEmailTitle || 'אימות כתובת המייל'}</T>
            <T style={[s.label, { color: C.textDark }]}>{tt.fixEmailLabel}</T>
            <TextInput
              style={input}
              accessibilityLabel={tt.fixEmailLabel}
              value={newEmail}
              onChangeText={setNewEmail}
              maxLength={200}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="username"
              autoComplete="email"
              textAlign={isRTL ? 'right' : 'left'}
              returnKeyType="next"
              onSubmitEditing={() => passRef.current?.focus()}
            />
            <T style={[s.label, { color: C.textDark }]}>{tt.fixEmailPassLabel}</T>
            <View style={{ justifyContent: 'center' }}>
              <TextInput
                ref={passRef}
                style={[...input, { paddingStart: 84 }]}
                accessibilityLabel={tt.fixEmailPassLabel}
                value={pass}
                onChangeText={setPass}
                secureTextEntry={!showPass}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                autoComplete="current-password"
                textAlign={isRTL ? 'right' : 'left'}
                returnKeyType="go"
                onSubmitEditing={() => { void fix(); }}
              />
              <TouchableOpacity style={s.eye} onPress={() => setShowPass(v => !v)} accessibilityRole="button">
                <T style={{ fontSize: 13, fontWeight: '800', color: C.blue }}>{showPass ? tt.wordHide : tt.wordShow}</T>
              </TouchableOpacity>
            </View>
            {!!fixErr && <T style={[s.note, { color: '#DC2626', marginTop: 14, marginBottom: 0 }]} accessibilityLiveRegion="assertive">{fixErr}</T>}
            <TouchableOpacity style={[s.btn, { backgroundColor: C.blue, marginTop: 18, opacity: busy ? 0.6 : 1 }]} disabled={busy} onPress={() => { void fix(); }}>
              <T style={s.btnText}>{busy ? '…' : tt.fixEmailBtn}</T>
            </TouchableOpacity>
            <TouchableOpacity style={s.linkBtn} disabled={busy} onPress={closeFix}>
              <T style={[s.linkText, { color: C.textSub }]}>{t.cancel}</T>
            </TouchableOpacity>
            {wayOut}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  return (
    <View style={[s.overlay, { backgroundColor: C.white }]}>
      <T style={[s.title, { color: C.textDark }, col]}>{tt.verifyEmailTitle || 'אימות כתובת המייל'}</T>
      <T style={[s.body, { color: C.textSub, marginBottom: 4 }, col]}>
        {tt.verifyEmailSentTo || 'שלחנו קישור אימות לכתובת:'}
      </T>
      <T style={[s.email, { color: C.textDark, marginBottom: 0 }, col]}>{user.email}</T>
      <TouchableOpacity style={{ padding: 6, marginBottom: 10 }} disabled={busy} onPress={openFix}>
        <T style={[s.linkText, { color: C.blue, fontSize: 14 }]}>{tt.fixEmailLink}</T>
      </TouchableOpacity>
      <T style={[s.body, { color: C.textSub }, col]}>
        {tt.verifyEmailInstructions
          || 'יש לפתוח את הקישור שבמייל ולחזור לכאן. אם המייל לא הגיע תוך כמה דקות, בדקו גם בתיקיית הספאם.'}
      </T>

      <T style={[s.note, { color: C.textSub }, col]}>
        {tt.verifyEmailWaiting || 'ממתינים לאישור… ברגע שתאשרו במייל, ניכנס אוטומטית.'}
      </T>
      {!!note && <T style={[s.note, { color: C.blue }, col]}>{note}</T>}

      <TouchableOpacity style={[s.btn, { backgroundColor: C.blue, opacity: busy ? 0.6 : 1 }]}
                        disabled={busy} onPress={() => { void recheck(true); }}>
        <T style={s.btnText}>{tt.verifyEmailContinue || 'אימתתי — המשך'}</T>
      </TouchableOpacity>
      <TouchableOpacity style={s.linkBtn} disabled={busy} onPress={resend}>
        <T style={[s.linkText, { color: C.blue }]}>{tt.verifyEmailResend || 'שליחת מייל אימות שוב'}</T>
      </TouchableOpacity>
      <TouchableOpacity style={s.linkBtn} onPress={openInbox}>
        <T style={[s.linkText, { color: C.textSub }]}>{tt.openMailApp || 'פתיחת אפליקציית המייל'}</T>
      </TouchableOpacity>

      {wayOut}
    </View>
  );
}

const s = StyleSheet.create({
  overlay: {
    position: 'absolute', top: 0, start: 0, end: 0, bottom: 0,
    zIndex: 10000, elevation: 10000,
    alignItems: 'center', justifyContent: 'center', padding: 32,
  },
  title:    { fontSize: 22, fontWeight: '900', textAlign: 'center', marginBottom: 12 },
  body:     { fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 18 },
  email:    { fontSize: 16, fontWeight: '800', textAlign: 'center', marginBottom: 16 },
  note:     { fontSize: 14, textAlign: 'center', marginBottom: 14 },
  btn:      { ...BTN, paddingHorizontal: 28, minWidth: 250 },
  btnText:  { color: '#fff', fontSize: 15, fontWeight: '800', textAlign: 'center' },
  linkBtn:  { marginTop: 14, padding: 6 },
  linkText: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  form:     { flexGrow: 1, justifyContent: 'center' },
  label:    { fontSize: 13, fontWeight: '700', marginBottom: 8, marginTop: 12, textAlign: 'right' },
  input:    { borderWidth: 1, borderRadius: 12, padding: 14, fontSize: 15 },
  eye:      { position: 'absolute', start: 8, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 8 },
});
