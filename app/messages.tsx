import { takeTurn } from '../lib/crossing';
import { addressText } from '../lib/addressText';
import { isRtlNow, trNow, trLang } from '../lib/trNow';
import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, 
  StatusBar, ActivityIndicator, Alert,
  ScrollView, BackHandler, Keyboard, Platform, Clipboard,
} from 'react-native';
import TextInput from '../lib/DirTextInput';
import { useUnsaved } from '../lib/unsaved';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { TAB_BAR_CONTENT_HEIGHT } from '../lib/BottomTabBar';
import {
  collection, query, where, onSnapshot,
  addDoc, doc, getDoc, setDoc, updateDoc, deleteDoc, arrayUnion, arrayRemove,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { myBookingsAround } from '../lib/bookingsAround';
import { setActiveChat } from '../lib/chatPresence';
import { awaitsMyApproval, rejectionUpdate, rejectionReleasesToBoard, occupiesCleanerTime } from '../lib/bookingActions';
import { workingHoursVerdict } from '../lib/cleanerTraits';
import { releaseUrgentRequest } from '../lib/urgentRelease';
import { bookingBusyWindow, windowsOverlap } from '../lib/jobUtils';
import { windowWithAskedHours } from '../lib/bookingAmount';
import { addBookingToCalendar, removeBookingFromCalendar } from '../lib/calendarSync';
import { logError } from '../lib/logError';
import { BitCard, useBitCards } from '../lib/BitCard';
import { NoteToast } from '../lib/NoteToast';
import { notify } from '../lib/notify';
import { SeriesApproveBox, useOwnBusyWindows, visitLabel } from '../lib/SeriesUI';
import { israelNow } from '../lib/urgentRequest';
import { isRecurring } from '../lib/recurringSeries';
import { fetchDetailsWhenReadable } from '../lib/bookingDetails';
import { PhotoNote } from '../lib/PhotoNote';
import { shapeChat, shapeJob } from '../lib/docShape';
import { topInset } from '../lib/topInset';
import HeaderClock from '../lib/HeaderClock';
import { AppWindow, WindowKeys } from '../lib/AppWindow';
import { PAGE_COL } from '../lib/wide';
import { threadNames } from '../lib/sendChatLine';
import { tellApproved } from '../lib/tellApproved';
import { approveAsk, declineAsk } from '../lib/declineAsk';
import { knownChatName, readChatName } from '../lib/chatNames';
import { resolveRole, type Role } from '../lib/resolveRole';
import { roomsOf, roomsWords } from '../lib/rooms';
import { settleWords } from '../lib/settleWords';
// Firebase Storage לא נדרש — תמונות ואודיו נשמרים כ-base64 ב-Firestore
import { pickPhotoUri } from '../lib/JobPhotos';
import * as ImageManipulator from 'expo-image-manipulator';
import { useHoldToRecord } from '../lib/useHoldToRecord';
import { ChatWaiting } from '../lib/ChatWaiting';
import { isDemoId } from '../lib/chatName';
import { ChatTime, CHAT_TIME_ON_COLOR } from '../lib/ChatTime';
import { ChatPhotoViewer } from '../lib/ChatPhotoViewer';
import { ListNotLoaded } from '../lib/ListNotLoaded';
import { useBlocked } from '../lib/useBlocked';
import { BlockedStrip } from '../lib/BlockedStrip';
import { useChatMessages } from '../lib/useChatMessages';
import { useVoicePlayer } from '../lib/useVoicePlayer';
import { useTyping } from '../lib/useTyping';
import { sendChatText, useUnsentText } from '../lib/unsentChat';
import { typingWord } from '../lib/typing';
import { listWatch, type ListLoad } from '../lib/listLoad';
import { changeBooking, toStatus } from '../lib/bookingChange';
import { notSavedText } from '../lib/statusChange';
import { chatImageUri } from '../lib/photos';
import { Image } from 'expo-image';
import { chatPreview } from '../lib/chatPreview';
import { chatLine } from '../lib/chatAria';
import { IncomingText } from '../lib/IncomingText';
import { ChatGone, ChatText } from '../lib/ChatText';
import { TRANSLATE_LAST } from '../lib/chatTranslate';
import { useStickToEnd } from '../lib/useStickToEnd';
import { useLanguage, T, useAppColors, AppColors } from '../lib/LanguageContext';
import HeaderButton, { CHAT_BTN, CHAT_FIELD_RADIUS } from '../lib/HeaderButton';
import { ChatIcon, ChatPlayIcon } from '../lib/ChatIcon';
import { ChatField } from '../lib/ChatField';
import { BlockedList, ChatBlockedLine, ChatMore, useChatBlock } from '../lib/ChatSafety';
import { BTN, BTN_SM } from '../lib/buttonStyles';
import { TEXT } from '../lib/textColors';


function createCS(c: AppColors) {
  return StyleSheet.create({
    header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.blueDark, padding: 16 },
    headerTitle: { fontSize: 16, fontWeight: '800', color: c.white, textAlign: 'center' },
    // "Typing…" under the name (lib/typing). Its line is always there, with as much
    // over the name, and both use the header's own padding: the name stands in the
    // middle as it did, and nothing moves when the word comes and goes, with large
    // text and a name of two lines as well. 24 is the line at the most it grows.
    headerWho:   { flex: 1, alignItems: 'center', marginVertical: -16, paddingTop: 24 },
    typing:      { height: 24, fontSize: 13, lineHeight: 20, fontWeight: '700', color: c.white, textAlign: 'center' },
    bubble:      { maxWidth: '80%', padding: 12, borderRadius: 16 },
    bubbleMe:    { backgroundColor: c.white, borderWidth: 1, borderColor: c.blueBorder },
    bubbleOther: { backgroundColor: c.blue },
    inputRow:    { flexDirection: 'row', gap: 8, padding: 12, backgroundColor: c.white, borderTopWidth: 1, borderColor: c.blueBorder },
    field:       { backgroundColor: c.bluePale, borderRadius: CHAT_FIELD_RADIUS, borderWidth: 1, borderColor: c.blueBorder },
    sendBtn:     { ...CHAT_BTN, backgroundColor: c.blue },
  });
}

/** A conversation with something new in it, as on the website (--c-accent). */
const UNREAD_GREEN = '#10B981';

