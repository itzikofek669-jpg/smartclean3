import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View,  TouchableOpacity, StyleSheet,
  StatusBar, Platform,
  Alert, ScrollView, Modal, ActivityIndicator, Animated, Keyboard,
 Image as RNImage } from 'react-native';
import { PlainText as Text, TEXT_FACE } from '../lib/PlainText';
import TextInput from '../lib/DirTextInput';
import HeaderButton from '../lib/HeaderButton';
import { useAnimatedValue } from '../lib/useAnimatedValue';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';

import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useNavigation, useRouter, useLocalSearchParams } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDocFromServer, writeBatch } from 'firebase/firestore';
import { batchProfile } from '../lib/privateProfile';
import { auth, db } from '../lib/firebase';
import { upsertStructuredAddress } from '../lib/savedAddresses';
import { batchAvatar } from '../lib/photos';
import {
  firstError, validateName, validateEmail, validatePassword,
  validatePhone, validateAge, validateDistance, validatePrice, normalizePhone,
} from '../lib/validate';
import { trNow } from '../lib/trNow';
import { clearIntent } from '../lib/guestIntent';
import { useLanguage, T, useAppColors, AppColors, rtlRows } from '../lib/LanguageContext';
import { Lang } from '../lib/translations';
import { TERMS_BY_LANG } from '../lib/terms';
import ServiceInfoBtn from '../lib/ServiceInfoBtn';
import { logError } from '../lib/logError';
import { devicePosition } from '../lib/devicePosition';
import { claimPhone } from '../lib/accountChecks';
import { mustVerifyEmail, sendVerificationEmail } from '../lib/emailVerification';
import { phonePlace } from '../lib/phonePlace';
import { holdForSignUp, useSignUpHeld } from '../lib/signUpHold';
import { SAVE_WAIT_MS, notSavedText } from '../lib/statusChange';
import { within } from '../lib/within';
import { homeAddress } from '../lib/homeTown';
import { CITY_COORDS } from '../lib/jobUtils';
import { cityFromAddress } from '../lib/cityFromAddress';
import { signUpPlace } from '../lib/townLookup';
import { pricesToSave, unpricedService } from '../lib/providerPrice';
import { BTN, BTN_SM } from '../lib/buttonStyles';

function createTM(c: AppColors) {
  return StyleSheet.create({
    header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.blueDark, padding: 16 },
    title:       { fontSize: 17, fontWeight: '800', color: c.white },
    body:        { fontSize: 14, color: c.textDark, lineHeight: 24, textAlign: 'right' },
    agreeBtn:    { ...BTN, backgroundColor: c.blue },
    agreeBtnText:{ fontSize: 15, fontWeight: '800', color: c.white, textAlign: 'center' },
  });
}

