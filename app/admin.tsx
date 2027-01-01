import { trLang, trNow } from '../lib/trNow';
import { addressText } from '../lib/addressText';
import React, { useEffect, useRef, useState } from 'react';
import { signOutOfDevice } from '../lib/signOutDevice';
import {
  View, ScrollView, TouchableOpacity, TextInput,
  Alert, StyleSheet, ActivityIndicator,
  Animated, Switch, Linking, Image,
} from 'react-native';
import {
  collection, onSnapshot, query, orderBy, limit,
  updateDoc, doc, where, deleteDoc,
} from 'firebase/firestore';

import * as SecureStore from 'expo-secure-store';
import { db, auth } from '../lib/firebase';
import { useRouter } from 'expo-router';
import { useLanguage, T, rtlRows } from '../lib/LanguageContext';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { TAB_BAR_CONTENT_HEIGHT } from '../lib/BottomTabBar';
import { demoModeStored, setDemoMode } from '../lib/demoMode';
import { releaseUrgentRequest } from '../lib/urgentRelease';
import { fetchPrivateProfile } from '../lib/privateProfile';
import { broadcast, notify } from '../lib/notify';
import { fetchIdPhoto, reviewIdentity, setUserBlocked } from '../lib/adminActions';
import { AdminBlockAsk } from '../lib/AdminBlockAsk';
import { adminFinds } from '../lib/adminBlock';
import { payWordKey } from '../lib/payWays';
import { AdminChatReport } from '../lib/AdminChatReport';
import { ReportedReview } from '../lib/AdminReview';
import { REPORT_LABEL, reportKeeps } from '../lib/reportKinds';
import { AdminReportPhotos } from '../lib/AdminReportPhotos';
import { AdminDeleteAsk } from '../lib/AdminDeleteAsk';
import { changeBooking, settleNoShow } from '../lib/bookingChange';
import { BookingMovedError, notSavedText } from '../lib/statusChange';
import { cityFromAddress } from '../lib/cityFromAddress';
import { CITY_COORDS } from '../lib/jobUtils';
import { FAR_FROM_TOWN_KM, kmFromTown } from '../lib/townLookup';
import AppVersionAdmin from '../lib/AppVersionAdmin';
import { replacedByEdit } from '../lib/bookingOrigin';
import { bookingAmount, closedAsDone, countsAsDoneWork, noShowToCheck } from '../lib/bookingAmount';
import { saidNoShow } from '../lib/statusPill';
import { levelsNightLine, pairRetention, repeatRate, GONE_AFTER_DAYS } from '../lib/retention';
import { logError } from '../lib/logError';
import { BTN, BTN_SM } from '../lib/buttonStyles';
import { topInset } from '../lib/topInset';
import HeaderClock from '../lib/HeaderClock';
import { PAGE_COL } from '../lib/wide';
import { reporterOf, shapeCleaner, shapeAdminUser, shapeJob, shapeReport } from '../lib/docShape';
import { toFront } from '../lib/authRoute';
import { TEXT } from '../lib/textColors';
import { useScreenCovered } from '../lib/screenCover';
import { useLinkAsk } from '../lib/LinkOpening';
import { CleanerProfile } from './home';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C_DEFAULT = {
  bg:        '#F0F4FF',
  card:      '#FFFFFF',
  blue:      '#2563EB',
  blueDark:  '#1E3A8A',
  blueLight: '#EFF6FF',
  green:     '#10B981',
  greenText: TEXT.green,
  greenBg:   '#D1FAE5',
  red:       '#EF4444',
  redBg:     '#FEE2E2',
  orange:    '#F59E0B',
  orangeBg:  '#FEF3C7',
  purple:    '#8B5CF6',
  purpleBg:  '#EDE9FE',
  text:      '#1A1A2E',
  sub:       TEXT.grey,
  border:    '#E5E7EB',
  white:     '#FFFFFF',
};

const HC_ADMIN = {
  bg:        '#FFFFFF',
  card:      '#F0F0F0',
  blue:      '#0040CC',
  blueDark:  '#002080',
  blueLight: '#FFFFFF',
  green:     '#005C00',
  greenText: '#005C00',
  greenBg:   '#CCFFCC',
  red:       '#B30000',
  redBg:     '#FFE0E0',
  orange:    '#7A4800',
  orangeBg:  '#FFE8CC',
  purple:    '#4400AA',
  purpleBg:  '#EEE8FF',
  text:      '#000000',
  sub:       '#1A1A1A',
  border:    '#000000',
  white:     '#FFFFFF',
};

const TABS = ['דשבורד', 'נותני שירות', 'לקוחות', 'הזמנות', 'דיווחים', 'כלים'];
// חייב להיות זהה ל-isAdmin() ב-firestore.rules, ל-ADMIN_EMAILS ב-functions/index.js
// ול-ADMIN_EMAILS בווב. אימייל שמופיע כאן אבל לא בכללים מקבל מסך ניהול מלא
// שכל פעולה בו נכשלת בשקט.
const ADMIN_EMAILS_LIST = ['cleantouchapp@gmail.com', 'itzikofek669@gmail.com'];
const ADMIN_EMAIL = ADMIN_EMAILS_LIST[0];

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  pending:   { bg: '#FEF3C7', text: '#92400E' },
  confirmed: { bg: '#DBEAFE', text: '#1E40AF' },
  onway:     { bg: '#FEF3C7', text: '#B45309' },
  active:    { bg: '#D1FAE5', text: '#065F46' },
  done:      { bg: '#D1FAE5', text: '#065F46' },
  cancelled: { bg: '#FEE2E2', text: '#991B1B' },
  expired:   { bg: '#FEE2E2', text: '#991B1B' },
  noshow:    { bg: '#E5E7EB', text: '#374151' },
};
const STATUS_LABELS: Record<string, string> = {
  pending:   'ממתין',
  confirmed: 'אושר',
  onway:     'בדרך',
  active:    'פעיל',
  done:      'בוצע',
  cancelled: 'בוטל',
  expired:   'פג',
  // The client said it never took place, and nobody finished it (lib/statusPill saidNoShow).
  noshow:    'לא התקיים',
};
/** What the console says a booking is. */
const stateOf = (b: any): string => (saidNoShow(b) ? 'noshow' : b.status);

