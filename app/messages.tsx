import { addressText } from '../lib/addressText';
import { isRtlNow, trNow, trLang } from '../lib/trNow';
import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, 
  Modal, StatusBar, ActivityIndicator, Alert,
  ScrollView, KeyboardAvoidingView, BackHandler, Keyboard, Platform, AppState,
} from 'react-native';
import TextInput from '../lib/DirTextInput';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { TAB_BAR_CONTENT_HEIGHT } from '../lib/BottomTabBar';
import {
  collection, query, where, onSnapshot, orderBy, getDocs,
  addDoc, doc, getDoc, setDoc, updateDoc, deleteDoc, arrayUnion, arrayRemove,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { setActiveChat } from '../lib/chatPresence';
import { awaitsMyApproval, rejectionUpdate, rejectionReleasesToBoard, occupiesCleanerTime } from '../lib/bookingActions';
import { workingHoursVerdict } from '../lib/cleanerTraits';
import { releaseUrgentRequest } from '../lib/urgentRelease';
import { bookingBusyWindow, windowsOverlap } from '../lib/jobUtils';
import { addBookingToCalendar, removeBookingFromCalendar } from '../lib/calendarSync';
import { logError } from '../lib/logError';
import { notify } from '../lib/notify';
import { fetchBookingDetails } from '../lib/bookingDetails';
// Firebase Storage לא נדרש — תמונות ואודיו נשמרים כ-base64 ב-Firestore
import { pickPhotoUri } from '../lib/JobPhotos';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { readVoiceNote, voiceNoteSource, VOICE_RECORDING } from '../lib/voiceNotes';
import { chatImageUri } from '../lib/photos';
import { voiceFileName } from '../lib/voiceFile';
import { Image } from 'expo-image';
import { chatPreview } from '../lib/chatPreview';
import { useLanguage, T, useAppColors, AppColors } from '../lib/LanguageContext';
import BackIcon from '../lib/BackIcon';

// expo-audio — הקלטה והשמעה של הודעות קוליות (SDK 54, מחליף את expo-av)
import { useAudioRecorder, createAudioPlayer, setAudioModeAsync, AudioModule } from 'expo-audio';


function createCS(c: AppColors) {
  return StyleSheet.create({
    header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.blueDark, padding: 16 },
    closeBtn:    { minWidth: 42, paddingHorizontal: 12, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 16, fontWeight: '800', color: c.white },
    bubble:      { maxWidth: '80%', padding: 12, borderRadius: 16 },
    bubbleMe:    { backgroundColor: c.white, borderWidth: 1, borderColor: c.blueBorder },
    bubbleOther: { backgroundColor: c.blue },
    inputRow:    { flexDirection: 'row', gap: 8, padding: 12, backgroundColor: c.white, borderTopWidth: 1, borderColor: c.blueBorder },
    input:       { flex: 1, backgroundColor: c.bluePale, borderRadius: 10, padding: 10, fontSize: 14, color: c.textDark, borderWidth: 1, borderColor: c.blueBorder },
    sendBtn:     { height: 42, paddingHorizontal: 14, backgroundColor: c.blue, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    sendBtnText: { fontSize: 14, fontWeight: '800', color: c.white },
  });
}

function createS(c: AppColors) {
  return StyleSheet.create({
    wrap:        { flex: 1, backgroundColor: c.bluePale },
    header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.blueDark, padding: 16 },
    backBtn:     { minWidth: 42, paddingHorizontal: 12, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 18, fontWeight: '900', color: c.white },
    center:      { flex: 1, alignItems: 'center', justifyContent: 'center' },
    empty:       { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
    emptyTitle:  { fontSize: 18, fontWeight: '800', color: c.textDark, marginBottom: 8 },
    emptySub:    { fontSize: 14, color: c.textSub, textAlign: 'center', marginBottom: 24 },
    goHomeBtn:   { backgroundColor: c.blue, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center' },
    goHomeBtnText:{ color: c.white, fontWeight: '800', fontSize: 15, textAlign: 'center' },
    convRow:     { backgroundColor: c.white, borderRadius: 14, padding: 14, flexDirection: 'row-reverse', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: c.blueBorder, elevation: 2 },
    convAvatar:  { width: 50, height: 50, borderRadius: 25, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' },
    convAvatarText: { color: c.white, fontWeight: '900', fontSize: 20 },
    convName:    { fontSize: 15, fontWeight: '700', color: c.textDark, textAlign: 'right' },
    convLast:    { fontSize: 12, color: c.textSub, marginTop: 3, textAlign: 'right' },
    convTime:    { fontSize: 11, color: c.textSub },
    // ה-✕ שמסתיר שיחה. שקט, כי כל שאר השורה פותחת אותה — הוא לא אמור
    // להתחרות בשם ובשורה האחרונה. כמו באתר (.conv-del).
    convDel:     { minWidth: 28, paddingHorizontal: 8, height: 28, borderRadius: 14, backgroundColor: '#F3F6FA', alignItems: 'center', justifyContent: 'center' },
    convDelText: { color: '#9AAFC4', fontSize: 13, fontWeight: '700', lineHeight: 15 },
  });
}

// ─── Inline Chat Modal ────────────────────────────────────────────────────────
function InlineChatModal({ chatId, otherUid, otherName, visible, onClose, onDecided }: any) {
  const { t, flipSide, isRTL } = useLanguage();
  const C = useAppColors();
  const cs = createCS(C);
  const insets = useSafeAreaInsets();
  const [messages, setMessages]       = useState<any[]>([]);
  const [text, setText]               = useState('');
  const [selectedMsgs, setSelectedMsgs] = useState<Set<string>>(new Set());
  const [msgSelecting, setMsgSelecting] = useState(false);
  const [deleting, setDeleting]       = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [playingId, setPlayingId]     = useState<string | null>(null);
  const [viewerUri, setViewerUri]     = useState<string | null>(null);
  const audioRecorder                 = useAudioRecorder(VOICE_RECORDING);
  const micReadyRef                   = useRef(false);
  const playerRef                     = useRef<any>(null);

  // ── הזמנה שממתינה לאישור שלי מול האדם הזה ────────────────────────────────
  //
  // עד עכשיו כפתורי האישור/דחייה היו רק במודל שקופץ מהפרופיל. מי שהגיע לצ'אט
  // בדרך אחרת — מהודעה, מרשימת השיחות — ראה את השיחה בלי שום דרך להחליט,
  // וזה נכון לכל שלושת סוגי ההזמנות. ההחלטה עצמה ב-lib/bookingActions.
  const [pendingBooking, setPendingBooking] = useState<any>(null);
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
          .map(d => ({ id: d.id, ...(d.data() as any) }))
          .filter(b => b.clientUid === otherUid && awaitsMyApproval(b, myUid))
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        const first = mine[0] ?? null;
        setPendingBooking(first);
        // The bar the claim message sends the cleaner to had no address, and
        // approving from it added a calendar event without one. Fold the
        // private half in, but only onto the same booking still showing.
        if (first && !first.address) {
          fetchBookingDetails(first.id)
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

  /** Tell the client what just happened. Silence here is how somebody goes to bed not knowing whether they have a cleaner. */
  // Through the notification server, which reads the booking after the write
  // above and words the push itself (lib/notify).
  const notifyClient = async (b: any, approved: boolean, released = false) => {
    if (!b?.id) return;
    await notify({
      event: approved ? 'booking_confirmed' : released ? 'booking_released' : 'booking_cancelled',
      bookingId: b.id,
    });
  };

  const decide = async (approve: boolean) => {
    const b = pendingBooking;
    if (!b || deciding) return;

    // אותה בדיקת חפיפה שיש במסך האישור. בלעדיה אפשר היה לאשר מכאן עבודה
    // שנייה על אותה שעה בלי שום אזהרה — שני לקוחות, אותה שעה, מנקה אחת.
    if (approve && b.bookingDate && b.startTime) {
      const myUid = auth.currentUser?.uid;
      try {
        const snap = await getDocs(query(
          collection(db, 'bookings'),
          where('cleanerId', '==', myUid),
          where('bookingDate', '==', b.bookingDate),
        ));
        const win = bookingBusyWindow(b);
        const clash = win && snap.docs.some(d => {
          const x: any = { id: d.id, ...d.data() };
          if (x.id === b.id || !occupiesCleanerTime(x)) return false;
          const xw = bookingBusyWindow(x);
          return !!xw && windowsOverlap(win, xw);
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

    setDeciding(true);
    try {
      if (approve) {
        await updateDoc(doc(db, 'bookings', b.id), { status: 'confirmed' });
        // הלקוח חייב לדעת. בלי זה האישור קרה בשקט והלקוח לא ידע אם יש לו מנקה.
        notifyClient(b, true).catch(err => logError('messages:notifyApprove', err));
        addBookingToCalendar({ ...b, status: 'confirmed' }, { role: 'cleaner' })
          .catch(err => logError('messages:calendarAdd', err));
      } else {
        // עבודה שהלקוח פרסם ללוח חוזרת ללוח; הזמנה שהופנתה אליי מתבטלת.
        const released = rejectionReleasesToBoard(b);
        await updateDoc(doc(db, 'bookings', b.id), rejectionUpdate(b));
        // The urgent request this booking came from has to go back on the
        // board too, or it stays locked on 'taken' — off every board and
        // claimable by nobody. The other two reject paths already did this;
        // only the chat bar did not.
        await releaseUrgentRequest(b, 'cleaner').catch(err => logError('messages:releaseUrgent', err));
        removeBookingFromCalendar(b.id, b).catch(() => {});
        notifyClient(b, false, released).catch(err => logError('messages:notifyReject', err));
      }
      setPendingBooking(null);
      // Decided, either way: nothing is left to do in this conversation, and
      // she goes back to the main screen (the screen below decides how).
      onDecided?.();
    } catch (err) {
      logError('messages:decide', err);
      Alert.alert(t.error, (t as any).genericError ?? 'שגיאה');
    } finally {
      setDeciding(false);
    }
  };

  // When the mic is already allowed, set up recording as the screen opens so
  // the first press-and-hold starts at once. Only CHECKED here, never asked:
  // asking popped the system microphone dialog the moment anyone opened their
  // messages, before they had pressed the mic. Not yet allowed: the first press
  // asks (startRecording).
  useEffect(() => {
    (async () => {
      try {
        const perm = await AudioModule.getRecordingPermissionsAsync();
        if (!perm.granted) return;
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        micReadyRef.current = true;
      } catch (_) {}
    })();
  }, []);
  const scrollRef                     = useRef<ScrollView>(null);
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
    const myUid = auth.currentUser?.uid;
    if (myUid) {
      updateDoc(doc(db, 'chats', chatId), { unreadBy: arrayRemove(myUid) }).catch(() => {});
    }
    const q = query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(q, snap => {
      setMessages(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      // Read only with the app in front: Android keeps this listener running
      // in the background, and a message that came then lost its unread mark
      // and its badge (audit 22.11.2026).
      if (myUid && AppState.currentState === 'active') {
        updateDoc(doc(db, 'chats', chatId), { unreadBy: arrayRemove(myUid) }).catch(() => {});
      }
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    });
    // Back in front with this chat open: what came meanwhile is read now.
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && myUid) updateDoc(doc(db, 'chats', chatId), { unreadBy: arrayRemove(myUid) }).catch(() => {});
    });
    return () => { unsub(); appSub.remove(); setActiveChat(null); };
  }, [chatId, visible]);

  // איפוס מצב בחירה בסגירה
  useEffect(() => {
    if (!visible) { setMsgSelecting(false); setSelectedMsgs(new Set()); }
  }, [visible]);

  const send = async () => {
    if (!text.trim() || !chatId) return;
    const msg = text.trim();
    setText('');
    // One time for the message and the thread, taken before any wait: taken
    // after the name lookup, a quick second message could land first and the
    // preview and its push went to the wrong one (audit 22.11.2026).
    const sentAt = new Date().toISOString();
    try {
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        text: msg, fromUid: myUid, createdAt: sentAt,
      });
      try {
        const myDoc = await getDoc(doc(db, 'users', myUid));
        const myName = myDoc.data()?.name || '...';
        await setDoc(doc(db, 'chats', chatId), {
          participants: [myUid, otherUid].sort(),
          lastMessage: msg,
          lastMessageAt: sentAt,
          lastSenderUid: myUid,
          participantNames: { [myUid]: myName, ...(otherName ? { [otherUid]: otherName } : {}) },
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
      logError('messages:send', err);
      setText(msg);
      Alert.alert(t.error, (t as any).errNoInternet ?? t.error);
    }
  };

  const sendImage = async () => {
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
      const myName = myDoc.data()?.name || '...';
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
        participantNames: { [myUid]: myName, ...(otherName ? { [otherUid]: otherName } : {}) },
        unreadBy: arrayUnion(otherUid),
        // הודעה חדשה מחזירה את השרשור לשני הצדדים. ראה sendTextMessage.
        deletedFor: [],
      }, { merge: true });
      // דרך שרת ההתראות: הוא בודק שהשולח בשיחה, כותב את הנוסח, ולא שולח למי
      // שכבר נמצא בצ'אט הזה. ראה lib/notify ו-lib/chatPresence.
      await notify({ event: 'message', chatId });
    } catch (err: any) {
      Alert.alert(t.imageSendError, err?.message || t.error);
    }
  };

  // Held down right now? The recorder starts only after the permission and setup
  // awaits; a finger lifted before that reached the stop first, found nothing
  // recording, and the recording then started and never stopped (review).
  const recHoldRef = useRef(false);
  const startRecording = async () => {
    recHoldRef.current = true;
    setIsRecording(true);   // instant UI feedback (don't wait on async setup)
    try {
      if (!micReadyRef.current) {
        const perm = await AudioModule.requestRecordingPermissionsAsync();
        if (!perm.granted) { setIsRecording(false); return Alert.alert(t.error, t.micPermDenied); }
        micReadyRef.current = true;
      }
      // playback may have switched the session to playback mode — switch back
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await audioRecorder.prepareToRecordAsync();
      if (!recHoldRef.current) { setIsRecording(false); return; }
      audioRecorder.record();
    } catch (_) { setIsRecording(false); }
  };

  const stopAndSendRecording = async () => {
    recHoldRef.current = false;
    if (!audioRecorder.isRecording) { setIsRecording(false); return; }
    setIsRecording(false);
    try {
      await audioRecorder.stop();
      const uri = audioRecorder.uri;
      if (!uri || !chatId) return;
      // קרא כ-base64 — עם תקרת ~30 שניות, ראה lib/voiceNotes.ts
      let audioBase64: string;
      try {
        audioBase64 = await readVoiceNote(uri);
      } catch (err: any) {
        if (err?.name === 'VoiceNoteTooLongError') return Alert.alert(t.audioTooLongTitle, t.audioTooLongMsg);
        return Alert.alert(t.error, t.audioSendError);
      }
      try {
        const myDoc = await getDoc(doc(db, 'users', myUid));
        const myName = myDoc.data()?.name || '...';
        await addDoc(collection(db, 'chats', chatId, 'messages'), {
          type: 'audio',
          audioBase64,
          fromUid: myUid,
          createdAt: new Date().toISOString(),
        });
        await setDoc(doc(db, 'chats', chatId), {
          participants: [myUid, otherUid].sort(),
          lastMessage: '🎤',
          lastMessageAt: new Date().toISOString(),
          lastSenderUid: myUid,
          participantNames: { [myUid]: myName, ...(otherName ? { [otherUid]: otherName } : {}) },
          unreadBy: arrayUnion(otherUid),
          // הודעה חדשה מחזירה את השרשור לשני הצדדים. מי שהסתיר שיחה וקיבל
          // תשובה אמור לראות אותה שוב — זו המשמעות של להסתיר, בניגוד למחוק.
          deletedFor: [],
        }, { merge: true });
        void notify({ event: 'message', chatId });   // an image or a voice note rings like text
      } catch (err: any) {
        Alert.alert(t.error, err?.message || t.audioSendError);
      }
    } catch (err: any) {
      Alert.alert(t.error, t.audioSendError);
    }
  };

  const playAudio = async (audioBase64: string | undefined, audioUrl: string | undefined, msgId: string) => {
    // Inline notes only (lib/voiceNotes voiceNoteSource): a URL could point anywhere.
    const src = voiceNoteSource({ audioBase64, audioUrl });
    if (!src) return;
    if (playerRef.current) {
      try { playerRef.current.remove(); } catch (_) {}
      playerRef.current = null;
    }
    if (playingId === msgId) { setPlayingId(null); return; }
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      let playSrc = src;
      // data URI → כתוב לקובץ זמני להשמעה אמינה ב-Android
      if (src.startsWith('data:')) {
        const base64 = src.substring(src.indexOf(',') + 1);
        const path = (FileSystem.cacheDirectory || '') + voiceFileName(src, msgId);
        await FileSystem.writeAsStringAsync(path, base64, { encoding: 'base64' as any });
        playSrc = path;
      }
      const player = createAudioPlayer({ uri: playSrc });
      playerRef.current = player;
      setPlayingId(msgId);
      let started = false;
      const startPlayback = () => {
        if (started || !player.isLoaded) return;
        started = true;
        try { player.volume = 1.0; player.play(); } catch (_) {}
      };
      player.addListener('playbackStatusUpdate', (status: any) => {
        if (status?.isLoaded) startPlayback();
        if (status?.didJustFinish) {
          setPlayingId(null);
          try { player.remove(); } catch (_) {}
          playerRef.current = null;
        }
      });
      startPlayback();
    } catch (_) { Alert.alert(t.error, t.audioPlayError); }
  };

  // רק הודעות שאני כתבתי ניתנות לבחירה למחיקה.
  //
  // חוק המחיקה ב-firestore.rules התהדק ל-fromUid == uid(): הודעה שנשלחה היא
  // רשומה, ודיווחים נשפטים בדיוק מול השרשור הזה, אז אסור שצד אחד ימחק את
  // ההודעות של השני. בלי הסינון כאן ה-UI היה מציע פעולה שהשרת דוחה.
  const isMine = (msgId: string) =>
    messages.find(m => m.id === msgId)?.fromUid === myUid;

  // לחיצה ארוכה — כניסה למצב בחירה
  const handleLongPress = (msgId: string) => {
    if (!isMine(msgId)) return;
    setMsgSelecting(true);
    setSelectedMsgs(new Set([msgId]));
  };

  // לחיצה רגילה במצב בחירה — טוגל
  const handleTap = (msgId: string) => {
    if (!msgSelecting) return;
    if (!isMine(msgId)) return;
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
      await updateDoc(doc(db, 'chats', chatId), { lastMessage: last?.text || '' });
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

  // A voice note still playing stops with the chat: nothing stopped it before,
  // and it played on over whatever screen came next (review).
  useEffect(() => {
    if (visible) return;
    if (playerRef.current) {
      try { playerRef.current.remove(); } catch (_) {}
      playerRef.current = null;
    }
    setPlayingId(null);
  }, [visible]);
  useEffect(() => () => {
    if (playerRef.current) { try { playerRef.current.remove(); } catch (_) {} playerRef.current = null; }
  }, []);

  // Android's back button inside an open Modal reaches onRequestClose, not
  // BackHandler: with messages selected it closed the whole chat instead of
  // clearing the selection (review).
  const requestClose = () => { if (msgSelecting) cancelSelection(); else onClose(); };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={requestClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bluePale }}>

        {/* ── Header ── */}
        {msgSelecting ? (
          <View style={[cs.header, { backgroundColor: '#1E293B' }, flipSide && { flexDirection: 'row-reverse' }]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t.closeBtn} onPress={cancelSelection} style={cs.closeBtn}>
              <T style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>{trNow('closeBtn')}</T>
            </TouchableOpacity>
            <T style={cs.headerTitle}>{t.selectedCount.replace('{n}', String(selectedMsgs.size))}</T>
            <TouchableOpacity
              onPress={deleteSelected}
              disabled={deleting || selectedMsgs.size === 0}
              style={[cs.closeBtn, { backgroundColor: selectedMsgs.size > 0 ? '#EF4444' : '#64748B' }]}
            >
              <T style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>{trNow('deleteBtn')}</T>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={[cs.header, flipSide && { flexDirection: 'row-reverse' }]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t.a11yBack} onPress={onClose} style={cs.closeBtn}>
              <BackIcon size={24} color={C.white} />
            </TouchableOpacity>
            <T style={cs.headerTitle}>{t.chatWithPrefix}{otherName}</T>
            <View style={{ width: 36 }} />
          </View>
        )}

        {/* באייפון ה-pageSheet מתחיל מתחת לשורת המצב, ו-KeyboardAvoidingView לא
            יודע את זה: בלי ההיסט המקלדת כיסתה את שורת הכתיבה ואת כפתור השליחה. */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}>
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
                        {b.clientName || '—'} · {b.bookingDate || '—'} {b.startTime || ''} · ₪{b.total ?? '—'}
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
                return (
                  <View style={{ backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: C.blueBorder, paddingHorizontal: 10, paddingVertical: 6, gap: 1 }}>
                    <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                      <T style={{ fontSize: 14, fontWeight: '900', color: '#1C1917' }}>{b.clientName || '—'}</T>
                      <T style={{ fontSize: 15, fontWeight: '900', color: '#1D4ED8' }}>₪{b.total ?? '—'}</T>
                    </View>
                    {!!svc && <T style={{ fontSize: 13, color: '#1C1917', textAlign: 'right' }}>{svc}</T>}
                    <T style={{ fontSize: 13, color: '#44403C', textAlign: 'right' }}>
                      {b.bookingDate || '—'}  {b.startTime || '--:--'}  {b.hours ?? '—'} {t.hoursUnit}{pay ? `  ${pay}` : ''}
                    </T>
                    <T style={{ fontSize: 13, color: '#1C1917', textAlign: 'right' }} numberOfLines={2}>
                      {(b.address ? addressText(b.address, trLang()) : '') || b.addrCity || '—'}
                    </T>
                    {!!b.notes && (
                      <T style={{ fontSize: 13, color: '#44403C', textAlign: 'right' }} numberOfLines={2}>{b.notes}</T>
                    )}
                    {offHours}
                  </View>
                );
              })()}
              <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                <TouchableOpacity
                  disabled={deciding}
                  accessibilityRole="button"
                  accessibilityLabel={t.approveBookingBtn}
                  style={{ flex: 1, backgroundColor: deciding ? '#9CA3AF' : '#16A34A', borderRadius: 12, paddingVertical: 11, alignItems: 'center' }}
                  onPress={() => decide(true)}
                >
                  <T style={{ fontSize: 14, fontWeight: '900', color: '#fff' }}>{t.approveBookingBtn}</T>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={deciding}
                  accessibilityRole="button"
                  accessibilityLabel={t.rejectBtn}
                  style={{ flex: 1, backgroundColor: '#FEE2E2', borderRadius: 12, paddingVertical: 11, alignItems: 'center', borderWidth: 1.5, borderColor: '#FCA5A5', opacity: deciding ? 0.6 : 1 }}
                  onPress={() => {
                    // עבודה מהלוח חוזרת ללוח ולא נמחקת — ההודעה אומרת מה יקרה.
                    const backToBoard = rejectionReleasesToBoard(pendingBooking);
                    Alert.alert(
                      t.cancelConfirmTitle,
                      backToBoard
                        ? ((t as any).releaseToBoardMsg ?? 'העבודה תחזור ללוח ונותני שירות אחרים יוכלו לקחת אותה.')
                        : t.cancelConfirmMsg,
                      [
                        { text: t.cancelKeepBooking, style: 'cancel' },
                        { text: t.cancelConfirmBtn, style: 'destructive', onPress: () => decide(false) },
                      ],
                    );
                  }}
                >
                  <T style={{ fontSize: 14, fontWeight: '900', color: '#EF4444' }}>{t.rejectBtn}</T>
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
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          >
            {messages.map(m => {
              const isMe       = m.fromUid === myUid;
              const isSelected = selectedMsgs.has(m.id);
              return (
                <TouchableOpacity
                  key={m.id}
                  activeOpacity={msgSelecting ? 0.6 : 1}
                  onLongPress={() => handleLongPress(m.id)}
                  onPress={() => handleTap(m.id)}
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
                  {m.type === 'image' ? (
                    <TouchableOpacity onPress={() => { const u = chatImageUri(m); if (u) setViewerUri(u); }} activeOpacity={0.85}>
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
                      onPress={() => playAudio(m.audioBase64, m.audioUrl, m.id)}
                    >
                      <T style={{ fontSize: 12, fontWeight: '800', color: '#1E40AF', backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' }}>{playingId === m.id ? trNow('wordPause') : trNow('wordPlay')}</T>
                      <T style={{ color: isMe ? C.textDark : C.white, fontSize: 13 }}>
                        {playingId === m.id ? t.voicePlaying : t.voiceMessageLabel}
                      </T>
                    </TouchableOpacity>
                  ) : (
                    <View style={[cs.bubble, isMe ? cs.bubbleMe : cs.bubbleOther]}>
                      <T style={{ color: isMe ? C.textDark : C.white, fontSize: 14 }}>{m.text}</T>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* ── שורת כתיבה / מחיקה ── */}
          {msgSelecting ? (
            <View style={[cs.inputRow, { justifyContent: 'space-between', backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' }]}>
              <TouchableOpacity onPress={cancelSelection} style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
                <T style={{ color: '#64748B', fontWeight: '700', fontSize: 14 }}>{t.cancel}</T>
              </TouchableOpacity>
              <T style={{ color: '#64748B', fontSize: 13, fontWeight: '600' }}>
                {selectedMsgs.size > 0 ? `${selectedMsgs.size} ${t.msgsSelectedSuffix}` : t.tapToSelectMsg}
              </T>
              <TouchableOpacity
                onPress={deleteSelected}
                disabled={deleting || selectedMsgs.size === 0}
                style={{
                  backgroundColor: selectedMsgs.size > 0 ? '#EF4444' : '#E2E8F0',
                  paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10,
                }}
              >
                {deleting
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <T style={{ color: selectedMsgs.size > 0 ? '#fff' : '#94A3B8', fontWeight: '800', fontSize: 14 }}>{t.deleteBtn}</T>
                }
              </TouchableOpacity>
            </View>
          ) : (
            <View style={cs.inputRow}>
              {isRecording && (
                <View style={{ position: 'absolute', top: -34, start: 0, end: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ color: '#fff', fontWeight: '800', fontSize: 13, backgroundColor: '#EF4444', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' }}>{t.recordingAudio}</T>
                </View>
              )}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={(t as any).sendBtn} style={[cs.sendBtn, !text.trim() && { opacity: 0.5 }]} onPress={send}>
                <T style={cs.sendBtnText} numberOfLines={1}>{(t as any).sendBtn}</T>
              </TouchableOpacity>
              <TextInput
                style={cs.input}
                placeholder={t.chatPlaceholder}
                value={text}
                onChangeText={setText}
                placeholderTextColor={C.textSub}
                textAlign={isRtlNow() ? 'right' : 'left'}
                onSubmitEditing={send}
              />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t.a11yAttachPhoto}
                style={{ minWidth: 42, paddingHorizontal: 10, height: 42, backgroundColor: C.blueLight, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: C.blueBorder }}
                onPress={sendImage}
              >
                <T style={{ fontSize: 13, fontWeight: '800', color: '#1E40AF' }}>{trNow('wordPhoto')}</T>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t.a11yRecordVoice}
                style={{
                  minWidth: 42, paddingHorizontal: 10, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: isRecording ? '#EF4444' : '#25D366',
                }}
                onPressIn={startRecording}
                onPressOut={stopAndSendRecording}
              >
                <T style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>{trNow('wordRecord')}</T>
              </TouchableOpacity>
            </View>
          )}
        </KeyboardAvoidingView>

        {/* מציג תמונה במסך מלא */}
        <Modal visible={!!viewerUri} transparent animationType="fade" onRequestClose={() => setViewerUri(null)}>
          <TouchableOpacity style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', alignItems: 'center', justifyContent: 'center' }} activeOpacity={1} onPress={() => setViewerUri(null)}>
            <TouchableOpacity style={{ position: 'absolute', top: 50, end: 20, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20, padding: 10, zIndex: 10 }} onPress={() => setViewerUri(null)}>
              <T style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>{trNow('closeBtn')}</T>
            </TouchableOpacity>
            {viewerUri && (
              <Image source={{ uri: viewerUri }} style={{ width: '92%', height: '75%' }} contentFit="contain" />
            )}
          </TouchableOpacity>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
}


// ─── Messages Screen ──────────────────────────────────────────────────────────
export default function MessagesScreen() {
  const router = useRouter();
  const { t, lang, flipSide, isRTL }  = useLanguage();
  const LOCALE_MAP: Record<string, string> = { he: 'he-IL', en: 'en-GB', ru: 'ru-RU', ar: 'ar-IL', fr: 'fr-FR', hi: 'hi-IN', uk: 'uk-UA' };
  const C = useAppColors();
  const s = createS(C);
  const insets = useSafeAreaInsets();
  const uid    = auth.currentUser?.uid || '';
  const params = useLocalSearchParams();

  const [conversations,    setConversations]    = useState<any[]>([]);
  const [loading,          setLoading]          = useState(true);
  const [activeChatId,     setActiveChatId]     = useState('');
  const [activeOtherUid,   setActiveOtherUid]   = useState('');
  const [activeOtherName,  setActiveOtherName]  = useState('');

  // ── מצב בחירת שיחות ──
  const [convSelecting,    setConvSelecting]    = useState(false);
  const [selectedConvs,    setSelectedConvs]    = useState<Set<string>>(new Set());
  const [convDeleting,     setConvDeleting]     = useState(false);
  // השיחה שמוסתרת כרגע, כדי שה-✕ שלה לא ייענה פעמיים.
  const [removingConv,     setRemovingConv]     = useState('');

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
    if (!uid) { setLoading(false); return; }
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', uid),
    );
    const nameCache: Record<string, string> = {};
    // Name lookups are awaited, so an older snapshot could finish after a newer
    // one and put yesterday's last messages back on screen.
    let seq = 0;
    const unsub = onSnapshot(q, async snap => {
      const my = ++seq;
      const convs = snap.docs.filter(d => {
        // מה שהמשתמש הזה הסתיר. הסינון לכל קורא בנפרד — מסמך השיחה משותף.
        const hidden = (d.data()?.deletedFor || []) as string[];
        return !hidden.includes(uid);
      }).map(d => {
        const data = d.data();
        // self-chat (participants are all the same uid) → fall back to own uid
        const otherUid  = (data.participants || []).find((p: string) => p !== uid) || uid;
        const stored    = data.participantNames?.[otherUid];
        const otherName = (stored && stored !== '?') ? stored : '';   // treat '?' as missing
        return {
          chatId: d.id, otherUid, otherName,
          lastMessage:   data.lastMessage   || '',
          lastMessageAt: data.lastMessageAt || '',
        };
      }).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
      // Fill in any missing names from the users collection (some chat docs are
      // created by voice/image/confirm flows that don't write participantNames).
      await Promise.all(convs.map(async c => {
        if (c.otherName || !c.otherUid) return;
        if (nameCache[c.otherUid]) { c.otherName = nameCache[c.otherUid]; return; }
        try {
          const us = await getDoc(doc(db, 'users', c.otherUid));
          const d  = (us.data() as any) || {};
          const nm = d.name || d.fullName || d.displayName || d.cleanerName ||
                     (d.email ? String(d.email).split('@')[0] : '');
          if (nm) { nameCache[c.otherUid] = nm; c.otherName = nm; }
        } catch (_) {}
      }));
      convs.forEach(c => { if (!c.otherName) c.otherName = '?'; });
      if (my !== seq) return;
      setConversations(convs);
      setLoading(false);
    }, () => setLoading(false));
    return unsub;
  }, [uid]);

  const openChat = (conv: any) => {
    if (convSelecting) {
      toggleConvSelect(conv.chatId);
      return;
    }
    openedFromLink.current = false;   // from this list: closing comes back to it
    setActiveChatId(conv.chatId);
    setActiveOtherUid(conv.otherUid);
    setActiveOtherName(conv.otherName);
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
    if (cid) {
      openedFromLink.current = true;
      setActiveChatId(cid);
      const ouid = String(params.openOtherUid || '');
      setActiveOtherUid(ouid);
      setActiveOtherName(String(params.openOtherName || ''));
      // No name with the link (a push carries none): the real one, from the
      // profile. An empty name is never written to the shared thread (above).
      if (!params.openOtherName && ouid) {
        getDoc(doc(db, 'users', ouid))
          .then(snap => { const n = String(snap.data()?.name || ''); if (n) setActiveOtherName(cur => cur || n); })
          .catch(() => {});
      }
    }
  }, [params.openChatId]);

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
      return d.toLocaleTimeString(LOCALE_MAP[lang] || 'he-IL', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { day: '2-digit', month: '2-digit' });
  };

  return (
    <SafeAreaView style={s.wrap} edges={['left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor={C.blueDark} />

      {/* ── Header ── */}
      {convSelecting ? (
        <View style={[s.header, { paddingTop: (Platform.OS === 'ios' ? insets.top : (StatusBar.currentHeight || 0)) + 12, backgroundColor: '#1E293B' }, flipSide && { flexDirection: 'row-reverse' }]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t.closeBtn} onPress={cancelConvSelection} style={s.backBtn}>
            <T style={{ color: C.white, fontSize: 13, fontWeight: '800' }}>{trNow('closeBtn')}</T>
          </TouchableOpacity>
          <T style={s.headerTitle}>
            {selectedConvs.size > 0 ? t.convsSelected.replace('{n}', String(selectedConvs.size)) : t.selectConvs}
          </T>
          <TouchableOpacity
            onPress={deleteSelectedConvs}
            disabled={convDeleting || selectedConvs.size === 0}
            style={[s.backBtn, { backgroundColor: selectedConvs.size > 0 ? '#EF4444' : 'rgba(255,255,255,0.15)' }]}
          >
            {convDeleting
              ? <ActivityIndicator size="small" color="#fff" />
              : <T style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>{trNow('deleteBtn')}</T>
            }
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[s.header, { paddingTop: (Platform.OS === 'ios' ? insets.top : (StatusBar.currentHeight || 0)) + 12 }, flipSide && { flexDirection: 'row-reverse' }]}>
          <TouchableOpacity onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/home'); }} style={s.backBtn}>
            <BackIcon size={24} color={C.white} />
          </TouchableOpacity>
          <T style={s.headerTitle}>{t.messagesTitle}</T>
          <View style={{ width: 36 }} />
        </View>
      )}

      {/* ── תוכן ── */}
      {loading ? (
        <View style={s.center}><ActivityIndicator size="large" color={C.blue} /></View>
      ) : conversations.length === 0 ? (
        <View style={s.empty}>
          <T style={s.emptyTitle}>{t.noMessagesYet}</T>
          <T style={s.emptySub}>{t.noMessagesSub}</T>
          <TouchableOpacity style={s.goHomeBtn} onPress={() => router.push('/home')}>
            <T style={s.goHomeBtnText}>{t.nearbyBtn}</T>
          </TouchableOpacity>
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
                <T style={{ color: '#EF4444', fontSize: 13, fontWeight: '700' }}>
                  {selectedConvs.size === conversations.length ? t.deselectAll : t.selectAll}
                </T>
              </TouchableOpacity>
              <T style={{ color: '#64748B', fontSize: 12 }}>{t.longPressSelect}</T>
            </View>
          )}

          <FlatList
            data={conversations}
            keyExtractor={item => item.chatId}
            contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: insets.bottom + TAB_BAR_CONTENT_HEIGHT + 16 }}
            renderItem={({ item }) => {
              const isSelected = selectedConvs.has(item.chatId);
              return (
                <TouchableOpacity
                  style={[
                    s.convRow,
                    isSelected && { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' },
                  ]}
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
                  <View style={[s.convAvatar, isSelected && { backgroundColor: '#EF4444' }]}>
                    <T style={s.convAvatarText}>{(item.otherName || '?').charAt(0).toUpperCase()}</T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T style={s.convName}>{item.otherName}</T>
                    <T style={s.convLast} numberOfLines={1}>{chatPreview(item.lastMessage, lang)}</T>
                  </View>
                  <T style={s.convTime}>{fmtTime(item.lastMessageAt)}</T>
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
                </TouchableOpacity>
              );
            }}
          />

          {/* כפתור מחיקה תחתון במצב בחירה */}
          {convSelecting && selectedConvs.size > 0 && (
            <View style={{ padding: 12, paddingBottom: insets.bottom + TAB_BAR_CONTENT_HEIGHT + 8, backgroundColor: C.white, borderTopWidth: 1, borderColor: '#FCA5A5' }}>
              <TouchableOpacity
                onPress={deleteSelectedConvs}
                disabled={convDeleting}
                style={{ backgroundColor: '#EF4444', borderRadius: 14, paddingVertical: 14, alignItems: 'center' }}
              >
                {convDeleting
                  ? <ActivityIndicator color="#fff" />
                  : <T style={{ color: '#fff', fontWeight: '900', fontSize: 16 }}>{t.deleteConvsBtn.replace('{n}', String(selectedConvs.size))}</T>
                }
              </TouchableOpacity>
            </View>
          )}
        </>
      )}

      <InlineChatModal
        chatId={activeChatId}
        otherUid={activeOtherUid}
        otherName={activeOtherName}
        visible={!!activeChatId}
        onClose={closeChat}
        // Approved or rejected from the chat: out of the chat and back to the
        // main screen, as on the website. dismissTo goes back to the home screen
        // already under this one rather than stacking a second copy of it. Only
        // once the chat's sheet has slid away: leaving a screen while its Modal
        // is still up can strand the sheet on iOS.
        onDecided={() => { setActiveChatId(''); setTimeout(() => router.dismissTo('/home'), 350); }}
      />

    </SafeAreaView>
  );
}