function createS(c: AppColors) {
  return StyleSheet.create({
    wrap:            { flex: 1, backgroundColor: c.white },
    hero:            { alignItems: 'center', paddingTop: 8, paddingBottom: 4, position: 'relative', backgroundColor: c.white },
    backBtn:         { position: 'absolute', top: 16, start: 16, zIndex: 2 },
    logo:            { fontSize: 44, marginBottom: 8 },
    title:           { fontSize: 22, fontWeight: '800', color: c.white },
    card:            { backgroundColor: c.white, borderTopStartRadius: 32, borderTopEndRadius: 32, flex: 1 },
    cardTitle:       { fontSize: 22, fontWeight: '800', color: c.textDark, marginBottom: 20, textAlign: 'center' },
    label:           { fontSize: 13, fontWeight: '700', color: c.textDark, marginBottom: 8, textAlign: 'right' },
    field:           { marginBottom: 14 },
    input:           { backgroundColor: c.blueLight, borderRadius: 12, padding: 14, fontSize: 15, color: c.textDark, borderWidth: 1, borderColor: c.blueBorder, textAlign: 'center' },
    inputError:      { borderColor: '#EF4444', borderWidth: 1.5, backgroundColor: '#FEF2F2' },
    sectionTitleError: { color: '#EF4444' },
    checkBoxError:   { borderColor: '#EF4444' },
    roleRow:         { flexDirection: 'row', gap: 12, marginBottom: 20 },
    roleBtn:         { flex: 1, backgroundColor: c.blueLight, borderRadius: 16, padding: 16, alignItems: 'center', borderWidth: 1.5, borderColor: c.blueBorder },
    roleBtnActive:   { borderColor: c.blue, backgroundColor: '#EBF4FF' },
    roleIcon:        { fontSize: 28, marginBottom: 6 },
    roleLabel:       { fontSize: 16, fontWeight: '800', color: c.textDark, marginBottom: 2, textAlign: 'center' },
    roleLabelActive: { color: c.blue },
    roleDesc:        { fontSize: 11, color: c.textSub, textAlign: 'center' },
    clientBlock:     { backgroundColor: c.blueLight, borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: c.blueBorder },
    freePromoCard:   { backgroundColor: '#D1FAE5', borderRadius: 14, padding: 14, marginBottom: 16, borderWidth: 1.5, borderColor: '#6EE7B7', alignItems: 'center' },
    freePromoText:   { fontSize: 13, fontWeight: '800', color: '#065F46', textAlign: 'center', lineHeight: 20 },
    cleanerBlock:    { backgroundColor: c.blueLight, borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: c.blueBorder },
    sectionTitle:    { fontSize: 13, fontWeight: '800', color: c.textDark, marginBottom: 10, marginTop: 4, textAlign: 'right' },
    pillRow:         { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
    availRow:        { flexDirection: 'row-reverse', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: c.blueBorder },
    availDayBtn:     { ...BTN_SM, minWidth: 56, paddingHorizontal: 8, backgroundColor: c.white, borderWidth: 1.5, borderColor: c.blueBorder },
    availDayBtnActive: { backgroundColor: c.blue, borderColor: c.blue },
    availDayText:    { fontSize: 12, fontWeight: '800', color: c.textDark, textAlign: 'center' },
    availDayTextActive: { color: c.white },
    availTimePickers: { flex: 1, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'flex-start', gap: 6, paddingEnd: 8 },
    availTimeGroup:  { flexDirection: 'row', alignItems: 'center', gap: 4 },
    availTimeLabel:  { fontSize: 11, fontWeight: '700', color: c.textSub },
    availTimeScroll: { flexDirection: 'row' },
    availTimeInput:  { width: 52, backgroundColor: c.blueLight, borderRadius: 8, borderWidth: 1, borderColor: c.blueBorder, paddingVertical: 6, paddingHorizontal: 4, fontSize: 14, fontWeight: '700', color: c.textDark, textAlign: 'center' },
    availTimeChip:   { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: c.white, borderWidth: 1, borderColor: c.blueBorder, marginEnd: 6 },
    availTimeChipActive: { backgroundColor: c.blue, borderColor: c.blue },
    availTimeChipText: { fontSize: 12, fontWeight: '600', color: c.textDark },
    availTimeChipTextActive: { color: c.white },
    pill:            { ...BTN_SM, paddingHorizontal: 12, backgroundColor: c.white, borderWidth: 1.5, borderColor: c.blueBorder },
    pillActive:      { backgroundColor: c.blue, borderColor: c.blue },
    pillText:        { fontSize: 13, fontWeight: '800', color: c.textDark, fontFamily: 'sans-serif', textAlign: 'center' },
    pillTextActive:  { color: c.white },
    termsBox:        { backgroundColor: c.blueLight, borderRadius: 14, padding: 14, marginBottom: 16, gap: 12, borderWidth: 1, borderColor: c.blueBorder },
    checkRow:        { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 10 },
    // The words with the link after them; what does not fit beside them goes under
    // them, and the box stands in the padding, beside both.
    checkLine:       { flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: 4, paddingEnd: 32 },
    checkLineBox:    { flexShrink: 1, marginEnd: -32 },
    checkFit:        { flex: 0, flexShrink: 1 },
    checkBox:        { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: c.blueBorder, backgroundColor: c.white, alignItems: 'center', justifyContent: 'center', marginTop: 1, flexShrink: 0 },
    checkBoxOn:      { backgroundColor: c.blue, borderColor: c.blue },
    checkMark:       { color: c.white, fontSize: 13, fontWeight: '900' },
    checkLabel:      { flex: 1, fontSize: 13, color: c.textDark, lineHeight: 20, textAlign: 'right' },
    checkLink:       { color: c.blue, fontWeight: '700', textDecorationLine: 'underline' },
    btn:             { ...BTN, backgroundColor: c.blue, marginTop: 4 },
    btnDisabled:     { backgroundColor: c.blueBorder },
    btnText:         { fontSize: 15, fontWeight: '800', color: c.white, textAlign: 'center' },
    // Photo picker
    photoPickerWrap:        { alignItems: 'center', marginBottom: 20, gap: 8 },
    photoPickerBtn:         { width: 110, height: 110, borderRadius: 55, position: 'relative' },
    photoPickerImg:         { width: 110, height: 110, borderRadius: 55, borderWidth: 3, borderColor: c.blue },
    photoPickerPlaceholder: { width: 110, height: 110, borderRadius: 55, backgroundColor: c.blueLight, borderWidth: 2.5, borderColor: c.blueBorder, alignItems: 'center', justifyContent: 'center' },
    photoPickerBadge:       { position: 'absolute', bottom: 4, end: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.white },
    photoPickerLabel:       { fontSize: 14, fontWeight: '700', color: c.textDark },
    photoPickerSub:         { fontSize: 12, color: c.textSub, textAlign: 'center' },
    // In the flow, directly under the input. It used to be absolute at a fixed
    // 50pt from the top of the field — but the field opens with its label, so
    // the list landed on the input and covered the address being typed. A
    // fixed offset also broke with the app's larger-text setting.
    // No maxHeight: the lookup returns up to six rows (~250pt), and a 200pt cap
    // on a View that does not scroll hid the sixth under the privacy note.
    addrDropdown:    { marginTop: 4, backgroundColor: c.white, borderRadius: 10, borderWidth: 1, borderColor: c.blueBorder, elevation: 5 },
    addrSugRow:      { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 8 },
    addrSugBorder:   { borderBottomWidth: 1, borderBottomColor: c.blueBorder },
    addrSugText:     { fontSize: 14, color: c.textDark, flex: 1, textAlign: 'right' },
  });
}

const SERVICE_TYPES = [
  { key: 'ניקיון רגיל',              icon: '' },
  { key: 'ניקוי לפסח',             icon: '' },
  { key: 'חלונות',                 icon: '' },
  { key: 'שטיפת רכב',              icon: '' },
  { key: 'לאחר שיפוץ',             icon: '' },
  { key: 'ניקיון משרדים',           icon: '' },
  { key: 'ניקיון אחרי אירוע',       icon: '' },
  { key: 'מחסן ועליית גג',          icon: '' },
  { key: 'סידורי בגדים וארונות',    icon: '' },
  { key: 'ניקוי חדר מדרגות',       icon: '' },
];

const PAYMENT_OPTS = [
  { key: 'cash',   label: 'מזומן',           icon: '' },
  { key: 'bit',    label: 'Bit',              icon: '' },
  { key: 'paybox', label: 'PayBox',            icon: '' },
  { key: 'bank',   label: 'העברה בנקאית',   icon: '' },
];

const LANG_OPTS = [
  { key: 'he', label: 'עברית',    flag: '🇮🇱' },
  { key: 'en', label: 'English',  flag: '🇬🇧' },
  { key: 'ru', label: 'Русский',  flag: '🇷🇺' },
  { key: 'ar', label: 'العربية',  flag: '🇸🇦' },
  { key: 'fr', label: 'Français', flag: '🇫🇷' },
  // In their own script, as in the side menu.
  { key: 'hi', label: 'हिन्दी',   flag: '🇮🇳' },
  { key: 'uk', label: 'Українська', flag: '🇺🇦' },
];

function TermsModal({ visible, onClose, closeLabel, title, terms }: { visible: boolean; onClose: () => void; closeLabel: string; title: string; terms: string }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  const tm = createTM(C);
  const { isRTL } = useLanguage();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.white }}>
        {/* Pinned: a modal does not reliably follow the screen's mirroring, and
            in English the title sat on the right with ✕ on the left. Title at
            the start of the line, ✕ at the end, in every language. */}
        <View style={[tm.header, { direction: 'ltr', flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <T style={tm.title}>{title}</T>
          <HeaderButton label={trNow('closeBtn')} onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <T style={tm.body}>{terms}</T>
        </ScrollView>
        <View style={{ padding: 16 }}>
          <TouchableOpacity style={tm.agreeBtn} onPress={onClose}>
            <T style={tm.agreeBtnText}>{closeLabel}</T>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function Checkbox({ checked, onPress, label, linkLabel, onLinkPress, error }: {
  checked: boolean; onPress: () => void;
  label: string; linkLabel?: string; onLinkPress?: () => void; error?: boolean;
}) {
  const C = useAppColors();
  const s = createS(C);
  const box = (
    <TouchableOpacity style={[s.checkRow, !!linkLabel && s.checkLineBox]} onPress={onPress} activeOpacity={0.7}
      accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={label.trim()}>
      <View style={[s.checkBox, checked && s.checkBoxOn, error && s.checkBoxError]}>
        
      </View>
      <T style={[s.checkLabel, !!linkLabel && s.checkFit]}>{label}</T>
    </TouchableOpacity>
  );
  if (!linkLabel) return box;
  // Beside the box and not inside it: a screen reader takes a button as one piece,
  // and the terms could not be opened by it (24.12.2026).
  return (
    <View style={s.checkLine}>
      {box}
      <T style={[s.checkLabel, s.checkFit, s.checkLink]} accessibilityRole="link" onPress={onLinkPress}>{linkLabel}</T>
    </View>
  );
}

function SectionTitle({ children, error }: { children: string; error?: boolean }) {
  const C = useAppColors();
  const s = createS(C);
  return <T style={[s.sectionTitle, error && s.sectionTitleError]}>{error ? `${children}` : children}</T>;
}

// Android measures these bold words a hair narrower than it draws them, and the
// flag's button then dropped the word to a second line, cut in half ("हिन्दी",
// 23.12.2026). Spaces at the end are measured and never wrap: they are the room.
const PILL_ROOM = Platform.OS === 'android' ? '  ' : '';

function TogglePill({ label, active, onPress, devanagari }: { label: string; active: boolean; onPress: () => void; devanagari?: boolean }) {
  const C = useAppColors();
  const s = createS(C);
  return (
    <TouchableOpacity style={[s.pill, active && s.pillActive]} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }}>
      <T style={[s.pillText, active && s.pillTextActive, devanagari && { fontFamily: 'NotoSansDevanagari_400Regular', fontWeight: '400' }]}>{label}{PILL_ROOM}</T>
    </TouchableOpacity>
  );
}

// ─── Free Banner (הרשמה) ──────────────────────────────────────────────────────
function RegisterFreeBanner({ label1, sub1, label2, sub2, color1, color2, bg1, bg2, border1, border2 }: {
  label1: string; sub1: string; label2: string; sub2: string;
  color1: string; color2: string; bg1: string; bg2: string; border1: string; border2: string;
}) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { isRTL } = useLanguage();
  const p1 = useAnimatedValue(1);
  const p2 = useAnimatedValue(1);
  useEffect(() => {
    const anim = (val: Animated.Value, delay: number) =>
      Animated.loop(Animated.sequence([
        Animated.delay(delay),
        Animated.timing(val, { toValue: 1.12, duration: 600, useNativeDriver: true }),
        Animated.timing(val, { toValue: 1,    duration: 600, useNativeDriver: true }),
        Animated.delay(1800),
      ])).start();
    anim(p1, 0);
    anim(p2, 700);
  }, []);
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 18, marginBottom: 14, paddingVertical: 14, paddingHorizontal: 12, borderWidth: 1.5, borderColor: '#6EE7B7', elevation: 3, shadowColor: '#10B981', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}>
      <Text style={{ fontSize: 13, fontWeight: '900', color: '#065F46', textAlign: 'center', marginBottom: 10 }}>{trNow('freeForever')}</Text>
      <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
        <View style={{ flex: 1, backgroundColor: bg1, borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1.5, borderColor: border1 }}>
          <Animated.Text style={{ ...TEXT_FACE, fontSize: 26, fontWeight: '900', color: color1, transform: [{ scale: p1 }] }}>{label1}</Animated.Text>
          <Text style={{ fontSize: 11, fontWeight: '700', color: color1, marginTop: 2 }}>{sub1}</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: bg2, borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1.5, borderColor: border2 }}>
          <Animated.Text style={{ ...TEXT_FACE, fontSize: 26, fontWeight: '900', color: color2, transform: [{ scale: p2 }] }}>{label2}</Animated.Text>
          <Text style={{ fontSize: 11, fontWeight: '700', color: color2, marginTop: 2 }}>{sub2}</Text>
        </View>
      </View>
    </View>
  );
}