// The newest bookings this screen loads.
const BOOKINGS_LIMIT = 300;

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function AdminScreen() {
  const router = useRouter();
  const { highContrast, flipSide, isRTL } = useLanguage();
  const C = highContrast ? HC_ADMIN : C_DEFAULT;
  const s = rtlRows(createS(C), isRTL, ['header', 'statsGrid', 'statCard', 'revenueBannerRow', 'dashHeader', 'dashLiveBadge', 'chart', 'topRow', 'recentRow', 'userCard', 'bookingCard', 'infoRow']);
  const insets = useSafeAreaInsets();
  const [tab, setTab]         = useState(0);
  const [loading, setLoading] = useState(true);

  // Data
  const [users,    setUsers]    = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [bookingsCut, setBookingsCut] = useState(false);
  const [cameBack, setCameBack] = useState<ReadonlySet<string>>(new Set());

  // Tools
  const [pushTitle,    setPushTitle]    = useState('');
  const [pushBody,     setPushBody]     = useState('');
  const [pushSending,  setPushSending]  = useState(false);

  // Search
  const [cleanerSearch, setCleanerSearch] = useState('');
  const [clientSearch,  setClientSearch]  = useState('');
  const [bookingSearch, setBookingSearch] = useState('');
  const [reports,       setReports]       = useState<any[]>([]);
  const [demoOn,        setDemoOn]        = useState(demoModeStored);

  useEffect(() => {
    // הגנה — רק אדמין מורשה
    const currentEmail = (auth.currentUser?.email || '').toLowerCase();
    const ADMIN_EMAILS = ADMIN_EMAILS_LIST;
    if (!ADMIN_EMAILS.includes(currentEmail)) {
      router.replace('/home');
      return;
    }
    // Email, phone and addresses live in each user's private half now (see
    // lib/privateProfile). Fetched once per user and folded in. Moving what is
    // still public is the website admin's sweep, run when it is chosen to be:
    // an older build reads these off the public document.
    const privateByUid = new Map<string, Record<string, any>>();
    let latestPub: any[] = [];
    // The private half's own fields only, as text (lib/docShape): its owner
    // writes it, and a map for a phone threw this whole list (security review,
    // 21.12.2026).
    const showUsers = () => setUsers(latestPub.map(u => shapeAdminUser(u, privateByUid.get(u.uid))));
    const unsubUsers = onSnapshot(collection(db, 'users'), snap => {
      // The document's own id last, in every list here: a stored `uid` or `id` field
      // stood in for it, and the buttons acted on another account, or on nothing
      // (23.12.2026, test/docIds.test.mjs).
      latestPub = snap.docs.map(d => ({ ...shapeCleaner(d.data()), uid: d.id }));
      showUsers();
      setLoading(false);
      const missing = latestPub.filter(u => !privateByUid.has(u.uid));
      if (!missing.length) return;
      // Always against the newest list, so a slow fetch cannot put back an
      // older snapshot.
      Promise.all(missing.map(async u => { privateByUid.set(u.uid, await fetchPrivateProfile(u.uid)); }))
        .then(showUsers)
        .catch(() => {});
    });
    const unsubBookings = onSnapshot(
      query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(BOOKINGS_LIMIT)),
      // Without the old copies of jobs their clients edited: an edit is not a
      // cancellation, and each one counted as a cancelled booking here.
      snap => {
        // Counted before the filter: "the list was cut" is about what the query
        // returned, not about what is shown. As on the website (hooks/useAdminData).
        setBookingsCut(snap.size >= BOOKINGS_LIMIT);
        setBookings(snap.docs.map(d => ({ ...shapeJob(d.data()), id: d.id })).filter((b: any) => !replacedByEdit(b)));
      }
    );
    const unsubReports = onSnapshot(
      query(collection(db, 'reports'), orderBy('createdAt', 'desc')),
      // Any account files a report, and this screen prints it: every printed
      // field as text (lib/docShape shapeReport, 23.12.2026) — a map for the
      // description threw the whole screen. The document's own id last: a
      // stored `id` field stood in for it, and "סמן כטופל" and "מחק" then acted
      // on a report that is not there, leaving this one on the list for good.
      snap => setReports(snap.docs.map(d => ({ ...shapeReport(d.data()), id: d.id })))
    );
    // Whom the server knew again: blocked before, deleted, and signed up again (decision 34). As on the website.
    const unsubCameBack = onSnapshot(
      query(collection(db, 'adminNotes'), where('cameBack', '>', '')),
      snap => setCameBack(new Set(snap.docs.map(d => d.id))),
      err => logError('admin/cameBack', err),
    );
    return () => { unsubUsers(); unsubBookings(); unsubReports(); unsubCameBack(); };
  }, []);

  // ── Derived data ────────────────────────────────────────────────────────────
  const cleaners = users.filter(u => u.role === 'cleaner');
  const clients  = users.filter(u => u.role === 'client');

  const now = new Date();
  // Who books the same cleaner again, and who stopped after one cleaning
  // (lib/retention — Ofek, 18.11.2026). Over the bookings loaded here.
  const retention = pairRetention(bookings);
  const retentionRate = repeatRate(retention);
  // Were the providers' levels counted last night (24.12.2026)? Shown among the tools.
  const levelsNight = levelsNightLine(users, now.getTime());
  const thisMonthBookings = bookings.filter(b => {
    const d = new Date(b.createdAt || 0);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  // Every amount through lib/bookingAmount — the same figure the cleaner's
  // earnings and the website's admin show.
  // Work done, by the day it was done (lib/bookingAmount countsAsDoneWork), not
  // every booking created this month: unanswered requests, expired ones and a
  // whole series booked eight weeks ahead all counted, so "this month" could
  // exceed "all time" (review 20.12.2026).
  const revToday = (() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; })();
  const doneIn = (b: { bookingDate?: unknown; status?: unknown }, y: number, m: number) =>
    countsAsDoneWork(b, revToday) && String(b.bookingDate ?? '').startsWith(`${y}-${String(m + 1).padStart(2, '0')}-`);
  const thisMonthRevenue = bookings
    .filter((b) => doneIn(b, now.getFullYear(), now.getMonth()))
    .reduce((sum, b) => sum + bookingAmount(b), 0);

  const allTimeRevenue = bookings
    .filter(b => countsAsDoneWork(b, revToday))
    .reduce((sum, b) => sum + bookingAmount(b), 0);

  // Revenue chart — last 6 months
  const chartData = Array.from({ length: 6 }, (_, i) => {
    // The first of the month: on the 29th–31st setMonth on today's date rolled
    // into the next month, so one month vanished and another came twice.
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    const m = d.getMonth(), y = d.getFullYear();
    const rev = bookings
      .filter((b) => doneIn(b, y, m))
      .reduce((sum, b) => sum + bookingAmount(b), 0);
    return {
      label: d.toLocaleDateString('he-IL', { month: 'short' }),
      revenue: rev,
      count: bookings.filter(b => {
        const bd = new Date(b.createdAt || 0);
        return bd.getMonth() === m && bd.getFullYear() === y;
      }).length,
    };
  });
  const maxRevenue = Math.max(...chartData.map(d => d.revenue), 1);

  // Every sum and count of bookings here is of the ones loaded. Once the list is
  // cut they say so (24.12.2026): "since the launch" was the sum of the last 300,
  // and went down with every new booking. The same words as the website's.
  const ofLatest = (label: string) => (bookingsCut ? `${label} (מתוך ${BOOKINGS_LIMIT} האחרונות)` : label);
  const incomeLabel = (label: string) => (bookingsCut ? `הכנסה מ-${BOOKINGS_LIMIT} ההזמנות האחרונות` : label);

  // Top 5 cleaners by rating
  const topCleaners = [...cleaners]
    .filter(c => !c.blocked && (c.rating || 0) > 0)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
    .slice(0, 5);

  // Providers whose saved position is far from their own town: they signed up
  // away from home, and the phone's place was saved instead of the address
  // (24.12.2026). Saving the address again puts them right; nobody is moved
  // from here. As on the website's admin page.
  const farFromTown = cleaners.flatMap((c) => {
    const town = cityFromAddress(String(c.city || ''), CITY_COORDS);
    const listed = Object.prototype.hasOwnProperty.call(CITY_COORDS, town) ? CITY_COORDS[town] : null;
    const km = kmFromTown(c, listed);
    return km !== null && km > FAR_FROM_TOWN_KM ? [{ c, km: Math.round(km) }] : [];
  }).sort((x, y) => y.km - x.km);
  const [farOpen, setFarOpen] = useState(false);

  // ── Actions ─────────────────────────────────────────────────────────────────
  // A refused or offline write said nothing, and the admin took it as done (audit 22.11.2026).
  const actionFailed = (e: unknown) => {
    logError('admin:action', e);
    const why = notSavedText(e);
    Alert.alert('שגיאה', why ? trNow(why) : 'הפעולה נכשלה — בדוק את החיבור ונסה שוב');
  };
  // A block asks first what is to become of the cleanings still ahead
  // (lib/AdminBlockAsk, 24.12.2026); a release has nothing to ask.
  const [blocking, setBlocking] = useState<{ uid: string; name: string } | null>(null);
  const handleBlock = (uid: string, name: string, currentlyBlocked: boolean) => {
    if (!currentlyBlocked) { setBlocking({ uid, name }); return; }
    Alert.alert('לשחרר משתמש', `האם לשחרר את ${name}?`, [
      { text: 'ביטול', style: 'cancel' },
      { text: 'לשחרר', onPress: async () => {
        try { await setUserBlocked(uid, false); } catch (e) { actionFailed(e); }
      }},
    ]);
  };

  // …and so does a deletion, which the server does whole (lib/AdminDeleteAsk): the
  // phone wrote it all itself, and left the cleanings ahead standing, the sign-in
  // account open and the name on every booking (24.12.2026).
  const [deleting, setDeleting] = useState<{ uid: string; name: string } | null>(null);
  // A provider's personal link (lib/personalLink, 1.1.2027): her profile over this screen, to
  // look at. Not over a window of this screen's own: an iPhone refuses a second one.
  const covered = useScreenCovered();
  const [link, linkDone] = useLinkAsk(!covered && !blocking && !deleting);
  const [her, setHer] = useState<any>(null);
  const linked = link && (her?.id === link.id ? her : { id: link.id, opening: true });

  // An ID photo that waits: approved, or turned down so that another can be sent.
  // As on the website's admin page; it could be done only there (24.12.2026).
  const handleReviewId = (u: any, approve: boolean) => {
    const name = u.name || 'נותן השירות';
    Alert.alert(approve ? 'אישור תעודה' : 'דחיית תעודה', approve ? `לאשר את הזהות של ${name}?` : `לדחות את התמונה של ${name}? אפשר יהיה להעלות תמונה חדשה.`, [
      { text: 'ביטול', style: 'cancel' },
      { text: approve ? 'לאשר' : 'לדחות', onPress: async () => {
        try { await reviewIdentity(u.uid, approve, String(u.idSubmittedAt ?? '')); } catch (e) { actionFailed(e); }
      }},
    ]);
  };

  const handleCancelBooking = (bookingId: string) => {
    Alert.alert('ביטול הזמנה', 'האם לבטל הזמנה זו?', [
      { text: 'לא', style: 'cancel' },
      { text: 'כן, בטל', style: 'destructive', onPress: async () => {
        // Read and written together (lib/bookingChange): with no connection it
        // fails and is said, and a cleaning that ended while the list stood open
        // is not turned into a cancelled one.
        let urgentRequestId = '';
        try {
          await changeBooking(bookingId, (live) => {
            // הבקשה הדחופה שממנה נולדה ההזמנה משתחררת איתה —
            // אחרת היא נשארת 'taken' לנצח: מחוץ ללוח של כולם ולא ניתנת לתפיסה.
            // Before anything else: the next press may find the first one's
            // cancellation, and follow it up (24.12.2026).
            urgentRequestId = String(live?.urgentRequestId ?? '');
            if (live?.status === 'cancelled') return null;
            // Over, one way or the other: a request nobody answered in time was not
            // called off by the management.
            if (!live || live.status === 'done' || live.status === 'expired') throw new BookingMovedError(live?.status);
            return { status: 'cancelled', cancelledBy: 'admin', cancelledAt: new Date().toISOString() };
          }, () => {
            // The server frees the provider's hours now and tells both parties
            // (worker/notify.js booking_cancelled, admin branch). Without it her
            // hour stayed "busy" until her app next ran, and nobody was told.
            void notify({ event: 'booking_cancelled', bookingId });
            void releaseUrgentRequest({ urgentRequestId }, 'admin');
          });
        } catch (e) { actionFailed(e); }
      }},
    ]);
  };

  // The client said it never took place, the provider said she finished it (Ofek, 24.12.2026).
  const toCheck = bookings.filter(noShowToCheck);
  const handleNoShow = (id: string, happened: boolean) => {
    Alert.alert('', happened
      ? 'לסמן שהניקיון התקיים? הוא נשאר בספירה, והלקוח יוכל שוב לשלם ולדרג.'
      : 'לסמן שהניקיון לא התקיים? הוא יירד מההכנסות ומהספירה.', [
      { text: 'ביטול', style: 'cancel' },
      { text: happened ? 'התקיים' : 'לא התקיים', onPress: async () => {
        try { await settleNoShow(id, happened); } catch (e) { actionFailed(e); }
      }},
    ]);
  };

  // A blocked account is sent nothing, and is not in the number on the button.
  const pushTo = users.filter(u => u.blocked !== true).map(u => u.uid);
  const toUsers = (n: number) => (n === 1 ? 'למשתמש אחד' : `ל-${n} משתמשים`);
  const handleSendPush = () => {
    if (!pushTitle.trim() || !pushBody.trim())
      return Alert.alert('שגיאה', 'מלא כותרת ותוכן');
    // Asked first (24.12.2026): one press sent it to everybody, and there is no
    // taking it back. The same words as the website's (src/pages/Admin.tsx).
    Alert.alert('לשלוח לכולם?', `${pushTitle.trim()}\n${pushBody.trim()}\n\nההתראה תישלח ${toUsers(pushTo.length)}, בשפה שבה נכתבה. אי אפשר לבטל אחרי השליחה.`, [
      { text: 'ביטול', style: 'cancel' },
      { text: 'שליחה', onPress: sendPush },
    ]);
  };
  const sendPush = async () => {
    setPushSending(true);
    try {
      // Through the notification server, which checks this is an admin and
      // looks up who has a phone registered — the tokens are no longer on the
      // profiles. The count in the alert is what the server actually rang.
      const { sent, skipped } = await broadcast(pushTitle.trim(), pushBody.trim(), pushTo);
      if (sent === 0) {
        return Alert.alert('שגיאה', skipped
          ? 'לאף משתמש אין התראות פעילות'
          : 'שליחת ההתראה נכשלה — בדוק חיבור ונסה שוב');
      }
      Alert.alert('נשלח', `ההתראה נשלחה ${toUsers(sent)}.${skipped > 0 ? ` ${toUsers(skipped)} אין התראות פעילות.` : ''}`);
      setPushTitle(''); setPushBody('');
    } finally {
      setPushSending(false);
    }
  };

  const handleResolveReport = async (id: string) => {
    try { await updateDoc(doc(db, 'reports', id), { resolved: true }); }
    catch (e) { logError('admin:report', e); Alert.alert('שגיאה', 'הפעולה נכשלה — בדוק את החיבור ונסה שוב'); }
  };

  const handleDeleteReport = (id: string) => {
    Alert.alert('מחיקת דיווח', 'למחוק דיווח זה לצמיתות?', [
      { text: 'ביטול', style: 'cancel' },
      { text: 'מחק', style: 'destructive', onPress: async () => {
        try { await deleteDoc(doc(db, 'reports', id)); }
        catch (e) { logError('admin:report', e); Alert.alert('שגיאה', 'הפעולה נכשלה — בדוק את החיבור ונסה שוב'); }
      }},
    ]);
  };

  const handleLogout = () => {
    Alert.alert('התנתקות', 'להתנתק מחשבון המנהל?', [
      { text: 'ביטול', style: 'cancel' },
      { text: 'יציאה', style: 'destructive', onPress: async () => {
        // The address stays for the sign-in form (app/login, 24.12.2026).
        await SecureStore.deleteItemAsync('remember_pass').catch(() => {});
        await signOutOfDevice();
        toFront(router);
      }},
    ]);
  };

  /** How a booking is paid, by its name; a word this list does not know, as it is stored. */
  const payWord = (stored: unknown) => {
    const key = payWordKey(stored);
    return key ? trNow(key) : String(stored || '');
  };

  // ── Filtered lists ──────────────────────────────────────────────────────────
  const filteredCleaners = cleaners.filter(c => adminFinds(cleanerSearch, [c.name, c.city, c.email], c.phone));
  const filteredClients = clients.filter(c => adminFinds(clientSearch, [c.name, c.email], c.phone));
  // By the town: the street is in the private half of a booking, and stays there.
  // `address` is an old booking's, which carries it still.
  const filteredBookings = bookings.filter(b => adminFinds(bookingSearch, [b.clientName, b.cleanerName, b.addrCity, b.address]));

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (loading) return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: C.bg }}>
      <ActivityIndicator size="large" color={C.blue} />
      <T style={{ color: C.sub, marginTop: 12, fontSize: 15 }}>טוען נתוני מנהל...</T>
    </View>
  );

  // ── Render ───────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.root} edges={['left', 'right']}>
      <HeaderClock color={C.blueDark} />

      {/* ── Header ── */}
      <View style={[s.header, { paddingTop: topInset(insets) + 12 }, flipSide && { flexDirection: 'row-reverse' }]}>
        <View>
          <T style={s.headerTitle}>A&M Clean Admin</T>
          <T style={s.headerSub}>
            {users.length} משתמשים · {bookings.length} הזמנות
          </T>
        </View>
        <TouchableOpacity onPress={handleLogout} style={s.logoutBtn}>
          <T style={s.logoutBtnText}>יציאה</T>
        </TouchableOpacity>
      </View>

      {/* ── Tabs ── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.tabsScroll}
        contentContainerStyle={s.tabsWrap}
      >
        {TABS.map((name, i) => (
          <TouchableOpacity
            key={i}
            style={[s.tabBtn, tab === i && s.tabBtnActive]}
            onPress={() => setTab(i)}
          >
            <T style={[s.tabBtnText, tab === i && s.tabBtnTextActive]}>{name}</T>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView style={s.body}>
        {/* The column on a view of its own (lib/wide, PAGE_COL). */}
        <View style={{ ...PAGE_COL, paddingBottom: insets.bottom + TAB_BAR_CONTENT_HEIGHT + 16 }}>

        {/* ══════════════════════════ TAB 0 — DASHBOARD ══════════════════════════ */}
        {tab === 0 && (
          <View style={s.tabContent}>

            {/* Dashboard intro */}
            <View style={s.dashHeader}>
              <View style={{ flex: 1 }}>
                <T style={s.dashHeaderTitle}>סקירה כללית</T>
                <T style={s.dashHeaderSub}>
                  {now.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                </T>
              </View>
              <View style={s.dashLiveBadge}>
                <View style={s.dashLiveDot} />
                <T style={s.dashLiveText}>בזמן אמת</T>
              </View>
            </View>

            {/* Stat cards row 1 */}
            <View style={s.statsGrid}>
              <StatCard icon="" label="סה״כ משתמשים"   value={users.length}    color={C.blue}   />
              <StatCard icon="" label="נותני שירות רשומים"    value={cleaners.length} color={C.greenText}  />
              <StatCard icon="" label="לקוחות רשומים"  value={clients.length}  color={C.purple} />
              <StatCard icon="" label="חסומים"         value={users.filter(u => u.blocked).length} color={C.red} />
            </View>

            {/* Stat cards row 2 */}
            <View style={s.statsGrid}>
              <StatCard icon="" label="הזמנות החודש"   value={thisMonthBookings.length} color={C.orange} />
              <StatCard icon="₪"  label="הכנסה החודש"    value={`₪${thisMonthRevenue.toLocaleString()}`}  color={C.blue}   />
              <StatCard icon="" label={ofLatest('הזמנות בוצעו')} value={bookings.filter(closedAsDone).length} color={C.greenText} />
              <StatCard icon="" label={ofLatest('הזמנות בוטלו')} value={bookings.filter(b => b.status === 'cancelled').length} color={C.red} />
            </View>

            {/* Who comes back — lib/retention. A pair is one client with one
                cleaner; "stopped" is one cleaning and nothing booked between
                them since, for GONE_AFTER_DAYS. */}
            <View style={s.card}>
              <T style={s.cardTitle}>
                חוזרים מול נעלמים{retentionRate !== null ? ` — ${retentionRate}% חוזרים` : ''}
              </T>
              <View style={s.statsGrid}>
                <StatCard icon="" label="זוגות לקוח–נותן שירות שחזרו" value={retention.repeat} color={C.greenText} />
                <StatCard icon="" label={`ניקיון אחד ונעלמו (${GONE_AFTER_DAYS}+ יום)`} value={retention.gone} color={C.red} />
                <StatCard icon="" label="מתוכם דירגו 4–5 כוכבים" value={retention.goneHappy} color={C.orange} />
                <StatCard icon="" label="מוקדם לדעת" value={retention.tooEarly} color={C.blue} />
              </View>
              <T style={s.statLabel}>
                לפי {bookings.length} ההזמנות האחרונות{bookingsCut ? ' (לא כל ההזמנות נטענו)' : ''}. מי שדירג 4–5 ונעלם — הכי סביר שהמשיך בפרטי.
              </T>
            </View>

            {/* Revenue banner */}
            <View style={s.revenueBanner}>
              <T style={s.revenueBannerLabel}>{incomeLabel('הכנסה כוללת מאז השקה')}</T>
              <T style={s.revenueBannerValue}>₪{allTimeRevenue.toLocaleString()}</T>
              <View style={s.revenueBannerDivider} />
              <View style={s.revenueBannerRow}>
                <View style={s.revenueBannerCell}>
                  <T style={s.revenueBannerCellValue}>₪{thisMonthRevenue.toLocaleString()}</T>
                  <T style={s.revenueBannerCellLabel}>החודש</T>
                </View>
                <View style={s.revenueBannerCellSep} />
                <View style={s.revenueBannerCell}>
                  <T style={s.revenueBannerCellValue}>{bookings.filter(closedAsDone).length}</T>
                  <T style={[s.revenueBannerCellLabel, { textAlign: 'center' }]}>{ofLatest('הזמנות בוצעו')}</T>
                </View>
                <View style={s.revenueBannerCellSep} />
                <View style={s.revenueBannerCell}>
                  <T style={s.revenueBannerCellValue}>{cleaners.length}</T>
                  <T style={s.revenueBannerCellLabel}>נותני שירות</T>
                </View>
              </View>
            </View>

            {/* Revenue chart */}
            <View style={s.card}>
              <T style={s.cardTitle}>הכנסות — 6 חודשים אחרונים</T>
              <View style={s.chart}>
                {chartData.map((d, i) => (
                  <View key={i} style={s.chartCol}>
                    <T style={s.chartVal}>
                      {d.revenue > 999
                        ? `₪${(d.revenue / 1000).toFixed(1)}k`
                        : d.revenue > 0 ? `₪${d.revenue}` : ''}
                    </T>
                    <View style={s.chartBarWrap}>
                      <View style={[s.chartBar, { height: Math.max(4, (d.revenue / maxRevenue) * 90) }]} />
                    </View>
                    <T style={s.chartLabel}>{d.label}</T>
                    <T style={s.chartCount}>{d.count} הז׳</T>
                  </View>
                ))}
              </View>
            </View>

            {/* Top cleaners */}
            <View style={s.card}>
              <T style={s.cardTitle}>נותני שירות מובילים (לפי דירוג)</T>
              {topCleaners.length === 0
                ? <T style={s.emptyText}>אין נתונים עדיין</T>
                : topCleaners.map((c, i) => (
                  <View key={c.uid} style={s.topRow}>
                    <T style={s.topRank}>#{i + 1}</T>
                    <View style={s.topAvatar}>
                      <T style={{ color: '#fff', fontWeight: '900', fontSize: 14 }}>
                        {c.name?.charAt(0) || '?'}
                      </T>
                    </View>
                    <View style={{ flex: 1 }}>
                      <T style={s.topName}>{c.name}</T>
                      <T style={s.topSub}>{c.city} · {c.reviewCount || 0} ביקורות</T>
                    </View>
                    <T style={s.topRating}>{c.rating?.toFixed(1) || '—'}</T>
                  </View>
                ))}
            </View>

            {/* Recent bookings */}
            <View style={s.card}>
              <T style={s.cardTitle}>הזמנות אחרונות</T>
              {bookings.slice(0, 8).map(b => (
                <View key={b.id} style={s.recentRow}>
                  <View style={{ flex: 1 }}>
                    <T style={s.recentName}>
                      {b.clientName || 'לקוח'} — {b.cleanerName || 'נותן שירות'}
                    </T>
                    <T style={s.recentSub}>{b.bookingDate || b.date} · ₪{bookingAmount(b)}</T>
                  </View>
                  <StatusPill status={stateOf(b)} />
                </View>
              ))}
            </View>

          </View>
        )}

        {/* ══════════════════════════ TAB 1 — CLEANERS ══════════════════════════ */}
        {tab === 1 && (
          <View style={s.tabContent}>
            <TextInput
              style={s.searchInput}
              value={cleanerSearch}
              onChangeText={setCleanerSearch}
              placeholder="חפש לפי שם, עיר, אימייל, טלפון..."
              accessibilityLabel="חפש לפי שם, עיר, אימייל, טלפון"
              placeholderTextColor={C.sub}
            />
            <T style={s.listMeta}>
              {filteredCleaners.length} נותני שירות
              {cleaners.filter(c => c.blocked).length > 0
                ? ` · ${cleaners.filter(c => c.blocked).length} חסומים`
                : ''}
            </T>
            {farFromTown.length > 0 && (
              <View style={s.card}>
                <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: farOpen }} onPress={() => setFarOpen(!farOpen)}>
                  <T style={[s.cardTitle, { marginBottom: farOpen ? 8 : 0 }]}>{farFromTown.length} נותני שירות מסומנים במפה רחוק מהעיר שלהם</T>
                </TouchableOpacity>
                {farOpen && (
                  <>
                    <T style={{ fontSize: 13, color: C.sub, textAlign: 'right', marginBottom: 6 }}>כדי לתקן: לבקש מנותן השירות להיכנס לעריכת הפרופיל ולשמור שוב את הכתובת.</T>
                    {farFromTown.map(({ c, km }) => (
                      <T key={c.uid} style={{ fontSize: 13, color: C.text, textAlign: 'right', paddingVertical: 4 }} onPress={c.phone ? () => { void Linking.openURL(`tel:${c.phone}`).catch(() => {}); } : undefined}>
                        {c.name || 'ללא שם'} · {c.city} · {km} ק&quot;מ{c.phone ? ` · ${c.phone}` : ''}
                      </T>
                    ))}
                  </>
                )}
              </View>
            )}
            {filteredCleaners.length === 0
              ? <T style={s.emptyText}>לא נמצאו נותני שירות</T>
              : filteredCleaners.map(c => (
                <UserCard
                  key={c.uid}
                  user={c}
                  isCleaner
                  cameBack={cameBack.has(c.uid)}
                  onBlock={() => handleBlock(c.uid, c.name || 'נותן שירות', !!c.blocked)}
                  onDelete={() => setDeleting({ uid: c.uid, name: c.name || 'נותן שירות' })}
                  onReviewId={(ok) => handleReviewId(c, ok)}
                  extraBookings={bookings.filter(b => (b.cleanerId || b.cleanerUid) === c.uid).length}
                  bookingsCut={bookingsCut}
                />
              ))}
          </View>
        )}

        {/* ══════════════════════════ TAB 2 — CLIENTS ══════════════════════════ */}
        {tab === 2 && (
          <View style={s.tabContent}>
            <TextInput
              style={s.searchInput}
              value={clientSearch}
              onChangeText={setClientSearch}
              placeholder="חפש לפי שם, אימייל, טלפון..."
              accessibilityLabel="חפש לפי שם, אימייל, טלפון"
              placeholderTextColor={C.sub}
            />
            <T style={s.listMeta}>{filteredClients.length} לקוחות</T>
            {filteredClients.length === 0
              ? <T style={s.emptyText}>לא נמצאו לקוחות</T>
              : filteredClients.map(c => (
                <UserCard
                  key={c.uid}
                  user={c}
                  cameBack={cameBack.has(c.uid)}
                  onBlock={() => handleBlock(c.uid, c.name || 'לקוח', !!c.blocked)}
                  onDelete={() => setDeleting({ uid: c.uid, name: c.name || 'לקוח' })}
                  extraBookings={bookings.filter(b => b.clientUid === c.uid).length}
                  bookingsCut={bookingsCut}
                />
              ))}
          </View>
        )}

        {/* ══════════════════════════ TAB 3 — BOOKINGS ══════════════════════════ */}
        {tab === 3 && (
          <View style={s.tabContent}>
            {toCheck.length > 0 && (
              <View style={s.card}>
                <T style={s.cardTitle}>לבדיקה: הלקוח סימן שהניקיון לא התקיים ({toCheck.length})</T>
                {toCheck.map(b => (
                  <View key={b.id} style={{ gap: 8, paddingVertical: 8 }}>
                    <View>
                      <T style={s.recentName}>{b.clientName || 'לקוח'} — {b.cleanerName || 'נותן שירות'}</T>
                      <T style={s.recentSub}>{b.bookingDate || b.date} {b.startTime || ''} · ₪{bookingAmount(b)}</T>
                    </View>
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
                      <TouchableOpacity style={{ ...BTN_SM, flex: 1, backgroundColor: C.greenText }} onPress={() => handleNoShow(b.id, true)}>
                        <T style={{ fontSize: 13, fontWeight: '800', color: '#fff' }}>התקיים</T>
                      </TouchableOpacity>
                      <TouchableOpacity style={{ ...BTN_SM, flex: 1, backgroundColor: C.redBg, borderWidth: 1, borderColor: C.red }} onPress={() => handleNoShow(b.id, false)}>
                        <T style={{ fontSize: 13, fontWeight: '800', color: C.red }}>לא התקיים</T>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}
            <TextInput
              style={s.searchInput}
              value={bookingSearch}
              onChangeText={setBookingSearch}
              placeholder="חפש לפי לקוח, נותן שירות, עיר..."
              accessibilityLabel="חפש לפי לקוח, נותן שירות, עיר"
              placeholderTextColor={C.sub}
            />
            {/* Booking status filter pills */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
                {Object.entries(STATUS_LABELS).map(([key, label]) => {
                  const count = bookings.filter(b => stateOf(b) === key).length;
                  if (count === 0) return null;
                  return (
                    <View
                      key={key}
                      style={[s.filterPill, { backgroundColor: STATUS_COLORS[key]?.bg }]}
                    >
                      <T style={[s.filterPillText, { color: STATUS_COLORS[key]?.text }]}>
                        {label} ({count})
                      </T>
                    </View>
                  );
                })}
              </View>
            </ScrollView>

            <T style={s.listMeta}>{filteredBookings.length} הזמנות</T>
            {filteredBookings.length === 0
              ? <T style={s.emptyText}>לא נמצאו הזמנות</T>
              : filteredBookings.map(b => (
                <View key={b.id} style={s.bookingCard}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
                      <StatusPill status={stateOf(b)} />
                      <T style={s.bookingDate}>{b.bookingDate || b.date} {b.startTime || ''}</T>
                    </View>
                    <T style={s.bookingParties}>
                      {b.clientName || 'לקוח'} — {b.cleanerName || 'נותן שירות'}
                    </T>
                    <T style={s.bookingSub}>{(b.address ? addressText(b.address, trLang()) : '') || b.addrCity}</T>
                    <T style={s.bookingAmount}>
                      ₪{bookingAmount(b)} · {b.hours} שע׳ · {payWord(b.payment || b.paymentMethod)}
                    </T>
                  </View>
                  {b.status !== 'cancelled' && b.status !== 'done' && b.status !== 'expired' && (
                    <TouchableOpacity
                      style={s.cancelBtn}
                      onPress={() => handleCancelBooking(b.id)}
                    >
                      <T style={s.cancelBtnText}>בטל</T>
                    </TouchableOpacity>
                  )}
                  {/* It closed by itself, he said it never took place, and it did (31.12.2026). */}
                  {b.status === 'done' && saidNoShow(b) && (
                    <TouchableOpacity style={{ ...BTN_SM, paddingHorizontal: 12, backgroundColor: C.greenText }} onPress={() => handleNoShow(b.id, true)}>
                      <T style={{ fontSize: 13, fontWeight: '800', color: '#fff' }}>התקיים</T>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
          </View>
        )}

        {/* ══════════════════════════ TAB 4 — TOOLS ══════════════════════════ */}
        {tab === 4 && (
          <View style={s.tabContent}>

            {/* כותרת */}
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T style={s.cardTitle}>דיווחים ({reports.length})</T>
              <View style={{ backgroundColor: reports.filter(r => !r.resolved).length > 0 ? C_DEFAULT.red : C_DEFAULT.greenText, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
                <T style={{ fontSize: 12, fontWeight: '900', color: '#fff' }}>
                  {reports.filter(r => !r.resolved).length} לא טופלו
                </T>
              </View>
            </View>

            {reports.length === 0 ? (
              <View style={[s.card, { alignItems: 'center', padding: 32 }]}>
                <T style={[s.emptyText, { textAlign: 'center' }]}>אין דיווחים</T>
              </View>
            ) : (
              reports.map(r => (
                <View key={r.id} style={[s.card, r.resolved && { opacity: 0.5 }]}>
                  {/* סוג + תאריך */}
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <View style={{ backgroundColor: r.type === 'bug' ? C_DEFAULT.orangeBg : C_DEFAULT.redBg, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <T style={{ fontSize: 12, fontWeight: '800', color: r.type === 'bug' ? C_DEFAULT.orange : C_DEFAULT.red }}>
                        {REPORT_LABEL[r.type || ''] || r.type || 'דיווח'}
                      </T>
                    </View>
                    <T style={{ fontSize: 11, color: C_DEFAULT.sub }}>
                      {r.createdAt ? new Date(r.createdAt).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}
                    </T>
                  </View>
                  {/* יעד */}
                  {!!r.target && (
                    <T style={{ fontSize: 13, fontWeight: '700', color: C_DEFAULT.text, marginBottom: 4 }}>
                      {r.target}
                    </T>
                  )}
                  {/* תיאור */}
                  <T style={{ fontSize: 13, color: C_DEFAULT.text, lineHeight: 20, marginBottom: 10 }}>{r.description}</T>
                  {r.type === 'review' && <ReportedReview report={r} C={C} />}
                  {r.type === 'chat' && <AdminChatReport report={r} users={users} C={C} onBlock={(u) => handleBlock(u.uid, u.name || 'המשתמש', false)} />}
                  {reportKeeps(r) && <AdminReportPhotos report={r} C={C_DEFAULT} />}
                  {/* מדווח */}
                  <ReportedBy report={r} users={users} />
                  {/* כפתורים */}
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
                    {!r.resolved && (
                      <TouchableOpacity
                        style={{ ...BTN_SM, flex: 1, backgroundColor: C_DEFAULT.greenText }}
                        onPress={() => handleResolveReport(r.id)}
                      >
                        <T style={{ fontSize: 13, fontWeight: '800', color: '#fff' }}>סמן כטופל</T>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={{ ...BTN_SM, flex: 1, backgroundColor: C_DEFAULT.redBg, borderWidth: 1, borderColor: C_DEFAULT.red }}
                      onPress={() => handleDeleteReport(r.id)}
                    >
                      <T style={{ fontSize: 13, fontWeight: '800', color: C_DEFAULT.red }}>מחק</T>
                    </TouchableOpacity>
                  </View>
                  {r.resolved && (
                    <T style={{ fontSize: 11, color: C_DEFAULT.greenText, fontWeight: '700', textAlign: 'center', marginTop: 6 }}>טופל</T>
                  )}
                </View>
              ))
            )}
          </View>
        )}

        {tab === 5 && (
          <View style={s.tabContent}>

            {/* Minimum app version (lib/AppVersionAdmin, lib/VersionGate) */}
            <AppVersionAdmin s={s} C={C} />
            {levelsNight && (
              <View style={s.card}>
                <T style={[s.fieldLabel, levelsNight.late > 0 && { color: C.red }]}>{levelsNight.text}</T>
              </View>
            )}

            {/* Push notification */}
            <View style={s.card}>
              <T style={s.cardTitle}>שלח התראה לכל המשתמשים</T>
              <T style={s.fieldLabel}>כותרת</T>
              <TextInput
                style={s.input}
                value={pushTitle}
                onChangeText={setPushTitle}
                maxLength={80}
                placeholder="לדוגמה: עדכון חשוב מ-A&M Clean"
                accessibilityLabel="כותרת"
                placeholderTextColor={C.sub}
              />
              <T style={s.fieldLabel}>תוכן ההודעה</T>
              <TextInput
                style={[s.input, { height: 80, textAlignVertical: 'top', paddingTop: 12 }]}
                value={pushBody}
                onChangeText={setPushBody}
                maxLength={300}
                placeholder="תוכן ההתראה..."
                accessibilityLabel="תוכן ההודעה"
                placeholderTextColor={C.sub}
                multiline
              />
              <TouchableOpacity
                style={[s.bigBtn, pushSending && { opacity: 0.6 }]}
                onPress={handleSendPush}
                disabled={pushSending}
              >
                <T style={s.bigBtnText}>
                  {pushSending
                    ? 'שולח...'
                    : `שלח לכל המשתמשים (${pushTo.length})`}
                </T>
              </TouchableOpacity>
            </View>

            {/* Demo cleaners */}
            <View style={s.card}>
              <T style={s.cardTitle}>נותני שירות לדוגמה במכשיר הזה</T>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <T style={[s.fieldLabel, { flex: 1, marginTop: 0 }]}>
                  הצג 200 נותני שירות מומצאים ברשימה ובמפה
                </T>
                <Switch
                  value={demoOn}
                  onValueChange={async on => {
                    setDemoOn(on);
                    await setDemoMode(on);
                  }}
                  trackColor={{ false: C.border, true: C.blue }}
                  thumbColor={C.white}
                />
              </View>
              <T style={[s.fieldLabel, { color: C.sub, fontWeight: '400' }]}>
                נשמר על המכשיר הזה בלבד ולא משפיע על אף משתמש אחר. נותני השירות האלה
                נושאים שמות ודירוגים מומצאים, ולכן הם כבויים כברירת מחדל — הזמנה
                וצ׳אט מסרבים להם בכל מצב. השינוי נכנס לתוקף בכניסה הבאה למסך הבית.
              </T>
            </View>

            {/* App summary */}
            <View style={s.card}>
              <T style={s.cardTitle}>סיכום כולל של האפליקציה</T>
              <InfoRow label="סה״כ משתמשים"     value={users.length.toString()} />
              <InfoRow label="נותני שירות רשומים"      value={cleaners.length.toString()} />
              <InfoRow label="לקוחות רשומים"     value={clients.length.toString()} />
              <InfoRow label="משתמשים חסומים"    value={users.filter(u => u.blocked).length.toString()} />
              <InfoRow label={ofLatest('סה״כ הזמנות')} value={bookings.length.toString()} />
              <InfoRow label={ofLatest('הזמנות שבוצעו')} value={bookings.filter(closedAsDone).length.toString()} />
              <InfoRow label={ofLatest('הזמנות בוטלו')} value={bookings.filter(b => b.status === 'cancelled').length.toString()} />
              <InfoRow label={incomeLabel('הכנסה כוללת')}
                value={`₪${allTimeRevenue.toLocaleString()}`}
                highlight
              />
            </View>

          </View>
        )}

        </View>
      </ScrollView>

      {blocking && (
        <AdminBlockAsk
          uid={blocking.uid}
          name={blocking.name}
          C={C}
          onClose={() => setBlocking(null)}
          onFailed={actionFailed}
        />
      )}
      {deleting && <AdminDeleteAsk uid={deleting.uid} name={deleting.name} C={C} onClose={() => setDeleting(null)} />}
      <CleanerProfile cleaner={linked} visible={!!linked} viewOnly onHere={setHer} onClose={() => { linkDone(); setHer(null); }} />
    </SafeAreaView>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function useAdminColors() {
  const { highContrast, isRTL } = useLanguage();
  const C = highContrast ? HC_ADMIN : C_DEFAULT;
  const s = rtlRows(createS(C), isRTL, ['header', 'statsGrid', 'statCard', 'revenueBannerRow', 'dashHeader', 'dashLiveBadge', 'chart', 'topRow', 'recentRow', 'userCard', 'bookingCard', 'infoRow']);
  return { C, s };
}

/**
 * Who reported, to call back: it printed the account's code, which nothing here
 * takes (24.12.2026). The code stays, small, beside the name. `users` is every
 * account, with no limit, so one that is not there is a deleted one.
 */
function ReportedBy({ report, users }: { report: any; users: any[] }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const by = reporterOf(report, users);
  if (!by) return null;
  const link = { color: C_DEFAULT.blue, textDecorationLine: 'underline' as const };
  return (
    <View style={{ marginBottom: 10, gap: 2 }}>
      <T style={{ fontSize: 13, color: C_DEFAULT.text, textAlign: 'right' }}>{trNow('repReporter')}: {by.gone ? trNow('repGone') : (by.name || 'ללא שם')}</T>
      {!!by.phone && (
        <T accessibilityRole="link" style={{ fontSize: 13, textAlign: 'right', paddingVertical: 4, ...link }} onPress={() => { void Linking.openURL(`tel:${by.phone}`).catch(() => {}); }}>{by.phone}</T>
      )}
      {!!by.email && (
        <T accessibilityRole="link" style={{ fontSize: 13, textAlign: 'right', paddingVertical: 4, ...link }} onPress={() => { void Linking.openURL(`mailto:${by.email}`).catch(() => {}); }}>{by.email}</T>
      )}
      <T style={{ fontSize: 10, color: C_DEFAULT.sub, textAlign: 'right' }}>{by.code}</T>
    </View>
  );
}

function StatCard({ icon, label, value, color }: {
  icon: string; label: string; value: any; color: string;
}) {
  const { s } = useAdminColors();
  const { isRTL } = useLanguage();
  return (
    <View style={[s.statCard, isRTL ? { borderRightColor: color, borderRightWidth: 4 } : { borderLeftColor: color, borderLeftWidth: 4 }]}>
      <View style={{ flex: 1 }}>
        <T style={[s.statValue, { color }]} numberOfLines={1}>{value}</T>
        <T style={s.statLabel} numberOfLines={2}>{label}</T>
      </View>
    </View>
  );
}

function UserCard({ user, isCleaner, cameBack, onBlock, onDelete, onReviewId, extraBookings, bookingsCut }: {
  user: any; isCleaner?: boolean; cameBack?: boolean; onBlock?: () => void; onDelete?: () => void; onReviewId?: (approve: boolean) => void; extraBookings?: number; bookingsCut?: boolean;
}) {
  const { C, s } = useAdminColors();
  const { isRTL } = useLanguage();
  // The photo is fetched when asked for, each time afresh, and "אשר" waits for it:
  // an ID nobody has looked at is never approved. As on the website.
  const idPending = !!user.idSubmittedAt && user.identityVerified !== true;
  const [idShown, setIdShown] = useState<'' | 'loading' | 'missing' | 'shown'>('');
  const [idPhoto, setIdPhoto] = useState('');
  const toggleId = async () => {
    setIdPhoto('');
    if (idShown) { setIdShown(''); return; }
    setIdShown('loading');
    // Where a photo sent by an older build is kept, when it has no document of its own.
    const url = await fetchIdPhoto(user.uid).catch(() => null) || user.idPhotoB64 || '';
    setIdPhoto(url);
    setIdShown(url ? 'shown' : 'missing');
  };
  return (
    <View style={[s.userCard, user.blocked && { borderColor: C.red, borderWidth: 1.5 }]}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 12, flex: 1 }}>
        <View style={[s.userAvatar, { backgroundColor: isCleaner ? C.blue : C.greenText }]}>
          <T style={{ color: '#fff', fontWeight: '900', fontSize: 16 }}>
            {user.name?.charAt(0) || '?'}
          </T>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <T style={s.userName}>{user.name || 'ללא שם'}</T>
            {user.blocked && (
              <View style={s.blockedBadge}>
                <T style={s.blockedBadgeText}>חסום</T>
              </View>
            )}
            {/* The phone or e-mail of an account that was blocked and deleted. */}
            {cameBack && (
              <View style={s.blockedBadge}>
                <T style={s.blockedBadgeText}>נחסם בעבר</T>
              </View>
            )}
            {isCleaner && (user.identityVerified === true || idPending) && (
              <View style={[s.blockedBadge, { backgroundColor: idPending ? C.orangeBg : C.greenBg }]}>
                <T style={[s.blockedBadgeText, { color: C.text }]}>{idPending ? 'ממתין לאימות' : 'הוצגה תעודה'}</T>
              </View>
            )}
          </View>
          <T style={s.userSub}>{user.email}</T>
          {user.phone ? <T style={s.userSub}>{user.phone}</T> : null}
          {isCleaner && (
            <T style={s.userSub}>
              {user.city || '—'}{user.rating ? ` · ${user.rating.toFixed(1)}` : ''}{user.reviewCount ? ` (${user.reviewCount})` : ''}
            </T>
          )}
          {/* 3+ reviews of 1–2 stars: the admins were alerted (worker/notify.js review_posted). */}
          {isCleaner && Number(user.lowReviewCount) >= 3 && (
            <T style={[s.userSub, { color: '#DC2626', fontWeight: '800' }]}>{user.lowReviewCount} ביקורות נמוכות</T>
          )}
          {extraBookings !== undefined && (
            <T style={s.userSub}>{extraBookings} הזמנות{bookingsCut ? ` מתוך ${BOOKINGS_LIMIT} האחרונות` : ''}</T>
          )}
          {idPending && onReviewId && (
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              <TouchableOpacity style={[s.blockBtn, s.idBtn]} accessibilityRole="button" onPress={toggleId}>
                <T style={[s.blockBtnText, { color: C.blue }]}>{idShown ? 'הסתר תעודה' : 'הצג תעודה'}</T>
              </TouchableOpacity>
              <TouchableOpacity style={[s.blockBtn, s.unblockBtn, !idPhoto && { opacity: 0.4 }]} accessibilityRole="button" accessibilityState={{ disabled: !idPhoto }} disabled={!idPhoto} onPress={() => onReviewId(true)}>
                <T style={[s.blockBtnText, s.unblockBtnText]}>אשר</T>
              </TouchableOpacity>
              <TouchableOpacity style={s.blockBtn} accessibilityRole="button" onPress={() => onReviewId(false)}>
                <T style={s.blockBtnText}>דחה</T>
              </TouchableOpacity>
            </View>
          )}
          {idPending && idShown === 'loading' && <T style={s.userSub}>טוען…</T>}
          {idPending && idShown === 'missing' && <T style={s.userSub}>לא נמצאה תמונה</T>}
          {idPending && !!idPhoto && (
            <Image source={{ uri: idPhoto }} accessibilityLabel="תעודה מזהה" resizeMode="contain" style={{ width: '100%', height: 220, marginTop: 8, borderRadius: 8 }} />
          )}
        </View>
      </View>
      <View style={{ gap: 6, alignItems: 'stretch' }}>
        {onBlock && (
          <TouchableOpacity style={[s.blockBtn, user.blocked && s.unblockBtn]} onPress={onBlock}>
            <T style={[s.blockBtnText, user.blocked && s.unblockBtnText]}>
              {user.blocked ? 'שחרר' : 'חסום'}
            </T>
          </TouchableOpacity>
        )}
        {onDelete && (
          <TouchableOpacity style={s.deleteBtn} onPress={onDelete}>
            <T style={s.deleteBtnText}>מחק</T>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

function StatusPill({ status }: { status: string }) {
  const { s } = useAdminColors();
  const colors = STATUS_COLORS[status] || { bg: '#F3F4F6', text: TEXT.grey };
  return (
    <View style={[s.statusPill, { backgroundColor: colors.bg }]}>
      <T style={[s.statusPillText, { color: colors.text }]}>
        {STATUS_LABELS[status] || status}
      </T>
    </View>
  );
}

function InfoRow({ label, value, highlight }: {
  label: string; value: string; highlight?: boolean;
}) {
  const { C, s } = useAdminColors();
  return (
    <View style={s.infoRow}>
      <T style={s.infoLabel}>{label}</T>
      <T style={[s.infoValue, highlight && { color: C.blue, fontSize: 16 }]}>
        {value}
      </T>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
function createS(c: typeof C_DEFAULT) { return StyleSheet.create({
  root:             { flex: 1, backgroundColor: c.bg },

  // Header
  header:           { backgroundColor: c.blueDark, paddingHorizontal: 20, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle:      { fontSize: 19, fontWeight: '900', color: '#fff' },
  headerSub:        { fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: 3 },
  logoutBtn:        { ...BTN_SM, minWidth: 72, backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 14 },
  logoutBtnText:    { color: '#fff', fontWeight: '800', fontSize: 13, textAlign: 'center' },

  // Tabs
  tabsScroll:       { backgroundColor: c.card, maxHeight: 60, borderBottomWidth: 1, borderBottomColor: c.border },
  tabsWrap:         { paddingHorizontal: 12, paddingVertical: 9, gap: 8, flexDirection: 'row', alignItems: 'center' },
  tabBtn:           { ...BTN_SM, paddingHorizontal: 16, backgroundColor: c.bg },
  tabBtnActive:     { backgroundColor: c.blue },
  tabBtnText:       { fontSize: 13, fontWeight: '800', color: c.sub },
  tabBtnTextActive: { color: '#fff' },

  // Layout
  body:             { flex: 1 },
  tabContent:       { padding: 16, gap: 14 },

  // Search
  searchInput:      { backgroundColor: c.card, borderRadius: 12, borderWidth: 1.5, borderColor: c.border, paddingHorizontal: 16, paddingVertical: 12, fontSize: 14, color: c.text, textAlign: 'right' },
  listMeta:         { fontSize: 12, color: c.sub, textAlign: 'right', paddingHorizontal: 4 },

  // Stat cards
  statsGrid:        { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard:         { backgroundColor: c.card, borderRadius: 16, padding: 14, flex: 1, minWidth: '44%', flexDirection: 'row', alignItems: 'center', gap: 11, elevation: 3, shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  statIconBadge:    { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statValue:        { fontSize: 22, fontWeight: '900' },
  statLabel:        { fontSize: 11, color: c.sub, fontWeight: '600', marginTop: 1 },

  // Revenue banner
  revenueBanner:    { backgroundColor: c.blueDark, borderRadius: 20, padding: 20, alignItems: 'center', elevation: 4, shadowColor: c.blueDark, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  revenueBannerLabel:{ fontSize: 13, color: 'rgba(255,255,255,0.75)', marginBottom: 6 },
  revenueBannerValue:{ fontSize: 34, fontWeight: '900', color: '#fff', letterSpacing: 0.5 },
  revenueBannerDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.15)', alignSelf: 'stretch', marginVertical: 16 },
  revenueBannerRow:  { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center' },
  revenueBannerCell: { flex: 1, alignItems: 'center', gap: 3 },
  revenueBannerCellSep: { width: 1, height: 32, backgroundColor: 'rgba(255,255,255,0.15)' },
  revenueBannerCellValue: { fontSize: 18, fontWeight: '900', color: '#fff' },
  revenueBannerCellLabel: { fontSize: 11, color: 'rgba(255,255,255,0.7)', fontWeight: '600' },

  // Dashboard header
  dashHeader:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  dashHeaderTitle:   { fontSize: 22, fontWeight: '900', color: c.text },
  dashHeaderSub:     { fontSize: 12, color: c.sub, fontWeight: '600', marginTop: 2 },
  dashLiveBadge:     { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.greenBg, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  dashLiveDot:       { width: 8, height: 8, borderRadius: 4, backgroundColor: c.green },
  dashLiveText:      { fontSize: 11, fontWeight: '800', color: c.greenText },

  // Card
  card:             { backgroundColor: c.card, borderRadius: 16, padding: 16, gap: 10, elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  cardTitle:        { fontSize: 15, fontWeight: '800', color: c.text, marginBottom: 2 },
  emptyText:        { color: c.sub, textAlign: 'center', paddingVertical: 20, fontSize: 14 },

  // Chart
  chart:            { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 150, paddingTop: 16 },
  chartCol:         { flex: 1, alignItems: 'center', gap: 3 },
  chartBarWrap:     { width: '100%', height: 95, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: c.blueLight, borderRadius: 8 },
  chartBar:         { width: '72%', backgroundColor: c.blue, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  chartLabel:       { fontSize: 10, color: c.sub, fontWeight: '600' },
  chartVal:         { fontSize: 9, color: c.blue, fontWeight: '700' },
  chartCount:       { fontSize: 9, color: c.sub },

  // Top cleaners
  topRow:           { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.border },
  topRank:          { fontSize: 14, fontWeight: '900', color: c.sub, width: 26 },
  topAvatar:        { width: 38, height: 38, borderRadius: 19, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' },
  topName:          { fontSize: 14, fontWeight: '700', color: c.text },
  topSub:           { fontSize: 12, color: c.sub },
  topRating:        { fontSize: 15, fontWeight: '900', color: c.orange },

  // Recent bookings
  recentRow:        { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border },
  recentName:       { fontSize: 13, fontWeight: '700', color: c.text },
  recentSub:        { fontSize: 12, color: c.sub },

  // Status pill
  statusPill:       { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  statusPillText:   { fontSize: 11, fontWeight: '700' },

  // Filter pills
  filterPill:       { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 },
  filterPillText:   { fontSize: 12, fontWeight: '700' },

  // User card
  userCard:         { backgroundColor: c.card, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  userAvatar:       { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  userName:         { fontSize: 15, fontWeight: '800', color: c.text },
  userSub:          { fontSize: 12, color: c.sub },
  blockedBadge:     { backgroundColor: c.redBg, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  blockedBadgeText: { fontSize: 11, fontWeight: '700', color: c.red },
  blockBtn:         { ...BTN_SM, backgroundColor: c.redBg, paddingHorizontal: 12, borderWidth: 1.5, borderColor: c.red },
  blockBtnText:     { fontSize: 13, fontWeight: '800', color: c.red, textAlign: 'center' },
  idBtn:            { backgroundColor: c.blueLight, borderColor: c.blue },
  unblockBtn:       { backgroundColor: c.greenBg, borderColor: c.green },
  unblockBtnText:   { color: c.greenText },
  deleteBtn:        { ...BTN_SM, backgroundColor: c.red, paddingHorizontal: 12 },
  deleteBtnText:    { fontSize: 13, fontWeight: '800', color: '#fff', textAlign: 'center' },

  // Booking card
  bookingCard:      { backgroundColor: c.card, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 10, elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  bookingDate:      { fontSize: 12, color: c.sub, fontWeight: '600' },
  bookingParties:   { fontSize: 14, fontWeight: '700', color: c.text },
  bookingSub:       { fontSize: 12, color: c.sub },
  bookingAmount:    { fontSize: 13, color: c.blue, fontWeight: '700' },
  cancelBtn:        { ...BTN_SM, backgroundColor: c.redBg, paddingHorizontal: 12, borderWidth: 1.5, borderColor: c.red },
  cancelBtnText:    { fontSize: 13, fontWeight: '800', color: c.red, textAlign: 'center' },

  // Tools
  fieldLabel:       { fontSize: 13, fontWeight: '700', color: c.text },
  input:            { backgroundColor: c.bg, borderRadius: 10, borderWidth: 1.5, borderColor: c.border, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: c.text, marginBottom: 12, textAlign: 'right' },
  bigBtn:           { ...BTN, backgroundColor: c.blue, marginTop: 4 },
  bigBtnText:       { color: '#fff', fontWeight: '800', fontSize: 15 },

  // Info rows
  infoRow:          { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border },
  infoLabel:        { fontSize: 13, color: c.sub },
  infoValue:        { fontSize: 14, fontWeight: '800', color: c.text },
}); }



