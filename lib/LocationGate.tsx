import React, { useCallback, useEffect, useState } from 'react';
import { useCoverScreen } from './screenCover';
import { AppState, Linking, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import * as Location from 'expo-location';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { usePathname, useRouter } from 'expo-router';
import { auth, db } from './firebase';
import { useLanguage, T, useAppColors } from './LanguageContext';
import { formCol } from './wide';
import { logError } from './logError';
import { signOutOfDevice } from './signOutDevice';
import { BTN } from './buttonStyles';
import { setSignedOutTo } from './authRoute';

/**
 * נועל את האפליקציה למנקה שלא אישר גישה למיקום.
 *
 * כל המוצר בנוי על קרבה: מנקה רואה עבודות בטווח שהוא בחר, ולקוחות מוצאים אותו
 * לפי מרחק. חשבון מנקה בלי מיקום אינו חשבון מוגבל — הוא חשבון שאי אפשר להתאים
 * לו כלום, ולכן הוא נעול במקום להיראות שבור — חוץ ממסך הפרופיל: כתובת שם נותנת
 * לו מיקום (24.12.2026, כמו באתר).
 *
 * מנקים בלבד. לקוחות מחפשים לפי עיר ויכולים לעבוד בלי לשתף מיקום, ואדמין נעול
 * לא יוכל לתקן כלום.
 */
export default function LocationGate() {
  const { t } = useLanguage();
  const C = useAppColors();
  const col = formCol(useWindowDimensions().width);
  const [isCleaner, setIsCleaner] = useState(false);
  /**
   * האם לפרופיל יש קואורדינטות מההרשמה, שבה המיקום הוא חובה וסירוב עוצר את
   * ההרשמה.
   *
   * אלה הקואורדינטות שכל חישובי המרחק בשני המוצרים קוראים בפועל — רשימת
   * המנקים, המפה ורדיוס לוח העבודות. המיקום החי רק מוסיף מעליהן את חיווי
   * "כמה רחוק ממני עכשיו". חשבון שיש לו אותן ניתן להתאמה מלאה, ונעילתו הייתה
   * אכיפה של דרישה שכבר מולאה.
   */
  const [hasProfileCoords, setHasProfileCoords] = useState(false);
  const [allowed, setGranted] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  // The profile and its form stay open: the address is written there.
  const granted = allowed || pathname === '/profile';

  // The role and the place, for as long as the account is signed in: read once,
  // the lock stayed after an address was saved. יציאה מהחשבון מכבה את הנעילה מיד,
  // אחרת המסך היה נשאר תקוע מעל מסך הכניסה.
  useEffect(() => {
    let off: (() => void) | undefined;
    const unsub = onAuthStateChanged(auth, (user) => {
      off?.(); off = undefined;
      if (!user) { setIsCleaner(false); setGranted(true); return; }
      off = onSnapshot(doc(db, 'users', user.uid), (snap) => {
        const d = snap.data();
        setIsCleaner(d?.role === 'cleaner');
        setHasProfileCoords(typeof d?.lat === 'number' && typeof d?.lng === 'number');
      }, (err) => {
        // קריאה שנכשלה לא נועלת אף אחד — עדיף חשבון פתוח בלי לדעת את התפקיד
        // מאשר מנקה שנחסם בגלל תקלת רשת.
        logError('LocationGate/role', err);
        setIsCleaner(false);
      });
    });
    return () => { unsub(); off?.(); };
  }, []);

  const check = useCallback(async () => {
    // אין setState כאן ללקוח/אדמין: הרינדור כבר יוצא מוקדם על !isCleaner, וקביעת
    // state באופן סינכרוני מתוך effect גוררת רינדור מיותר בכל טעינה.
    if (!isCleaner) return;
    if (hasProfileCoords) { setGranted(true); return; }
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      setGranted(perm.status === 'granted');
    } catch (err) {
      logError('LocationGate/permission', err);
      setGranted(true);   // כנ"ל: תקלה אינה סירוב
    }
  }, [isCleaner, hasProfileCoords]);

  // הכלל לא רואה מבעד לגבול ה-async: כל setGranted ב-check רץ אחרי await, ולכן
  // שום state לא נקבע סינכרונית בגוף ה-effect. אזהרה שגויה.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void check(); }, [check]);

  // ההרשאה ניתנת בהגדרות המערכת, מחוץ לאפליקציה. בלי בדיקה חוזרת בחזרה לחזית
  // המנקה היה מפעיל את המיקום וממשיך לראות מסך נעול עד שיסגור ויפתח מחדש.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => sub.remove();
  }, [check]);

  useCoverScreen('location', isCleaner && !granted);

  if (!isCleaner || granted) return null;

  const tt = t as any;
  const ask = async () => {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status === 'granted') { setGranted(true); return; }
    // נדחה לצמיתות — הדיאלוג לא יופיע שוב, וההגדרות הן הדרך היחידה.
    if (!perm.canAskAgain) Linking.openSettings().catch(() => {});
  };

  return (
    <View style={[s.overlay, { backgroundColor: C.white }]}>
      <T style={[s.title, { color: C.textDark }, col]}>
        {tt.locationLockTitle || 'נדרשת הרשאת מיקום'}
      </T>
      <T style={[s.body, { color: C.textSub, marginBottom: 12 }, col]}>
        {tt.locationLockNoAddress
          || 'לא נמצאה כתובת בפרופיל שלך. הוסיפו כתובת בפרופיל והחשבון ייפתח — או אשרו מיקום בהגדרות.'}
      </T>
      <T style={[s.body, { color: C.textSub }, col]}>
        {tt.locationLockBody
          || 'ההתאמה בין נותני שירות ללקוחות מבוססת על מרחק, ולכן חשבון נותן שירות צריך כתובת בפרופיל או גישה למיקום. עד אז החשבון יישאר נעול.'}
      </T>
      <TouchableOpacity style={[s.btn, { backgroundColor: C.blue }]} onPress={ask}>
        <T style={s.btnText}>{tt.locationLockRecheck || 'הפעלתי — בדקו שוב'}</T>
      </TouchableOpacity>
      {/* An address there gives the place, with no permission at all (24.12.2026). */}
      <TouchableOpacity accessibilityRole="button" style={[s.btn, { marginTop: 12, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue }]} onPress={() => router.push('/profile')}>
        <T style={[s.btnText, { color: C.blue }]}>{tt.drawerProfile || 'הפרופיל שלי'}</T>
      </TouchableOpacity>
      <TouchableOpacity style={s.linkBtn} onPress={() => Linking.openSettings().catch(() => {})}>
        <T style={[s.linkText, { color: C.blue }]}>
          {tt.locationLockOpenSettings || 'פתיחת ההגדרות'}
        </T>
      </TouchableOpacity>
      {/* A way out: the lock covers every screen, the menu with "logout" too
          (audit 22.11.2026). The website's lock has one, and it lands on the
          sign-in form — here too, not the visitor's home (lib/authRoute). */}
      <TouchableOpacity style={s.linkBtn} onPress={() => {
        setSignedOutTo('/login');
        signOutOfDevice().catch(() => { setSignedOutTo(null); });
      }}>
        <T style={[s.linkText, { color: C.textSub }]}>{tt.drawerLogout || 'התנתקות'}</T>
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  // מכסה הכול, מעל ה-Stack ומעל סרגל הניווט, כדי שלא תישאר דרך עקיפה למסך אחר.
  overlay: {
    position: 'absolute',
    top: 0, start: 0, end: 0, bottom: 0,
    zIndex: 9999,
    elevation: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  title:    { fontSize: 22, fontWeight: '900', textAlign: 'center', marginBottom: 12 },
  body:     { fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 26 },
  btn:      { ...BTN, paddingHorizontal: 28, minWidth: 240 },
  btnText:  { color: '#fff', fontSize: 15, fontWeight: '800', textAlign: 'center' },
  linkBtn:  { marginTop: 16, padding: 8 },
  linkText: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