export default function RegisterScreen() {
  const router = useRouter();
  const { lang, t, setLang, isRTL } = useLanguage();
  const C = useAppColors();
  // The fields read from the right in Hebrew, as on the login screen (they were centred).
  const s0 = rtlRows(createS(C), isRTL, ['roleRow', 'pillRow', 'availTimeGroup', 'addrSugRow']);
  const s = { ...s0, input: { ...s0.input, textAlign: (isRTL ? 'right' : 'left') as 'right' | 'left' } };

  // Base fields
  const [name,         setName]         = useState('');
  const [email,        setEmail]        = useState('');
  const [password,     setPassword]     = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // "המשך להרשמה" on the providers' preview (app/providers) opens this with
  // ?role=cleaner: the provider's role already chosen, still changeable.
  const { role: roleParam } = useLocalSearchParams<{ role?: string }>();
  const [role,     setRole]     = useState<'client' | 'cleaner'>(roleParam === 'cleaner' ? 'cleaner' : 'client');
  const [loading,  setLoading]  = useState(false);
  // The 280-point logo sits outside the scroll: with the keyboard up it left
  // a sliver for the form and hid the address suggestions (audit 22.11.2026).
  const [kbOpen, setKbOpen] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setKbOpen(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setKbOpen(false));
    return () => { a.remove(); b.remove(); };
  }, []);

  // Client-specific fields
  const [city,           setCity]           = useState('');
  const [addrSuggestions, setAddrSuggestions] = useState<string[]>([]);
  const addrTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // כתובת לקוח — בית פרטי או בניין דירות (בבניין חובה קומה + מספר דירה)
  const [isPrivateHouse, setIsPrivateHouse] = useState(false);
  const [clientFloor,    setClientFloor]    = useState('');
  const [clientApt,      setClientApt]      = useState('');

  const fetchAddrSuggestions = (text: string) => {
    if (addrTimer.current) clearTimeout(addrTimer.current);
    if (text.length < 2) { setAddrSuggestions([]); return; }
    addrTimer.current = setTimeout(async () => {
      try {
        // 100 characters at most — no address is longer, and a pasted paragraph went to Nominatim whole.
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text.trim().slice(0, 100))}&format=json&countrycodes=il&limit=6&addressdetails=1&accept-language=he`;
        const res = await fetch(url, { headers: { 'User-Agent': 'AMCleanApp/1.0' } });
        const json = await res.json();
        if (json && json.length > 0) {
          const results = json.map((p: any) => {
            const addr    = p.address || {};
            const road    = addr.road || addr.pedestrian || '';
            const houseNo = addr.house_number || '';
            const city    = addr.city || addr.town || addr.village || addr.municipality || '';
            const street  = road ? (houseNo ? `${road} ${houseNo}` : road) : p.display_name.split(',')[0];
            return street && city ? `${street}, ${city}` : p.display_name.split(',').slice(0, 2).join(', ');
          });
          // Once each: several OSM entries read the same once shortened ("הרצל 10, תל־אביב–יפו" three times).
          setAddrSuggestions(results.filter((r: string, i: number) => results.indexOf(r) === i));
        } else {
          setAddrSuggestions([]);
        }
      } catch (_) {}
    }, 350);
  };

  /**
   * החזרת מספר הבית שהמשתמש הקליד לתוך ההצעה שנבחרה.
   *
   * Nominatim מחזיר לרוב את הרחוב בלי מספר — חיפוש "רקפת 27 חריש" חוזר כ-
   * "רקפת, חריש". לחיצה על ההצעה דרסה את כל השדה, וה-27 פשוט נעלם: המשתמש
   * הקליד כתובת מלאה, בחר במה שנראה כמו אישור שלה, וקיבל כתובת חלקית.
   *
   * לכן אם להצעה אין מספר ולמה שהוקלד יש — המספר נשתל חזרה אחרי שם הרחוב.
   * להצעה שכבר כוללת מספר לא נוגעים: היא באה מהשרת ומדויקת יותר.
   */
  const withTypedHouseNumber = (typed: string, suggestion: string): string => {
    const parts  = suggestion.split(',');
    const street = parts[0].trim();
    const rest   = parts.slice(1).join(',').trim();
    if (/\d/.test(street)) return suggestion;
    // מספר עומד בפני עצמו, עם אות בית אופציונלית ("27", "27א", "12 B")
    const m = String(typed).match(/(?:^|\s)(\d{1,4}\s?[א-תA-Za-z]?)(?=\s|,|$)/);
    if (!m) return suggestion;
    const num = m[1].trim();
    return rest ? `${street} ${num}, ${rest}` : `${street} ${num}`;
  };

  const handleCityChange = (text: string) => {
    setCity(text);
    fetchAddrSuggestions(text);
  };

  const [prefLang,  setPrefLang]  = useState<string>(lang);

  // Cleaner-specific fields
  const [phone,          setPhone]          = useState('');
  const [bio,            setBio]            = useState('');
  const [types,          setTypes]          = useState<string[]>([]);
  const [payment,        setPayment]        = useState<string[]>([]);
  const [servicePricing, setServicePricing] = useState<Record<string, string>>({});
  const [photoB64,       setPhotoB64]       = useState<string | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [citizenship,    setCitizenship]    = useState('');
  const [isMobile,       setIsMobile]       = useState(true);
  const [cleanerAge,     setCleanerAge]     = useState('');
  const [cleanerAddress, setCleanerAddress] = useState('');
  // Opened when no town can be read in the address for certain (lib/homeTown).
  const [askTown,        setAskTown]        = useState(false);
  const [homeTownField,  setHomeTownField]  = useState('');
  // מנקה: כתובת = עיר + רחוב בלבד (ללא קומה/מספר דירה)
  const [maxDistance,    setMaxDistance]    = useState<number>(10);
  const [bringSupplies,  setBringSupplies]  = useState(true);

  type DayKey = 'sun'|'mon'|'tue'|'wed'|'thu'|'fri'|'sat';
  const DAY_KEYS: DayKey[] = ['sun','mon','tue','wed','thu','fri','sat'];
  const [availability, setAvailability] = useState<Record<DayKey, { active: boolean; start: number; end: number }>>(
    Object.fromEntries(DAY_KEYS.map(d => [d, { active: false, start: 8, end: 18 }])) as any
  );
  const toggleDay = (day: DayKey) =>
    setAvailability(prev => ({ ...prev, [day]: { ...prev[day], active: !prev[day].active } }));
  const setDayTime = (day: DayKey, field: 'start'|'end', val: number) =>
    setAvailability(prev => ({ ...prev, [day]: { ...prev[day], [field]: val } }));

  /**
   * Downscale + compress a picked photo into a base64 data URI small enough to
   * live inside the Firestore user document.
   *
   * Quality alone (the old `quality: 0.15` with no resize) is not a size
   * guarantee: a 12 MP photo of a detailed scene still lands in the hundreds of
   * kilobytes, and base64 adds another third on top. Firestore's document limit
   * is 1 MiB, and the profile photo shares that budget with every other field —
   * so on a modern phone camera, registration could fail on its very last write.
   *
   * Stepping down through explicit widths is the same approach the job-photo
   * picker already uses; this brings the two in line.
   */
  const compressPhoto = async (uri: string): Promise<string | null> => {
    try {
      let b64: string | null | undefined;
      for (const st of [{ width: 512, compress: 0.6 }, { width: 384, compress: 0.5 }, { width: 256, compress: 0.4 }]) {
        const out = await ImageManipulator.manipulateAsync(
          uri,
          [{ resize: { width: st.width } }],
          { compress: st.compress, format: ImageManipulator.SaveFormat.JPEG, base64: true },
        );
        b64 = out.base64;
        if (b64 && b64.length <= 120_000) break;
      }
      if (!b64 || b64.length > 200_000) return null;
      return `data:image/jpeg;base64,${b64}`;
    } catch (_) {
      return null;
    }
  };

  const applyPickedPhoto = async (uri?: string) => {
    if (!uri) return;
    const out = await compressPhoto(uri);
    if (!out) return Alert.alert(t.error, (t as any).imageReadError ?? 'לא הצלחנו לעבד את התמונה. נסה/י תמונה אחרת.');
    setPhotoB64(out);
  };

  const pickCleanerPhoto = () => {
    Alert.alert(t.photoPickerTitle, t.photoPickerTitle, [
      {
        text: t.photoGallery,
        onPress: async () => {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) return Alert.alert(t.error, t.photoGallery);
          const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false, quality: 1, base64: false, exif: false,
          });
          if (!res.canceled) await applyPickedPhoto(res.assets[0]?.uri);
        },
      },
      {
        text: t.photoCamera,
        onPress: async () => {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) return Alert.alert(t.error, t.photoCamera);
          const res = await ImagePicker.launchCameraAsync({
            allowsEditing: false, quality: 1, base64: false, exif: false,
          });
          if (!res.canceled) await applyPickedPhoto(res.assets[0]?.uri);
        },
      },
      { text: t.cancel, style: 'cancel' },
    ]);
  };

  // Terms
  const [termsOk,    setTermsOk]    = useState(false);
  const [ageOk,      setAgeOk]      = useState(false);
  const [privacyOk,  setPrivacyOk]  = useState(false);
  const [showTerms,  setShowTerms]  = useState(false);

  const toggleItem = (arr: string[], setArr: (v: string[]) => void, key: string) => {
    setArr(arr.includes(key) ? arr.filter(k => k !== key) : [...arr, key]);
  };

  // work-areas picker was removed — don't gate registration on it any more,
  // otherwise the button stays disabled forever with no reason shown.
  // A provider signs up with an address that names a town and with a photo, or
  // not at all (Ofek, 23.12.2026). The database holds the same (users create).
  const home = useMemo(() => homeAddress(cleanerAddress, homeTownField, CITY_COORDS), [cleanerAddress, homeTownField]);
  const addrGap = role === 'cleaner' ? home.gap : '';
  const canRegister = termsOk && ageOk && privacyOk && (role === 'client' || (types.length > 0 && payment.length > 0 && !!photoB64 && !addrGap));

  // ── סימון אדום לשדות חסרים אחרי ניסיון הרשמה ──
  const fphone    = phone.replace(/[-\s]/g, '');
  const missName  = submitAttempted && !name.trim();
  const missEmail = submitAttempted && !email.trim();
  const missPass  = submitAttempted && !!validatePassword(password);
  const missPhone = submitAttempted && !!validatePhone(fphone);
  const missTerms = submitAttempted && !termsOk;
  const missAge   = submitAttempted && !ageOk;
  const missPriv  = submitAttempted && !privacyOk;
  const missPhoto = submitAttempted && role === 'cleaner' && !photoB64;
  const missAddr  = submitAttempted && (addrGap === 'address' || (addrGap === 'town' && !askTown));
  const missTypes = submitAttempted && role === 'cleaner' && types.length === 0;
  const missPay   = submitAttempted && role === 'cleaner' && payment.length === 0;

  // Leaving with something filled in asks first (24.12.2026): "חזרה", Android's Back,
  // the iPhone's swipe or "already have an account" by mistake lost all of it. The
  // three boxes at the end are one press each and do not count. Once the sign-up went
  // through (signed in, and no longer held here) the layout takes the form away, and
  // nothing is asked. The router's own hook: it holds the swipe back too.
  const navigation = useNavigation();
  const signingUp = useSignUpHeld();
  const filled = [name, email, password, phone, city, clientFloor, clientApt, cleanerAge, citizenship, bio, cleanerAddress, homeTownField, ...Object.values(servicePricing)]
    .some(v => !!v.trim()) || !!photoB64 || types.length > 0 || payment.length > 0 || DAY_KEYS.some(d => availability[d].active);
  usePreventRemove(filled && (signingUp || !auth.currentUser), ({ data }) => {
    Alert.alert(trNow('leaveAsk'), '', [
      { text: trNow('stayBtn'), style: 'cancel' },
      { text: trNow('leaveBtn'), style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  // The account this form made or came back to, while its profile is not known to be saved.
  const madeHere = useRef<{ uid: string; isNew: boolean } | null>(null);
  // Left in the middle: the home screen says that there is no profile, and what to do.
  useEffect(() => () => holdForSignUp(false), []);

  const handleRegister = async () => {
    setSubmitAttempted(true);
    if (addrGap === 'town') setAskTown(true);
    if (!name.trim() || !email.trim() || password.length < 8)
      return Alert.alert(t.error, t.regErrFillFields);
    if (validatePhone(phone))
      return Alert.alert(t.error, t.regErrPhone);
    if (!termsOk)
      return Alert.alert(t.error, t.regErrTerms);
    if (!ageOk)
      return Alert.alert(t.error, t.regErrAge);
    if (!privacyOk)
      return Alert.alert(t.error, t.regErrPrivacy);
    if (role === 'client') {
      if (!city.trim() || city.trim().length < 5)
        return Alert.alert(t.error, t.regErrAddress ?? 'יש להזין כתובת מלאה');
      // גר בבניין דירות — חובה קומה ומספר דירה
      if (!isPrivateHouse) {
        if (!clientFloor.trim())
          return Alert.alert(t.error, t.fillFloorRequired ?? 'יש למלא קומה (או לסמן "בית פרטי")');
        if (!clientApt.trim())
          return Alert.alert(t.error, t.fillAptRequired ?? 'יש למלא מספר דירה (או לסמן "בית פרטי")');
      }
    }
    if (role === 'cleaner') {
      if (!photoB64)         return Alert.alert(t.error, t.photoRequiredMsg);
      if (addrGap)           return Alert.alert(t.error, addrGap === 'address' ? t.regErrAddress : (t as any).homeTownAsk);
      if (!types.length)     return Alert.alert(t.error, t.regErrTypes);
      if (!payment.length)   return Alert.alert(t.error, t.regErrPayment);
    }

    // ── ולידציה של הערכים עצמם ────────────────────────────────────────────
    // עד עכשיו נבדק רק ש"יש משהו בשדה". טלפון ריק, מחיר של 0 או 999999, גיל 3
    // וטווח הגעה של 10000 ק"מ כולם נכתבו בהצלחה ל-Firestore, והתגלו רק מאוחר
    // יותר כמנקה שאי אפשר להתקשר אליו או כהזמנה שהסכום בה חסר פשר.
    {
      const invalid = firstError(
        validateName(name),
        validateEmail(email),
        validatePassword(password),
        validatePhone(phone),
        ...(role === 'cleaner' ? [
          validateAge(cleanerAge),
          validateDistance(String(maxDistance)),
        ] : []),
      );
      if (invalid) return Alert.alert(t.error, invalid);
      // Every service she offers carries a real rate, or she appears priced at ₪0
      // — and only those: the price of a regular cleaning was asked of one who only
      // does windows, without saying whose price was missing (24.12.2026, as on the
      // website).
      if (role === 'cleaner') {
        const label = (key: string) => String(t.types[key] || key);
        const missing = unpricedService(types, servicePricing);
        if (missing) return Alert.alert(t.error, trNow('priceMissingFor', { service: label(missing) }));
        for (const key of types) {
          const bad = validatePrice(String(servicePricing[key] ?? ''));
          if (bad) return Alert.alert(t.error, `${label(key)}: ${bad}`);
        }
      }
      // A working day that ends before it starts — say a cleared "until" field,
      // stored as 0 — was saved as typed, and bookings were then checked
      // against hours she never meant.
      if (role === 'cleaner' && DAY_KEYS.some(d => availability[d].active
        && !(availability[d].start >= 6 && availability[d].end <= 23 && availability[d].end > availability[d].start))) {
        return Alert.alert(t.error, (t as any).availHoursInvalid ?? 'שעת הסיום של יום עבודה חייבת להיות אחרי שעת ההתחלה, בין 6:00 ל-23:00.');
      }
    }

    // ── מיקום — חובה לשני התפקידים ───────────────────────────────────────
    //
    // The whole product is proximity: a client sees who is near them, a
    // cleaner sees work within the distance they chose. An account with no
    // coordinates falls back to a region centroid, which puts a real person
    // tens of kilometres from where they are — they see the wrong jobs and
    // the wrong people see them.
    //
    // Where the address just typed is, and the phone only when that cannot be
    // found (lib/townLookup signUpPlace, 24.12.2026): one who signed up from
    // work stood on every client's map at work, and nobody at all could sign up
    // without letting the app know where the phone is. So the permission is
    // asked of nobody whose address was found, and refusing it stops nothing.
    //
    // Before the Auth account exists, so stopping here leaves nothing behind
    // to clean up.
    let coords: Awaited<ReturnType<typeof signUpPlace>> = null;
    let fromPhoneMap = false;
    // The button shows it is working from here: a position can take seconds
    // to come, and the screen sat still for eight and more (audit 22.11.2026).
    setLoading(true);
    try {
      const address = (role === 'cleaner' ? home.address : city).trim();
      const town = role === 'cleaner' ? home.town : cityFromAddress(address, CITY_COORDS);
      coords = await signUpPlace({
        address, town,
        listed: Object.prototype.hasOwnProperty.call(CITY_COORDS, town) ? CITY_COORDS[town] : null,
        headers: { 'User-Agent': 'A&M CleanApp/1.0' },
        device: async () => {
          const Location = await import('expo-location');
          let perm = await Location.getForegroundPermissionsAsync();
          if (perm.status !== 'granted') perm = await Location.requestForegroundPermissionsAsync();
          if (perm.status !== 'granted') return null;
          // The address once more, by the phone's own map, before where the phone is.
          // Only for an answer in her own town (lib/phonePlace).
          const hit = await phonePlace(address, town).catch(() => null);
          fromPhoneMap = !!hit;
          return hit ?? devicePosition();
        },
      });
    } catch (err) {
      logError('register:location', err);
    }
    if (!coords) {
      setLoading(false);
      return Alert.alert(t.error, trNow('regPlaceMissing'));
    }
    // No map service answered, and this is where the phone is now: she is told,
    // and it is looked for again (lib/townLookup PlaceUnsure).
    const byDevice = role === 'cleaner' && !!coords.unsure && !fromPhoneMap;

    // ── שלב 1: יצירת חשבון Auth ──────────────────────────────────────────
    // The form stays until the profile is there too (lib/signUpHold): the line can
    // drop between the two, and the account left with no profile was a dead end —
    // signing in showed an error, and signing up again "already registered".
    let user: User;
    // Made here, by this press or the one before it: only that one is ever taken back.
    let isNew = true;
    holdForSignUp(true);
    try {
      const mine = auth.currentUser;
      if (mine && madeHere.current?.uid === mine.uid && mine.email === email.trim().toLowerCase()) { user = mine; isNew = madeHere.current.isNew; }
      else {
        try {
          user = (await createUserWithEmailAndPassword(auth, email.trim(), password)).user;
          madeHere.current = { uid: user.uid, isNew: true };
        } catch (e: any) {
          if (e?.code !== 'auth/email-already-in-use') throw e;
          // His own, from a sign-up that was cut in the middle: the same password, and
          // the server says there is no profile. It is finished now. Any other account
          // is one to sign in to, as before.
          const back = await signInWithEmailAndPassword(auth, email.trim(), password).catch(err => {
            throw ['auth/network-request-failed', 'auth/too-many-requests'].includes(err?.code) ? err : e;
          });
          const there = await within(SAVE_WAIT_MS, getDocFromServer(doc(db, 'users', back.user.uid))).then(s => s.exists(), err => err);
          if (there !== false) {
            await signOut(auth).catch(() => {});
            throw there === true ? e : there;
          }
          user = back.user;
          isNew = false;
          madeHere.current = { uid: user.uid, isNew };
        }
      }
      // An order a visitor started is a client's (lib/guestIntent), never a provider's.
      if (role === 'cleaner') clearIntent();
    } catch (e: any) {
      console.error('[REGISTER AUTH ERROR]', e.code, e.message);
      const msg =
        e.code === 'auth/email-already-in-use' ? `${t.regErrEmailInUse}\n\n${t.regErrEmailInUseHint}` :
        e.code === 'auth/invalid-email'         ? t.regErrInvalidEmail :
        e.code === 'auth/weak-password'         ? t.regErrWeakPassword :
        e.code === 'auth/network-request-failed' ? t.errNoInternet :
        e.code === 'auth/too-many-requests'      ? t.errTooMany :
        notSavedText(e)                          ? trNow(notSavedText(e)) :
        t.regErrGeneric.replace('{code}', String(e.code || e.message || 'unknown'));
      holdForSignUp(false);
      Alert.alert(t.error, msg);
      setLoading(false);
      return;
    }

    // ── שלב 2: שמירת פרופיל ב-Firestore ────────────────────────────────
    // True once the new account was taken back: she can simply try again.
    let rolledBack = false;
    try {
      const data: any = {
        name: name.trim(),
        email: email.trim(),
        role,
        termsAccepted: true,
        termsAcceptedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        // עובר ל-true בכניסה הראשונה עם כתובת מאומתת (ראה home.tsx). עד אז מנקה
        // שנרשם עם כתובת שגויה או מומצאת אינו מופיע ברשימת המנקים, כדי שאף לקוח
        // לא יזמין מישהו שלעולם לא יוכל להתחבר ולענות.
        emailVerified: false,
        // Both roles: matching is by distance in both directions.
        lat: coords!.lat,
        lng: coords!.lng,
        ...(byDevice ? { placeUnsure: 'device' } : {}),
      };
      if (role === 'client') {
        // כתובת מלאה — כולל קומה ומספר דירה אם גר בבניין
        const fullAddress = isPrivateHouse
          ? `${city.trim()} (בית פרטי)`
          : `${city.trim()}, קומה ${clientFloor.trim()}, דירה ${clientApt.trim()}`;
        data.address       = fullAddress;
        data.city          = city.trim();   // גם לאחור-תאימות
        data.isPrivateHouse = isPrivateHouse;
        if (!isPrivateHouse) { data.floor = clientFloor.trim(); data.apartment = clientApt.trim(); }
        data.preferredLang = prefLang;
        data.phone         = normalizePhone(phone);   // פורמט אחיד לשני התפקידים
      }
      if (role === 'cleaner') {
        // Her town, read from her own address the way profile edit does. `city`
        // is the client's address field, hidden for a cleaner: every cleaner who
        // registered in the app had an empty public town (no place on her card,
        // missed by a search for her town), and a client's street typed there
        // before switching role was published as it stood (audit 22.11.2026).
        // From the town's own field when the address does not name one for
        // certain (lib/homeTown).
        data.city          = home.town;
        data.phone         = normalizePhone(phone);   // פורמט אחיד לשני התפקידים
        // The prices of the services she offers and of no other, and the general
        // one, both always (lib/providerPrice pricesToSave).
        Object.assign(data, pricesToSave(types, servicePricing));
        data.bio           = bio.trim();
        data.types         = types;
        data.payment       = payment;
        data.available     = true;
        // בלי rating/reviews — חוק היצירה של users דוחה כל מסמך שמכיל את שדות
        // המוניטין, ולכן כתיבתם כאפס לא אתחלה פרופיל אלא הפכה כל הרשמת מנקה
        // ל-permission-denied. ה-catch מחק את החשבון והציג שגיאה גנרית.
        // מסלול הביקורות יוצר אותם; שדה חסר ממילא נקרא כ-0.
        data.preferredLang = prefLang;
        // התמונה נשמרת במסמך נפרד אחרי יצירת החשבון (ראה למטה), לא במסמך הזה —
        // אחרת רשימת המנקים מורידה את התמונות של כולם רק כדי לצייר שמות.
        if (citizenship)    data.citizenship  = citizenship.trim();
        data.isMobile       = isMobile;
        data.bringSupplies  = bringSupplies;
        if (cleanerAge)     data.age          = Number(cleanerAge) || 0;
        data.cleanerAddress = home.address;
        data.maxDistance = maxDistance;
        // Availability — save only active days (same format as profile.tsx: numeric hours)
        const activeDays: Record<string, { active: boolean; start: number; end: number }> = {};
        DAY_KEYS.forEach(d => { if (availability[d].active) activeDays[d] = { active: true, start: availability[d].start, end: availability[d].end }; });
        if (Object.keys(activeDays).length > 0) { data.availability = activeDays; data.availabilitySet = true; }
      }

      // `hasPhoto` הוא הסימון שהרשימה קוראת, כדי לדלג על החיפוש למי שאין לו.
      // התמונה עצמה נכתבת למטה, באותה כתיבה עם הפרופיל.
      if (photoB64) data.hasPhoto = true;

      // הרשמה היא שתי כתיבות שחייבות להצליח יחד: חשבון ההזדהות ומסמך הפרופיל.
      // אם כתיבת הפרופיל נכשלת אנחנו מגלגלים את החשבון לאחור — אחרת המשתמש
      // נשאר עם זהות בלי פרופיל, מצב שהאפליקציה מתייחסת אליו כשבור, וגם חוסם
      // ממנו להירשם שוב עם אותה כתובת ("email already in use") בלי שום דרך
      // להיחלץ מזה בעצמו.
      try {
        // Email, address, floor and flat go to the private half in the same
        // write — see lib/privateProfile.
        const profileBatch = writeBatch(db);
        batchProfile(profileBatch, user.uid, data, role, 'set');
        // התמונה באותה כתיבה: כשנשמרה לבד לפני כן, כישלון שם נבלע והמנקה
        // נרשמה בלי תמונה (23.12.2026).
        if (photoB64) batchAvatar(profileBatch, user.uid, photoB64);
        await within(SAVE_WAIT_MS, profileBatch.commit());
      } catch (profileErr) {
        // No answer in time: it may still get there, so nothing is taken back. The
        // form stays with everything in it, and the next press goes on from here.
        if (notSavedText(profileErr)) throw profileErr;
        // Refused because the press before it did get there, after its time was up.
        const there = await within(SAVE_WAIT_MS, getDocFromServer(doc(db, 'users', user.uid))).then(s => s.exists(), () => false);
        if (!there) {
          if (isNew) {
            try {
              const { deleteUser } = await import('firebase/auth');
              await deleteUser(user);
              madeHere.current = null;
              rolledBack = true;
            } catch (_) {
              // הגלגול לאחור נכשל — החשבון שרד. אין מה לעשות מהלקוח; השגיאה
              // מוצגת למטה כדי שהמשתמש יפנה לתמיכה ולא ינסה שוב לתוך הודעה מבלבלת.
            }
          }
          throw profileErr;
        }
      }
      // תופס את המספר באינדקס — best-effort, ולעולם לא חוסם הרשמה.
      //
      // הכלל הוא שההרשמה לא נבדקת על ייחודיות: בדיקה כזו שברה אותה פעמיים.
      // אבל בלי לכתוב לאינדקס כאן, מספרים של נרשמים חדשים לא היו מיוצגים בו
      // כלל, ומישהו אחר היה יכול לתפוס אותם בעריכת פרופיל. כתיבה שנכשלת
      // נבלעת בשקט — היא אף פעם לא הסיבה שהרשמה נופלת.
      claimPhone(normalizePhone(phone), user.uid).catch(() => {});
      setLang(prefLang as Lang);

      // שמור כתובת לקוח בכתובות שמורות
      if (role === 'client' && city.trim().length >= 5) {
        try {
          const { setItemAsync } = await import('expo-secure-store');
          // Street and town from the address as typed ("רחוב 3, עיר"), and the
          // floor and flat from their own fields. Split from the full address
          // ("…, קומה 7, דירה 26") the town came out as "דירה 26", and every
          // booking from it said so to the cleaner (review, 7.11.2026).
          const typed = city.trim();
          const fullAddr = (data.address || typed);
          const lastComma = typed.lastIndexOf(',');
          const addrStreetPart = lastComma > 0 ? typed.slice(0, lastComma).trim() : typed;
          const addrCityPart   = lastComma > 0 ? typed.slice(lastComma + 1).trim() : '';
          // Onto the account, not the device: registering on one phone and
          // booking on another used to lose this.
          await upsertStructuredAddress({
            address: fullAddr,
            street: addrStreetPart,
            city: addrCityPart,
            floor: isPrivateHouse ? '' : clientFloor.trim(),
            apt: isPrivateHouse ? '' : clientApt.trim(),
            isPrivate: isPrivateHouse,
          });
        } catch (_) {}
      }


      // שולחים את הקישור ונשארים מחוברים. EmailVerifyGate חוסם כל מסך עד
      // לאימות, ולכן שום דבר לא נפתח כאן — אבל הסשן שורד, וזה מה שמאפשר
      // לשלוח את המייל שוב ולהמשיך בלי להקליד סיסמה מחדש.
      //
      // ניתוק מיד אחרי ההרשמה הוא מה שנעל בחוץ כל מי שהמייל לא הגיע אליו.
      try {
        if (mustVerifyEmail(user)) await sendVerificationEmail(user, prefLang);
      } catch (mailErr) {
        logError('register:sendVerification', mailErr);
      }

      // The layout takes it from here, to the home screen and the "confirm your
      // email" window over it.
      const goToLogin = () => holdForSignUp(false);

      // ── מנקה: הסבר קצר ואז בקשת הרשאות מיקום + התראות ──
      // ההרשאות נשאלות אחרי הודעת האימות: היא הדבר שהמשתמש חייב לפעול לפיו,
      // ולכן היא נפתחת ראשונה. ההרשאה עצמה נשמרת במכשיר ותקפה גם אחרי הכניסה.
      const requestCleanerPermissions = async () => {
        try {
          const Notifications = await import('expo-notifications');
          const notif = await Notifications.getPermissionsAsync();
          if (notif.status !== 'granted') await Notifications.requestPermissionsAsync();
        } catch (_) {}
        try {
          const Location = await import('expo-location');
          const loc = await Location.getForegroundPermissionsAsync();
          if (loc.status !== 'granted') await Location.requestForegroundPermissionsAsync();
        } catch (_) {}
      };
      const askPermissions = role === 'cleaner'
        ? () => Alert.alert(t.cleanerPermTitle, t.cleanerPermBody, [
            { text: t.cleanerPermBtn, onPress: () => { requestCleanerPermissions().finally(goToLogin); } },
          ])
        : goToLogin;

      if (byDevice) Alert.alert('', trNow('placeByDevice'), [{ text: trNow('gotItBtn'), onPress: askPermissions }], { cancelable: false });
      else askPermissions();
    } catch (e: any) {
      console.error('[REGISTER FIRESTORE ERROR]', e.code, e.message);
      logError('register:afterAuth', e);
      // "The account was created, sign in and contact support" is only true when
      // it could not be taken back (the website says "try again" here too).
      const why = notSavedText(e);
      if (rolledBack) holdForSignUp(false);
      Alert.alert(t.error, why ? trNow(why) : rolledBack ? t.regErrDefault
        : t.regErrProfileSave.replace('{code}', String(e.code || e.message || 'unknown')));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.wrap}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <View style={{ flex: 1 }}>

        {/* With the logo folded the back button keeps a strip of its own: it lay over
            the form's title and the name (24.12.2026). */}
        <View style={[s.hero, kbOpen && { minHeight: 64 }]}>
          {/* Opened straight from a link, there is nothing to go back to: the visitor's home. */}
          <HeaderButton label={trNow('wordBack')} onDark={false} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={s.backBtn} />
          <RNImage
            source={require('../assets/images/logo-ui.png')}
            style={kbOpen ? { width: 0, height: 0 } : { width: 280, height: 280, marginBottom: -40 }}
            resizeMode="contain"
          />
        </View>

        <ScrollView
          style={s.card}
          contentContainerStyle={{ padding: 24, paddingBottom: 60 }}
          keyboardShouldPersistTaps="handled"
          // iPhone: the field being written is brought above the keyboard (24.12.2026).
          // Not together with a KeyboardAvoidingView, or an empty band is left.
          automaticallyAdjustKeyboardInsets
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
        >
          <T style={s.cardTitle}>{t.createAccountTitle}</T>

          {/* תפקיד */}
          <View style={s.roleRow}>
            <TouchableOpacity style={[s.roleBtn, role === 'client' && s.roleBtnActive]} onPress={() => setRole('client')} accessibilityRole="button" accessibilityState={{ selected: role === 'client' }}>
              <T style={[s.roleLabel, role === 'client' && s.roleLabelActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{t.clientLabel}</T>
              <T style={[s.roleDesc, role === 'client' && { color: C.blue }]}>{t.lookingForCleaner}</T>
            </TouchableOpacity>
            <TouchableOpacity style={[s.roleBtn, role === 'cleaner' && s.roleBtnActive]} onPress={() => setRole('cleaner')} accessibilityRole="button" accessibilityState={{ selected: role === 'cleaner' }}>
              <T style={[s.roleLabel, role === 'cleaner' && s.roleLabelActive]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{t.cleanerLabel}</T>
              <T style={[s.roleDesc, role === 'cleaner' && { color: C.blue }]}>{t.offeringService}</T>
            </TouchableOpacity>
          </View>

          {/* שדות בסיס */}
          <View style={s.field}>
            <T style={s.label}>{t.fullNameLabel}</T>
            <TextInput style={[s.input, missName && s.inputError]} accessibilityLabel={t.fullNameLabel} placeholder={t.namePlaceholder} value={name} onChangeText={setName} placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'} />
          </View>
          <View style={s.field}>
            <T style={s.label}>{t.emailLabel}</T>
            <TextInput style={[s.input, missEmail && s.inputError]} accessibilityLabel={t.emailLabel} placeholder="your@email.com" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'} />
          </View>
          <View style={s.field}>
            <T style={s.label}>{t.passwordLabel}</T>
            <View style={{ position: 'relative', justifyContent: 'center' }}>
              <TextInput style={[s.input, missPass && s.inputError, { paddingStart: 84 }]} accessibilityLabel={t.passwordLabel} placeholder={t.passwordHint} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'} />
              <TouchableOpacity onPress={() => setShowPassword(v => !v)} style={{ position: 'absolute', start: 10, padding: 6 }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel={showPassword ? t.a11yHidePassword : t.a11yShowPassword}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#185FA5' }}>{showPassword ? trNow('wordHide') : trNow('wordShow')}</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={s.field}>
            {/* The label already starts with 📞: no second icon. */}
            <T style={s.label}>{t.phoneLabel} *</T>
            <TextInput
              style={[s.input, missPhone && s.inputError]}
              accessibilityLabel={t.phoneLabel}
              placeholder="0501234567"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholderTextColor={C.sub}
              textAlign={isRTL ? 'right' : 'left'}
              // Room for +972 and dashes; validatePhone normalises them. Ten
              // characters cut "050-1234567" to "050-123456" (audit 22.11.2026).
              maxLength={16}
            />
          </View>

          {/* שדות לקוח */}
          {role === 'client' && (
            <>
              <View style={s.freePromoCard}>
                <T style={s.freePromoText}>{t.freeClientPromo}</T>
              </View>
            <View style={s.clientBlock}>
              <View style={s.field}>
                <T style={s.label}>{t.clientAddressLabel}</T>
                <TextInput
                  style={s.input} placeholder={t.addressPlaceholder} accessibilityLabel={t.clientAddressLabel}
                  value={city} onChangeText={handleCityChange}
                  placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'}
                />
                {addrSuggestions.length > 0 && (
                  <View style={s.addrDropdown}>
                    {addrSuggestions.map((sug, i) => (
                      <TouchableOpacity
                        key={i}
                        style={[s.addrSugRow, i < addrSuggestions.length - 1 && s.addrSugBorder]}
                        onPress={() => { setCity(withTypedHouseNumber(city, sug)); setAddrSuggestions([]); }}
                      >
                        <Text style={s.addrSugText}>{sug}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                {/* הערת פרטיות — הכתובת נשמרת מוסתרת עד הזמנת מנקה ספציפי */}
                <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6, marginTop: 6, backgroundColor: '#EFF6FF', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: '#BFDBFE' }}>
                  <Text style={{ flex: 1, fontSize: 11.5, color: '#1E40AF', textAlign: 'right', lineHeight: 16 }}>
                    {(t as any).addressPrivateNote ?? 'הפרטיות שלך חשובה לנו: הכתובת המדויקת שלך נשמרת מוסתרת ולא מוצגת לאף נותן שירות. היא נחשפת רק לנותן השירות שתבחר/י להזמין — ורק לצורך אותו ניקיון.'}
                  </Text>
                </View>
              </View>

              {/* סוג מגורים — בית פרטי או בניין דירות */}
              <View style={[s.pillRow, { justifyContent: 'center', marginBottom: 4 }]}>
                <TogglePill label={`${t.privateHouseLabel ?? 'בית פרטי'}`}   active={isPrivateHouse}  onPress={() => setIsPrivateHouse(true)}  devanagari={false} />
                <TogglePill label={`${t.aptBuildingLabel ?? 'בניין דירות'}`} active={!isPrivateHouse} onPress={() => setIsPrivateHouse(false)} devanagari={false} />
              </View>

              {/* בבניין דירות — קומה ומספר דירה (חובה) */}
              {!isPrivateHouse && (
                <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                  <View style={[s.field, { flex: 1 }]}>
                    <T style={s.label}>{t.floorLabel ?? 'קומה'}</T>
                    <TextInput
                      style={[s.input, (submitAttempted && !clientFloor.trim()) && s.inputError]}
                      accessibilityLabel={t.floorLabel ?? 'קומה'} placeholder={t.floorLabel ?? 'קומה'} value={clientFloor} onChangeText={setClientFloor}
                      keyboardType="number-pad" placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'}
                    />
                  </View>
                  <View style={[s.field, { flex: 1 }]}>
                    <T style={s.label}>{t.aptLabel ?? 'מספר דירה'}</T>
                    <TextInput
                      style={[s.input, (submitAttempted && !clientApt.trim()) && s.inputError]}
                      accessibilityLabel={t.aptLabel ?? 'מספר דירה'} placeholder={t.aptLabel ?? 'מספר דירה'} value={clientApt} onChangeText={setClientApt}
                      keyboardType="number-pad" placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'}
                    />
                  </View>
                </View>
              )}

              <SectionTitle>{t.prefLangSection}</SectionTitle>
              <View style={[s.pillRow, { justifyContent: 'center' }]}>
                {LANG_OPTS.map(l => (
                  <TogglePill
                    key={l.key}
                    label={`${l.flag} ${l.label}`}
                    active={prefLang === l.key}
                    // At once, as on the sign-in screen: nobody is signed in yet (21.12.2026).
                    onPress={() => { setPrefLang(l.key); setLang(l.key as Lang); }}
                    devanagari={false}
                  />
                ))}
              </View>
            </View>
            </>
          )}

          {/* שדות מנקה */}
          {role === 'cleaner' && (
            <>
              {/* Free promo card for cleaner */}
              <View style={s.freePromoCard}>
                <T style={s.freePromoText}>{t.freeCleanerPromo}</T>
              </View>

              <View style={s.cleanerBlock}>

                {/* תמונת פרופיל — חובה */}
                <View style={s.photoPickerWrap}>
                  <TouchableOpacity style={s.photoPickerBtn} onPress={pickCleanerPhoto} accessibilityRole="button" accessibilityLabel={photoB64 ? `${t.photoPickerTitle}, ${t.photoAdded}` : t.photoPickerTitle}>
                    {photoB64 ? (
                      <Image source={{ uri: photoB64 }} style={s.photoPickerImg} contentFit="cover" />
                    ) : (
                      <View style={[s.photoPickerPlaceholder, missPhoto && { borderColor: '#EF4444', backgroundColor: '#FEF2F2' }]}>
                      </View>
                    )}
                    <View style={s.photoPickerBadge}>
                    </View>
                  </TouchableOpacity>
                  <T style={[s.photoPickerLabel, missPhoto && { color: '#EF4444' }]}>
                    {photoB64 ? t.photoAdded : t.photoRequiredMsg}
                  </T>
                </View>

                <View style={s.field}>
                  <T style={s.label}>{t.citizenshipLabel}</T>
                  <TextInput style={s.input} accessibilityLabel={t.citizenshipLabel} placeholder={t.citizenshipPlaceholder} value={citizenship} onChangeText={setCitizenship} placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'} />
                  <T style={{ fontSize: 11, color: C.sub, textAlign: 'right', marginTop: 4 }}>{trNow('onlyMgmtSees')}</T>
                </View>

                <View style={s.field}>
                  <T style={s.label}>{t.ageLabel}</T>
                  <TextInput style={s.input} accessibilityLabel={t.ageLabel} placeholder={t.agePlaceholder} value={cleanerAge} onChangeText={setCleanerAge} keyboardType="numeric" placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'} />
                  <T style={{ fontSize: 11, color: C.sub, textAlign: 'right', marginTop: 4 }}>{trNow('onlyMgmtSees')}</T>
                </View>

                <View style={s.field}>
                  <T style={s.label}>{t.mobileLabel}</T>
                  <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                    <TouchableOpacity
                      style={[s.pill, isMobile && s.pillActive, { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 }]}
                      accessibilityRole="button" accessibilityState={{ selected: isMobile }}
                      onPress={() => setIsMobile(true)}>
                      <T style={[s.pillText, isMobile && s.pillTextActive, { textAlign: 'center' }]}>{t.mobileYes}</T>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.pill, !isMobile && s.pillActive, { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 }]}
                      accessibilityRole="button" accessibilityState={{ selected: !isMobile }}
                      onPress={() => setIsMobile(false)}>
                      <T style={[s.pillText, !isMobile && s.pillTextActive, { textAlign: 'center' }]}>{t.mobileNo}</T>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={s.field}>
                  <T style={s.label}>{t.cleanerAddressLabel} *</T>
                  {/* מנקה — רק עיר ורחוב, ללא קומה/מספר דירה */}
                  <TextInput style={[s.input, missAddr && s.inputError]} accessibilityLabel={t.cleanerAddressLabel} placeholder={t.cleanerAddressPlaceholder} value={cleanerAddress} onChangeText={setCleanerAddress} placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'} />
                </View>
                {askTown && (addrGap === 'town' || !!homeTownField) && (
                  <View style={s.field}>
                    <T style={s.label}>{(t as any).homeTownLabel} *</T>
                    <TextInput style={[s.input, addrGap === 'town' && s.inputError]} accessibilityLabel={(t as any).homeTownLabel} placeholder={(t as any).homeTownLabel} value={homeTownField} onChangeText={setHomeTownField} placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'} />
                  </View>
                )}

                {/* מרחק הגעה מקסימלי */}
                <View style={s.field}>
                  <T style={s.label}>{t.maxDistanceLabel}</T>
                  <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 4, justifyContent: 'center' }}>
                    {/* "No limit" is the validator's ceiling, 200 km — all of Israel that
                        anyone drives to a cleaning. It was 999, which validateDistance
                        refused, so a cleaner who tapped it could not register
                        (audit 22.11.2026). */}
                    {[5, 10, 20, 30, 50, 200].map(km => (
                      <TouchableOpacity
                        key={km}
                        style={[s.pill, maxDistance === km && s.pillActive, { paddingVertical: 10, paddingHorizontal: 14 }]}
                        accessibilityRole="button" accessibilityState={{ selected: maxDistance === km }}
                        onPress={() => setMaxDistance(km)}
                      >
                        <T style={[s.pillText, maxDistance === km && s.pillTextActive]}>
                          {km === 200 ? t.noLimit : `${km} ${t.kmUnit}`}
                        </T>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>



                <View style={s.field}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <T style={[s.label, { marginBottom: 0, color: bio.trim().split(/\s+/).filter(Boolean).length > 30 ? C.error : C.text }]}>
                      {bio.trim().split(/\s+/).filter(Boolean).length}/30 {t.bioWordCount}
                    </T>
                    <T style={s.label}>{t.bioLabel}</T>
                  </View>
                  <TextInput
                    style={[s.input, { height: 90, textAlignVertical: 'top' }, bio.trim().split(/\s+/).filter(Boolean).length > 30 && { borderColor: C.error }]}
                    accessibilityLabel={t.bioLabel}
                    placeholder={`${t.bioPlaceholder} (${t.bioWordLimitHint})`}
                    value={bio}
                    onChangeText={v => {
                      const words = v.trim().split(/\s+/).filter(Boolean);
                      if (words.length < 30) {
                        setBio(v);
                      } else if (words.length === 30) {
                        // מגיעים ל-30 מילים — חוסמים רווח נוסף שיאפשר מילה 31
                        setBio(words.join(' '));
                      } else {
                        setBio(words.slice(0, 30).join(' '));
                      }
                    }}
                    multiline placeholderTextColor={C.sub} textAlign={isRTL ? 'right' : 'left'}
                  />
                  <T style={{ fontSize: 11, color: C.sub, textAlign: 'right', marginTop: 4 }}>{t.bioWordLimitHint}</T>
                </View>

                <View style={s.field}>
                  <T style={s.label}>{t.suppliesLabel}</T>
                  <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                    <TouchableOpacity
                      style={[s.pill, bringSupplies && s.pillActive, { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 }]}
                      accessibilityRole="button" accessibilityState={{ selected: bringSupplies }}
                      onPress={() => setBringSupplies(true)}>
                      <T style={[s.pillText, bringSupplies && s.pillTextActive, { textAlign: 'center' }]}>{t.suppliesCleaner}</T>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.pill, !bringSupplies && s.pillActive, { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 }]}
                      accessibilityRole="button" accessibilityState={{ selected: !bringSupplies }}
                      onPress={() => setBringSupplies(false)}>
                      <T style={[s.pillText, !bringSupplies && s.pillTextActive, { textAlign: 'center' }]}>{t.suppliesClient}</T>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* סוגי שירות + מחיר לשעה */}
                <SectionTitle error={missTypes}>{t.servicePricingLabel}</SectionTitle>
                <View style={{ gap: 8, marginBottom: 14 }}>
                  {SERVICE_TYPES.map(svc => {
                    const active = types.includes(svc.key);
                    return (
                      <View key={svc.key} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
                        {/* כפתור בחירת שירות */}
                        <TouchableOpacity
                          style={[s.pill, active && s.pillActive, { flex: 1, alignItems: 'flex-end', paddingVertical: 12 }]}
                          accessibilityRole="checkbox" accessibilityState={{ checked: active }}
                          onPress={() => toggleItem(types, setTypes, svc.key)}
                        >
                          <T style={[s.pillText, active && s.pillTextActive, { textAlign: 'right', fontSize: 13 }]}>{t.types[svc.key] || svc.key}</T>
                        </TouchableOpacity>
                        {/* שדה מחיר */}
                        <TextInput
                          style={[s.input, { width: 72, marginBottom: 0, textAlign: 'center', opacity: active ? 1 : 0.45 }]}
                          value={servicePricing[svc.key] || ''}
                          onChangeText={v => {
                            setServicePricing(prev => ({ ...prev, [svc.key]: v }));
                            if (v && !active) toggleItem(types, setTypes, svc.key);
                          }}
                          placeholder={svc.key === 'ניקיון רגיל' ? '70' : svc.key === 'ניקוי לפסח' ? '100' : '₪'}
                          keyboardType="numeric"
                          placeholderTextColor={C.sub}
                          editable={active}
                          accessibilityLabel={`${t.types[svc.key] || svc.key} ₪${t.perHour}`}
                        />
                        <ServiceInfoBtn serviceKey={svc.key} />
                      </View>
                    );
                  })}
                </View>

                <SectionTitle error={missPay}>{t.paymentSection}</SectionTitle>
                <View style={[s.pillRow, { justifyContent: 'center' }]}>
                  {PAYMENT_OPTS.map(p => (
                    <TogglePill key={p.key}
                      label={`${p.key === 'cash' ? t.payCash : p.key === 'bit' ? t.payBit : p.key === 'paybox' ? t.payPaybox : t.payBank}`}
                      active={payment.includes(p.key)} onPress={() => toggleItem(payment, setPayment, p.key)} />
                  ))}
                </View>
                <T style={{ fontSize: 14, color: '#EF4444', fontWeight: '800', textAlign: 'center', marginTop: -2, marginBottom: 16, lineHeight: 19 }}>{t.paymentDirectNote}</T>

                {/* ─── ימי ושעות עבודה ─── */}
                <SectionTitle>{`${t.availTitle}`}</SectionTitle>
                <View style={{ backgroundColor: C.blueLight, borderRadius: 14, borderWidth: 1, borderColor: C.blueBorder, overflow: 'hidden', marginBottom: 14 }}>
                  {DAY_KEYS.map((day, idx) => {
                    const dayLabel = t[`avail${day.charAt(0).toUpperCase() + day.slice(1)}` as keyof typeof t] as string;
                    const info = availability[day];
                    return (
                      <View key={day} style={[s.availRow, idx === DAY_KEYS.length - 1 && { borderBottomWidth: 0 }]}>
                        {/* כפתור יום */}
                        <TouchableOpacity
                          style={[s.availDayBtn, info.active && s.availDayBtnActive]}
                          accessibilityRole="checkbox" accessibilityState={{ checked: info.active }}
                          onPress={() => toggleDay(day)}
                        >
                          <T style={[s.availDayText, info.active && s.availDayTextActive]}>{dayLabel}</T>
                        </TouchableOpacity>

                        {/* שעות — מוצג רק אם היום פעיל */}
                        {info.active ? (
                          <View style={s.availTimePickers}>
                            <View style={s.availTimeGroup}>
                              <T style={s.availTimeLabel}>{t.availFromShort}</T>
                              <TextInput
                                style={s.availTimeInput}
                                accessibilityLabel={`${dayLabel} ${t.availFromShort}`}
                                value={String(info.start)}
                                onChangeText={v => {
                                  const n = parseInt(v) || 0;
                                  if (n >= 0 && n <= 23) setDayTime(day, 'start', n);
                                }}
                                keyboardType="numeric"
                                maxLength={2}
                                selectTextOnFocus
                              />
                            </View>
                            <T style={{ fontSize: 14, color: C.textSub, marginHorizontal: 2 }}>{t.availUntilShort}</T>
                            <View style={s.availTimeGroup}>
                              <TextInput
                                style={s.availTimeInput}
                                accessibilityLabel={`${dayLabel} ${t.availUntilShort}`}
                                value={String(info.end)}
                                onChangeText={v => {
                                  const n = parseInt(v) || 0;
                                  if (n >= 0 && n <= 23) setDayTime(day, 'end', n);
                                }}
                                keyboardType="numeric"
                                maxLength={2}
                                selectTextOnFocus
                              />
                            </View>
                          </View>
                        ) : (
                          <T style={{ flex: 1, fontSize: 12, color: C.textSub, paddingStart: 10 }}>{t.availOff}</T>
                        )}
                      </View>
                    );
                  })}
                </View>

                <SectionTitle>{t.prefLangSection}</SectionTitle>
                <View style={[s.pillRow, { justifyContent: 'center' }]}>
                  {LANG_OPTS.map(l => (
                    <TogglePill
                      key={l.key}
                      label={`${l.flag} ${l.label}`}
                      active={prefLang === l.key}
                      // At once, as on the sign-in screen: nobody is signed in yet (21.12.2026).
                      onPress={() => { setPrefLang(l.key); setLang(l.key as Lang); }}
                      devanagari={false}
                    />
                  ))}
                </View>

              </View>
            </>
          )}

          {/* תקנון */}
          <View style={s.termsBox}>
            <Checkbox
              checked={termsOk} onPress={() => setTermsOk(v => !v)}
              label={t.termsAgreeText} linkLabel={t.termsLinkLabel}
              onLinkPress={() => setShowTerms(true)}
              error={missTerms}
            />
            <Checkbox
              checked={ageOk} onPress={() => setAgeOk(v => !v)}
              label={role === 'cleaner' ? t.ageCheckCleaner : t.ageCheck18}
              error={missAge}
            />
            <Checkbox
              checked={privacyOk} onPress={() => setPrivacyOk(v => !v)}
              label={t.privacyConsent}
              error={missPriv}
            />
          </View>

          <TouchableOpacity
            style={[s.btn, (!canRegister || loading) && s.btnDisabled]}
            onPress={handleRegister} disabled={loading}
          >
            <T style={s.btnText}>{loading ? t.registering : t.registerBtn}</T>
          </TouchableOpacity>

          {/* To the sign-in form: back to it when it is under this one, in this
              one's place otherwise (from the visitor's home, back was the home). */}
          <TouchableOpacity style={{ alignItems: 'center', marginTop: 16 }} onPress={() => router.dismissTo('/login' as any)}>
            <T style={{ color: C.sub, fontSize: 14, textAlign: 'center' }}>{t.alreadyAccount}</T>
          </TouchableOpacity>
        </ScrollView>

      </View>
      <TermsModal visible={showTerms} onClose={() => setShowTerms(false)} closeLabel={t.closeBtn} title={t.termsLinkLabel} terms={TERMS_BY_LANG[lang] ?? TERMS_BY_LANG.he} />
    </SafeAreaView>
  );
}