function createS(c: AppColors) {
  return StyleSheet.create({
    wrap:        { flex: 1, backgroundColor: c.bluePale },
    header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.blueDark, padding: 16 },
    headerTitle: { fontSize: 18, fontWeight: '900', color: c.white },
    center:      { flex: 1, alignItems: 'center', justifyContent: 'center' },
    empty:       { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
    emptyTitle:  { fontSize: 18, fontWeight: '800', color: c.textDark, marginBottom: 8 },
    emptySub:    { fontSize: 14, color: c.textSub, textAlign: 'center', marginBottom: 24 },
    goHomeBtn:   { ...BTN, backgroundColor: c.blue, paddingHorizontal: 28 },
    goHomeBtnText:{ color: c.white, fontWeight: '800', fontSize: 15, textAlign: 'center' },
    // The page's column on each line, not on the list's own content (lib/wide, PAGE_COL).
    convCol:     { ...PAGE_COL, paddingHorizontal: 12 },
    convRow:     { backgroundColor: c.white, borderRadius: 14, padding: 14, flexDirection: 'row-reverse', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: c.blueBorder, elevation: 2 },
    convAvatar:  { width: 50, height: 50, borderRadius: 25, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' },
    convAvatarText: { color: c.white, fontWeight: '900', fontSize: 20 },
    convName:    { fontSize: 15, fontWeight: '700', color: c.textDark, textAlign: 'right' },
    convLast:    { fontSize: 12, color: c.textSub, marginTop: 3, textAlign: 'right' },
    convTime:    { fontSize: 11, color: c.textSub },
    convSide:    { alignItems: 'center', gap: 6 },
    // The whole row but its "delete": the padding of the row is pressed with it.
    convOpen:    { flex: 1, flexDirection: 'row-reverse', alignItems: 'center', gap: 12, margin: -14, padding: 14 },
    convDot:     { width: 9, height: 9, borderRadius: 5, backgroundColor: UNREAD_GREEN },
    // ה-✕ שמסתיר שיחה. שקט, כי כל שאר השורה פותחת אותה — הוא לא אמור
    // להתחרות בשם ובשורה האחרונה. כמו באתר (.conv-del).
    convDel:     { ...BTN_SM, minWidth: 56, backgroundColor: '#F3F6FA' },
    convDelText: { color: TEXT.lightBlue, fontSize: 13, fontWeight: '800' },
  });
}

// ─── Inline Chat Modal ────────────────────────────────────────────────────────
/** "2026-12-28" as people write it: 28/12/2026. */
const dmy = (d: unknown) => String(d || '').split('-').reverse().join('/') || '—';

function InlineChatModal({ chatId, otherUid, otherName, title, visible, onClose, onAside, onDecided }: any) {
  const { t, lang, flipSide, isRTL } = useLanguage();
  const C = useAppColors();
  const cs = createCS(C);
  // Blocked: the thread is read, and the strip stands where one writes.
  const blocked = useBlocked();
  const scrollRef                     = useRef<ScrollView>(null);
  // The other side by name, as the header writes it.
  const who                           = String(title || (t as any).defaultUserName || 'משתמש');
  // Live, with the chat they belong to (lib/useChatMessages).
  const { shownId, messages, load, again, gone } = useChatMessages(visible ? chatId : '', who,
    () => { setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100); });
  // What is being typed belongs to the chat on screen: another conversation
  // opens on an empty line (24.12.2026).
  const [draft, setDraft]             = useState({ to: '', text: '' });
  const text                          = draft.to === shownId ? draft.text : '';
  const setText                       = (typed: string) => setDraft({ to: shownId, text: typed });
  useUnsentText(visible ? chatId : '', load, text, setText);
  useUnsaved(() => !!visible && !!text.trim());
  // "Marked as paid", from the Bit card (lib/NoteToast).
  const [note, setNote] = useState('');
  const [selectedMsgs, setSelectedMsgs] = useState<Set<string>>(new Set());
  const [msgSelecting, setMsgSelecting] = useState(false);
  const [deleting, setDeleting]       = useState(false);
  const { playingId, play }           = useVoicePlayer(visible ? chatId : '');
  const block                         = useChatBlock(otherUid);
  // "Typing…" under the name, and this side's own told to them (30.12.2026).
  const keys = useTyping(visible ? chatId : '', otherUid, {
    open: !blocked && !gone && block === 'none' && !isDemoId(otherUid),
    begun: messages.some(m => !m.pending),
    // Not loaded yet, or not at all: what comes later was here before it opened.
    theirs: load !== 'ready' && !messages.length ? null : messages.filter(m => m.fromUid === otherUid),
  });
  const [viewerUri, setViewerUri]     = useState<string | null>(null);

  // ── הזמנה שממתינה לאישור שלי מול האדם הזה ────────────────────────────────
  //
  // עד עכשיו כפתורי האישור/דחייה היו רק במודל שקופץ מהפרופיל. מי שהגיע לצ'אט
  // בדרך אחרת — מהודעה, מרשימת השיחות — ראה את השיחה בלי שום דרך להחליט,
  // וזה נכון לכל שלושת סוגי ההזמנות. ההחלטה עצמה ב-lib/bookingActions.
  const [pendingBooking, setPendingBooking] = useState<any>(null);
  // A regular cleaning waiting on her: the visits it books, the dates she is busy on struck out.
  const pendingSeries = !!pendingBooking && isRecurring(pendingBooking.recurring) && !pendingBooking.seriesId;
  const seriesBusy = useOwnBusyWindows(auth.currentUser?.uid, pendingSeries);
  const [deciding, setDeciding] = useState(false);
  // The cleaner's own days and hours, to say when a job waiting on her falls
  // outside them — one sent from a build older than that check, or her hours
  // changed since (lib/cleanerTraits).
  const [myHours, setMyHours] = useState<{ availability?: unknown; set: boolean } | null>(null);

  useEffect(() => {
    const myUid = auth.currentUser?.uid;
    if (!visible || !myUid || !otherUid) return;
    getDoc(doc(db, 'users', myUid))
      .then(s => setMyHours({ availability: s.data()?.availability, set: s.data()?.availabilitySet === true }))
      .catch(err => logError('messages:myHours', err));
    const unsub = onSnapshot(
      query(collection(db, 'bookings'), where('cleanerId', '==', myUid)),
      snap => {
        const mine = snap.docs
          .map(d => ({ ...(shapeJob(d.data()) as any), id: d.id }))
          .filter(b => b.clientUid === otherUid && awaitsMyApproval(b, myUid))
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        const first = mine[0] ?? null;
        setPendingBooking(first);
        // The bar the claim message sends the cleaner to had no address, and
        // approving from it added a calendar event without one. Fold the
        // private half in, but only onto the same booking still showing.
        // Through fetchDetailsWhenReadable: the rules give her the street only
        // once she has said yes, so a plain read of a request still waiting
        // for her was refused on every open of the chat (sweep 20.12.2026).
        // The diary event fetches it itself after the approval.
        if (first && !first.address) {
          fetchDetailsWhenReadable(first)
            .then(d => setPendingBooking((cur: any) => (cur?.id === first.id ? { ...cur, ...d } : cur)))
            .catch(err => logError('messages:pendingDetails', err));
        }
      },
      err => logError('messages:pendingBooking', err),
    );
    // Cleared on the way out rather than on the way in: clearing in the effect
    // body is a synchronous setState during render, and doing it here also
    // covers switching from one conversation to another, where a stale bar
    // would otherwise sit there until the next snapshot arrived.
    return () => { unsub(); setPendingBooking(null); };
  }, [visible, otherUid]);

  /** Tell the client it was turned down (an approval: lib/tellApproved). Silence here is how somebody goes to bed not knowing whether they have a cleaner. */
  // Through the notification server, which reads the booking after the write
  // above and words the push itself (lib/notify).
  const notifyRejected = async (b: any, released: boolean) => {
    if (!b?.id) return;
    await notify({ event: released ? 'booking_released' : 'booking_cancelled', bookingId: b.id });
  };

  // One approval after the other (lib/crossing); both buttons rest meanwhile.
  const decide = async (approve: boolean) => {
    if (!pendingBooking || deciding) return;
    setDeciding(true);
    try { await takeTurn(() => decideNow(pendingBooking, approve)); } finally { setDeciding(false); }
  };
  const decideNow = async (b: any, approve: boolean) => {

    // אותה בדיקת חפיפה שיש במסך האישור. בלעדיה אפשר היה לאשר מכאן עבודה
    // שנייה על אותה שעה בלי שום אזהרה — שני לקוחות, אותה שעה, מנקה אחת.
    if (approve && b.bookingDate && b.startTime) {
      const myUid = auth.currentUser?.uid;
      try {
        // The day either side too: a job tonight can run into tomorrow morning.
        const mine = await myBookingsAround(myUid, b.bookingDate);
        const win = bookingBusyWindow(b);
        const clash = win && mine.some(d => {
          const x: any = { ...d.data(), id: d.id };
          if (x.id === b.id || !occupiesCleanerTime(x)) return false;
          const xw = bookingBusyWindow(x);
          // With the hours she has asked that job's client to add (23.12.2026):
          // held until the client answers, as on the approval screen and the website.
          return !!xw && windowsOverlap(win, windowWithAskedHours(xw, x));
        });
        if (clash) {
          Alert.alert(t.error, (t as any).overlapConfirmMsg ?? 'כבר יש לך הזמנה מאושרת בשעה זו — לא ניתן לאשר שתי הזמנות חופפות.');
          return;
        }
      } catch (err) {
        // Fail CLOSED. This used to log and fall through to the approval, so a
        // cleaner on a weak signal whose query timed out confirmed a second job
        // on top of an existing one with no warning at all. isCleanerBusy is
        // documented as failing closed for the same reason.
        logError('messages:overlapCheck', err);
        Alert.alert(t.error, (t as any).overlapCheckFailed ?? 'לא ניתן לבדוק חפיפה כרגע. נסה שוב כשיש חיבור.');
        return;
      }
    }

    try {
      if (approve) {
        // Saved, or an error: never "approved" on this phone alone (lib/bookingChange).
        const r = await changeBooking(b.id, toStatus(b, { status: 'confirmed' }), () => {
          // הלקוח חייב לדעת. בלי זה האישור קרה בשקט והלקוח לא ידע אם יש לו מנקה.
          void tellApproved(b);
        });
        if (r === 'busy') return;
        // Approved already, by a press whose answer never came: the push and the line are one per booking.
        if (r === 'already') void tellApproved(b);
        addBookingToCalendar({ ...b, status: 'confirmed' }, { role: 'cleaner' })
          .catch(err => logError('messages:calendarAdd', err));
      } else {
        // עבודה שהלקוח פרסם ללוח חוזרת ללוח; הזמנה שהופנתה אליי מתבטלת.
        const released = rejectionReleasesToBoard(b);
        const r = await changeBooking(b.id, toStatus(b, rejectionUpdate(b)), () => {
          // The urgent request this booking came from has to go back on the
          // board too, or it stays locked on 'taken' — off every board and
          // claimable by nobody. The other two reject paths already did this;
          // only the chat bar did not.
          releaseUrgentRequest(b, 'cleaner').catch(err => logError('messages:releaseUrgent', err))
            .finally(() => { notifyRejected(b, released).catch(err => logError('messages:notifyReject', err)); });
        });
        if (r === 'busy') return;
        removeBookingFromCalendar(b.id, b).catch(() => {});
      }
      setPendingBooking(null);
      // Decided, either way: nothing is left to do in this conversation, and
      // she goes back to the main screen (the screen below decides how).
      onDecided?.();
    } catch (err) {
      logError('messages:decide', err);
      const why = notSavedText(err);
      if (why) Alert.alert('', (t as any)[why]); else Alert.alert(t.error, (t as any).genericError ?? 'שגיאה');
    }
  };

  const stick                         = useStickToEnd(scrollRef, `${shownId}:${messages.length}`);
  const myUid                         = auth.currentUser?.uid || '';

  // גלילה לסוף הצ'אט כשהמקלדת נפתחת — שההודעה האחרונה תמיד גלויה.
  // kbOpen מצמצם את כרטיס ההזמנה הממתינה לשורה אחת: במלואו, עם מקלדת פתוחה,
  // הוא לקח את רוב מה שנשאר מהמסך.
  const [kbOpen, setKbOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setKbOpen(true);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKbOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    if (!chatId || !visible) { setActiveChat(null); return; }
    setActiveChat(chatId);   // המשתמש נמצא בצ'אט הזה — לא להקפיץ פופ-אפ עליו
    return () => setActiveChat(null);
  }, [chatId, visible]);

  // Another chat in the same window (a push for it, lib/openChat): what was
  // picked in the last one, and its open photo, go with it.
  useEffect(() => () => { setMsgSelecting(false); setSelectedMsgs(new Set()); setViewerUri(null); }, [chatId]);

  // איפוס מצב בחירה בסגירה
  useEffect(() => {
    if (!visible) { setMsgSelecting(false); setSelectedMsgs(new Set()); }
  }, [visible]);

  /** An old conversation with a sample provider: there is nobody to send it to, and she is told. */
  const isSample = () => {
    if (!isDemoId(otherUid)) return false;
    Alert.alert('', (t as any).errBotChat);
    return true;
  };

  const send = async () => {
    if (!text.trim() || !chatId || isSample()) return;
    const msg = text.trim();
    setText('');
    keys.sent();
    // One time for the message and the thread, taken before any wait: taken
    // after the name lookup, a quick second message could land first and the
    // preview and its push went to the wrong one (audit 22.11.2026).
    const sentAt = new Date().toISOString();
    try {
      await sendChatText(chatId, { text: msg, fromUid: myUid, createdAt: sentAt });
      try {
        const myDoc = await getDoc(doc(db, 'users', myUid));
        const myName = myDoc.data()?.name || '';
        await setDoc(doc(db, 'chats', chatId), {
          participants: [myUid, otherUid].sort(),
          lastMessage: msg,
          lastMessageAt: sentAt,
          lastSenderUid: myUid,
          ...threadNames({ [myUid]: myName, [otherUid]: otherName }),
          unreadBy: arrayUnion(otherUid),
          // הודעה חדשה מחזירה את השרשור לשני הצדדים. מי שהסתיר שיחה וקיבל
          // תשובה אמור לראות אותה שוב — זו המשמעות של להסתיר, בניגוד למחוק.
          deletedFor: [],
        }, { merge: true });
        // דרך שרת ההתראות: הוא בודק שהשולח בשיחה, כותב את הנוסח, ולא שולח למי
        // שכבר נמצא בצ'אט הזה. ראה lib/notify ו-lib/chatPresence.
        await notify({ event: 'message', chatId });
      } catch (_) {}
    } catch (err) {
      // Not sent (offline, refused, too long): the text comes back and she is
      // told, as on the website. It was cleared and dropped without a word.
      // To its own chat, and not over what was typed since.
      logError('messages:send', err);
      setDraft(d => (d.to === chatId && d.text.trim() ? d : { to: chatId, text: msg }));
      Alert.alert('', trNow(notSavedText(err) || 'msgNotSent'));
    }
  };

  const sendImage = async () => {
    if (isSample()) return;
    // Camera or gallery (lib/JobPhotos pickPhotoUri).
    const srcUri = await pickPhotoUri(t);
    if (!srcUri) return;
    // Resize + compress so the image always fits Firestore's ~700KB base64 limit
    // (iOS photos are large; rejecting them was the "image too large" error).
    let base64Data: string | null | undefined;
    try {
      const steps: { width: number; compress: number }[] = [
        { width: 1080, compress: 0.5 },
        { width: 900, compress: 0.4 },
        { width: 720, compress: 0.35 },
      ];
      for (const st of steps) {
        const out = await ImageManipulator.manipulateAsync(
          srcUri,
          [{ resize: { width: st.width } }],
          { compress: st.compress, format: ImageManipulator.SaveFormat.JPEG, base64: true },
        );
        base64Data = out.base64;
        if (base64Data && base64Data.length <= 700_000) break;
      }
    } catch (_) {
      return Alert.alert(t.error, t.imageReadError);
    }
    if (!base64Data) return Alert.alert(t.error, t.imageReadError);
    if (base64Data.length > 700_000) {
      return Alert.alert(t.imageTooLargeTitle, t.imageTooLargeMsg);
    }
    try {
      const myDoc = await getDoc(doc(db, 'users', myUid));
      const myName = myDoc.data()?.name || '';
      // שמור base64 ישירות בהודעה
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        type: 'image',
        imageBase64: `data:image/jpeg;base64,${base64Data}`,
        fromUid: myUid,
        createdAt: new Date().toISOString(),
      });
      await setDoc(doc(db, 'chats', chatId), {
        participants: [myUid, otherUid].sort(),
        lastMessage: '📷',
        lastMessageAt: new Date().toISOString(),
        lastSenderUid: myUid,
        ...threadNames({ [myUid]: myName, [otherUid]: otherName }),
        unreadBy: arrayUnion(otherUid),
        // הודעה חדשה מחזירה את השרשור לשני הצדדים. ראה sendTextMessage.
        deletedFor: [],
      }, { merge: true });
      // דרך שרת ההתראות: הוא בודק שהשולח בשיחה, כותב את הנוסח, ולא שולח למי
      // שכבר נמצא בצ'אט הזה. ראה lib/notify ו-lib/chatPresence.
      await notify({ event: 'message', chatId });
    } catch (err) {
      logError('messages:image', err);
      Alert.alert(t.imageSendError, trNow(notSavedText(err) || 'msgNotSent'));
    }
  };

  // Press and hold to record, let go to send (lib/useHoldToRecord). Throws only
  // when the note itself was not saved.
  const sendVoice = async (audioBase64: string) => {
    if (!chatId || isSample()) return;
    await addDoc(collection(db, 'chats', chatId, 'messages'), {
      type: 'audio',
      audioBase64,
      fromUid: myUid,
      createdAt: new Date().toISOString(),
    });
    // The note is sent; this only moves the thread up both lists (9.12.2026).
    // A failed read of her own name is no reason to skip it: no unreadBy, and on
    // a first message no participants, left a note nobody was told about
    // (review 12.12.2026).
    const myName = await getDoc(doc(db, 'users', myUid))
      .then((d) => d.data()?.name || '')
      .catch(() => '');
    try {
      await setDoc(doc(db, 'chats', chatId), {
        participants: [myUid, otherUid].sort(),
        lastMessage: '🎤',
        lastMessageAt: new Date().toISOString(),
        lastSenderUid: myUid,
        ...threadNames({ [myUid]: myName, [otherUid]: otherName }),
        unreadBy: arrayUnion(otherUid),
        // הודעה חדשה מחזירה את השרשור לשני הצדדים. מי שהסתיר שיחה וקיבל
        // תשובה אמור לראות אותה שוב — זו המשמעות של להסתיר, בניגוד למחוק.
        deletedFor: [],
      }, { merge: true });
    } catch (err) { logError('messages:chat', err); }
    void notify({ event: 'message', chatId });   // an image or a voice note rings like text
  };
  const voice = useHoldToRecord(sendVoice, 'messages:chat', visible && block === 'none' ? chatId : '');

  // רק הודעות שאני כתבתי ניתנות למחיקה. להעתקה — כל הודעה כתובה, של שני הצדדים
  // (24.12.2026), כמו באתר.
  //
  // חוק המחיקה ב-firestore.rules התהדק ל-fromUid == uid(): הודעה שנשלחה היא
  // רשומה, ודיווחים נשפטים בדיוק מול השרשור הזה, אז אסור שצד אחד ימחק את
  // ההודעות של השני. בלי הסינון כאן ה-UI היה מציע פעולה שהשרת דוחה.
  const isMine = (msgId: string) =>
    messages.find(m => m.id === msgId)?.fromUid === myUid;
  const canCopy = (m: any) => !!m.text && (m.type ?? 'text') === 'text';
  const canPick = (msgId: string) => isMine(msgId) || messages.some(m => m.id === msgId && canCopy(m));

  // לחיצה ארוכה — כניסה למצב בחירה
  const handleLongPress = (msgId: string) => {
    if (!canPick(msgId)) return;
    setMsgSelecting(true);
    setSelectedMsgs(new Set([msgId]));
  };

  // לחיצה רגילה במצב בחירה — טוגל
  const handleTap = (msgId: string) => {
    if (!msgSelecting) return;
    if (!canPick(msgId)) return;
    setSelectedMsgs(prev => {
      const next = new Set(prev);
      next.has(msgId) ? next.delete(msgId) : next.add(msgId);
      return next;
    });
  };

  const cancelSelection = () => {
    setMsgSelecting(false);
    setSelectedMsgs(new Set());
  };

  const picked = messages.filter(m => selectedMsgs.has(m.id));
  const allMine = picked.every(m => m.fromUid === myUid);
  const toCopy = picked.filter(canCopy);
  /** As they were written, not as translated, in the order of the chat. */
  const copySelected = () => {
    Clipboard.setString(toCopy.map(m => m.text).join('\n'));
    cancelSelection();
    setNote(settleWords(trLang()).copied);
  };

  // מחיקת ההודעות הנבחרות — מיד, בלי לשאול (החלטה של אופק, כמו ה-✕ על שורת שיחה).
  const deleteSelected = async () => {
    if (selectedMsgs.size === 0 || deleting) return;
    setDeleting(true);
    try {
      await Promise.all(
        [...selectedMsgs].map(id => deleteDoc(doc(db, 'chats', chatId, 'messages', id)))
      );
      // עדכן lastMessage אם נמחקה האחרונה
      const remaining = messages.filter(m => !selectedMsgs.has(m.id));
      const last = remaining[remaining.length - 1];
      // התצוגה המקדימה בלבד. החזרת lastMessageAt אחורה נקראה אצל הצד השני
      // כחותמת שהשתנתה בשיחה לא נקראה — התראת "הודעה חדשה" על מחיקה.
      // A photo or a recording leaves its sign, as on the website: the row was left empty.
      const lastMessage = last?.type === 'image' ? '📷' : last?.type === 'audio' ? '🎤' : (last?.text || '');
      await updateDoc(doc(db, 'chats', chatId), { lastMessage });
    } catch (err) { logError('messages:deleteSelected', err); }
    setDeleting(false);
    cancelSelection();
  };

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (msgSelecting) { cancelSelection(); return true; }
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, msgSelecting]);

  // Android's back button inside an open Modal reaches onRequestClose, not
  // BackHandler: with messages selected it closed the whole chat instead of
  // clearing the selection (review).
  const requestClose = () => { if (msgSelecting) cancelSelection(); else onClose(); };
  // The Bit cards, each by its booking (lib/BitCard), as on the website.
  const bits = useBitCards(messages, visible ? chatId : '', setNote);

  return (
    <AppWindow visible={visible} onRequestClose={requestClose} color={C.bluePale} frame={SafeAreaView}>
        {/* Android: this window starts at the top of the screen, and the screen's
            own white clock was lost on its light strip. */}
        {Platform.OS === 'android' && <StatusBar barStyle="dark-content" />}

        {/* ── Header ── */}
        {msgSelecting ? (
          <View style={[cs.header, { backgroundColor: '#1E293B' }, flipSide && { flexDirection: 'row-reverse' }]}>
            <HeaderButton label={trNow('closeBtn')} onPress={cancelSelection} />
            <T style={cs.headerTitle}>{t.selectedCount.replace('{n}', String(selectedMsgs.size))}</T>
            {allMine ? <HeaderButton
              label={deleting ? '…' : trNow('deleteBtn')}
              onPress={deleteSelected}
              disabled={deleting || selectedMsgs.size === 0}
              tint={selectedMsgs.size > 0 ? '#EF4444' : undefined}
            /> : <View style={{ width: 72 }} />}
          </View>
        ) : (
          <View style={[cs.header, flipSide && { flexDirection: 'row-reverse' }]}>
            <HeaderButton label={trNow('wordBack')} accessibilityLabel={t.a11yBack} onPress={onClose} />
            <View style={cs.headerWho}>
              <T style={cs.headerTitle}>{t.chatWithPrefix}{who}</T>
              <T accessibilityLiveRegion="polite" accessibilityElementsHidden={!keys.shown} numberOfLines={1} maxFontSizeMultiplier={1.2} style={cs.typing}>{keys.shown ? typingWord(lang) : ''}</T>
            </View>
            <ChatMore otherUid={otherUid} name={who} onSaid={setNote} />
          </View>
        )}

        {/* באייפון ה-pageSheet מתחיל מתחת לשורת המצב, ו-KeyboardAvoidingView לא
            יודע את זה: בלי ההיסט המקלדת כיסתה את שורת הכתיבה ואת כפתור השליחה. */}
        <WindowKeys style={{ flex: 1 }} behavior="padding">
          {/* ─── אישור/דחייה של הזמנה ממתינה ─── */}
          {/* At the top of the page, under the header and above the thread,
              where it stays while the messages scroll — as on the website. It
              sat after the last message, and a long conversation put the
              details and the two buttons a scroll away. (Before that it was
              docked under the input, where it pushed the typing row up into
              the middle of the screen.) One line while the keyboard is up. */}
          {pendingBooking && (
            <View style={{ marginHorizontal: 12, marginTop: 8, backgroundColor: C.blueLight, borderRadius: 16, borderWidth: 1.5, borderColor: C.blueBorder, padding: 10, gap: 8 }}>
              <T style={{ fontSize: 13, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>
                {(t as any).pendingApprovalBar ?? 'הזמנה ממתינה לאישורך'}
              </T>
              {/* The whole job, in the chat, above the two buttons. This bar used to
                  show a date and nothing else — the cleaner had to leave the chat to
                  see where, how long, for how much, and what the client wrote, which
                  is the entire basis for approving or rejecting. Same fields as the
                  approval modal on the profile screen. */}
              {(() => {
                const b = pendingBooking;
                const [y, mo, dd] = String(b.bookingDate || '').split('-').map(Number);
                const [h, mi] = String(b.startTime || '').split(':').map(Number);
                const verdict = myHours && y && mo && dd && Number.isFinite(h)
                  ? workingHoursVerdict(myHours.availability, new Date(y, mo - 1, dd).getDay(), h + (mi || 0) / 60, Number(b.hours) || 2, myHours.set).verdict
                  : 'unset';
                const offHours = verdict === 'day-off' || verdict === 'outside-hours'
                  ? <T style={{ fontSize: 12.5, fontWeight: '800', color: '#DC2626', textAlign: 'right' }}>{(t as any).offHoursBookingWarn ?? 'ההזמנה מחוץ לימים או לשעות העבודה שסימנת'}</T>
                  : null;
                // One line while typing, so the conversation keeps the screen.
                if (kbOpen) {
                  return (
                    <View style={{ gap: 2 }}>
                      <T style={{ fontSize: 13, fontWeight: '800', color: '#1C1917', textAlign: 'right' }} numberOfLines={1}>
                        {b.clientName || t.clientWord} · {dmy(b.bookingDate)} {b.startTime || ''} · ₪{b.total ?? '—'}
                      </T>
                      {offHours}
                    </View>
                  );
                }
                const svc = (Array.isArray(b.serviceTypes) && b.serviceTypes.length
                  ? b.serviceTypes
                  : (b.serviceType ? String(b.serviceType).split(' + ') : []))
                  .map((st: string) => (t as any).types?.[st] || st).join(', ');
                const pay = b.payment === 'bit' ? t.payBit
                  : b.payment === 'cash' ? t.payCash
                  : b.payment === 'paybox' ? t.payPaybox
                  : b.payment === 'bank' ? t.payBank
                  : b.payment === 'card' ? (t as any).payCard
                  : b.payment;
                const PAY_ICON: Record<string, string> = { bit: '', cash: '', paybox: '', bank: '' };
                // How many rooms, beside the hours, as on the approval sheet (21.12.2026).
                const rooms = roomsOf(b.rooms);
                return (
                  <View style={{ backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: C.blueBorder, paddingHorizontal: 10, paddingVertical: 6, gap: 1 }}>
                    <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                      <T style={{ fontSize: 14, fontWeight: '900', color: '#1C1917' }}>{b.clientName || t.clientWord}</T>
                      <T style={{ fontSize: 15, fontWeight: '900', color: '#1D4ED8' }}>₪{b.total ?? '—'}</T>
                    </View>
                    {!!svc && <T style={{ fontSize: 13, color: '#1C1917', textAlign: 'right' }}>{svc}</T>}
                    <T style={{ fontSize: 13, color: '#44403C', textAlign: 'right' }}>
                      {dmy(b.bookingDate)}  {b.startTime || '--:--'}  {b.hours ? settleWords(trLang()).hours(Number(b.hours)) : '—'}{rooms ? `  ${roomsWords(trLang()).tag(rooms)}` : ''}{pay ? `  ${pay}` : ''}
                    </T>
                    {/* As the approval screen on the profile: the town, then that the
                        address comes after the yes (Ofek, 12.12.2026 — here it said "—"). */}
                    {b.address ? (
                      <T style={{ fontSize: 13, color: '#1C1917', textAlign: 'right' }} numberOfLines={2}>{addressText(b.address, trLang())}</T>
                    ) : (
                      <>
                        {!!b.addrCity && (
                          <T style={{ fontSize: 13, color: '#1C1917', textAlign: 'right' }}>
                            {typeof b.addrCity === 'string' && (t as any).cities && Object.prototype.hasOwnProperty.call((t as any).cities, b.addrCity) ? String((t as any).cities[b.addrCity]) : String(b.addrCity)}
                          </T>
                        )}
                        <T style={{ fontSize: 12, color: '#57534E', textAlign: 'right' }}>{(t as any).addressAfterApproval ?? 'הכתובת המלאה והטלפון יופיעו אחרי שתאשר/י את ההזמנה'}</T>
                      </>
                    )}
                    {!!b.notes && (
                      <T style={{ fontSize: 13, color: '#44403C', textAlign: 'right' }} numberOfLines={2}>{b.notes}</T>
                    )}
                    {offHours}
                  </View>
                );
              })()}
              {pendingSeries && <SeriesApproveBox b={pendingBooking} busy={seriesBusy} />}
              <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                {!blocked && <TouchableOpacity
                  disabled={deciding}
                  accessibilityRole="button"
                  accessibilityLabel={t.approveBookingBtn}
                  style={{ ...BTN, flex: 1, backgroundColor: deciding ? '#9CA3AF' : TEXT.green }}
                  onPress={() => {
                    // The client has offered another hour: this button is the first one's (31.12.2026).
                    const ask = approveAsk(pendingBooking, t, israelNow().getTime(), visitLabel);
                    if (!ask) { decide(true); return; }
                    Alert.alert(ask.title, ask.text, [{ text: ask.keep, style: 'cancel' }, { text: ask.yes, onPress: () => decide(true) }]);
                  }}
                >
                  <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{pendingSeries ? trNow('serApproveBtn') : t.approveBookingBtn}</T>
                </TouchableOpacity>}
                <TouchableOpacity
                  disabled={deciding}
                  accessibilityRole="button"
                  accessibilityLabel={t.rejectBtn}
                  style={{ ...BTN, flex: 1, backgroundColor: '#FEE2E2', borderWidth: 1.5, borderColor: '#FCA5A5', opacity: deciding ? 0.6 : 1 }}
                  onPress={() => {
                    // עבודה מהלוח חוזרת ללוח ולא נמחקת — ההודעה אומרת מה יקרה.
                    const ask = declineAsk(pendingBooking, t);
                    Alert.alert(
                      ask.title,
                      ask.text,
                      [
                        { text: ask.keep, style: 'cancel' },
                        { text: ask.yes, style: 'destructive', onPress: () => decide(false) },
                      ],
                    );
                  }}
                >
                  <T style={{ fontSize: 15, fontWeight: '800', color: '#EF4444', textAlign: 'center' }}>{t.rejectBtn}</T>
                </TouchableOpacity>
              </View>
            </View>
          )}
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, gap: 8 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            {...stick}
          >
            {/* Nothing here yet, on its way, or not loaded: three different things (lib/listLoad). */}
            {bits.rows.length === 0 && !!shownId && (load === 'failed'
              ? <ListNotLoaded onAgain={again} />
              : load === 'wait'
                ? <ActivityIndicator color={C.blue} style={{ marginTop: 20 }} />
                : <T style={{ fontSize: 13, color: C.textSub, textAlign: 'center', marginTop: 16 }}>{trNow('firstMsgPrompt')}</T>)}
            {bits.rows.map((m, i) => {
              const isMe       = m.fromUid === myUid;
              const isSelected = selectedMsgs.has(m.id);
              return (
                <TouchableOpacity
                  key={m.id}
                  activeOpacity={msgSelecting ? 0.6 : 1}
                  onLongPress={() => handleLongPress(m.id)}
                  onPress={() => handleTap(m.id)}
                  // Only her own can be picked; as one element, the other side's hid
                  // what is inside them from VoiceOver: the recording, the photo, "show original".
                  // Nor her own Bit card: "pay" is a button on it (23.12.2026).
                  accessible={isMe && m.type !== 'bit_payment'}
                  style={{
                    alignItems: isMe ? 'flex-end' : 'flex-start',
                    backgroundColor: isSelected ? 'rgba(239,68,68,0.12)' : 'transparent',
                    borderRadius: 12,
                    padding: isSelected ? 4 : 0,
                  }}
                >
                  {/* עיגול סימון */}
                  {msgSelecting && (
                    <View style={{
                      position: 'absolute', top: 8,
                      [isMe ? 'left' : 'right']: 4,
                      width: 20, height: 20, borderRadius: 10,
                      backgroundColor: isSelected ? '#EF4444' : 'transparent',
                      borderWidth: 2, borderColor: isSelected ? '#EF4444' : '#94A3B8',
                      alignItems: 'center', justifyContent: 'center', zIndex: 1,
                    }}>
                      
                    </View>
                  )}
                  {/* Who wrote it is said with it, on the inner part: one's own row reads it, and
                      with it the "waiting to be sent" under it (lib/chatAria, 24.12.2026). */}
                  {m.type === 'image' ? (
                    <TouchableOpacity onPress={() => { const u = chatImageUri(m); if (u) setViewerUri(u); }} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={chatLine(m, isMe, who)}>
                      <Image
                        source={{ uri: chatImageUri(m) }}
                        style={{ width: 200, height: 150, borderRadius: 12, borderWidth: 1, borderColor: C.blueBorder }}
                        contentFit="cover"
                      />
                    </TouchableOpacity>
                  ) : m.type === 'audio' ? (
                    <TouchableOpacity
                      style={[
                        cs.bubble,
                        isMe ? cs.bubbleMe : cs.bubbleOther,
                        { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingVertical: 10 },
                      ]}
                      onPress={() => play(m, m.id)}
                      accessibilityRole="button" accessibilityLabel={chatLine(m, isMe, who, playingId === m.id ? t.voicePlaying : undefined)}
                    >
                      <ChatPlayIcon playing={playingId === m.id} />
                      <T style={{ color: isMe ? C.textDark : C.white, fontSize: 13 }}>
                        {playingId === m.id ? t.voicePlaying : t.voiceMessageLabel}
                      </T>
                    </TouchableOpacity>
                  ) : m.type === 'bit_payment' ? (
                    <BitCard m={m} job={bits.jobOf(m)} selecting={msgSelecting} onPay={isMe ? bits.pay : undefined} />
                  ) : (
                    <View style={[cs.bubble, isMe ? cs.bubbleMe : cs.bubbleOther]}>
                      {isMe ? (
                        <ChatText text={m.text} style={{ color: C.textDark, fontSize: 14 }} onHold={() => handleLongPress(m.id)} onTap={msgSelecting ? () => handleTap(m.id) : undefined} accessibilityLabel={chatLine(m, true, who)} />
                      ) : (
                        <IncomingText chatId={shownId} messageId={m.id} text={m.text} recent={i >= bits.rows.length - TRANSLATE_LAST} style={{ color: C.white, fontSize: 14 }} onHold={() => handleLongPress(m.id)} onTap={msgSelecting ? () => handleTap(m.id) : undefined} spoken={(shown) => chatLine(m, false, who, shown)} />
                      )}
                      <ChatTime at={m.createdAt} style={!isMe && CHAT_TIME_ON_COLOR} />
                    </View>
                  )}
                  {m.type === 'image' && <PhotoNote at={m.createdAt} />}
                  {(m.type === 'image' || m.type === 'audio' || m.type === 'bit_payment') && <ChatTime at={m.createdAt} />}
                  <ChatWaiting pending={isMe && m.pending} createdAt={m.createdAt} />
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* ── שורת כתיבה / מחיקה ── */}
          {msgSelecting ? (
            <View style={[cs.inputRow, { justifyContent: 'space-between', backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' }]}>
              <TouchableOpacity onPress={cancelSelection} style={{ ...BTN_SM, paddingHorizontal: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#FCA5A5' }}>
                <T style={{ color: TEXT.grey, fontWeight: '800', fontSize: 13, textAlign: 'center' }}>{t.cancel}</T>
              </TouchableOpacity>
              {/* How many is in the header too. */}
              {toCopy.length > 0 ? (
                <TouchableOpacity accessibilityRole="button" onPress={copySelected} style={{ ...BTN_SM, paddingHorizontal: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: C.blueBorder }}>
                  <T style={{ color: C.blue, fontWeight: '800', fontSize: 13, textAlign: 'center' }}>{settleWords(trLang()).copy}</T>
                </TouchableOpacity>
              ) : <T style={{ color: TEXT.grey, fontSize: 13, fontWeight: '600' }}>
                {selectedMsgs.size > 0 ? t.msgsSelected.replace('{n}', String(selectedMsgs.size)) : t.tapToSelectMsg}
              </T>}
              {allMine && <TouchableOpacity
                onPress={deleteSelected}
                disabled={deleting || selectedMsgs.size === 0}
                style={{ ...BTN_SM, backgroundColor: selectedMsgs.size > 0 ? '#EF4444' : '#E2E8F0',
 paddingHorizontal: 16 }}
              >
                {deleting
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <T style={{ color: selectedMsgs.size > 0 ? '#fff' : '#94A3B8', fontWeight: '800', fontSize: 13 }}>{t.deleteBtn}</T>
                }
              </TouchableOpacity>}
            </View>
          ) : blocked ? <BlockedStrip onOpen={onAside} /> : gone ? <View style={{ backgroundColor: C.white }}><ChatGone /></View> : block !== 'none' ? <ChatBlockedLine otherUid={otherUid} mine={block === 'mine'} onSaid={setNote} /> : (
            <View style={cs.inputRow}>
              {voice.recording && (
                <View style={{ position: 'absolute', top: -34, start: 0, end: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ color: '#fff', fontWeight: '800', fontSize: 13, backgroundColor: '#EF4444', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' }}>{t.recordingAudio} {voice.clock}</T>
                </View>
              )}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={(t as any).sendBtn} style={[cs.sendBtn, !text.trim() && { opacity: 0.5 }]} onPress={send}>
                <ChatIcon name="send" color={C.white} />
              </TouchableOpacity>
              <ChatField
                fieldStyle={cs.field}
                inputStyle={{ color: C.textDark }}
                placeholder={t.chatPlaceholder}
                value={text}
                onChangeText={(typed) => { setText(typed); keys.typed(typed); }}
                placeholderTextColor={C.textSub}
                textAlign={isRtlNow() ? 'right' : 'left'}
                onSubmitEditing={send}
                onPhoto={sendImage}
                onRecordStart={voice.start}
                onRecordEnd={voice.stop}
                recording={voice.recording}
              />
            </View>
          )}
        </WindowKeys>
        {bits.sheet}
        <NoteToast text={note} onGone={() => setNote('')} />

        {/* מציג תמונה במסך מלא */}
        <ChatPhotoViewer uri={viewerUri} onClose={() => setViewerUri(null)} />
    </AppWindow>
  );
}


// ─── Messages Screen ──────────────────────────────────────────────────────────
export default function MessagesScreen() {
  const router = useRouter();
  const { t, lang, flipSide, isRTL }  = useLanguage();
  const LOCALE_MAP: Record<string, string> = { he: 'he-IL', en: 'en-GB', ru: 'ru-RU', ar: 'ar-u-nu-latn', fr: 'fr-FR', hi: 'hi-IN', uk: 'uk-UA' };
  const C = useAppColors();
  const s = createS(C);
  const insets = useSafeAreaInsets();
  const uid    = auth.currentUser?.uid || '';
  const params = useLocalSearchParams();

  const [conversations,    setConversations]    = useState<any[]>([]);
  const [activeChatId,     setActiveChatId]     = useState('');
  const [activeOtherUid,   setActiveOtherUid]   = useState('');
  // The name a link brought with it: over the chat until the real one is read, and
  // never written anywhere (lib/chatName).
  const [linkName,         setLinkName]         = useState('');
  // uid → the name in their profile; null: it was not read.
  const [names,            setNames]            = useState<Record<string, string | null>>({});
  const [load,             setLoad]             = useState<ListLoad>('wait');
  const [tries,            setTries]            = useState(0);

  // ── מצב בחירת שיחות ──
  const [convSelecting,    setConvSelecting]    = useState(false);
  const [selectedConvs,    setSelectedConvs]    = useState<Set<string>>(new Set());
  const [convDeleting,     setConvDeleting]     = useState(false);
  // השיחה שמוסתרת כרגע, כדי שה-✕ שלה לא ייענה פעמיים.
  const [removingConv,     setRemovingConv]     = useState('');
  const [note,             setNote]             = useState('');

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (convSelecting) { cancelConvSelection(); return true; }
      if (activeChatId)  { closeChat(); return true; }
      if (router.canGoBack()) router.back(); else router.replace('/home');
      return true;
    });
    return () => sub.remove();
  }, [activeChatId, convSelecting]);

  useEffect(() => {
    if (!uid) return;
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', uid),
    );
    setLoad('wait');
    const watch = listWatch(setLoad);
    // With the metadata: a server answer as empty as the phone's own copy never
    // comes without it, and a new account was told "not loaded" for good.
    const unsub = onSnapshot(q, { includeMetadataChanges: true }, snap => {
      // Every field at its type (lib/docShape): any account can open a thread
      // with anyone, and one with a number for its time or a map for who hid it
      // threw here, and the list stayed empty (security review, 21.12.2026).
      setConversations(snap.docs.map(d => ({ id: d.id, data: shapeChat(d.data()) })).filter(({ data }) => {
        // מה שהמשתמש הזה הסתיר. הסינון לכל קורא בנפרד — מסמך השיחה משותף.
        // Nor one that never had a message: a block made it.
        return !data.deletedFor.includes(uid) && (!!data.lastMessageAt || !!data.lastMessage);
      }).map(({ id, data }) => {
        // self-chat (participants are all the same uid) → fall back to own uid
        const otherUid = data.participants.find((p: string) => p !== uid) || uid;
        return {
          chatId: id, otherUid,
          storedName:    data.participantNames[otherUid] || '',
          lastMessage:   data.lastMessage,
          lastMessageAt: data.lastMessageAt,
          unread:        data.unreadBy.includes(uid),
        };
      }).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)));
      watch.heard(snap);
    }, err => { logError('messages:list', err); watch.lost(); });
    return () => { watch.stop(); unsub(); };
  }, [uid, tries]);

  // A provider with no conversations was told to look for one on the map (24.12.2026).
  const [role, setRole] = useState<Role | null>(null);
  const none = load === 'ready' && conversations.length === 0;
  useEffect(() => {
    if (!uid || !none) return;
    getDoc(doc(db, 'users', uid)).then(d => setRole(resolveRole({ exists: d.exists(), data: d.data() })), () => {});
  }, [uid, none]);

  // Each name from its own profile, never the one kept in the thread: either side
  // can write that one (lib/chatName, 24.12.2026). The list does not wait for them.
  const readName = (ouid: string, stored?: string) => {
    if (!ouid) return;
    readChatName(ouid, stored).then(n => setNames(cur => (cur[ouid] === n ? cur : { ...cur, [ouid]: n })));
  };
  useEffect(() => {
    for (const c of conversations) if (!names[c.otherUid]) readName(c.otherUid, c.storedName);
    // Once for every change of the list; a name that arrives asks for nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations]);
  /** undefined while it is being read, null when it was not, '' when there is none. */
  const nameOf = (ouid: string) => (names[ouid] === undefined ? knownChatName(ouid) : names[ouid]);

  // A conversation whose other side has no name anywhere: "משתמש", as the
  // website says, not a bare "?" (12.12.2026).
  // One still being read says nothing yet, rather than a word that changes under the eyes.
  const shownName = (n?: string | null) => (n === undefined ? ' ' : n || (t as any).defaultUserName || 'משתמש');
  const rows = conversations.map(c => ({ ...c, otherName: nameOf(c.otherUid) }));

  const openChat = (conv: any) => {
    if (convSelecting) {
      toggleConvSelect(conv.chatId);
      return;
    }
    openedFromLink.current = false;   // from this list: closing comes back to it
    setActiveChatId(conv.chatId);
    setActiveOtherUid(conv.otherUid);
    setLinkName('');
  };

  // Opened from another screen (a card, a booking, a push) through the params:
  // closing the chat goes straight back there. It used to drop to this list
  // first, so leaving a conversation took two or three presses.
  const openedFromLink = useRef(false);
  const closeChat = () => {
    setActiveChatId('');
    if (!openedFromLink.current) return;
    openedFromLink.current = false;
    // Once the chat's sheet has slid away: leaving a screen while its Modal is
    // still up can strand the sheet on iOS (as onDecided below).
    setTimeout(() => { if (router.canGoBack()) router.back(); else router.replace('/home'); }, 350);
  };

  // פתיחת צ'אט אוטומטית מתוך פופ-אפ "הודעה חדשה" (ניווט עם פרמטרים)
  useEffect(() => {
    const cid = String(params.openChatId || '');
    if (!cid) return;
    // Over a chat, or the list, of this very screen (lib/openChat): closing goes
    // where it would have gone before.
    if (!params.openAt) openedFromLink.current = true;
    setActiveChatId(cid);
    const ouid = String(params.openOtherUid || '');
    setActiveOtherUid(ouid);
    setLinkName(String(params.openOtherName || ''));
    readName(ouid);
  }, [params.openChatId, params.openAt]);

  const handleLongPressConv = (chatId: string) => {
    setConvSelecting(true);
    setSelectedConvs(new Set([chatId]));
  };

  const toggleConvSelect = (chatId: string) => {
    setSelectedConvs(prev => {
      const next = new Set(prev);
      next.has(chatId) ? next.delete(chatId) : next.add(chatId);
      return next;
    });
  };

  const cancelConvSelection = () => {
    setConvSelecting(false);
    setSelectedConvs(new Set());
  };

  // מסתירים, לא מוחקים. Firestore לא מדורג, אז מחיקת מסמך השיחה השאירה כל
  // הודעה חיה תחתיו — וחוק הקריאה נגזר ממזהה השיחה, לא מהמסמך — ומכיוון
  // שהמזהה דטרמיניסטי, ההודעה הבאה שנשלחה החזירה את כל ההיסטוריה. ומסמך
  // השיחה משותף, אז המחיקה העלימה אותה גם אצל הצד השני. אותו פתרון כמו באתר.
  // unreadBy גם: שיחה מוסתרת עם הודעות שלא נקראו השאירה badge תקוע, כי אי
  // אפשר לפתוח אותה כדי לסמן כנקרא.
  const hideConvs = (ids: string[]) => Promise.all(
    ids.map(id => updateDoc(doc(db, 'chats', id), { deletedFor: arrayUnion(uid), unreadBy: arrayRemove(uid) })),
  );

  // ✕ על שורה — מסתיר מיד, בלי לשאול. שיחה שהוסתרה בטעות חוזרת מעצמה ברגע
  // שהצד השני כותב, ולכן אין פה מה לאשר. כמו באתר.
  const removeConv = async (chatId: string) => {
    if (removingConv) return;
    setRemovingConv(chatId);
    try { await hideConvs([chatId]); }
    catch (err) { logError('messages:hideConversation', err); }
    setRemovingConv('');
  };

  // מחיקה מרובה מתוך מצב הבחירה — מיד, בלי לשאול, כמו ה-✕ על שורה.
  const deleteSelectedConvs = async () => {
    if (selectedConvs.size === 0 || convDeleting) return;
    setConvDeleting(true);
    try { await hideConvs([...selectedConvs]); }
    catch (err) { logError('messages:hideConversations', err); }
    setConvDeleting(false);
    cancelConvSelection();
  };

  const fmtTime = (iso: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    const n = new Date();
    if (d.toDateString() === n.toDateString())
      return d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });   // 17:12 in every language, as in the chat and on the website (31.12.2026)
    return d.toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { day: '2-digit', month: '2-digit' }).replace(/\u200F/g, '');
  };

  return (
    <SafeAreaView style={s.wrap} edges={['left', 'right']}>
      <HeaderClock color={C.blueDark} />

      {/* ── Header ── */}
      {convSelecting ? (
        <View style={[s.header, { paddingTop: topInset(insets) + 12, backgroundColor: '#1E293B' }, flipSide && { flexDirection: 'row-reverse' }]}>
          <HeaderButton label={trNow('closeBtn')} onPress={cancelConvSelection} />
          <T style={s.headerTitle}>
            {selectedConvs.size > 0 ? t.convsSelected.replace('{n}', String(selectedConvs.size)) : t.selectConvs}
          </T>
          <HeaderButton
            label={convDeleting ? '…' : trNow('deleteBtn')}
            onPress={deleteSelectedConvs}
            disabled={convDeleting || selectedConvs.size === 0}
            tint={selectedConvs.size > 0 ? '#EF4444' : undefined}
          />
        </View>
      ) : (
        <View style={[s.header, { paddingTop: topInset(insets) + 12 }, flipSide && { flexDirection: 'row-reverse' }]}>
          <HeaderButton label={trNow('wordBack')} onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/home'); }} />
          <T style={s.headerTitle}>{t.messagesTitle}</T>
          <View style={{ width: 72 }} />
        </View>
      )}

      {/* ── תוכן ── */}
      {rows.length === 0 && load === 'wait' ? (
        <View style={s.center}><ActivityIndicator size="large" color={C.blue} /></View>
      ) : rows.length === 0 && load === 'failed' ? (
        <ListNotLoaded onAgain={() => setTries(n => n + 1)} style={{ flex: 1, justifyContent: 'center' }} />
      ) : rows.length === 0 ? (
        <View style={s.empty}>
          <T style={s.emptyTitle}>{t.noMessagesYet}</T>
          {/* Nothing while it is not known yet which of the two this is. */}
          {!!role && <T style={s.emptySub}>{role === 'cleaner' ? trNow('noConvsSubPro') : (t as any).noConvsSub}</T>}
          {/* A provider has nobody to look for on the home screen (31.12.2026). */}
          {!!role && role !== 'cleaner' && <TouchableOpacity style={s.goHomeBtn} onPress={() => router.push('/home')}>
            <T style={s.goHomeBtnText}>{t.nearbyBtn}</T>
          </TouchableOpacity>}
          <BlockedList onSaid={setNote} />
        </View>
      ) : (
        <>
          {/* רצועת מידע במצב בחירה */}
          {convSelecting && (
            <View style={{ backgroundColor: '#FEF2F2', paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderColor: '#FCA5A5' }}>
              <TouchableOpacity onPress={() => {
                if (selectedConvs.size === conversations.length) {
                  setSelectedConvs(new Set());
                } else {
                  setSelectedConvs(new Set(conversations.map(c => c.chatId)));
                }
              }}>
                <T style={{ color: '#EF4444', fontSize: 13, fontWeight: '700', textAlign: 'center' }}>
                  {selectedConvs.size === conversations.length ? t.deselectAll : t.selectAll}
                </T>
              </TouchableOpacity>
              <T style={{ color: TEXT.grey, fontSize: 12 }}>{t.longPressSelect}</T>
            </View>
          )}

          <FlatList
            data={rows}
            keyExtractor={item => item.chatId}
            contentContainerStyle={{ paddingVertical: 12, gap: 8, paddingBottom: insets.bottom + TAB_BAR_CONTENT_HEIGHT + 16 }}
            ListFooterComponent={convSelecting ? null : <View style={s.convCol}><BlockedList onSaid={setNote} /></View>}
            renderItem={({ item }) => {
              const isSelected = selectedConvs.has(item.chatId);
              // The conversation and its "delete" stand side by side: as one button inside
              // the other, a screen reader on an iPhone never reached "delete" (24.12.2026).
              return (
                <View style={s.convCol}>
                <View
                  style={[
                    s.convRow,
                    isSelected && { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' },
                  ]}
                >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityState={convSelecting ? { selected: isSelected } : undefined}
                  accessibilityLabel={[shownName(item.otherName), item.unread ? trNow('newMsgTitle') : '', chatPreview(item.lastMessage, lang), fmtTime(item.lastMessageAt)].filter((x) => x.trim()).join(', ')}
                  style={s.convOpen}
                  onPress={() => openChat(item)}
                  onLongPress={() => handleLongPressConv(item.chatId)}
                  delayLongPress={350}
                >
                  {/* עיגול סימון */}
                  {convSelecting && (
                    <View style={{
                      width: 24, height: 24, borderRadius: 12,
                      backgroundColor: isSelected ? '#EF4444' : 'transparent',
                      borderWidth: 2, borderColor: isSelected ? '#EF4444' : '#94A3B8',
                      alignItems: 'center', justifyContent: 'center',
                    }}>
                      
                    </View>
                  )}
                  <View style={[s.convAvatar, item.unread && { backgroundColor: UNREAD_GREEN }, isSelected && { backgroundColor: '#EF4444' }]}>
                    <T style={s.convAvatarText}>{shownName(item.otherName).charAt(0).toUpperCase()}</T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T style={s.convName}>{shownName(item.otherName)}</T>
                    <T style={s.convLast} numberOfLines={1}>{chatPreview(item.lastMessage, lang)}</T>
                  </View>
                  <View style={s.convSide}>
                    <T style={s.convTime}>{fmtTime(item.lastMessageAt)}</T>
                    {/* Not read yet, as on the website (24.12.2026). */}
                    {item.unread && <View style={s.convDot} />}
                  </View>
                </TouchableOpacity>
                  {/* ה-✕ נעלם במצב בחירה: שתי דרכים למחוק את אותה שורה בבת
                      אחת זו מלכודת. hitSlop כי הכפתור קטן בכוונה. */}
                  {!convSelecting && (
                    <TouchableOpacity
                      onPress={() => removeConv(item.chatId)}
                      disabled={removingConv === item.chatId}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel={t.deleteConvAria}
                      style={s.convDel}
                    >
                      {removingConv === item.chatId
                        ? <ActivityIndicator size="small" color="#94A3B8" />
                        : <T style={s.convDelText}>{trNow('deleteBtn')}</T>}
                    </TouchableOpacity>
                  )}
                </View>
                </View>
              );
            }}
          />

          {/* כפתור מחיקה תחתון במצב בחירה */}
          {convSelecting && selectedConvs.size > 0 && (
            <View style={{ padding: 12, paddingBottom: insets.bottom + TAB_BAR_CONTENT_HEIGHT + 8, backgroundColor: C.white, borderTopWidth: 1, borderColor: '#FCA5A5' }}>
              <TouchableOpacity
                onPress={deleteSelectedConvs}
                disabled={convDeleting}
                style={{ ...BTN, backgroundColor: '#EF4444' }}
              >
                {convDeleting
                  ? <ActivityIndicator color="#fff" />
                  : <T style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{t.deleteConvsBtn.replace('{n}', String(selectedConvs.size))}</T>
                }
              </TouchableOpacity>
            </View>
          )}
        </>
      )}

      <InlineChatModal
        chatId={activeChatId}
        otherUid={activeOtherUid}
        // The real one alone goes into the thread; the link's is for the header.
        otherName={nameOf(activeOtherUid) || ''}
        title={nameOf(activeOtherUid) ?? linkName}
        visible={!!activeChatId}
        onClose={closeChat}
        // To another screen (support): closed without the way back a chat opened by a link has,
        // or 0.35 seconds later it took that screen off instead (31.12.2026).
        onAside={() => { openedFromLink.current = false; setActiveChatId(''); }}
        // Approved or rejected from the chat: out of the chat and back to the
        // main screen, as on the website. dismissTo goes back to the home screen
        // already under this one rather than stacking a second copy of it. Only
        // once the chat's sheet has slid away: leaving a screen while its Modal
        // is still up can strand the sheet on iOS.
        onDecided={() => { setActiveChatId(''); setTimeout(() => router.dismissTo('/home'), 350); }}
      />
      <NoteToast text={note} onGone={() => setNote('')} />

    </SafeAreaView>
  );
}

