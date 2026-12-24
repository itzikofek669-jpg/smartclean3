import { townInHebrew } from '../lib/cityNames';
import { ChatWaiting, hasNewFromThem } from '../lib/ChatWaiting';
import { changeBooking, toStatus } from '../lib/bookingChange';
import { BookingMovedError, SAVE_WAIT_MS, notSavedText } from '../lib/statusChange';
import { within } from '../lib/within';
import { settingSaver } from '../lib/settingSaver';
import { editFields, editPatch, type EditForm } from '../lib/profileEdit';
import { openedPrices, priceEdit, pricesToSave, unpricedService } from '../lib/providerPrice';
import { photoRoom, withPhoto } from '../lib/jobPhotoRoom';
import { markSent, ownSave } from '../lib/ownSave';
import { canReplace, replaceRequest } from '../lib/replaceRequest';
import { heldGone, heldJobs, isBackOnBoard, type HeldJob } from '../lib/heldReleased';
import { SIDE_FIT, pickJobPhoto } from '../lib/JobPhotos';
import { townShown } from '../lib/townName';
import { takeTurn } from '../lib/crossing';
import { BitCard } from '../lib/BitCard';
import { MyReviews } from '../lib/MyReviews';
import { addressText } from '../lib/addressText';
import { navigationQuery, wazeUrl, googleMapsUrl } from '../lib/navigate';
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  View, Text, StyleSheet, ScrollView, FlatList, TouchableOpacity,
  StatusBar, ActivityIndicator, Alert, AppState, Modal, Share, Linking,
   KeyboardAvoidingView, Platform, BackHandler, Clipboard, Keyboard,
} from 'react-native';
import TextInput from '../lib/DirTextInput';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useRouter, useLocalSearchParams, useIsFocused } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  doc, getDoc, getDocFromServer, setDoc, updateDoc, addDoc, deleteDoc, deleteField,
  collection, query, where, getDocs, orderBy, arrayRemove, arrayUnion, onSnapshot, runTransaction, writeBatch,
} from 'firebase/firestore';
import { pushTokenRef } from '../lib/pushTokenStore';
import { turnPushOn, pushPermission } from '../lib/pushSwitch';
import { auth, db } from '../lib/firebase';
import { myBookingsAround } from '../lib/bookingsAround';
import {
  getSavedAddresses, upsertAddress, setPrimaryAddress, deleteAddressById,
  type SavedAddress,
} from '../lib/savedAddresses';
// expo-calendar 57 החליף את ה-API הראשי. הייבוא מ-'expo-calendar' מחזיר מאז את
// ה-API החדש, וכל קריאה לשיטה הישנה — getCalendarsAsync, createEventAsync,
// requestCalendarPermissionsAsync — נזרקת עם ההודעה
// "Import the legacy API from expo-calendar/legacy".
//
// כלומר סנכרון היומן היה שבור לגמרי מאז שדרוג ה-SDK, לא רק רועש: כל הוספה וכל
// מחיקה נכשלו, וזה מה שהחזיר 'error' והקפיץ "ההזמנה לא נוספה ליומן" בכל כניסה.
// נקודת הכניסה legacy היא מסלול התאימות הרשמי של הספרייה, וכל השיטות שבשימוש
// כאן קיימות בה.
import * as Calendar from 'expo-calendar/legacy';
import { saveAvatar as savePhotoDoc, fetchAvatar, resolvePhoto, chatImageUri } from '../lib/photos';
import {
  fetchPortfolio, readPortfolioForEdit, savePortfolio as savePortfolioDoc,
  MAX_PORTFOLIO_IMAGES, MAX_PORTFOLIO_IMAGE_CHARS, MAX_PORTFOLIO_TOTAL_CHARS, PORTFOLIO_PHOTO_CHARS,
} from '../lib/portfolio';
import {
  LANGUAGE_CODES, LANGUAGE_FLAGS, normalizeLanguages, workingHoursVerdict,
} from '../lib/cleanerTraits';
import { setActiveChat, getActiveChat } from '../lib/chatPresence';
import { voiceNoteSource } from '../lib/voiceNotes';
import { useHoldToRecord } from '../lib/useHoldToRecord';
import { voiceFileName } from '../lib/voiceFile';
import * as FileSystem from 'expo-file-system/legacy';
// expo-audio — הקלטה והשמעה של הודעות קוליות (SDK 54, מחליף את expo-av)
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useLanguage, T, useAppColors, AppColors, rtlRows } from '../lib/LanguageContext';
import { bookingTabs, unansweredPast } from '../lib/bookingTabs';
import { underWayNow, notOverYet, dayNotYet, pressedEarly, stampEarly, canRateNow, jobOver } from '../lib/bookingSlot';
import { formatJobDate } from '../lib/jobUtils';
import HeaderButton, { CHAT_BTN, CHAT_FIELD_RADIUS } from '../lib/HeaderButton';
import { ChatIcon, ChatPlayIcon } from '../lib/ChatIcon';
import { ChatField } from '../lib/ChatField';
import ServiceInfoBtn from '../lib/ServiceInfoBtn';
import { Lang } from '../lib/translations';
import AccessibilityModal from '../lib/AccessibilityModal';
import { TAB_BAR_CONTENT_HEIGHT } from '../lib/BottomTabBar';
import { addBookingToCalendar, removeBookingFromCalendar, calendarSyncMessage, useCalendarAccess, enableCalendarSync } from '../lib/calendarSync';
import { logError } from '../lib/logError';
import { notify } from '../lib/notify';
import { OneOffMove, SeriesApproveBox, SeriesStrip, collapseSeries, useOwnBusyWindows } from '../lib/SeriesUI';
import { BlockedHoursLine } from '../lib/BlockedHoursLine';
import { isRecurring } from '../lib/recurringSeries';
import { endJob } from '../lib/endJob';
import { bookingAmount, countsAsDoneWork, windowWithAskedHours } from '../lib/bookingAmount';
import { ExtensionStrip } from '../lib/JobExtensionUI';
import { useNow } from '../lib/useNow';
import { RateWindow } from '../lib/RateWindow';
import { PaySheet } from '../lib/PaySheet';
import { RebookOffer } from '../lib/RebookOffer';
import { NoteToast } from '../lib/NoteToast';
import { askRebook } from '../lib/rebookAsk';
import { liveJob } from '../lib/liveJob';
import { shouldOfferRebook } from '../lib/retention';
import { PayDetailsFields } from '../lib/PayDetailsFields';
import { changedPayFields, linkProblem, payFormOf, storedPayField, type PayForm } from '../lib/payForm';
import { payOffered } from '../lib/jobBanner';
import { amountDue, amountMarked, detailsMissing, gotAmount, gotMark, gotUndone, mayUndoGot, moneyState, paidWith, payDone, payWaysOf, type PayWay } from '../lib/payWays';
import { settleWords } from '../lib/settleWords';
import { urgentWaitOf, urgentWaitTitle, askUrgentWait } from '../lib/urgentWait';
import { withBookingDetails, migrateOpenJobDetails, healJobTown, fetchBookingDetails, backfillClientPhone, needsPhoneBackfill, urgentDetailsRef } from '../lib/bookingDetails';
import { batchProfile, fetchOwnProfile, idPhotoRef, ownPhone, privateProfileRef } from '../lib/privateProfile';
import { firstError, validateName, validatePhone, validatePrice, validateAge, validateDistance, normalizePhone } from '../lib/validate';
import { trNow, isRtlNow, trLang } from '../lib/trNow';
import { serviceLinesFor } from '../lib/serviceLines';
import { claimPhone, releasePhone } from '../lib/accountChecks';
import { isUrgentRequestLive, isUrgentRequestExpired, releasedByMe, urgentBookingId } from '../lib/urgentRequest';
import { rejectionUpdate, occupiesCleanerTime, awaitsMyApproval, rejectionReleasesToBoard, busyFieldsOf } from '../lib/bookingActions';
import { cityFromAddress } from '../lib/cityFromAddress';
import { homeAddress, homeTown } from '../lib/homeTown';
import { bookingOrigin, replacedByEdit } from '../lib/bookingOrigin';
import { bookingBusyWindow, windowsOverlap, CITY_COORDS } from '../lib/jobUtils';
import { providerPlace, PLACE_SAY } from '../lib/phonePlace';
import { releaseUrgentRequest } from '../lib/urgentRelease';
import { BTN, BTN_SM } from '../lib/buttonStyles';
import * as SecureStore from 'expo-secure-store';
import { deleteMyAccount } from '../lib/deleteAccount';
import { signOutOfDevice } from '../lib/signOutDevice';
import { shapeJob, shapeOwnProfile } from '../lib/docShape';
import { ROOMS, ROOM_HOURS, ROOMS_SERVICE, roomsOf, roomsField, roomsWords, type Rooms } from '../lib/rooms';
import { IncomingText } from '../lib/IncomingText';
import { TRANSLATE_LAST } from '../lib/chatTranslate';
import { toEnd, useStickToEnd } from '../lib/useStickToEnd';
import { setTranslateConsent, useTranslateConsent } from '../lib/translateConsent';
import { translator } from '../lib/translateMessage';
import { toFront } from '../lib/authRoute';

/** A city key in the screen's language — own keys only, so typed text such as
 *  "__proto__" can't come back as an object and crash the render (review 26.11.2026). */
function cityOf(t: any, x: any): string {
  const c = t?.cities;
  return typeof x === 'string' && c && Object.prototype.hasOwnProperty.call(c, x) ? String(c[x]) : (x ?? '');
}

/** A job's services as a list: `serviceTypes`, else the joined `serviceType` —
 *  an urgent request carries only the second. For roomsField when a booking is
 *  made from a request (21.12.2026). */
function serviceListOf(x: any): string[] {
  if (Array.isArray(x?.serviceTypes) && x.serviceTypes.length) return x.serviceTypes.map(String);
  return typeof x?.serviceType === 'string' ? x.serviceType.split(' + ').filter(Boolean) : [];
}

/**
 * One's own profile, both halves, from the server and never from this phone's
 * copy: what the edit form is filled from and compared with (24.12.2026). Fails
 * where there is no reception instead of answering with blanks. null: there is
 * no profile document.
 */
async function ownProfileFromServer(uid: string): Promise<Record<string, any> | null> {
  const [pub, priv] = await within(SAVE_WAIT_MS, Promise.all([
    getDocFromServer(doc(db, 'users', uid)), getDocFromServer(privateProfileRef(uid)),
  ]));
  return pub.exists() ? shapeOwnProfile(pub.data(), priv.exists() ? priv.data() : {}) as Record<string, any> : null;
}

/** An urgent request's hours as a number, as the website's claim reads them
 *  (cleanerActions takeUrgentRequest): a request from an old build with none, or
 *  with text, made a booking here with no numeric hours — no "more time" on it,
 *  and a pricePerHour of NaN (21.12.2026). */
function urgentHoursOf(req: any): number {
  return Number(req?.hours) || 2;
}



function createEP(c: AppColors) {
  return StyleSheet.create({
    label:        { fontSize: 13, fontWeight: '700', color: c.textDark, marginBottom: 6, textAlign: 'right' },
    input:        { backgroundColor: c.white, borderRadius: 12, padding: 13, fontSize: 14, color: c.textDark, borderWidth: 1, borderColor: c.blueBorder },
    pill:         { backgroundColor: c.white, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1.5, borderColor: c.blueBorder },
    pillActive:   { backgroundColor: c.blue, borderColor: c.blue },
    pillText:     { fontSize: 13, fontWeight: '600', color: c.textDark, textAlign: 'center' },
    pillTextActive:{ color: c.white, fontWeight: '700' },
    // Language / work-day toggles. Same look as `pill`, but day chips get a
    // minimum width so the seven of them line up as an even row.
    traitChip:    { backgroundColor: c.white, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1.5, borderColor: c.blueBorder },
    traitDayChip: { minWidth: 46, alignItems: 'center' },
    traitChipOn:  { backgroundColor: c.blue, borderColor: c.blue },
    traitChipTxt: { fontSize: 13, fontWeight: '600', color: c.textDark, textAlign: 'center' },
    traitChipTxtOn:{ color: c.white, fontWeight: '700' },
    saveBtn:      { ...BTN, backgroundColor: c.blue, marginTop: 8, marginBottom: 20 },
    saveBtnText:  { fontSize: 15, fontWeight: '800', color: c.white, textAlign: 'center' },
    // Profile photo, and the camera / gallery pair it shares with the portfolio.
    avatar:       { width: 96, height: 96, borderRadius: 48, borderWidth: 3, borderColor: c.blueBorder },
    avatarEmpty:  { width: 96, height: 96, borderRadius: 48, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: c.blueBorder },
    avatarLetter: { fontSize: 34, fontWeight: '900', color: c.white },
    sourceRow:    { gap: 10, alignSelf: 'stretch' },
    sourceBtn:    { ...BTN, flex: 1, backgroundColor: c.white, borderWidth: 1.5, borderColor: c.blue },
    sourceBtnText:{ fontSize: 15, fontWeight: '800', color: c.blue, textAlign: 'center' },
    pfGrid:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6, marginBottom: 10, justifyContent: 'center' },
    pfImg:        { width: 88, height: 88, borderRadius: 14 },
    pfDel:        { position: 'absolute', top: 4, start: 4, minWidth: 24, paddingHorizontal: 6, height: 22, borderRadius: 11, backgroundColor: 'rgba(4,44,83,.75)', alignItems: 'center', justifyContent: 'center' },
    pfDelText:    { color: c.white, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  });
}

function createS(c: AppColors) {
  return StyleSheet.create({
    wrap:        { flex: 1, backgroundColor: c.bluePale },
    header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.blueDark, padding: 16 },
    headerTitle: { fontSize: 16, fontWeight: '800', color: c.white },
    loader:      { flex: 1, alignItems: 'center', justifyContent: 'center' },

    hero:           { backgroundColor: c.blue, padding: 28, alignItems: 'center', gap: 6 },
    avatarWrap:     { position: 'relative', marginBottom: 6 },
    avatarImg:      { width: 90, height: 90, borderRadius: 45, borderWidth: 3, borderColor: 'rgba(255,255,255,0.5)' },
    avatarFallback: { width: 90, height: 90, borderRadius: 45, backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(255,255,255,0.4)' },
    avatarText:     { fontSize: 32, fontWeight: '900', color: c.white },
    cameraBtn:      { position: 'absolute', bottom: -4, end: -10, minWidth: 28, paddingHorizontal: 8, height: 26, borderRadius: 13, backgroundColor: c.blueDark, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.white },
    name:           { fontSize: 22, fontWeight: '900', color: c.white },
    email:          { fontSize: 13, color: 'rgba(255,255,255,0.75)' },
    roleBadge:          { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 5, marginTop: 4 },
    roleBadgeText:      { fontSize: 13, fontWeight: '700', color: c.white },
    editProfileBtn:     { ...BTN, backgroundColor: c.white, paddingHorizontal: 32, marginTop: 16, elevation: 4, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
    editProfileBtnText: { fontSize: 15, fontWeight: '800', color: c.blueDark, textAlign: 'center' },

    statsRow:    { flexDirection: 'row', backgroundColor: c.white, marginHorizontal: 16, marginTop: 16, borderRadius: 16, paddingVertical: 18, borderWidth: 1, borderColor: c.blueBorder },
    statBox:     { flex: 1, alignItems: 'center' },
    statDivider: { width: 1, backgroundColor: c.blueBorder },
    statVal:     { fontSize: 22, fontWeight: '900', color: c.blue },
    statLabel:   { fontSize: 11, color: c.textSub, marginTop: 3 },

    section:      { marginHorizontal: 16, marginTop: 20 },
    sectionTitle: { fontSize: 17, fontWeight: '800', color: c.textDark, marginBottom: 12 },

    emptyBox:     { backgroundColor: c.white, borderRadius: 16, padding: 32, alignItems: 'center', borderWidth: 1, borderColor: c.blueBorder },
    emptyText:    { fontSize: 15, fontWeight: '700', color: c.textDark },
    emptySubText: { fontSize: 12, color: c.textSub, marginTop: 4 },

    // Phone Privacy
    phoneToggleRow:   { flexDirection: 'row', alignItems: 'center', backgroundColor: c.white, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: c.blueBorder },
    phoneToggleLabel: { fontSize: 14, fontWeight: '700', color: c.textDark, marginBottom: 3 },
    phoneToggleSub:   { fontSize: 12, color: c.textSub },

    // Active badge
    activeBadge:     { backgroundColor: '#FEF3C7', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: '#FCD34D' },
    activeBadgeText: { fontSize: 11, fontWeight: '700', color: c.orange },

    bookingCard:       { backgroundColor: c.white, borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: c.blueBorder, elevation: 2 },
    bookingTop:        { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
    bookingAvatar:     { width: 42, height: 42, borderRadius: 21, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' },
    bookingAvatarText: { color: c.white, fontWeight: '900', fontSize: 15 },
    bookingName:       { fontSize: 14, fontWeight: '700', color: c.textDark },
    bookingDate:       { fontSize: 11, color: c.textSub, marginTop: 2 },
    totalBadge:        { backgroundColor: c.blueLight, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
    totalBadgeText:    { fontSize: 15, fontWeight: '900', color: c.blue },
    bookingDetails:    { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    detailPill:        { backgroundColor: c.bluePale, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4, borderWidth: 1, borderColor: c.blueBorder },
    detailPillText:    { fontSize: 11, fontWeight: '600', color: c.textDark },

    statusPill:        { backgroundColor: c.greenBg },
    statusPillText:    { fontSize: 11, fontWeight: '700', color: c.green },
    statusPillActive:  { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' },
    statusPillTextActive: { fontSize: 11, fontWeight: '700', color: c.orange },
    statusPillPending: { backgroundColor: c.bluePale, borderColor: c.blueBorder },
    statusPillTextPending: { fontSize: 11, fontWeight: '600', color: c.textSub },
    statusPillCancelled: { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' },
    statusPillTextCancelled: { fontSize: 11, fontWeight: '700', color: '#DC2626' },

    addressText:       { fontSize: 11, color: c.textSub, marginTop: 8 },
    navBtn:            { marginTop: 8, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: c.blue },
    navBtnText:        { fontSize: 13, fontWeight: '800', color: '#fff', textAlign: 'center' },

    // Times row
    timesRow:      { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    timeChip:      { backgroundColor: c.blueLight, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: c.blueBorder, alignItems: 'center' },
    timeChipLabel: { fontSize: 9, color: c.textSub, fontWeight: '600', marginBottom: 2 },
    timeChipVal:   { fontSize: 13, fontWeight: '900', color: c.blue },

    // Availability status — the site's .avail-bar and toggle
    statusCard:    { alignItems: 'center', gap: 12, backgroundColor: c.blueLight, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, marginHorizontal: 16, marginTop: 12 },
    statusTitle:   { fontSize: 15, fontWeight: '800', color: c.textDark },
    statusSub:     { fontSize: 12, color: c.textSub, marginTop: 2 },
    // direction ltr: "on" is the thumb at the right in every language. Under
    // the mirrored root of an LTR language flex-end was the left, and a live
    // switch looked off (audit 22.11.2026).
    statusToggle:  { width: 50, height: 28, borderRadius: 14, backgroundColor: c.blueBorder, padding: 3, justifyContent: 'center', direction: 'ltr' },
    statusToggleOn:{ backgroundColor: c.green, alignItems: 'flex-end' },
    statusThumb:   { width: 22, height: 22, borderRadius: 11, backgroundColor: c.white },

    // Booking card actions: one small size, two across, as the site's .btn-sm. The
    // border is on every button so outlined and solid ones come out the same height.
    cardActions:        { flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
    cardBtn:            { ...BTN_SM, width: '48.5%', borderWidth: 1.5, borderColor: 'transparent', paddingHorizontal: 6 },
    cardBtnText:        { fontSize: 13, fontWeight: '800', color: c.white, textAlign: 'center' },
    cardBtnOutline:     { borderColor: c.blue },
    cardBtnOutlineText: { color: c.blue },
    // Undo a mistaken "on my way" / "started": quiet, so it is not pressed by accident.
    cardBtnQuiet:       { borderColor: c.blueBorder },
    cardBtnQuietText:   { color: c.textSub },
    // Before the day of the job (lib/bookingSlot dayNotYet), as on the website (.btn-notyet).
    cardBtnNotYet:      { backgroundColor: '#E6EBF1', borderColor: '#D3DBE4' },
    cardBtnNotYetText:  { color: '#4B5B6C' },
    // A small frame, as wide as its words (Ofek, 23.12.2026).
    dayNotYet:          { alignSelf: 'flex-end', maxWidth: '100%', backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#F59E0B', borderRadius: 8, paddingVertical: 4, paddingHorizontal: 8, gap: 2 },
    dayNotYetText:      { fontSize: 12, fontWeight: '700', color: '#042C53', textAlign: 'right' },
    dayNotYetUndo:      { fontSize: 11, fontWeight: '500', color: '#042C53', textAlign: 'right' },
    // "הלקוח סימן ששילם" / "סימנת ששילמת", and the provider's missing details (fixed
    // colours, as the line above), as the website's cards draw them.
    saidPaid:           { alignSelf: 'flex-end', maxWidth: '100%', backgroundColor: '#D1FAE5', borderRadius: 14, paddingVertical: 4, paddingHorizontal: 10 },
    saidPaidText:       { fontSize: 12, fontWeight: '800', color: '#065F46', textAlign: 'right' },
    payGap:             { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: '#FFF8E6', borderWidth: 1, borderColor: '#F59E0B', borderRadius: 12, padding: 10 },
    payGapText:         { flex: 1, fontSize: 13, fontWeight: '700', color: '#042C53', textAlign: 'right', lineHeight: 18 },
    cardBtnCancel:      { borderColor: '#DC2626' },
    cardBtnCancelText:  { color: '#DC2626' },
    // "Add to calendar" — small, as the site's .cal-add-btn. flex-end is the
    // reading start: the app is laid out right to left and mirrored at the root
    // for the left-to-right languages (rtlRows in lib/LanguageContext).
    calAddBtn:          { alignSelf: 'flex-end', minHeight: 34, justifyContent: 'center', backgroundColor: c.blueLight, borderWidth: 1, borderColor: c.blueBorder, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
    calAddBtnText:      { fontSize: 12.5, fontWeight: '800', color: c.blue, textAlign: 'center' },

    ratedRow:    { flexDirection: 'row', alignItems: 'center' },
    ratedLabel:  { fontSize: 12, color: c.textSub },

    // Photos
    photoBtn:     { ...BTN_SM, backgroundColor: c.blueLight, paddingHorizontal: 10, borderWidth: 1, borderColor: c.blueBorder },
    photoBtnText: { fontSize: 13, fontWeight: '800', color: c.blue, textAlign: 'center' },

    // Dashboard
    dashRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    dashCard: { flex: 1, minWidth: '44%', backgroundColor: c.white, borderRadius: 14, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: c.blueBorder },
    dashVal:  { fontSize: 22, fontWeight: '900', color: c.blue },
    dashLabel:{ fontSize: 11, color: c.textSub, marginTop: 4, textAlign: 'center' },

    // Referral
    referralCard:        { backgroundColor: c.white, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: c.blueBorder },
    referralBonus:       { fontSize: 13, color: c.textMid, marginBottom: 12, lineHeight: 20 },
    referralCodeRow:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
    referralCodeText:    { fontSize: 24, fontWeight: '900', color: c.blue, letterSpacing: 3, flex: 1 },
    // Active / history tabs, as the site's .seg
    seg:          { gap: 6, backgroundColor: c.blueLight, borderRadius: 12, padding: 4, marginBottom: 12 },
    segBtn:       { flex: 1, borderRadius: 9, paddingVertical: 9, alignItems: 'center' },
    segBtnOn:     { backgroundColor: c.white, elevation: 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
    segBtnText:   { fontSize: 14, fontWeight: '700', color: c.textSub, textAlign: 'center' },
    segBtnTextOn: { color: c.blue },

    // Insurance card
    insuranceCard:        { backgroundColor: '#EFF6FF', borderRadius: 14, padding: 16, borderWidth: 1.5, borderColor: '#BFDBFE', alignItems: 'center' },
    insuranceCardTitle:   { fontSize: 15, fontWeight: '800', color: '#1E3A8A', marginBottom: 4, textAlign: 'center' },
    insuranceCardSub:     { fontSize: 13, color: '#3B82F6', marginBottom: 14, lineHeight: 20, textAlign: 'center' },
    insuranceBtnLarge:    { ...BTN, backgroundColor: '#2563EB', width: '100%' },
    insuranceBtnLargeText:{ fontSize: 15, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' },
    areaBtnActive:    { backgroundColor: c.blue, borderColor: c.blue },
    areaBtnTextActive:{ color: c.white },
    langBtnActive:    { backgroundColor: c.blue, borderColor: c.blue },
    langBtnTextActive:{ color: c.white },
    // Devanagari stands taller than the line the system font leaves for it, and
    // on Android the top of it was cut off.
    langBtnTextHi:    { fontFamily: 'NotoSansDevanagari_400Regular', fontWeight: '400', lineHeight: 24 },

    dayRow:           { flexDirection: 'row', alignItems: 'center', gap: 10 },
    dayHourLabel:     { fontSize: 13, fontWeight: '800', color: c.blue, minWidth: 42, textAlign: 'right' },
    dayBtn:           { ...BTN_SM, paddingHorizontal: 12, backgroundColor: c.white, borderWidth: 1.5, borderColor: c.blueBorder, minWidth: 52 },
    dayBtnActive:     { backgroundColor: c.blue, borderColor: c.blue },
    dayBtnText:       { fontSize: 13, fontWeight: '800', color: c.textDark, textAlign: 'center' },
    dayBtnTextActive: { color: c.white },
    hoursRow:         { flexDirection: 'row', alignItems: 'center', gap: 6 },
    hourCtrl:         { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: c.blueLight, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 4, borderWidth: 1, borderColor: c.blueBorder },
    hourArrow:        { padding: 4 },
    hourArrowText:    { fontSize: 16, color: c.blue, fontWeight: '800', textAlign: 'center' },
    hourVal:          { fontSize: 13, fontWeight: '900', color: c.textDark, minWidth: 42, textAlign: 'center' },
    hourDash:         { fontSize: 14, color: c.textSub, fontWeight: '600' },

    // Recurring badge
    recurBadge: { alignSelf: 'center', backgroundColor: '#EDE9FE', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, fontSize: 10, fontWeight: '700', color: '#7C3AED' },

    // Status pills new
    statusPillOnWay:       { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' },
    statusPillTextOnWay:   { fontSize: 11, fontWeight: '700', color: '#D97706' },
    statusPillConfirmed:     { backgroundColor: '#EDE9FE', borderColor: '#C4B5FD' },
    statusPillTextConfirmed: { fontSize: 11, fontWeight: '700', color: '#7C3AED' },

    // Chat from cleaner side
    chatBubble:            { maxWidth: '80%', padding: 12, borderRadius: 16 },
    chatBubbleMe:          { backgroundColor: c.white, borderWidth: 1, borderColor: c.blueBorder },
    chatBubbleOther:       { backgroundColor: c.blue },
    chatAudioBubble:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, maxWidth: '80%' },
    chatAudioBubbleMe:     { backgroundColor: c.blueLight, borderWidth: 1, borderColor: c.blueBorder },
    chatAudioBubbleOther:  { backgroundColor: c.blue },
    chatInputRow:          { flexDirection: 'row', gap: 8, padding: 12, backgroundColor: c.white, borderTopWidth: 1, borderColor: c.blueBorder },
    chatField:             { backgroundColor: c.bluePale, borderRadius: CHAT_FIELD_RADIUS, borderWidth: 1, borderColor: c.blueBorder },
    chatSendBtn:           { ...CHAT_BTN, backgroundColor: c.blue },

    // Schedule block
    scheduleBlock: { backgroundColor: c.blueLight, borderRadius: 6, padding: 4, width: '100%', borderWidth: 1, borderColor: c.blueBorder, marginBottom: 2 },

    // Tab buttons (cleaner)
    tabBtnActive:    { backgroundColor: c.blue, borderColor: c.blue },
    tabBtnTextActive:{ color: c.white },

    // Report button (bottom of page)
    reportBtn:     { ...BTN, flexDirection: 'row', gap: 8, backgroundColor: '#FEE2E2', borderWidth: 1.5, borderColor: '#FCA5A5' },
    reportBtnText: { fontSize: 15, fontWeight: '800', color: '#DC2626', textAlign: 'center' },
  });
}

const PAY_ICONS: Record<string, string> = { bit: '', cash: '', paybox: '', bank: '' };
// מעקב הזמנות שכבר הוצגו לאישור — ברמת המודול כדי לשרוד טעינות-מחדש של הפרופיל (ניווט מפוש)
const NO_MESSAGES: any[] = [];
const SHOWN_PENDING = new Set<string>();
// Whose place on the map was looked for again on opening the profile, in this run of the app.
const PLACE_LOOKED = new Set<string>();
const NO_PAY_DETAILS = payFormOf(null);
// מעקב הזמנות שכבר אושרו — מונע שליחת פוש/הודעת אישור פעמיים
const CONFIRM_SENT = new Set<string>();
/**
 * Only a request a client sent her directly may move to another time on
 * approval (firestore.rules cleanerReschedulesOnApproval). The panel showed for
 * every pending card: on a job taken off the board the write was refused with a
 * raw permission error, and on an urgent request not yet claimed the claim went
 * through at the request's own hour — overlapping a job she already had, while
 * she believed she had moved it (audit 22.11.2026).
 */
const canSuggestTime = (b: any): boolean =>
  !!b && !b.urgentUnclaimed && !b.urgentReq && !b.urgentRequestId && bookingOrigin(b) === 'direct';

const SERVICE_DETAIL: Record<string, string[]> = {
  'ניקיון רגיל': [
    'שטיפת רצפות וניגוב בכל חדרי הבית',
    'ניקוי אבק ממשטחים, רהיטים ופריטי דקורציה',
    'ניקוי חדרי רחצה ושירותים — אריחים, כיורים ואסלות',
    'סידור הבית — סדר כללי בחדרים',
  ],
  'ניקוי לפסח': [
    'ניקוי יסודי של כל פינות הבית',
    'בדיקה והסרת חמץ מכל הפינות',
    'חיטוי מגירות, מדפים וארונות',
    'ניקוי תנור, כיריים ומכשירי חשמל',
  ],
  'חלונות': [
    'שטיפת זגוגיות מבפנים ומבחוץ',
    'ניקוי מסגרות, שולי חלון וסורגים',
    'ייבוש ומיצוי ללא פסים',
  ],
  'שטיפת רכב': [
    'שטיפת חיצון הרכב בלחץ מים',
    'ניקוי פנים הרכב — ריפוד, שטיח ותא מטען',
    'ניקוי חלונות ושמשות מבפנים',
  ],
  'לאחר שיפוץ': [
    'פינוי פסולת, אבק בנייה וחומרי שיפוץ',
    'שטיפה עמוקה של כל הרצפות — פרקט, אריחים ושיש',
    'ניקוי חלונות ומסגרות — הסרת סיד וכתמי צבע',
    'ניקוי דלתות, משקופים וידיות',
    'ניקוי ארונות ומדפים מבפנים ומבחוץ',
    'ניקוי חדרי רחצה ושירותים — אריחים, כיורים ואסלות',
    'ניקוי מטבח — משטחי עבודה, כיור ורצפות',
    'ניקוי נקודות תאורה, שקעים ומתגים',
    'ניקוי סופי יסודי — הדירה מוכנה למגורים',
  ],
  'ניקיון משרדים': [
    'שטיפת רצפות ומשטחי עבודה',
    'פינוי פסולת ורענון פחים',
    'ניקוי חלונות וחלל המשרד',
    'חיטוי שירותים ומטבחון',
  ],
  'ניקיון אחרי אירוע': [
    'פינוי כלים, שיירי אוכל ופסולת',
    'שטיפת רצפות וניגוב משטחים',
    'סידור ופינוי כסאות ושולחנות',
    'החזרת הבית למצב רגיל',
  ],
  'מחסן ועליית גג': [
    'מיון וסידור תכולת המחסן',
    'שטיפה וניקוי הרצפה והקירות',
    'פינוי פסולת ופריטים ישנים לפי בחירת הלקוח',
  ],
  'סידורי בגדים וארונות': [
    'מיון בגדים לפי קטגוריות — עליון, תחתון, עונות',
    'סידור ארונות בצורה מסודרת ונגישה',
    'קיפול וסידור חולצות, מכנסיים ושמלות',
    'סידור גרביים ותחתונים בתאים ייעודיים',
    'ארגון מעילים, סוודרים ובגדי עונות',
    'מיון בגדים לתרומה / אחסון עונתי לפי בחירת הלקוח',
    'סידור אחיד ומרשים שנוח לשימוש יומיומי',
  ],
  'ניקוי חדר מדרגות': [
    'טאטוא ושטיפת המדרגות והפודסטים בכל הקומות',
    'ניגוב מעקות, דלתות, מתגים ונקודות תאורה',
    'ניקוי הלובי, דלת הכניסה ותיבות הדואר',
    'ניקוי חלונות חדר המדרגות',
  ],
};

const DAYS_KEYS = ['sun','mon','tue','wed','thu','fri','sat'] as const;

// Arabic dates come with right-to-left marks between the numbers, which turned
// 20/12/2026 into 2026/12/20 on the screen — every date drops them (\u200F).
const LOCALE_MAP: Record<string, string> = { he: 'he-IL', en: 'en-GB', ru: 'ru-RU', ar: 'ar-u-nu-latn', fr: 'fr-FR', hi: 'hi-IN', uk: 'uk-UA' };

/**
 * A booking date is a wall-clock day, not an instant.
 *
 * `new Date('2026-11-15')` parses a bare date as UTC midnight, so in any
 * negative-offset timezone it renders as the 14th — the day before the job. It
 * costs nothing in Israel and is wrong the moment anyone opens the app from the
 * Americas, which is the same class of bug as the busy windows.
 */
function dateOnly(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
}

function formatDate(iso: string, lang = 'he') {
  const d = dateOnly(iso);
  return d.toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\u200F/g, '');
}

function formatTime(iso: string, lang = 'he') {
  const d = new Date(iso);
  return d.toLocaleTimeString(LOCALE_MAP[lang] || 'he-IL', { hour: '2-digit', minute: '2-digit' });
}

function calcDuration(startIso: string, endIso: string): string {
  const diffMs = new Date(endIso).getTime() - new Date(startIso).getTime();
  const totalMins = Math.round(diffMs / 60000);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h === 0) return trNow('durMin', { m });
  if (m === 0) return trNow('durHour', { h });
  return trNow('durHourMin', { h, mm: String(m).padStart(2,'0') });
}

// ─── Main Screen ──────────────────────────────────────────────────────────────
/** Has this date and time (local, YYYY-MM-DD and HH:MM) already gone by? */
function slotIsPast(date: string, time: string): boolean {
  return new Date(`${date}T${time}`).getTime() <= Date.now();
}

export default function ProfileScreen() {
  const router = useRouter();

  // ─── Deleting the account ─────────────────────────────────────────────────
  const [deletingAccount, setDeletingAccount] = useState(false);
  const runDeleteAccount = async () => {
    setDeletingAccount(true);
    const r = await deleteMyAccount();
    setDeletingAccount(false);
    const tx = t as any;
    if (r === 'active') return Alert.alert('', tx.deleteAccountActive);
    if (r === 'failed') return Alert.alert(t.error, tx.deleteAccountFailed);
    await SecureStore.deleteItemAsync('remember_email').catch(() => {});
    await SecureStore.deleteItemAsync('remember_pass').catch(() => {});
    // The account is gone on the server; this device only forgets it.
    await signOutOfDevice().catch(() => {});
    // The visitor's home with nothing under it: this screen and the signed-in
    // home stayed mounted under a plain replace (lib/authRoute).
    toFront(router);
    Alert.alert('', tx.deleteAccountDone);
  };
  const confirmDeleteAccount = () => {
    const tx = t as any;
    Alert.alert(tx.deleteAccountTitle, tx.deleteAccountMsg, [
      { text: t.cancel, style: 'cancel' },
      { text: tx.deleteAccountBtn, style: 'destructive', onPress: () => {
        Alert.alert(tx.deleteAccountSure, '', [
          { text: t.cancel, style: 'cancel' },
          { text: tx.deleteAccountYes, style: 'destructive', onPress: () => { void runDeleteAccount(); } },
        ]);
      } },
    ]);
  };
  const { tab, requestId, section, acceptReqId, confirmBookingId, openBookingId } = useLocalSearchParams<{ tab?: string; requestId?: string; section?: string; acceptReqId?: string; confirmBookingId?: string; openBookingId?: string }>();
  const { t, lang, setLang, flipSide, isRTL } = useLanguage();
  const C = useAppColors();
  // How many rooms the home has, beside the hours wherever a job's facts are
  // shown (lib/rooms, 21.12.2026). Empty for a job without it.
  const rw = roomsWords(lang);
  const roomsTagOf = (x: any): string => { const r = roomsOf(x?.rooms); return r ? rw.tag(r) : ''; };
  const s = rtlRows(createS(C), isRTL, ['phoneToggleRow', 'bookingTop', 'bookingDetails', 'timesRow', 'ratedRow', 'referralCodeRow', 'chatAudioBubble', 'reportBtn']);
  const ep = rtlRows(createEP(C), isRTL, ['pfGrid']);
  const insets = useSafeAreaInsets();
  const [a11yOpen, setA11yOpen] = useState(false);

  const uid    = auth.currentUser?.uid || '';

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) router.back(); else router.replace('/home');
      return true;
    });
    return () => sub.remove();
  }, []);

  // Auto-open section from drawer deep-link
  useEffect(() => {
    if (section === 'history' || section === 'active') setBookingsTab(section);
  }, [section]);

  const [userName,     setUserName]     = useState('');
  const [userEmail,    setUserEmail]    = useState('');
  const [userRole,     setUserRole]     = useState('');
  const [photoB64,     setPhotoB64]     = useState<string | null>(null);
  const [workAreas,    setWorkAreas]    = useState<string[]>([]);
  const [areasSaved,   setAreasSaved]   = useState(false);
  const [availability, setAvailability] = useState<Record<string, { active: boolean; start: number; end: number }>>({});
  const [availabilitySet, setAvailabilitySet] = useState(false);
  const [availSaved,   setAvailSaved]   = useState(false);
  const [showPhone,    setShowPhone]    = useState(true);
  // null until the profile document has answered: see the status card.
  const [isAvailable,  setIsAvailable]  = useState<boolean | null>(null);
  // The provider's own rating, as clients see it; null until the profile answered.
  const [myRating,     setMyRating]     = useState<{ rating: number; count: number } | null>(null);
  // What the history window can say: its list is empty until the first snapshot.
  const [clientBksState,  setClientBksState]  = useState<'loading' | 'ready' | 'failed'>('loading');
  const [cleanerBksState, setCleanerBksState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [bookings,     setBookings]     = useState<any[]>([]);
  const [incomingBks,  setIncomingBks]  = useState<any[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [uploading,    setUploading]    = useState(false);
  // The rating window and the payment sheet, on one of the client's own bookings
  // (23.12.2026): lib/RateWindow, lib/PaySheet. The booking as it was when they
  // opened — it may move to the history under them; they are given it as it is now
  // (lib/liveJob).
  const [rateTarget,   setRateTarget]   = useState<any>(null);
  const [payTarget,    setPayTarget]    = useState<any>(null);
  // "סימנו ששילמת", "הדירוג נשלח": a few seconds, as on the home screen.
  const [note,         setNote]         = useState('');
  // "Book her again?" after a good rating (lib/RebookOffer), once that window has gone.
  const [rebookOffer,  setRebookOffer]  = useState<any>(null);
  const [portfolio,    setPortfolio]    = useState<string[]>([]);
  const [idVerified,   setIdVerified]   = useState(false);
  const [idSubmitted,  setIdSubmitted]  = useState(false);
  const [userPhone,    setUserPhone]    = useState('');
  // null = עוד לא ידוע. היה useState(true), כלומר "יש טוקן" נוחש לפני
  // שהמסמך הגיע — ואם הקריאה נכשלה הכפתור נשאר ירוק וכתוב עליו "כבה"
  // למשתמש שאין לו טוקן בכלל. אותו דפוס בדיוק כמו role שנוחש כ-client.
  // שעון מתקתק, לא Date.now() בתוך רנדור. ראה lib/useNow.
  const nowMs = useNow();
  // מגן סדר למיזוג האסינכרוני של הכתובות: בלעדיו מיזוג איטי של snapshot ישן
  // נחת אחרי חדש יותר והחזיר סטטוס ישן לרשימה.
  const detailsSeqRef = useRef({ client: 0, cleaner: 0 });
  const [hasPushToken,     setHasPushToken]     = useState<boolean | null>(null);
  const [pushToggleLoading, setPushToggleLoading] = useState(false);
  // A provider's alerts outside her working hours (users.pushOffHours, Ofek
  // 29.11.2026): null until her profile is read — never a guessed default.
  const [pushOffHours, setPushOffHours] = useState<boolean | null>(null);
  const [offHoursSaving, setOffHoursSaving] = useState(false);
  const [calGranted, setCalGranted] = useState(false);
  // "Add to calendar" on a confirmed card only while the app has no calendar
  // access: with it every booking goes in by itself (Ofek 18.12.2026).
  const calAccess = useCalendarAccess();
  useEffect(() => { if (calAccess) setCalGranted(calAccess === 'granted'); }, [calAccess]);
  const [calToggleLoading, setCalToggleLoading] = useState(false);
  const [availOpen,        setAvailOpen]        = useState(false); // collapsible זמינות — סגור כברירת מחדל
  const [availableDates,   setAvailableDates]   = useState<string[]>([]); // תאריכים זמינים — YYYY-MM-DD
  const [calMonth,         setCalMonth]         = useState(new Date()); // חודש מוצג בלוח
  const [portfolioSaved,   setPortfolioSaved]   = useState(false); // סימן שמור אחרי העלאת תמונה
  // One change to the gallery at a time: each builds on the server's list, and
  // that list only moves once the previous save has landed.
  const [portfolioBusy,    setPortfolioBusy]    = useState(false);
  const portfolioBusyRef = useRef(false);
  // "On my way": one "yes" at a time — a fast double tap stacked two dialogs,
  // and two yeses wrote twice and pushed the client twice (review 12.12.2026).
  const onWayBusyRef = useRef(false);

  // ── כתובות שמורות (לקוח) ───────────────────────────────────────────────
  // Shared with the booking form and stored on the user document — this
  // screen used to keep its own flatter copy under the same SecureStore key,
  // so the two overwrote each other's shape. See lib/savedAddresses.ts.
  type SavedAddr = SavedAddress;
  const [savedAddrs, setSavedAddrs] = useState<SavedAddr[]>([]);
  const [newAddrInput, setNewAddrInput] = useState('');

  const loadAddrs = async () => {
    setSavedAddrs(await getSavedAddresses());
  };

  // The list could not be read or written (lib/savedAddresses): nothing of it
  // was changed, and it is said (24.12.2026).
  const addrNotSaved = () => Alert.alert('', (t as any).saveFailedMsg ?? 'השמירה נכשלה. נסה/י שוב.');

  const handleSetPrimary = async (id: string) => {
    if (!(await setPrimaryAddress(id))) return addrNotSaved();
    await loadAddrs();
  };

  const handleDeleteAddr = async (id: string) => {
    if (!(await deleteAddressById(id))) return addrNotSaved();
    await loadAddrs();
  };

  const handleAddAddr = async () => {
    const trimmed = newAddrInput.trim();
    if (!trimmed || trimmed.length < 5) return Alert.alert(t.error, t.addressTooShort);
    if (savedAddrs.length >= 5) return Alert.alert('', t.maxAddressesReached);
    const exists = savedAddrs.find(a => a.address === trimmed);
    if (exists) { setNewAddrInput(''); return; }
    if (!(await upsertAddress(trimmed))) return addrNotSaved();
    await loadAddrs();
    setNewAddrInput('');
  };

  // Tabs (cleaner): 'bookings' | 'schedule' | 'profile' | 'urgent'
  const [activeTab,    setActiveTab]    = useState<'bookings' | 'schedule' | 'profile' | 'urgent'>('bookings');

  // פתח לשונית urgent אם הגיע מקישור וואצאפ
  useEffect(() => {
    if (tab === 'urgent') setActiveTab('urgent');
  }, [tab]);

  // אישור אוטומטי של בקשה דחופה כשמגיעים מפופ-אפ "אשר ניקיון" (מסך הבית)
  // הערה: ה-effect עצמו מוגדר מתחת להכרזת urgentRequests (אחרת TDZ)
  const autoAcceptedRef = useRef<string>('');

  // הצג מודל אישור הזמנה — כולל הזמנות חדשות שמגיעות בזמן אמת
  useEffect(() => {
    if (!userRole || userRole !== 'cleaner') return;
    const todayStr = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; })();
    const nowMs = Date.now();
    const pendingBks = incomingBks.filter((b: any) => b.status === 'pending' && (!b.bookingDate || b.bookingDate >= todayStr));
    // מסמנים את כל הממתינות כ"הוצגו" כדי שלא יקפצו שוב; קופצים אוטומטית רק להזמנה חדשה ממש (נוצרה ב-5 הדקות האחרונות)
    const fresh = pendingBks.filter((b: any) => !SHOWN_PENDING.has(b.id) && b.createdAt && (nowMs - new Date(b.createdAt).getTime()) < 5 * 60 * 1000);
    pendingBks.forEach((b: any) => SHOWN_PENDING.add(b.id));
    if (fresh.length > 0) {
      const pick = fresh.sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
      setPendingConfirmBooking(pick);
      // This runs on the raw snapshot, before the private half is folded in, and
      // it marks every pending id as shown — so a second pass never came. The
      // modal showed no address and approving wrote a calendar event without one.
      if (!pick.address) {
        fetchBookingDetails(pick.id)
          .then(d => setPendingConfirmBooking((cur: any) => (cur?.id === pick.id ? { ...cur, ...d } : cur)))
          .catch(err => logError('profile:pendingDetails', err));
      }
    }
  }, [incomingBks, userRole]);

  // The booking on the confirm sheet stopped waiting: the client cancelled it,
  // or it was approved or turned down on another device. Close the sheet rather
  // than leave "אשר הזמנה" on a booking that can no longer be approved — the
  // same as the home screen's new-booking popup (12.12.2026). An urgent request
  // not yet claimed is not in incomingBks, and stays.
  useEffect(() => {
    setPendingConfirmBooking((cur: any) => {
      if (!cur || cur.urgentUnclaimed) return cur;
      const live = incomingBks.find((b: any) => b.id === cur.id);
      if (live && live.status && live.status !== 'pending') return null;
      // Gone from her list altogether: a board job she handed back on another
      // device (cleanerId cleared). "אשר הזמנה" there was refused with a bare
      // error (review 12.12.2026).
      if (!live && cleanerBksState === 'ready') return null;
      // The town, filled in by the client's screen while the sheet is open
      // (lib/bookingDetails healJobTown): shown now, not on the next opening.
      if (live?.addrCity && live.addrCity !== cur.addrCity) return { ...cur, addrCity: live.addrCity };
      return cur;
    });
  }, [incomingBks, cleanerBksState]);

  // Tapped a "new booking" push → open the confirm modal for THAT booking,
  // regardless of how old it is (the auto-popup above only covers the last 5 min).
  const confirmFromPushRef = useRef<string>('');
  useEffect(() => {
    if (!confirmBookingId || confirmFromPushRef.current === confirmBookingId) return;
    const bk = incomingBks.find((b: any) => b.id === confirmBookingId);
    if (!bk) return;   // wait until the bookings list has loaded
    confirmFromPushRef.current = confirmBookingId as string;
    setActiveTab('bookings');
    if (bk.status === 'pending') setPendingConfirmBooking(bk);
  }, [confirmBookingId, incomingBks]);

  // A board job he took and did not approve in time went back to the board, by
  // the server: it left this list with no word (24.12.2026). Said once; not for
  // one he gave back himself (lib/heldReleased).
  const heldRef = useRef<HeldJob[]>([]);
  useEffect(() => {
    if (cleanerBksState !== 'ready') return;
    const gone = heldGone(heldRef.current, incomingBks);
    heldRef.current = heldJobs(incomingBks);
    gone.forEach((id) => {
      getDoc(doc(db, 'bookings', id))
        .then((snap) => { if (isBackOnBoard(snap.data() as any)) setNote(trNow('heldReleased')); })
        .catch(() => { /* taken by another meanwhile, or no reception: nothing to say */ });
    });
  }, [incomingBks, cleanerBksState]);

  // `openBookingId`, from a push about one booking ("no answer yet", "no answer in
  // time", 24.12.2026): the list it is in by now, on its card, marked for a
  // moment. As the website's `&booking=<id>`.
  const [flashId, setFlashId] = useState('');
  const wantedShown = useRef('');
  const wanted = openBookingId ? [...bookings, ...incomingBks].find((b: any) => b.id === openBookingId) : undefined;
  useEffect(() => {
    if (!wanted || wantedShown.current === wanted.id) return;
    wantedShown.current = wanted.id;
    setBookingsTab(bookingTabs([wanted], (b: any) => pastAndOver(b) || unansweredPast(b)).history.length ? 'history' : 'active');
    setFlashId(wanted.id);
    const off = setTimeout(() => setFlashId(''), 4000);
    return () => clearTimeout(off);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted?.id]);

  // Urgent requests
  const [urgentRequests, setUrgentRequests] = useState<any[]>([]);

  // פתיחת פרטי בקשה דחופה כשמגיעים מפוש — בדיקה ישירה של סטטוס הבקשה
  useEffect(() => {
    if (!acceptReqId || autoAcceptedRef.current === acceptReqId) return;
    autoAcceptedRef.current = acceptReqId as string;
    (async () => {
      try {
        // The push may be for a request its client has since edited: that one
        // was withdrawn — and a withdrawn request is not readable here — and a
        // corrected one, listing it in `editChain`, took its place. Same
        // request, new details: the alert opens the current version.
        let snap: any = null;
        try { snap = await getDoc(doc(db, 'urgentRequests', acceptReqId as string)); } catch (_) { snap = null; }
        if (!snap?.exists() || snap.data()?.status !== 'open') {
          try {
            // The open requests are few (each lives two hours) and this is the
            // query every board already runs, so it needs no index of its own.
            const open = await getDocs(query(collection(db, 'urgentRequests'), where('status', '==', 'open')));
            const next = open.docs.find(d => {
              const chain = (d.data() as any)?.editChain;
              return Array.isArray(chain) && chain.includes(acceptReqId);
            });
            if (next) snap = next;
          } catch (err) { logError('profile:urgentEdited', err); }
        }
        setAcceptOverlay(false);
        // Not readable (another cleaner holds it, or its client withdrew it) or
        // deleted, and nothing took its place: say so. It used to clear the
        // overlay and show nothing at all.
        if (!snap || !snap.exists()) {
          Alert.alert('', (t as any).urgentAlreadyTakenInApp ?? 'ההזמנה הדחופה כבר נלקחה על ידי נותן שירות אחר/ת. הישאר/י זמין/ה — הבאה בדרך');
          return;
        }
        const data: any = snap.data();
        const st = data?.status;
        // הבקשה עדיין פתוחה — פותחים את פרטי ההזמנה (אישור/דחייה)
        if (snap.exists() && st === 'open') {
          setActiveTab('urgent');
          handleAcceptUrgent({ ...data, id: snap.id });
          return;
        }
        // אני זה שכבר תפס/תי — פשוט לפרופיל, בלי הודעת "נלקחה"
        if (snap.exists() && st === 'taken' && data?.takenByUid === uid) {
          setActiveTab('bookings');
          return;
        }
        // הבקשה אינה זמינה (נלקחה ע"י אחר/בוטלה/פגה) — הודעה בתוך האפליקציה
        Alert.alert('', (t as any).urgentAlreadyTakenInApp ?? 'ההזמנה הדחופה כבר נלקחה על ידי נותן שירות אחר/ת. הישאר/י זמין/ה — הבאה בדרך!');
      } catch (_) { setAcceptOverlay(false); }
    })();
  }, [acceptReqId]);

  // מודאל אישור הזמנה — מוכרז כאן (לפני האפקטים שמשתמשים בו)
  const [pendingConfirmBooking, setPendingConfirmBooking] = useState<any>(null);
  // Her hours, for the visits of a regular cleaning she is asked to approve:
  // the dates she already has work on are shown struck out (lib/SeriesUI).
  const seriesBusy = useOwnBusyWindows(uid, !!pendingConfirmBooking && isRecurring(pendingConfirmBooking.recurring));

  // מסך טעינה שמכסה את הפרופיל כשמגיעים מפוש דחוף — עד שמסך האישור נפתח
  // אתחול מיידי מ-acceptReqId — מונע פלאש של פריים אחד לפני שה-overlay נדלק
  const [acceptOverlay, setAcceptOverlay] = useState(!!acceptReqId);
  useEffect(() => { if (acceptReqId) setAcceptOverlay(true); }, [acceptReqId]);
  useEffect(() => { if (pendingConfirmBooking) setAcceptOverlay(false); }, [pendingConfirmBooking]);
  useEffect(() => {
    if (!acceptOverlay) return;
    const tm = setTimeout(() => setAcceptOverlay(false), 7000); // בטיחות — אם הבקשה נתפסה/לא נמצאה
    return () => clearTimeout(tm);
  }, [acceptOverlay]);

  // מאזין בזמן-אמת: אם מנקה אחר תפס את הבקשה הדחופה בזמן שאני במסך האישור — סמן "נלקחה"
  const [urgentTakenByOther, setUrgentTakenByOther] = useState(false);
  useEffect(() => {
    const pcb = pendingConfirmBooking;
    setUrgentTakenByOther(false);
    // מנוי לכל הזמנה דחופה שעדיין לא אושרה על ידי המנקה (יש לה urgentRequestId)
    if (!pcb?.urgentRequestId || pcb?.status === 'confirmed') return;
    // באנר "נלקחה" רק אם מנקה אחר (לא אני) תפס. אם אני תפסתי — המסך ממילא נסגר.
    const unsub = onSnapshot(doc(db, 'urgentRequests', pcb.urgentRequestId), (snap) => {
      const d: any = snap.data();
      if (snap.exists() && d?.status && d.status !== 'open' && d.takenByUid && d.takenByUid !== uid) {
        setUrgentTakenByOther(true);
      }
    }, () => {});
    return () => unsub();
  }, [pendingConfirmBooking?.id, pendingConfirmBooking?.urgentRequestId]);

  // Active booking detail modal (client tap)
  const [activeBookingDetail, setActiveBookingDetail] = useState<any>(null);

  // Booking history modal (client)
  const [bookingsTab, setBookingsTab] = useState<'active' | 'history'>(section === 'history' ? 'history' : 'active');
  // Opened from the menu's "הזמנות פעילות": the bookings alone, see the screen.
  const bookingsOnly = section === 'active' || section === 'history';

  // Pending booking confirmation modal (pendingConfirmBooking הוכרז למעלה, לפני האפקטים שמשתמשים בו)
  const [confirmedBookingView,  setConfirmedBookingView]  = useState<any>(null);
  const [confirmChatMsgs,       setConfirmChatMsgs]       = useState<any[]>([]);
  const [confirmChatInput,      setConfirmChatInput]      = useState('');
  const confirmChatScrollRef = useRef<FlatList>(null);
  const confirmChatUnsubRef  = useRef<(() => void) | null>(null);

  // צ'אט במסך הזמנה מאושרת
  useEffect(() => {
    if (confirmChatUnsubRef.current) { confirmChatUnsubRef.current(); confirmChatUnsubRef.current = null; }
    if (!confirmedBookingView) { setConfirmChatMsgs([]); return; }
    const myUid = uid;
    const clientUid = confirmedBookingView.clientUid;
    if (!myUid || !clientUid) return;
    const chatId = [myUid, clientUid].sort().join('_');
    const q = query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'asc'));
    confirmChatUnsubRef.current = onSnapshot(q, snap => {
      const msgs = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      setConfirmChatMsgs(msgs);
      setTimeout(() => confirmChatScrollRef.current?.scrollToEnd({ animated: true }), 80);
    }, () => {});
    return () => { if (confirmChatUnsubRef.current) confirmChatUnsubRef.current(); };
  }, [confirmedBookingView]);

  const sendConfirmChat = async () => {
    const msg = confirmChatInput.trim();
    if (!msg || !confirmedBookingView) return;
    const myUid = uid;
    const clientUid = confirmedBookingView.clientUid;
    const chatId = [myUid, clientUid].sort().join('_');
    setConfirmChatInput('');
    try {
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        text: msg, from: 'cleaner', fromUid: myUid,
        createdAt: new Date().toISOString(),
      });
      // As every other send: sorted participants, the unread mark added rather
      // than replacing the list, un-hidden for a client who had hidden the
      // thread, and a push. Without the push "I'm 10 minutes late" from this
      // screen reached nobody (review 20.12.2026).
      await setDoc(doc(db, 'chats', chatId), {
        participants: [myUid, clientUid].sort(),
        lastMessage: msg, lastMessageAt: new Date().toISOString(),
        lastSenderUid: myUid,
        unreadBy: arrayUnion(clientUid), deletedFor: [],
      }, { merge: true });
      void notify({ event: 'message', chatId });
    } catch (err) {
      // Not sent: the text comes back and she is told, as in messages.tsx.
      logError('profile:write', err);
      setConfirmChatInput(msg);
      Alert.alert('', trNow(notSavedText(err) || 'msgNotSent'));
    }
  };


  // ── מצב מקלדת (כדי לצמצם רווח מתחת לכפתורים כשהמקלדת פתוחה) ──
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const sh = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hd = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { sh.remove(); hd.remove(); };
  }, []);

  // ── צ'אט לפני אישור הזמנה ──
  // With the client they came from: the next waiting booking opened on the
  // last client's messages for a moment, under its own chat id.
  const [pendingChat,          setPendingChat]          = useState<{ clientUid: string; list: any[] }>({ clientUid: '', list: NO_MESSAGES });
  const pendingChatMsgs = pendingChat.clientUid === (pendingConfirmBooking?.clientUid ?? '') ? pendingChat.list : NO_MESSAGES;
  // What is being typed belongs to the client on screen: with the next one the
  // line is empty (24.12.2026). The same in the chat below.
  const [pendingDraft,         setPendingDraft]          = useState({ to: '', text: '' });
  const pendingTo = String(pendingConfirmBooking?.clientUid ?? '');
  const pendingChatInput = pendingDraft.to === pendingTo ? pendingDraft.text : '';
  const setPendingChatInput = (text: string) => setPendingDraft({ to: pendingTo, text });
  const [showPendingTimeChange,setShowPendingTimeChange] = useState(false);

  const [pendingPickerDate,    setPendingPickerDate]     = useState(new Date());
  const [showDatePicker,       setShowDatePicker]        = useState(false);
  const [showTimePicker,       setShowTimePicker]        = useState(false);
  const pendingChatScrollRef   = useRef<FlatList>(null);
  const pendingChatUnsubRef    = useRef<(() => void) | null>(null);
  const pendingStick = useStickToEnd(pendingChatScrollRef, `${pendingConfirmBooking?.clientUid ?? ''}:${pendingChatMsgs.length}`);

  useEffect(() => {
    if (pendingChatUnsubRef.current) { pendingChatUnsubRef.current(); pendingChatUnsubRef.current = null; }
    if (!pendingConfirmBooking) { setPendingChat({ clientUid: '', list: NO_MESSAGES }); setShowPendingTimeChange(false); return; }
    const clientUid = pendingConfirmBooking.clientUid;
    if (!uid || !clientUid) return;
    const chatId = [uid, clientUid].sort().join('_');
    // point the shared image/voice senders at this client so the modal's
    // 📷/🎤 buttons write to the same chat
    // A chat left open under this screen closes. It used to stay, quietly
    // pointed at the new client: what was typed or recorded for the client
    // she was talking to went to this one, and on iOS it hid this screen.
    setChatOpen(false);
    setChatClientUid(clientUid);
    setChatClientName(pendingConfirmBooking.clientName || t.clientWord);
    const q = query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'asc'));
    let had = 0;
    pendingChatUnsubRef.current = onSnapshot(q, { includeMetadataChanges: true }, snap => {
      const msgs = snap.docs.map(d => ({ ...d.data(), id: d.id, pending: d.metadata.hasPendingWrites }));
      setPendingChat({ clientUid, list: msgs });
      // An answer that only says "it was sent" moves nothing (lib/ChatWaiting).
      if (msgs.length > had) setTimeout(() => toEnd(pendingChatScrollRef.current), 80);
      had = msgs.length;
    }, () => {});
    return () => { if (pendingChatUnsubRef.current) pendingChatUnsubRef.current(); };
  }, [pendingConfirmBooking]);

  const sendPendingChat = async (overrideText?: string) => {
    const msg = (overrideText ?? pendingChatInput).trim();
    if (!msg || !pendingConfirmBooking) return;
    const clientUid = pendingConfirmBooking.clientUid;
    const chatId = [uid, clientUid].sort().join('_');
    if (!overrideText) setPendingChatInput('');
    try {
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        text: msg, from: 'cleaner', fromUid: uid,
        createdAt: new Date().toISOString(),
      });
      // Like every other send (home.tsx sendInlineChat): sorted participants,
      // un-hidden for a client who had hidden the thread, and a push. Without
      // the push a "how about 12:00 instead?" before approval reached nobody
      // until the client happened to open the chat (audit 22.11.2026).
      await setDoc(doc(db, 'chats', chatId), {
        participants: [uid, clientUid].sort(),
        lastMessage: msg, lastMessageAt: new Date().toISOString(),
        lastSenderUid: uid,
        unreadBy: arrayUnion(clientUid), deletedFor: [],
      }, { merge: true });
      void notify({ event: 'message', chatId });
    } catch (err) {
      // Not sent: the text comes back and she is told (review 20.12.2026).
      logError('profile:write', err);
      // To that client's line, and not over what was typed since.
      if (!overrideText) setPendingDraft(d => (d.to === clientUid && d.text.trim() ? d : { to: clientUid, text: msg }));
      Alert.alert('', trNow(notSavedText(err) || 'msgNotSent'));
    }
  };

  // The panel only writes to the client: approving is always for the day and
  // hour the client ordered, which the button names (24.12.2026). It opens on
  // them — it stood on the minute this screen was opened, and a provider who
  // changed the hour alone proposed today.
  const openTimeChange = () => {
    if (showPendingTimeChange) { setShowPendingTimeChange(false); return; }
    const booked = new Date(`${pendingConfirmBooking?.bookingDate}T${pendingConfirmBooking?.startTime}`);
    setPendingPickerDate(isNaN(booked.getTime()) ? new Date() : booked);
    setShowDatePicker(false); setShowTimePicker(false);
    setShowPendingTimeChange(true);
  };
  const suggestTimeChange = async () => {
    if (pendingPickerDate.getTime() <= Date.now()) { Alert.alert('', t.pastTimeError); return; }
    const datePart = pendingPickerDate.toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\u200F/g, '');
    const timePart = pendingPickerDate.toLocaleTimeString(LOCALE_MAP[lang] || 'he-IL', { hour: '2-digit', minute: '2-digit' });
    const msg = trNow('timeProposalMsg', { date: datePart, time: timePart });
    setShowPendingTimeChange(false);
    await sendPendingChat(msg);
  };

  // Edit profile modal
  const [editOpen,         setEditOpen]         = useState(false);
  const [editName,         setEditName]         = useState('');
  const [editCity,         setEditCity]         = useState('');
  // The town is stored in Hebrew and written here in the reader's language.
  const townRef = useRef({ stored: '', shown: '' });
  const townToSave = () => { const v = editCity.trim(); return v === townRef.current.shown ? townRef.current.stored : townInHebrew(v); };
  // כתובת מלאה ללקוח
  const [editStreet,       setEditStreet]       = useState('');
  const [editFloor,        setEditFloor]        = useState('');
  const [editApt,          setEditApt]          = useState('');
  const [editAddrPrivate,  setEditAddrPrivate]  = useState(false);
  const [editPhone,        setEditPhone]        = useState('');
  const [editBio,          setEditBio]          = useState('');
  const [editTypes,        setEditTypes]        = useState<string[]>([]);
  const [editPayment,      setEditPayment]      = useState<string[]>([]);
  const [editWorkAreas,    setEditWorkAreas]    = useState<string[]>([]);
  const [editBringSupplies,setEditBringSupplies]= useState(true);
  const [editIsMobile,     setEditIsMobile]     = useState(true);
  // נתוני הרשמה נוספים — גיל, אזרחות, ניסיון, מרחק הגעה
  const [editAge,          setEditAge]          = useState('');
  const [editCitizenship,  setEditCitizenship]  = useState('');
  const [editExperience,   setEditExperience]   = useState('');
  const [editMaxDistance,  setEditMaxDistance]  = useState('');
  const [editLanguages,    setEditLanguages]    = useState<string[]>([]);
  const [editCleanerAddress, setEditCleanerAddress] = useState('');
  const [editServicePricing,setEditServicePricing]= useState<Record<string,string>>({});
  // What the form opened with, from the server: what is saved is what differs
  // from it (lib/profileEdit, 24.12.2026). Null: nothing was loaded.
  const editOpenedRef = useRef<{
    fields: Record<string, unknown>; phone: string; city: string;
    types: string[]; prices: Record<string, string>; at: { lat?: unknown; lng?: unknown }; unsure?: unknown;
  } | null>(null);
  const loadedAddressRef = useRef('');
  // The town's own field, as in the sign-up form (lib/homeTown).
  const [askTown, setAskTown] = useState(false);
  const [homeTownField, setHomeTownField] = useState('');
  const [editSaving,       setEditSaving]       = useState(false);
  const [editOpening,      setEditOpening]      = useState(false);
  // Payment details (cleaner), as the edit form holds them (lib/PayDetailsFields).
  // Kept with what the form opened with: only what she changed is saved.
  const [payOpened,        setPayOpened]        = useState<PayForm>(NO_PAY_DETAILS);
  const [payForm,          setPayForm]          = useState<PayForm>(NO_PAY_DETAILS);
  const [payChecked,       setPayChecked]       = useState(false);
  const editScrollRef = useRef<ScrollView>(null);
  const editPayY = useRef(0);
  // Opened from "add details": the form stands on the payment buttons.
  const editToPayRef = useRef(false);
  const showEditPay = () => editScrollRef.current?.scrollTo({ y: Math.max(0, editPayY.current - 12), animated: false });
  const [referralCode,       setReferralCode]       = useState('');
  // Her saved payment details; null until her own profile was read — a card must
  // not ask her for details she has given (nothing is guessed, 23.12.2026).
  const [myPay, setMyPay] = useState<PayForm | null>(null);
  const [myWays, setMyWays] = useState<unknown>(null);
  const {
    bitPhone: cleanerBitPhone, payboxLink: cleanerPayboxLink, bankName: cleanerBankName,
    bankNum: cleanerBankNum, bankBranch: cleanerBankBranch, bankAccount: cleanerBankAccount,
  } = myPay ?? NO_PAY_DETAILS;
  // Payment sheet (after end cleaning)
  const [paySheetOpen,     setPaySheetOpen]     = useState(false);
  const [paySheetAmount,   setPaySheetAmount]   = useState(0);
  const [paySheetClientPhone, setPaySheetClientPhone] = useState('');
  const [paySheetClientName,  setPaySheetClientName]  = useState('');
  const [paySheetTab,      setPaySheetTab]      = useState<'bit'|'paybox'|'bank'>('bit');
  const [payCopied,        setPayCopied]        = useState('');

  // Chat from cleaner side
  const [chatClientUid, setChatClientUid] = useState('');
  const [chatClientName,setChatClientName]= useState('');
  const [chatMessages,  setChatMessages]  = useState<any[]>([]);
  const [chatDraft,     setChatDraft]     = useState({ to: '', text: '' });
  const chatInput = chatDraft.to === chatClientUid ? chatDraft.text : '';
  const setChatInput = (text: string) => setChatDraft({ to: chatClientUid, text });
  const [chatOpen,      setChatOpen]      = useState(false);
  const chatScrollRef = useRef<ScrollView>(null);
  const chatStick = useStickToEnd(chatScrollRef, `${chatClientUid}:${chatMessages.length}`);
  const chatUnsubRef  = useRef<(() => void) | null>(null);
  // Voice recording (cleaner chat)
  const [chatPlayingId,    setChatPlayingId]    = useState<string | null>(null);
  const [chatViewerUri,    setChatViewerUri]    = useState<string | null>(null);
  const chatSoundRef = useRef<any>(null);

  // Photo viewer
  const [photoViewerUris, setPhotoViewerUris] = useState<string[]>([]);
  const [photoViewerIdx,  setPhotoViewerIdx]  = useState(0);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);

  // Report
  const [reportOpen,    setReportOpen]    = useState(false);
  const [reportType,    setReportType]    = useState<'bug' | 'cleaner' | 'client'>('bug');
  const [reportTarget,  setReportTarget]  = useState('');
  const [reportDesc,    setReportDesc]    = useState('');
  const [reportSending, setReportSending] = useState(false);

  // Insurance
  const [insuranceOpen,    setInsuranceOpen]    = useState(false);
  const [insuranceMsg,     setInsuranceMsg]     = useState('');
  const [insuranceSending, setInsuranceSending] = useState(false);
  const [insuranceSent,    setInsuranceSent]    = useState(false);

  // The support address, the one the terms give for reports (1.5, 15.5) —
  // not a private one: every report opened the user's mail app addressed to
  // the owner's own inbox (review 20.12.2026).
  const ADMIN_EMAIL = 'cleantouchapp@gmail.com';

  const handleSendReport = async () => {
    if (!reportDesc.trim()) return;
    setReportSending(true);
    try {
      // שמירה ב-Firestore
      const sent = await addDoc(collection(db, 'reports'), {
        type: reportType,
        target: reportTarget.trim(),
        description: reportDesc.trim(),
        reportedBy: uid,
        createdAt: new Date().toISOString(),
        resolved: false,
      });
      // The admins are told that one is waiting (24.12.2026).
      void notify({ event: 'report_filed', reportId: sent.id });

      // שליחת אימייל לאדמין
      const typeLabel = reportType === 'bug' ? 'באג' : reportType === 'cleaner' ? 'דיווח על נותן שירות' : 'דיווח על לקוח';
      const subject = encodeURIComponent(`דיווח חדש — ${typeLabel}`);
      const body = encodeURIComponent(
        `סוג: ${typeLabel}\nיעד: ${reportTarget.trim() || 'לא צוין'}\nתיאור: ${reportDesc.trim()}\n\nמשתמש: ${uid}\nתאריך: ${new Date().toLocaleString(LOCALE_MAP[lang] || 'he-IL')}`
      );
      Linking.openURL(`mailto:${ADMIN_EMAIL}?subject=${subject}&body=${body}`).catch(() => {});

      Alert.alert('', t.reportSuccess);
      setReportOpen(false);
      setReportTarget('');
      setReportDesc('');
    } catch (_) {
      Alert.alert(t.error, t.reportSendError);
    } finally {
      setReportSending(false);
    }
  };

  const handleInsuranceSubmit = async () => {
    if (!insuranceMsg.trim()) return;
    setInsuranceSending(true);
    try {
      const lastBooking = bookings[0];
      // As text (23.12.2026): the rules take a claim only with text where the
      // admin screen prints text (firestore.rules, insuranceRequests). A phone
      // an older profile holds as a number, or a provider's name written as
      // one on the booking, would have had the whole claim refused.
      await addDoc(collection(db, 'insuranceRequests'), {
        clientUid: uid,
        clientName: String(userName ?? ''),
        clientPhone: String(userPhone ?? ''),
        message: insuranceMsg.trim(),
        bookingId: lastBooking?.id || '',
        bookingDate: String(lastBooking?.bookingDate || ''),
        cleanerName: String(lastBooking?.cleanerName || ''),
        createdAt: new Date().toISOString(),
        status: 'pending',
      });
      setInsuranceSent(true);
    } catch (_) {
      Alert.alert(t.error, t.insuranceRequestError);
    } finally {
      setInsuranceSending(false);
    }
  };

  /** `toPay`: from "add details" — the form opens on the payment buttons. */
  const openEditProfile = async (toPay = false) => {
    if (editOpening) return;
    setEditOpening(true);
    try {
      // Both halves, and from the server: the address, phone and bank fields live
      // in the private one, and a form filled from this phone's copy, or not at
      // all, saved blanks over the real ones.
      const d = await ownProfileFromServer(uid);
      if (!d) { Alert.alert('', (t as any).roleNotLoadedYet ?? 'הפרופיל עדיין נטען. נסה שוב בעוד רגע.'); return; }
      // Whose form this is, by that same answer and never by a guess.
      const forCleaner = d.role === 'cleaner';
      setUserRole(d.role || '');
      townRef.current = { stored: d.city || '', shown: townShown(d.city, t.cities as any) };
      const form: EditForm = {
        name: d.name || '', phone: d.phone || '', city: d.city || '',
        street: d.street || '', floor: d.floor || '',
        // Both spellings, as the website reads them: registration (app and site)
        // writes apartment / isPrivateHouse, this form apt / isPrivate. Reading
        // only the second opened a registered client's flat number blank, and
        // saving rebuilt her address without it (audit 22.11.2026).
        apt: d.apt || d.apartment || '',
        isPrivate: d.isPrivate ?? d.isPrivateHouse ?? false,
        bio: d.bio || '', types: d.types || [], payment: d.payment || [], workAreas: d.workAreas || [],
        languages: normalizeLanguages(d.languages),
        bringSupplies: d.bringSupplies !== false, isMobile: d.isMobile !== false,
        age: d.age ? String(d.age) : '', citizenship: d.citizenship || '',
        experience: d.experience != null ? String(d.experience) : '',
        // A stored 999 ("no limit" from older sign-ups) is past the validator's
        // 200 and refused every later save, whatever she had changed. Shown as
        // the ceiling it means.
        maxDistance: d.maxDistance != null ? String(Math.min(Number(d.maxDistance) || 0, 200) || d.maxDistance) : '',
        cleanerAddress: String(d.cleanerAddress || ''),
      };
      setEditName(form.name); setEditPhone(form.phone);
      setEditCity(townRef.current.shown);
      setEditStreet(form.street); setEditFloor(form.floor); setEditApt(form.apt); setEditAddrPrivate(form.isPrivate);
      setEditBio(form.bio); setEditTypes(form.types); setEditPayment(form.payment); setEditWorkAreas(form.workAreas);
      setEditBringSupplies(form.bringSupplies); setEditIsMobile(form.isMobile);
      setEditCleanerAddress(form.cleanerAddress);
      loadedAddressRef.current = form.cleanerAddress.trim();
      setAskTown(false); setHomeTownField('');
      setEditAge(form.age); setEditCitizenship(form.citizenship);
      setEditExperience(form.experience); setEditMaxDistance(form.maxDistance);
      setEditLanguages(form.languages);
      // Each service with what a client pays for it today, also one that has no
      // price of its own (lib/providerPrice openedPrices).
      const spStr = openedPrices(d, form.types);
      setEditServicePricing(spStr);
      const pay = payFormOf(d);
      setPayOpened(pay); setPayForm(pay); setPayChecked(false);
      editOpenedRef.current = {
        fields: editFields(form, forCleaner), phone: normalizePhone(form.phone), city: d.city || '',
        types: form.types, prices: spStr, at: { lat: d.lat, lng: d.lng }, unsure: d.placeUnsure,
      };
    } catch (err) {
      // Not opened half-filled: saving a form whose private fields failed to
      // load writes blanks over the real phone, addresses and bank details.
      logError('profile:openEdit', err);
      Alert.alert(t.error, (t as any).errNoInternet ?? 'אין חיבור לאינטרנט');
      return;
    } finally {
      setEditOpening(false);
    }
    editToPayRef.current = toPay;
    setEditOpen(true);
  };

  const saveEditProfile = async () => {
    const opened = editOpenedRef.current;
    if (!opened) return Alert.alert('', (t as any).roleNotLoadedYet ?? 'הפרופיל עדיין נטען. נסה שוב בעוד רגע.');
    // אותה ולידציה שההרשמה מריצה. המסך הזה בדק רק ששם לא ריק, ולכן היה דלת
    // אחורית לכל מה ש-validate.ts קיים בשביל לחסום: טלפון ריק, מחיר 0 או
    // 999999, גיל 3, רדיוס 10000 ק"מ. וזה המסך שמנקות משתמשות בו שוב ושוב,
    // בעוד ההרשמה נוגעת בהן פעם אחת.
    const err = firstError(
      validateName(editName),
      validatePhone(editPhone),
      isCleaner ? validateAge(editAge) : null,
      isCleaner ? validateDistance(editMaxDistance) : null,
    );
    if (err) return Alert.alert(t.error, err);
    // Her prices, when she changed them or her services: not left with none, and
    // each a real one, named by its service. Untouched they do not stop the
    // save, nor are they written — an old profile priced at 0, or an old rate
    // from before the checks, can still change its phone (24.12.2026).
    const priced = priceEdit({ chosen: editTypes, prices: editServicePricing }, { chosen: opened.types, prices: opened.prices });
    if (isCleaner && priced.touched) {
      for (const k of editTypes) {
        const typed = String(editServicePricing[k] ?? '');
        const bad = typed !== String(opened.prices[k] ?? '') ? validatePrice(typed, false) : null;
        if (bad) return Alert.alert(t.error, `${(t.types as any)[k] || k}: ${bad}`);
      }
      // One left empty would be booked at the price of another: said by its name.
      const missing = unpricedService(editTypes, editServicePricing);
      if (missing) return Alert.alert(t.error, trNow('priceMissingFor', { service: (t.types as any)[missing] || missing }));
      if (priced.gap) return Alert.alert(t.error, (t as any).priceNeedOne);
    }
    // A payment link that is none, or a number that is none, is not saved: said
    // here and beside its field, or she would think a client can pay her with it
    // (23.12.2026). An empty field never stops the save.
    const payChanged = isCleaner ? changedPayFields(editPayment, payForm, payOpened) : [];
    for (const k of payChanged) {
      const badLink = linkProblem(k, payForm[k]);
      const bad = badLink ? settleWords(lang)[badLink] : k === 'bitPhone' ? validatePhone(payForm.bitPhone, false) : null;
      if (!bad) continue;
      setPayChecked(true);
      showEditPay();
      return Alert.alert(t.error, bad);
    }
    // Nor is the address she signed up with emptied from here (23.12.2026), or
    // changed to one that names no town: the town's own field opens, as in the
    // sign-up form. Only when it was changed: an older profile that never had
    // one can still save a phone or a price.
    const moved = isCleaner && editCleanerAddress.trim() !== loadedAddressRef.current;
    const home = homeAddress(editCleanerAddress, homeTownField, CITY_COORDS);
    if (moved && home.gap === 'address') return Alert.alert(t.error, t.regErrAddress);
    if (moved && home.gap) { setAskTown(true); return Alert.alert(t.error, (t as any).homeTownAsk); }
    const newAddress = moved ? home.address : editCleanerAddress.trim();
    // An address nobody touched changes the town only when it names one for
    // certain, or none is saved: "רקפת", a street, went in place of Haifa on a
    // save of a phone number (24.12.2026).
    const townRead = moved ? home.town : homeTown(editCleanerAddress, CITY_COORDS)
      || (opened.city ? '' : cityFromAddress(editCleanerAddress.trim(), CITY_COORDS));

    setEditSaving(true);
    try {
      const form: EditForm = {
        name: editName, phone: editPhone, city: townToSave(),
        street: editStreet, floor: editFloor, apt: editApt, isPrivate: editAddrPrivate,
        bio: editBio, types: editTypes, payment: editPayment, workAreas: editWorkAreas,
        // Canonical order on the way out, so two cleaners who ticked the same
        // boxes in a different sequence store the identical array.
        languages: normalizeLanguages(editLanguages),
        bringSupplies: editBringSupplies, isMobile: editIsMobile,
        age: editAge, citizenship: editCitizenship, experience: editExperience, maxDistance: editMaxDistance,
        cleanerAddress: newAddress,
      };
      // Only what was changed here (lib/profileEdit). Every field used to be
      // written, the days of the week with them, from a screen that may have
      // loaded none of it.
      const data: Record<string, any> = editPatch(opened.fields, editFields(form, isCleaner));
      // ייחודיות טלפון — רק כאן, לעולם לא בהרשמה. isPhoneTaken היה קיים
      // ב-lib/accountChecks.ts בלי אף קורא באפליקציה; האתר קורא לו מ-
      // EditProfileModal מאז שנכתב.
      // claimPhone ולא isPhoneTaken: השאילתה שהאחרון מריץ עלולה להחזיר מסמך של
      // לקוח, ולכן היא נדחית ע"י החוקים והוא נכשל-פתוח בכל קריאה — קוד מת
      // שנראה כמו בקרה. phoneIndex הוא מסמך אחד לכל מספר, שנוצר ולא נדרס, אז
      // מי שתפס ראשון מחזיק והשני נדחה ע"י מסד הנתונים עצמו.
      const phone = normalizePhone(editPhone);
      const prevPhone = opened.phone;
      if (phone && phone !== prevPhone) {
        // No answer throws, and is said as a save that did not go through.
        if (!(await within(SAVE_WAIT_MS, claimPhone(phone, uid)))) {
          setEditSaving(false);
          return Alert.alert(t.error, (t as any).vErrPhoneTaken ?? 'מספר הטלפון הזה כבר רשום לחשבון אחר.');
        }
      }
      const payFields: Partial<PayForm> = {};
      let placeSay = '';
      const placeTown = townRead || opened.city;
      if (isCleaner) {
        // The prices of the services she offers, and of no other.
        if (priced.touched) Object.assign(data, pricesToSave(editTypes, editServicePricing));
        // The city, read the way every job is — the last comma part was often the
        // flat number or the street, and discovery places a cleaner by this field.
        if (townRead && townRead !== opened.city) data.city = townRead;
        // Her position (lib/townLookup placeOnSave, as on the website): looked up
        // when she changed the address, or when none is saved in her town. Every
        // save looked it up, a save of a price alone too, and moved her from her
        // street to the middle of town. Over HTTP, so it needs no location
        // permission; the phone's own geocoder is the way after it, and only for
        // an answer in that town (lib/phonePlace).
        if (newAddress) {
          // `townBefore`: a house number put right in a village the maps do not
          // know took her good position away, and locked the account.
          const { fields, say } = await providerPlace({
            moved, address: newAddress, town: placeTown, stored: opened.at, unsure: opened.unsure,
            townBefore: homeTown(loadedAddressRef.current, CITY_COORDS) || opened.city,
          });
          Object.assign(data, fields);
          placeSay = PLACE_SAY[say];
        }
        for (const k of payChanged) payFields[k] = k === 'bitPhone' ? normalizePhone(payForm.bitPhone) : storedPayField(k, payForm[k]);
        // Private, all of them (lib/profileFields ALWAYS_PRIVATE).
        Object.assign(data, payFields);
      }

      if (Object.keys(data).length) {
        // One batch, two documents: what anyone may read about you, and what only
        // you may. See lib/privateProfile.
        const profileBatch = writeBatch(db);
        batchProfile(profileBatch, uid, data, isCleaner ? 'cleaner' : 'client', 'update');
        await within(SAVE_WAIT_MS, profileBatch.commit());
      }
      // המספר הישן חוזר רק עכשיו, כשהפרופיל באמת נושא את החדש. שחרור לפני
      // השמירה השאיר, כששמירה נכשלה, פרופיל על מספר שכבר לא מוחזק — פנוי לכל אחד.
      if (phone && phone !== prevPhone) await releasePhone(prevPhone, uid);
      // לקוח: עדכן/הוסף את הכתובת הראשית ב"הכתובות שלי" כדי שתופיע מיד
      if (!isCleaner && data.address) {
        await upsertAddress(data.address);
        await loadAddrs();
      }

      // update local state
      if (isCleaner) { setMyPay({ ...payOpened, ...payFields }); setMyWays(editPayment); }
      setUserName(editName.trim());
      setUserPhone(editPhone.trim());
      setEditOpen(false);
      // Saved, and the map did not find the street, or the place at all: said,
      // or she thinks clients see her on her street (24.12.2026).
      const where = placeSay ? trNow(placeSay, { town: townShown(placeTown, t.cities as any) }) : '';
      Alert.alert('', where ? `${t.profileUpdateSuccess}\n\n${where}` : t.profileUpdateSuccess);
    } catch (e) {
      logError('profile:saveEdit', e);
      sayNotSaved(e, t.profileSaveError);
    } finally {
      setEditSaving(false);
    }
  };

  // Her place was never checked against her address (`placeUnsure`): no map service
  // answered when she signed up, or moved to another town. Looked for again when the
  // profile is opened — it stayed the old town's for good (24.12.2026).
  const checkPlaceAgain = async (d: Record<string, any>) => {
    const address = String(d.cleanerAddress || '').trim();
    if (!d.placeUnsure || !address || PLACE_LOOKED.has(uid)) return;
    PLACE_LOOKED.add(uid);
    try {
      const town = homeTown(address, CITY_COORDS) || String(d.city || '');
      const { fields, say } = await providerPlace({ moved: false, address, town, townBefore: String(d.city || ''), stored: { lat: d.lat, lng: d.lng }, unsure: d.placeUnsure });
      if (!Object.keys(fields).length) { PLACE_LOOKED.delete(uid); return; }   // still no answer
      // Not over a form saved meanwhile.
      const now = await ownProfileFromServer(uid);
      if (!now?.placeUnsure || String(now.cleanerAddress || '').trim() !== address) return;
      const placeBatch = writeBatch(db);
      batchProfile(placeBatch, uid, fields, 'cleaner', 'update');
      await within(SAVE_WAIT_MS, placeBatch.commit());
      if (PLACE_SAY[say]) Alert.alert('', trNow(PLACE_SAY[say], { town: townShown(town, t.cities as any) }));
    } catch (err) { PLACE_LOOKED.delete(uid); logError('profile:placeAgain', err); }
  };

  const toggleEdit = (arr: string[], setArr: (v: string[]) => void, key: string) => {
    setArr(arr.includes(key) ? arr.filter(k => k !== key) : [...arr, key]);
  };

  useEffect(() => {
    if (!uid) return;
    // Until both halves have arrived: opened with no reception the screen read
    // once, and stayed with no name, no days and no role (24.12.2026).
    let left = false;
    let again: ReturnType<typeof setTimeout> | undefined;
    let wait = 4000;
    // ── טעינת נתוני פרופיל (חד-פעמי) ──────────────────────────────────────
    const readOwn = async () => {
      let whole = false;
      try {
        // Falls back to the public half: this screen only displays, and a
        // failed private read (offline, nothing cached yet) used to leave the
        // whole profile blank — no name, no role, no availability.
        let bothHalves = true;
        const d = await fetchOwnProfile(uid).catch(async err => {
          bothHalves = false;
          logError('profile:ownProfile', err);
          const snap = await getDoc(doc(db, 'users', uid));
          // Shaped as fetchOwnProfile shapes it (lib/docShape).
          return snap.exists() ? shapeOwnProfile(snap.data(), {}) as Record<string, any> : null;
        });
        if (left) return;
        whole = bothHalves;
        if (d) {
          setUserName(d.name        || '');
          setUserEmail(d.email      || '');
          setUserRole(d.role        || '');
          setPushOffHours(d.pushOffHours === true);
          // כיבוי מפורש גובר על קיום הטוקן: pushOptOut הוא מה ש-registerPushToken
          // מכבד, אז זה מה שהכפתור חייב להציג.
          // …וגם לא "מופעל" כשההרשאה חסומה במכשיר: המסך הראשי כבר מזהיר שההתראות
          // כבויות, והכרטיס כאן הציג "✅ מופעל" עם כפתור כיבוי בלבד.
          // The token is in the private copy now (phase D, 11.11.2026), not on
          // the profile; an older build's profile field still counts.
          if (d.pushOptOut === true) setHasPushToken(false);
          else getDoc(pushTokenRef(uid)).then(p => {
            const stored = !!p.data()?.token || !!d.pushToken;
            if (stored) pushPermission().then(ok => setHasPushToken(ok !== false)).catch(() => setHasPushToken(true));
            else setHasPushToken(false);
          }).catch(() => setHasPushToken(!!d.pushToken));
          // Legacy documents still carry the photo inline; current ones keep it
          // in `userPhotos/{uid}`, so fall through to a fetch when there's
          // nothing inline. Without the fallback the profile screen shows an
          // empty avatar to everyone who already has one.
          const inline = resolvePhoto(d);
          if (inline) setPhotoB64(inline);
          else if (d.hasPhoto !== false) fetchAvatar(uid).then((url) => { if (url) setPhotoB64(url); });
          setWorkAreas(d.workAreas  || []);
          const rawAvail = d.availability || {};
          const parsedAvail: Record<string, { active: boolean; start: number; end: number }> = {};
          for (const key of ['sun','mon','tue','wed','thu','fri','sat']) {
            const v = rawAvail[key];
            parsedAvail[key] = (v && typeof v === 'object')
              ? { active: v.active ?? false, start: v.start ?? 9, end: v.end ?? 18 }
              : { active: !!v, start: 9, end: 18 };
          }
          setAvailability(parsedAvail);
          setAvailabilitySet(d.availabilitySet === true);
          setShowPhone(d.showPhone !== false);
          setIsAvailable(d.available !== false);
          setMyRating({ rating: Number(d.rating) || 0, count: Number(d.reviewCount ?? d.reviewsCount ?? d.reviews ?? 0) || 0 });
          // Live gallery, falling back to whatever the user document still
          // carries inline until this cleaner next saves. See lib/portfolio.
          fetchPortfolio(uid, d.portfolio).then(setPortfolio).catch(() => {});
          setIdVerified(d.identityVerified === true);
          setIdSubmitted(!!d.idSubmittedAt);
          setUserPhone(d.phone || '');
          let code = d.referralCode || '';
          if (!code) {
            code = Math.random().toString(36).substring(2, 8).toUpperCase();
            setDoc(doc(db, 'users', uid), { referralCode: code }, { merge: true }).catch(() => {});
          }
          setReferralCode(code);
          // Only from both halves: the public one alone holds none of these.
          if (bothHalves) setMyPay(payFormOf(d));
          if (bothHalves && d.role === 'cleaner') void checkPlaceAgain(d);
          setMyWays(d.payment);
        }
      } catch (err) { logError('profile:write', err); }
      finally { setLoading(false); }
      if (left) return;
      if (!whole) { again = setTimeout(() => { void readOwn(); }, wait); wait = Math.min(wait * 2, 30000); }
      // טען כתובות שמורות (לקוח)
      loadAddrs();
    };
    void readOwn();

    // ── הזמנות לקוח — בזמן אמת ─────────────────────────────────────────────
    // הערה: orderBy מוסר מהקוורי כדי להימנע מדרישת composite index ב-Firestore
    // המיון נעשה ב-JS לאחר הקבלה
    const unsubClient = onSnapshot(
      query(collection(db, 'bookings'), where('clientUid', '==', uid)),
      snap => {
        // A job the client edited was replaced by a new one (home.tsx PostJobModal);
        // listing the old one as "cancelled" would say they cancelled it.
        // The document's own id last, in every list here: the other side writes it too,
        // and a stored `id` stood in for it — an answer went to another booking, or to
        // none (23.12.2026, test/docIds.test.mjs).
        const docs = snap.docs.map(d => ({ ...shapeJob(d.data()), id: d.id })).filter((b: any) => !replacedByEdit(b));
        docs.sort((a: any, b: any) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
        setBookings(docs);
        setClientBksState('ready');
        // הכתובת המדויקת וההערות יושבות במסמך משנה פרטי — ראה lib/bookingDetails.
        // המיזוג נעשה כאן, במקום שבו ההזמנות נטענות, כדי שכל מסך תצוגה ימשיך
        // לקרוא b.address בדיוק כמו קודם.
        const myClientSeq = ++detailsSeqRef.current.client;
        withBookingDetails(docs as any)
          .then(rows => { if (myClientSeq === detailsSeqRef.current.client) setBookings(rows as any); })
          .catch(err => logError('profile:clientDetails', err));
        // עבודות שפורסמו לפני הפיצול עדיין נושאות את הכתובת על מסמך הלוח. רק
        // הלקוח שמחזיק בהן יכול להעביר אותן, אז המסך שלו עושה את זה בשקט.
        docs.forEach((b: any) => { void migrateOpenJobDetails(b); });
        // A waiting job with no town — on the board or with a provider — gets it
        // from its own address (lib/bookingDetails healJobTown, 12.12.2026).
        docs.forEach((b: any) => { void healJobTown(b); });
        // The cleaner reads the client's phone from each booking's private
        // half; fill it in wherever it is missing. See lib/bookingDetails.
        if (needsPhoneBackfill(docs as any)) void ownPhone(uid).then(phone => backfillClientPhone(docs as any, phone));
      },
      (err) => { logError('profile:clientBookings', err); setClientBksState('failed'); },
    );

    // ── הזמנות נכנסות למנקה — בזמן אמת ────────────────────────────────────
    const unsubCleaner = onSnapshot(
      query(collection(db, 'bookings'), where('cleanerId', '==', uid)),
      snap => {
        const docs = snap.docs.map(d => ({ ...shapeJob(d.data()), id: d.id }));
        docs.sort((a: any, b: any) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
        setIncomingBks(docs);
        setCleanerBksState('ready');
        // אותו מיזוג בצד המנקה: ברגע שהעבודה שלה, הכתובת נטענת אליה.
        const myCleanerSeq = ++detailsSeqRef.current.cleaner;
        withBookingDetails(docs as any)
          .then(rows => { if (myCleanerSeq === detailsSeqRef.current.cleaner) setIncomingBks(rows as any); })
          .catch(err => logError('profile:cleanerDetails', err));
      },
      (err) => { logError('profile:cleanerBookings', err); setCleanerBksState('failed'); },
    );

    return () => { left = true; clearTimeout(again); unsubClient(); unsubCleaner(); };
  }, [uid]);

  // ── בקשות דחופות — בזמן אמת (אחרי שהתפקיד ידוע) ──
  useEffect(() => {
    if (!uid || !userRole) return;
    // ── בקשות דחופות — בזמן אמת ────────────────────────────────────────────
    let prevUrgentCount = -1;
    // נותנת שירות: כל הבקשות הפתוחות (הלוח שלה). לקוח: רק שלו — הרשימה משמשת אותו
    // רק לפינוי בקשות שפג תוקפן, וכל לקוח קרא את כל הבקשות של כולם, עם התמונות,
    // בכל פתיחה (סקירה 20.12.2026). מחכים לתפקיד ולא מנחשים אותו.
    const open = query(collection(db, 'urgentRequests'), where('status', '==', 'open'));
    const urgentUnsub = onSnapshot(
      userRole === 'cleaner' ? open : query(open, where('clientUid', '==', uid)),
      snap => {
        const now = new Date();
        const expired: any[] = [];
        const reqs = snap.docs
          .map(d => ({ ...shapeJob(d.data()), id: d.id }))
          .filter((r: any) => {
            // הסתרה ומחיקה הן שתי שאלות. בקשה שאי אפשר לתארך לא מוצגת לאיש,
            // ואת שלך אפשר גם לפנות — כי אחרת היא נשארת פתוחה, בלתי נראית,
            // וחוסמת אותך מלפרסם באותה שעה. ראה lib/urgentRequest.
            if (isUrgentRequestExpired(r, now)) expired.push(r);
            return isUrgentRequestLive(r, now) && !releasedByMe(r, auth.currentUser?.uid);
          });
        // מחק אוטומטית פניות שפג תוקפן — אבל רק כאלה שמותר לנו למחוק.
        //
        // קודם נשלחה מחיקה על *כל* בקשה שפג תוקפה בתוצאות, כולל בקשות של
        // לקוחות אחרים. חוקי Firestore מתירים מחיקה רק לבעל הבקשה או למנקה
        // שמשויך אליה (firestore.rules, urgentRequests), ולכן כל שאר המחיקות
        // נדחו — ו-`.catch(() => {})` בלע את הדחייה. התוצאה: גל קבוע של
        // כתיבות שנדחות בכל snapshot, ולוג שקט שנראה כאילו הניקוי עובד.
        //
        // הבקשה שפג תוקפה נעלמת מהמסך בכל מקרה (היא סוננה למעלה). המחיקה
        // בפועל קורית כשהבעלים פותח את המסך שלו — וזה היחיד שהחוקים מרשים לו.
        // הבעלים בלבד. החוק מזכיר גם `cleanerId`, אבל שום בקשה דחופה מעולם לא
        // נשאה את השדה הזה — מנקה שתופסת נכתבת כ-`takenByUid` — ולכן הסעיף
        // ההוא בחוק לא יכול להתאים, וגם הסעיף המקביל כאן היה קוד מת.
        expired
          .filter((r: any) => r.clientUid === uid)
          // החלק הפרטי (כתובת וטלפון) קודם — אחרי שהבקשה נמחקה, החוקים כבר לא
          // יודעים של מי הוא, והכתובת הייתה נשארת.
          .forEach((r: any) => deleteDoc(urgentDetailsRef(r.id))
            .catch(err => logError('profile:urgentDetailsDelete', err))
            .finally(() => deleteDoc(doc(db, 'urgentRequests', r.id))
              // לא נבלע יותר: מחיקה שנדחית למרות שאנחנו הבעלים היא באג בחוקים,
              // ואי אפשר לתקן מה שלא רואים.
              .catch(err => logError('profile:urgentExpiredDelete', err))));
        setUrgentRequests(reqs);
        if (userRole === 'cleaner' && prevUrgentCount >= 0 && reqs.length > prevUrgentCount) setActiveTab('urgent');
        prevUrgentCount = reqs.length;
      },
      (err) => { console.warn('[urgentRequests]', err); },
    );

    return () => urgentUnsub();
  }, [uid, userRole]);

  // ── פופאפ ניקוי דחוף — מטופל ע"י המודל המותאם ב-home.tsx (שמרונדר מעל הכל).
  // כאן רק עוקבים אחרי הספירה כדי לפתוח את לשונית הדחוף (בלי Alert כפול).
  const prevUrgentPopupRef = useRef(-1);
  useEffect(() => {
    prevUrgentPopupRef.current = urgentRequests.length;
  }, [urgentRequests, userRole]);

  const pickAvatarFrom = async (source: 'gallery' | 'camera') => {
    try {
      const perm = source === 'gallery'
        ? await ImagePicker.requestMediaLibraryPermissionsAsync()
        : await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert(t.error, source === 'gallery' ? t.galleryPermDenied : t.cameraPermDenied);
      const options = { allowsEditing: true, aspect: [1, 1] as [number, number], quality: 1, base64: false, exif: false };
      const res = source === 'gallery'
        ? await ImagePicker.launchImageLibraryAsync({ ...options, mediaTypes: ImagePicker.MediaTypeOptions.Images })
        : await ImagePicker.launchCameraAsync(options);
      if (!res.canceled) saveAvatar(res.assets[0]?.uri);
    } catch (err) {
      logError('profile:avatarPick', err);
      Alert.alert(t.error, t.imageReadError);
    }
  };

  const pickImage = () => {
    Alert.alert(t.profilePhotoTitle, '', [
      { text: t.galleryOption, onPress: () => pickAvatarFrom('gallery') },
      { text: t.cameraOption,  onPress: () => pickAvatarFrom('camera') },
      { text: t.cancel, style: 'cancel' },
    ]);
  };

  /**
   * Resize the picked image and store it in its own document.
   *
   * This used to write the raw base64 straight into the user document as
   * `photoB64`, which meant the cleaner list downloaded every cleaner's photo
   * just to render a row of names, all sharing one 1 MiB budget. A detour
   * through Cloud Storage followed and had to be undone — Storage was never
   * enabled on this project (see lib/photos.ts). The photo now lives in
   * `userPhotos/{uid}`, which solves both without needing a bucket.
   *
   * The legacy inline fields are cleared so the old blob stops riding along in
   * every read of this document.
   */
  const saveAvatar = async (localUri?: string) => {
    if (!localUri) return;
    setUploading(true);
    try {
      const out = await ImageManipulator.manipulateAsync(
        localUri,
        [{ resize: { width: 512 } }],
        { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG, base64: true },
      );
      const dataUrl = out.base64
        ? `data:image/jpeg;base64,${out.base64}`
        : out.uri;
      await savePhotoDoc(uid, dataUrl);
      await setDoc(
        doc(db, 'users', uid),
        { hasPhoto: true, photoB64: deleteField(), photo: deleteField(), photoUrl: deleteField() },
        { merge: true },
      );
      setPhotoB64(dataUrl);
    } catch (e: any) {
      Alert.alert(t.error, e?.message || t.saveImageError);
    } finally {
      setUploading(false);
    }
  };

  // A press that saves itself: what was not saved goes back to what it was, and
  // that is said (lib/settingSaver, 24.12.2026). "Saved" only once it is.
  const [saveSetting] = useState(() => settingSaver((err) => {
    logError('profile:setting', err);
    Alert.alert('', trNow((notSavedText(err) || 'saveFailedMsg') as any));
  }));
  const putMine = (data: Record<string, unknown>) => setDoc(doc(db, 'users', uid), data, { merge: true });

  const toggleArea = async (area: string) => {
    const had = workAreas.includes(area);
    const saved = await saveSetting({
      key: `area:${area}`, prev: had, next: !had,
      show: (on) => setWorkAreas(list => (on ? [...list.filter(a => a !== area), area] : list.filter(a => a !== area))),
      write: (on) => putMine({ workAreas: on ? arrayUnion(area) : arrayRemove(area) }),
    });
    if (!saved) return;
    setAreasSaved(true);
    setTimeout(() => setAreasSaved(false), 2000);
  };

  // One day at a time: the whole week from this screen's copy was written on
  // every press, and a day that was not saved took the others with it.
  // availabilitySet: she chose her days herself, so a week with every day off
  // means she is not taking bookings (lib/cleanerTraits).
  const saveDay = async (day: string, next: { active: boolean; start: number; end: number }, again = false) => {
    const saved = await saveSetting({
      key: `day:${day}`, prev: availability[day] || { active: false, start: 9, end: 18 }, next, again,
      show: (v) => setAvailability(week => ({ ...week, [day]: v })),
      write: (v) => putMine({ availability: { [day]: v }, availabilitySet: true }),
    });
    if (!saved) return;
    setAvailabilitySet(true);
    setAvailSaved(true);
    setTimeout(() => setAvailSaved(false), 2000);
  };

  const toggleDay = (day: string) => {
    const cur = availability[day] || { active: false, start: 9, end: 18 };
    void saveDay(day, { ...cur, active: !cur.active });
  };

  const updateDayHours = (day: string, type: 'start' | 'end', delta: number) => {
    const cur = availability[day] || { active: true, start: 9, end: 18 };
    let val = (cur[type] ?? (type === 'start' ? 9 : 18)) + delta;
    val = Math.max(6, Math.min(23, val));
    if (type === 'start' && val >= cur.end) return;
    if (type === 'end'   && val <= cur.start) return;
    void saveDay(day, { ...cur, [type]: val }, true);
  };

  // ─── Monthly availability calendar ──────────────────────────────────────────
  const toggleAvailableDate = async (dateStr: string) => {
    const had = availableDates.includes(dateStr);
    const saved = await saveSetting({
      key: `date:${dateStr}`, prev: had, next: !had,
      show: (on) => setAvailableDates(list => (on ? [...list.filter(d => d !== dateStr), dateStr] : list.filter(d => d !== dateStr))),
      write: (on) => putMine({ availableDates: on ? arrayUnion(dateStr) : arrayRemove(dateStr) }),
    });
    if (!saved) return;
    setAvailSaved(true);
    setTimeout(() => setAvailSaved(false), 1500);
  };

  // ─── Status: whether clients see this cleaner as available ───────────────────
  // The same `available` flag the website's toggle writes.
  const toggleAvailable = () => {
    if (isAvailable === null) return;
    void saveSetting({ key: 'available', prev: isAvailable, next: !isAvailable, show: setIsAvailable, write: (v) => putMine({ available: v }) });
  };

  const toggleShowPhone = (val: boolean) => {
    void saveSetting({ key: 'showPhone', prev: !val, next: val, show: setShowPhone, write: (v) => putMine({ showPhone: v }) });
  };

  // ─── Upload before/after photo ───────────────────────────────────────────────
  const uploadJobPhoto = (bookingId: string, type: 'before' | 'after') => {
    const field = type === 'before' ? 'beforePhotos' : 'afterPhotos';
    const doUpload = async (source: 'gallery' | 'camera') => {
      // Resized and squeezed as the client's own photos are (lib/JobPhotos), to a
      // smaller size: they are kept on the booking, beside those (lib/jobPhotoRoom).
      const uri = await pickJobPhoto(t, source === 'gallery' ? 'library' : 'camera', SIDE_FIT);
      if (!uri) return;
      let room: ReturnType<typeof photoRoom> = 'ok';
      let updated: string[] = [];
      try {
        // In a transaction: two photos added quickly do not take each other's place.
        await within(SAVE_WAIT_MS, runTransaction(db, async (tx) => {
          const ref = doc(db, 'bookings', bookingId);
          const live = (await tx.get(ref)).data();
          room = photoRoom(live, field, uri);
          if (room !== 'ok') throw new Error('PHOTOS_FULL');
          updated = withPhoto(live, field, uri);
          tx.update(ref, { [field]: updated });
        }));
        const upd = (prev: any[]) => prev.map(b => b.id === bookingId ? { ...b, [field]: updated } : b);
        setBookings(upd); setIncomingBks(upd);
      } catch (err) {
        const why = room as ReturnType<typeof photoRoom>;
        if (why === 'many') return Alert.alert('', (t as any).jobPhotosMax);
        if (why === 'heavy') return Alert.alert(t.imageTooLargeTitle, t.imageTooLargeMsg);
        logError('profile:jobPhoto', err);
        sayNotSaved(err, (t as any).saveFailedMsg ?? 'השמירה נכשלה. נסה/י שוב.');
      }
    };
    Alert.alert(t.addPhotoBtn, '', [
      { text: `${t.galleryOption}`,   onPress: () => doUpload('gallery') },
      { text: `${t.cameraOption}`,   onPress: () => doUpload('camera')  },
      { text: t.cancel, style: 'cancel' },
    ]);
  };

  // ─── Portfolio ────────────────────────────────────────────────────────────────
  const addPortfolioPhoto = async (source: 'gallery' | 'camera') => {
    if (portfolioBusyRef.current) return;
    portfolioBusyRef.current = true;
    setPortfolioBusy(true);
    try {
      const perm = source === 'gallery'
        ? await ImagePicker.requestMediaLibraryPermissionsAsync()
        : await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(t.error, source === 'gallery' ? t.galleryPermDenied : t.cameraPermDenied);
        return;
      }
      const res = source === 'gallery'
        ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 1, exif: false })
        : await ImagePicker.launchCameraAsync({ quality: 1, exif: false });
      if (res.canceled || !res.assets[0]) return;
      // Quality alone left a phone photo far over the limit, so every real
      // picture was refused as too large. It has to come down in size too.
      const asset = res.assets[0];
      const tall = (asset.height ?? 0) > (asset.width ?? 0);
      let b64: string | undefined;
      for (const st of [{ side: 900, compress: 0.4 }, { side: 720, compress: 0.35 }, { side: 600, compress: 0.3 }, { side: 480, compress: 0.3 }]) {
        const out = await ImageManipulator.manipulateAsync(
          asset.uri,
          [{ resize: tall ? { height: st.side } : { width: st.side } }],
          { compress: st.compress, format: ImageManipulator.SaveFormat.JPEG, base64: true },
        );
        b64 = out.base64;
        if (b64 && b64.length <= PORTFOLIO_PHOTO_CHARS) break;
      }
      if (b64) await savePortfolioPhoto(b64);
    } catch (err) {
      logError('profile:portfolioPick', err);
      Alert.alert(t.error, t.imageReadError);
    } finally {
      portfolioBusyRef.current = false;
      setPortfolioBusy(false);
    }
  };

  const pickPortfolioPhoto = () => {
    Alert.alert(t.portfolioAdd, '', [
      { text: `${t.galleryOption}`, onPress: () => addPortfolioPhoto('gallery') },
      { text: `${t.cameraOption}`,  onPress: () => addPortfolioPhoto('camera') },
      { text: t.cancel, style: 'cancel' },
    ]);
  };

  /**
   * Write the gallery to `userPortfolios/{uid}` and drop the legacy inline copy
   * from the user document. Both in one step, so a cleaner never ends up with
   * two diverging galleries.
   *
   * The inline array is what made listing cleaners download everybody's photos
   * — see lib/portfolio.ts — so clearing it is the point, not a tidy-up.
   */
  const writePortfolio = async (updated: string[], hadLegacy: boolean) => {
    await savePortfolioDoc(uid, updated);
    // Only on the first write for this cleaner: after that the field is gone
    // and re-deleting it is a billed write that changes nothing.
    if (hadLegacy) {
      await setDoc(doc(db, 'users', uid), { portfolio: deleteField() }, { merge: true })
        .catch(err => logError('profile:portfolioLegacyClear', err));
    }
  };

  const savePortfolioPhoto = async (b64: string) => {
    const uri = `data:image/jpeg;base64,${b64}`;
    if (uri.length > MAX_PORTFOLIO_IMAGE_CHARS) {
      Alert.alert('', (t as any).photoTooLargeMsg ?? 'התמונה גדולה מדי. נסה/י תמונה קטנה יותר.');
      return;
    }
    // Build on what the server actually holds, not on `portfolio` state. The
    // state starts empty and fills asynchronously, so adding a photo during
    // that window used to persist a one-image gallery over the real one and
    // then delete the legacy copy — destroying every existing photo.
    // Read from the server now, and nothing is written when that fails: a read
    // that failed counted as "no photos", and one photo added with a weak
    // connection was the whole gallery from then on (24.12.2026).
    let current: string[];
    try {
      current = await readPortfolioForEdit(uid);
    } catch (err) {
      logError('profile:portfolioRead', err);
      sayNotSaved(err, (t as any).saveFailedMsg ?? 'השמירה נכשלה. נסה/י שוב.');
      return;
    }
    const updated = [...current, uri];
    if (current.length >= MAX_PORTFOLIO_IMAGES
      || updated.reduce((sum, u) => sum + u.length, 0) > MAX_PORTFOLIO_TOTAL_CHARS) {
      setPortfolio(current);
      Alert.alert('', String((t as any).portfolioFullMsg ?? 'ניתן להעלות עד {n} תמונות')
        .replace('{n}', String(current.length)));
      return;
    }
    setPortfolio(updated);
    try {
      await writePortfolio(updated, current.length > 0);
      setPortfolioSaved(true);
      setTimeout(() => setPortfolioSaved(false), 2500);
    } catch (err) {
      setPortfolio(current);   // put the list back; the write didn't land
      logError('profile:portfolioSave', err);
      sayNotSaved(err, (t as any).saveFailedMsg ?? 'השמירה נכשלה. נסה/י שוב.');
    }
  };

  const removePortfolioPhoto = (index: number) => {
    if (portfolioBusyRef.current) return;
    Alert.alert(t.portfolioDeleteTitle, t.portfolioDeleteMsg, [
      {
        text: t.portfolioDeleteBtn, style: 'destructive',
        onPress: async () => {
          // Delete by value, not by index: `portfolio` state and the stored
          // gallery can differ mid-load, and an index resolved against the
          // wrong list removes the wrong photo.
          const target = portfolio[index];
          if (!target) return;
          // …and from the list as it is on the server, as adding does.
          portfolioBusyRef.current = true;
          setPortfolioBusy(true);
          const before = portfolio;
          setPortfolio(before.filter((uri) => uri !== target));
          try {
            const updated = (await readPortfolioForEdit(uid)).filter((uri) => uri !== target);
            await writePortfolio(updated, true);
            setPortfolio(updated);
          } catch (err) {
            setPortfolio(before);
            logError('profile:portfolioDelete', err);
            sayNotSaved(err, (t as any).saveFailedMsg ?? 'השמירה נכשלה. נסה/י שוב.');
          } finally {
            portfolioBusyRef.current = false;
            setPortfolioBusy(false);
          }
        },
      },
      { text: t.cancel, style: 'cancel' },
    ]);
  };

  // ─── ID Verification ─────────────────────────────────────────────────────────
  const pickIdPhoto = () => {
    Alert.alert(t.idVerifyTitle, t.idVerifyInfo, [
      {
        text: `${t.galleryOption}`,
        onPress: async () => {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) return Alert.alert(t.error, t.galleryPermDenied);
          const res = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: false, quality: 1, base64: false,
          });
          if (!res.canceled) saveIdPhoto(res.assets[0]?.uri);
        },
      },
      {
        text: `${t.cameraOption}`,
        onPress: async () => {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) return Alert.alert(t.error, t.cameraPermDenied);
          const res = await ImagePicker.launchCameraAsync({ allowsEditing: false, quality: 1, base64: false });
          if (!res.canceled) saveIdPhoto(res.assets[0]?.uri);
        },
      },
      { text: t.cancel, style: 'cancel' },
    ]);
  };

  // The photo goes to the private half, and the badge is the admin's to give.
  // This wrote identityVerified: true onto the cleaner's own profile, which the
  // rules refuse — a cleaner who marks herself verified is exactly what the
  // badge exists to rule out — so every upload failed in silence: no photo
  // stored, no message, the button still there. Now it is stored where only
  // she and an admin can see it, and an admin approves it from the website.
  //
  // Resized first, and kept in a document of its own (lib/privateProfile
  // idPhotoRef): a camera photo at quality 0.3 could still pass Firestore's
  // 1 MiB document limit, and on the profile it rode along with every read of
  // the cleaner's own details.
  const saveIdPhoto = async (localUri?: string) => {
    if (!localUri) return;
    try {
      const out = await ImageManipulator.manipulateAsync(
        localUri,
        [{ resize: { width: 1200 } }],
        { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG, base64: true },
      );
      if (!out.base64) throw new Error('no base64');
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      batch.set(idPhotoRef(uid), { dataUrl: `data:image/jpeg;base64,${out.base64}`, submittedAt: now });
      batch.set(doc(db, 'users', uid), { idSubmittedAt: now }, { merge: true });
      await batch.commit();
      setIdSubmitted(true);
      Alert.alert('', (t as any).idVerifySubmitted ?? 'התמונה נשלחה לבדיקה. התג יופיע בפרופיל אחרי אישור.');
    } catch (err) {
      logError('profile:saveIdPhoto', err);
      Alert.alert(t.error, t.saveImageError);
    }
  };

  // The client's phone, digits only, without the leading 0. It travels with the
  // booking's private half now; a booking made before that still finds it on
  // the client's profile until their app moves it. See lib/privateProfile.
  const clientPhoneOf = async (b: any, clientData: any): Promise<string> => {
    const raw = b.phone || (b.id ? (await fetchBookingDetails(b.id)).phone : '') || clientData?.phone || '';
    return String(raw).replace(/\D/g, '').replace(/^0/, '');
  };

  // A press that was not saved, in the words of lib/statusChange: no reception,
  // or the booking changed meanwhile; else this screen's own (24.12.2026).
  const sayNotSaved = (err: unknown, other: string = t.updateStatusError) => {
    const why = notSavedText(err);
    if (why) Alert.alert('', (t as any)[why]); else Alert.alert(t.error, other);
  };

  // The day of a job as its card writes it: "יום א׳, 27.12.26"; short: "27.12.26".
  const jobDayText = (b: any, short = false): string => (b.bookingDate
    ? dateOnly(b.bookingDate).toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { ...(short ? {} : { weekday: 'short' as const }), day: '2-digit', month: '2-digit', year: '2-digit' }).replace(/\u200F/g, '')
    : '');
  // "On my way", "start", "end" and "got the money" wait for the day of the cleaning
  // (Ofek, 23.12.2026): until then a tap says so and does nothing else. The step by
  // its name, without a leading emoji. The website: components/DayNotYetPrompt.
  const tellDayNotYet = (b: any, step: string) => {
    Alert.alert(trNow('dnyTitle'), trNow('dnyMsg', {
      when: `${jobDayText(b)}${b.startTime ? ` · ${b.startTime}` : ''}`,
      step: String(step || '').replace(/^[^A-Za-z0-9\u00C0-\u024F\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F]+/, ''),
    }), [{ text: t.closeBtn || trNow('closeBtn') }]);
  };

  // ─── Cleaner: "on my way" ─────────────────────────────────────────────────────
  // First the question, and only "כן, אני בדרך" moves the job and tells the
  // client (Ofek, 12.12.2026). The status used to change and the push go out
  // on the tap itself, so "לא עכשיו" in the dialog after it took nothing back —
  // a tap by mistake told the client she was on her way.
  const handleOnWay = (b: any) => {
    if (dayNotYet(b)) return tellDayNotYet(b, t.onWayBtn);
    Alert.alert(t.onWayBtn, t.onWayConfirmMsg, [
      { text: trNow('notNowBtn'), style: 'cancel' },
      { text: trNow('yesOnMyWayBtn'), onPress: () => { void confirmOnWay(b); } },
    ]);
  };

  const confirmOnWay = async (b: any) => {
    if (onWayBusyRef.current) return;
    onWayBusyRef.current = true;
    let later: any = null;
    try {
      const now = new Date().toISOString();
      const step = toStatus(b, { status: 'onway', onwayAt: now });
      const r = await changeBooking(b.id, (live) => {
        // From the booking as it is now, not from the card: one already on the
        // way or started from another device is left as it is. And moved to a
        // later day while the question was open ("שינוי מועד"): not today's.
        const write = step(live);
        const cur = { ...b, ...live, id: b.id };
        if (write && dayNotYet(cur)) { later = cur; throw new Error('DAY_NOT_YET'); }
        return write;
      }, () => { void notify({ event: 'onway', bookingId: b.id }); });
      if (r !== 'written') return;
      setIncomingBks(prev => prev.map(x => x.id === b.id ? { ...x, status: 'onway', onwayAt: now } : x));
    } catch (err) {
      if (later) return tellDayNotYet(later, t.onWayBtn);
      logError('profile:onWay', err);
      sayNotSaved(err);
      return;
    } finally {
      onWayBusyRef.current = false;
    }
    // Then maps and WhatsApp, as before.
    try {
      const clientSnap = await getDoc(doc(db, 'users', b.clientUid));
      const clientData = clientSnap.data() || {};
      const mapsUrl  = b.address ? `https://maps.google.com/?q=${encodeURIComponent(b.address)}` : null;
      const rawPhone = await clientPhoneOf(b, clientData);
      const waMsg    = encodeURIComponent(trNow('waOnMyWay', { address: b.address || '' }));
      // Saved as +972… it read 972972… (review 12.12.2026).
      const waPhone  = rawPhone.startsWith('972') ? rawPhone : (rawPhone ? `972${rawPhone}` : '');
      const waUrl    = waPhone ? `https://wa.me/${waPhone}?text=${waMsg}` : null;
      if (!mapsUrl && !waUrl) return;

      const buttons: any[] = [{ text: trNow('closeBtn'), style: 'cancel' }];
      if (mapsUrl) buttons.push({ text: trNow('openMapsBtn'), onPress: () => Linking.openURL(mapsUrl) });
      if (waUrl)   buttons.push({ text: trNow('sendWhatsappBtn'), onPress: () => Linking.openURL(waUrl) });
      if (mapsUrl && waUrl) buttons.push({
        text: trNow('mapsAndWhatsappBtn'),
        onPress: () => { Linking.openURL(mapsUrl); setTimeout(() => Linking.openURL(waUrl!), 600); },
      });

      Alert.alert(t.onWayBtn, trNow('onWaySentMsg'), buttons);
    } catch (_) {}
  };

  // ─── Cleaner: open chat with client ─────────────────────────────────────────
  // ה-subscription מנוהל ב-useEffect למטה — openCleanerChat רק מגדיר state
  const openCleanerChat = (b: any) => {
    setChatMessages([]);
    setChatClientUid(b.clientUid);
    setChatClientName(b.clientName || t.clientWord);
    setChatOpen(true);
  };

  // subscription אוטומטי — מופעל בכל פעם שנפתח צ'אט (גם מ-confirmedBookingView)
  useEffect(() => {
    if (!chatOpen || !chatClientUid || !uid) return;
    if (chatUnsubRef.current) chatUnsubRef.current();
    const chatId = [uid, chatClientUid].sort().join('_');
    // סמן כנקרא — הסר uid מ-unreadBy
    const markRead = () => { updateDoc(doc(db, 'chats', chatId), { unreadBy: arrayRemove(uid) }).catch(() => {}); };
    markRead();
    const q = query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt', 'asc'));
    let had = 0;
    chatUnsubRef.current = onSnapshot(q, { includeMetadataChanges: true }, snap => {
      const msgs = snap.docs.map(d => ({ ...d.data(), id: d.id, pending: d.metadata.hasPendingWrites }));
      setChatMessages(msgs);
      // Read while on screen, with the app in front (the mark above is of the
      // opening only). An answer that only says "it was sent" does nothing.
      if (had > 0 && hasNewFromThem(snap, uid) && AppState.currentState === 'active') markRead();
      if (msgs.length > had) setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
      had = msgs.length;
    }, () => {});
    return () => { if (chatUnsubRef.current) { chatUnsubRef.current(); chatUnsubRef.current = null; } };
  }, [chatOpen, chatClientUid]);

  // The chat on screen — a booking's approval screen first, else the open chat
  // — so neither a popup nor a push comes for a message she is looking at. Set
  // in one place: each screen used to clear it on its way out after the other
  // had set it, so on the approval screen the new client's messages pinged.
  // Only while this screen is in front: under the messages screen nothing here
  // is seen, and that screen registers its own chat. Cleared only if still
  // ours, so leaving never wipes the chat the next screen registered (review).
  const isFocused = useIsFocused();
  const shownChatUid = pendingConfirmBooking?.clientUid || (chatOpen ? chatClientUid : '');
  const shownChatId = isFocused && uid && shownChatUid ? [uid, shownChatUid].sort().join('_') : '';
  useEffect(() => {
    if (!shownChatId) return;
    setActiveChat(shownChatId);
    return () => { if (getActiveChat() === shownChatId) setActiveChat(null); };
  }, [shownChatId]);

  const sendCleanerMessage = async () => {
    if (!chatInput.trim() || !chatClientUid) return;
    const msg  = chatInput.trim();
    const chatId = [uid, chatClientUid].sort().join('_');
    setChatInput('');
    try {
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        text: msg, from: 'cleaner', fromUid: uid,
        createdAt: new Date().toISOString(),
      });
      await setDoc(doc(db, 'chats', chatId), {
        participants: [uid, chatClientUid].sort(),
        lastMessage: msg,
        lastMessageAt: new Date().toISOString(),
        lastSenderUid: uid,
        participantNames: { [uid]: userName, [chatClientUid]: chatClientName },
        unreadBy: arrayUnion(chatClientUid), deletedFor: [],
      }, { merge: true });
      // push notification ללקוח
      try {
        // דרך שרת ההתראות: הוא בודק שהשולח בשיחה, כותב את הנוסח, ולא שולח למי
        // שכבר נמצא בצ'אט הזה. ראה lib/notify ו-lib/chatPresence.
        await notify({ event: 'message', chatId });
      } catch (_) {}
    } catch (err) {
      // Not sent: the text comes back and she is told, as in messages.tsx. It
      // was cleared and dropped without a word (review 20.12.2026).
      logError('profile:sendCleanerMessage', err);
      setChatDraft(d => (d.to === chatClientUid && d.text.trim() ? d : { to: chatClientUid, text: msg }));
      Alert.alert('', trNow(notSavedText(err) || 'msgNotSent'));
    }
  };

  const sendCleanerImage = async () => {
    if (!chatClientUid) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert(t.error, t.galleryPermDenied);
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 1,
      base64: false,
      exif: false,
    });
    if (res.canceled || !res.assets[0]) return;
    // Resize + compress so the image always fits Firestore's ~700KB base64 limit
    const srcUri = res.assets[0].uri;
    let base64Data: string | null | undefined;
    try {
      for (const st of [{ width: 1080, compress: 0.5 }, { width: 900, compress: 0.4 }, { width: 720, compress: 0.35 }]) {
        const out = await ImageManipulator.manipulateAsync(srcUri, [{ resize: { width: st.width } }], { compress: st.compress, format: ImageManipulator.SaveFormat.JPEG, base64: true });
        base64Data = out.base64;
        if (base64Data && base64Data.length <= 700_000) break;
      }
    } catch (_) { return Alert.alert(t.error, t.imageReadError); }
    if (!base64Data) return Alert.alert(t.error, t.imageReadError);
    if (base64Data.length > 700_000) return Alert.alert(t.imageTooLargeTitle, t.imageTooLargeMsg);
    const chatId = [uid, chatClientUid].sort().join('_');
    try {
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        type: 'image',
        imageBase64: `data:image/jpeg;base64,${base64Data}`,
        from: 'cleaner',
        fromUid: uid,
        createdAt: new Date().toISOString(),
      });
      await setDoc(doc(db, 'chats', chatId), {
        participants: [uid, chatClientUid].sort(),
        lastMessage: '📷',
        lastMessageAt: new Date().toISOString(),
        lastSenderUid: uid,
        participantNames: { [uid]: userName, [chatClientUid]: chatClientName },
        unreadBy: arrayUnion(chatClientUid), deletedFor: [],
      }, { merge: true });
      void notify({ event: 'message', chatId });   // an image or a voice note rings like text
    } catch (err) {
      logError('profile:chat', err);
      Alert.alert(t.imageSendError, trNow(notSavedText(err) || 'msgNotSent'));
    }
  };

  // Press and hold to record, let go to send (lib/useHoldToRecord). Inline in
  // the message document, like the client side — this used to upload to Cloud
  // Storage, which was never enabled on the project (lib/voiceNotes.ts).
  // Throws only when the note itself was not saved.
  const sendCleanerVoice = async (audioBase64: string) => {
    const chatId = [uid, chatClientUid].sort().join('_');
    if (!uid || !chatClientUid) return;
    await addDoc(collection(db, 'chats', chatId, 'messages'), {
      type: 'audio', audioBase64,
      from: 'cleaner', fromUid: uid,
      createdAt: new Date().toISOString(),
    });
    // The note is sent; this only moves the thread up both lists (9.12.2026).
    try {
      await setDoc(doc(db, 'chats', chatId), {
        participants: [uid, chatClientUid].sort(),
        lastMessage: '🎤',
        lastMessageAt: new Date().toISOString(),
        lastSenderUid: uid,
        unreadBy: arrayUnion(chatClientUid), deletedFor: [],
      }, { merge: true });
    } catch (err) { logError('profile:chat', err); }
    void notify({ event: 'message', chatId });   // an image or a voice note rings like text
  };
  const cleanerVoice = useHoldToRecord(sendCleanerVoice, 'profile:chat',
    chatOpen ? `chat:${chatClientUid}` : pendingConfirmBooking ? `confirm:${pendingConfirmBooking.id}` : '');

  // Takes the whole message: notes are inline now, but a few old ones may still
  // carry a Storage URL. voiceNoteSource picks whichever is there.
  const playCleanerAudio = async (m: { audioBase64?: string; audioUrl?: string }, msgId: string) => {
    const src = voiceNoteSource(m);
    if (!src) return;
    if (chatSoundRef.current) {
      try { chatSoundRef.current.remove(); } catch (_) {}
      chatSoundRef.current = null;
    }
    if (chatPlayingId === msgId) { setChatPlayingId(null); return; }
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      let playSrc = src;
      // data URI → write to a temp file; Android's player is unreliable with
      // inline data URIs. Same approach as app/messages.tsx.
      if (src.startsWith('data:')) {
        const base64 = src.substring(src.indexOf(',') + 1);
        const path = (FileSystem.cacheDirectory || '') + voiceFileName(src, msgId);
        await FileSystem.writeAsStringAsync(path, base64, { encoding: 'base64' as any });
        playSrc = path;
      }
      const player = createAudioPlayer({ uri: playSrc });
      chatSoundRef.current = player;
      setChatPlayingId(msgId);
      let started = false;
      const startPlayback = () => {
        if (started || !player.isLoaded) return;
        started = true;
        try { player.volume = 1.0; player.play(); } catch (_) {}
      };
      player.addListener('playbackStatusUpdate', (status: any) => {
        if (status?.isLoaded) startPlayback();
        if (status?.didJustFinish) {
          setChatPlayingId(null);
          try { player.remove(); } catch (_) {}
          chatSoundRef.current = null;
        }
      });
      startPlayback();
    } catch (_) { Alert.alert(t.error, t.audioPlayError); }
  };

  // ─── Cleaner: start cleaning ─────────────────────────────────────────────────
  const handleStartCleaning = async (b: any) => {
    if (dayNotYet(b)) return tellDayNotYet(b, t.startCleaningBtn);
    try {
      const now = new Date().toISOString();
      const r = await changeBooking(b.id, toStatus(b, { status: 'active', startedAt: now }), () => {
        // push to client
        void notify({ event: 'started', bookingId: b.id });
      });
      if (r === 'written') setIncomingBks(prev => prev.map(x => x.id === b.id ? { ...x, status: 'active', startedAt: now } : x));
    } catch (err) {
      logError('profile:start', err);
      sayNotSaved(err);
    }
  };

  // ─── Cleaner: undo "on my way" / "started" pressed by mistake ─────────────────
  // One step back: started → on the way (or confirmed, if "on my way" was never
  // pressed), on the way → confirmed. The time stamp of the undone step goes with
  // it, so a later "started" measures the job from the real start. The client
  // sees the status change on their screen; no push is sent for the undo.
  const handleUndoProgress = (b: any) => {
    // Pressed days before the cleaning: "on the way" is as wrong as "started",
    // so both go at once (23.12.2026).
    const early = pressedEarly(b);
    const back: 'onway' | 'confirmed' = b.status === 'active' && b.onwayAt && !early ? 'onway' : 'confirmed';
    const label = b.status === 'active' ? t.startCleaningBtn : t.onWayBtn;
    Alert.alert(
      (t as any).undoProgressTitle ?? 'ביטול הלחיצה',
      // The step by its name, without a leading emoji. Dropping "the first
      // word" took the emoji off "🚗 אני בדרך" — and the first word off
      // "התחל ניקיון", which has none: the question read 'לבטל את "ניקיון"?'.
      ((t as any).undoProgressMsg ?? 'לבטל את "{step}"? ההזמנה תחזור למצב הקודם.').replace('{step}', String(label || '').replace(/^[^A-Za-z0-9\u00C0-\u024F\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F]+/, '')),
      [
        { text: t.cancel, style: 'cancel' },
        {
          text: (t as any).undoProgressBtn ?? 'כן, לבטל',
          onPress: async () => {
            try {
              const upd: any = b.status === 'active'
                ? { status: back, startedAt: deleteField(), ...(early && b.onwayAt ? { onwayAt: deleteField() } : {}) }
                : { status: 'confirmed', onwayAt: deleteField() };
              if (await changeBooking(b.id, toStatus(b, upd)) !== 'written') return;
              setIncomingBks(prev => prev.map(x => {
                if (x.id !== b.id) return x;
                const { startedAt: _s, onwayAt: _o, ...rest } = x;
                return b.status === 'active'
                  ? { ...rest, ...(x.onwayAt && !early ? { onwayAt: x.onwayAt } : {}), status: back }
                  : { ...rest, status: 'confirmed' };
              }));
            } catch (err) {
              logError('profile:undoProgress', err);
              sayNotSaved(err);
            }
          },
        },
      ],
    );
  };

  // ─── Cleaner: mark payment received ──────────────────────────────────────────
  const handlePaymentReceived = async (b: any) => {
    try {
      const mark = gotMark();
      await changeBooking(b.id, (live) => {
        if (!live || live.status === 'cancelled') throw new BookingMovedError(live?.status);
        return live.paymentStatus === 'paid' ? null : mark;
      });
      const upd = (prev: any[]) => prev.map(bk => bk.id === b.id ? { ...bk, ...mark } : bk);
      setBookings(upd); setIncomingBks(upd);
    } catch (err) {
      logError('profile:paymentReceived', err);
      sayNotSaved(err);
    }
  };
  // Asked first, with the amount and who from (24.12.2026): one press beside
  // "end the cleaning" marked the job as paid and took the client's pay button
  // away. Closing the question is "not yet". As the website's GotMoneyPrompt.
  const askGotMoney = (b: any, title: string = gotMoneyLabel(b)) => {
    const w = settleWords(lang);
    Alert.alert(title, w.askGot(gotAmount(b), String(b.clientName || '').trim()), [
      { text: w.notYet, style: 'cancel' },
      { text: w.yesGot, onPress: () => { void handlePaymentReceived(b); } },
    ]);
  };
  // Pressed by mistake: taken back, for a week after the job (lib/payWays), and
  // the client can pay again.
  const undoGotMoney = async (b: any) => {
    try {
      const back: any = gotUndone(b);
      const r = await changeBooking(b.id, (live) => {
        if (live?.paymentStatus !== 'paid') return null;
        if (!mayUndoGot(live)) throw new BookingMovedError(live.status);
        return { ...gotUndone(live), paidAt: deleteField() };
      });
      if (r === 'busy') return;
      const upd = (prev: any[]) => prev.map(bk => { if (bk.id !== b.id) return bk; const { paidAt: _p, ...rest } = bk; return { ...rest, ...back }; });
      setBookings(upd); setIncomingBks(upd);
    } catch (err) {
      logError('profile:paymentUndo', err);
      sayNotSaved(err);
    }
  };
  // "I got the money", by the way the client says it was paid, else by the one
  // booked (23.12.2026). PayBox and a transfer said "got it in cash".
  const gotMoneyLabel = (b: any): string => {
    const way = paidWith(b) ?? b.payment;
    if (way === 'paybox') return settleWords(lang).gotPaybox;
    if (way === 'bank') return settleWords(lang).gotBank;
    return trNow(way === 'bit' ? 'payConfirmBit' : way === 'card' ? 'payConfirmCard' : 'payConfirmCash');
  };

  // ─── Cleaner: end cleaning ────────────────────────────────────────────────────
  const handleEndCleaning = async (b: any) => {
    if (dayNotYet(b)) return tellDayNotYet(b, t.endCleaningBtn);
    try {
      // The job itself — done at the agreed amount, the next visit, the slot,
      // the push to the client — is lib/endJob, shared with the home screen's
      // "סיימת עבודה?" popup. What follows here is the payment sheet.
      const ended = await endJob(b, { uid, name: userName, availability, availabilitySet });
      if (!ended) return;   // already closed elsewhere
      const { actualHours, actualTotal, now } = ended;
      setIncomingBks(prev => prev.map(x =>
        x.id === b.id ? { ...x, status: 'done', finishedAt: now, actualHours, actualTotal } : x
      ));
      // פתח PaymentSheet לגביית תשלום (לא עבור מזומן)
      // The client may have paid already, from the moment she set out: he is not
      // asked for it again, and "got it" is on her card (23.12.2026). By the job as
      // it is once closed, and for what is left of it: with ₪240 marked and an hour
      // added, she was sent to ask him for the whole ₪320 (review 24.12.2026).
      const closed = { ...b, status: 'done', actualHours, actualTotal };
      // "Got the money" was pressed before "end": there is nothing to ask for.
      if (closed.paymentStatus === 'paid') return;
      const said = payDone(closed) ? paidWith(closed) : null;
      const due = said ? actualTotal : amountDue(closed);
      if ((said ?? b.payment) === 'cash') {
        askGotMoney(closed, t.cashPaymentTitle);
      } else if (!said) {
        try {
          const clientSnap0 = await getDoc(doc(db, 'users', b.clientUid));
          const rawPhone0 = await clientPhoneOf(b, clientSnap0.data());
          setPaySheetAmount(due);
          setPaySheetClientPhone(rawPhone0);
          setPaySheetClientName(b.clientName || '');
          // Set default tab based on booking payment method
          const defaultTab = b.payment === 'paybox' ? 'paybox' : b.payment === 'bank' ? 'bank' : 'bit';
          setPaySheetTab(defaultTab);
          overSheet(() => setPaySheetOpen(true));
        } catch (_) {}
      }

    } catch (err) {
      sayNotSaved(err);
    }
  };

  // Every amount through lib/bookingAmount: what was recorded, never below what
  // was agreed — jobs closed before 7.11.2026 recorded "₪1" for a few minutes.
  // Only work that happened (lib/bookingAmount countsAsDoneWork) — not a
  // request nobody answered, not one still ahead.
  const todayStr    = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const isWork      = (b: any) => countsAsDoneWork(b, todayStr);
  const totalSpent  = bookings.filter(isWork).reduce((sum, b) => sum + bookingAmount(b), 0);
  // מה שנגבה בפועל כשהשעות השתנו, כמו באתר ובסיכום העסקי.
  const totalEarned = incomingBks.filter(isWork).reduce((sum, b) => sum + bookingAmount(b), 0);
  const isCleaner   = userRole === 'cleaner';
  // The client's urgent request that is still waiting for a provider (Ofek,
  // 23.12.2026): the first row of "פעילות" below, and counted in its tab. The
  // same request, by the same condition and on the same minute clock, as the
  // home screen's waiting line (lib/urgentWait). For a client `urgentRequests`
  // is his own requests that are open (the listener above); nothing is read
  // for anybody else, nor before the role is known to be a client's.
  const urgentWait = userRole === 'client' ? urgentWaitOf(urgentRequests, new Date(nowMs)) : null;
  const DAYS_LABELS = [t.availSun, t.availMon, t.availTue, t.availWed, t.availThu, t.availFri, t.availSat];

  // Business dashboard stats
  const nowDate = new Date();
  // הזמנה שתאריכה עבר נחשבת כהושלמה (גם אם התשלום לא אושר) — למעט מבוטלות
  const isPastBooking = (b: any) => {
    if (!b.bookingDate) return false;
    const d = dateOnly(b.bookingDate); d.setHours(0, 0, 0, 0);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return d < today;
  };
  // Still being cleaned past midnight (lib/bookingSlot underWayNow): under
  // "פעילות" with its "more time" until its end, every kind of booking (21.12.2026).
  const stillUnderWay = (b: any) => underWayNow(b, new Date(nowMs));
  // A day gone by, unless its booked hours are still running across midnight
  // (lib/bookingSlot notOverYet): such a job keeps its card under "פעילות",
  // and "בדרך", "התחל ניקיון" and "more time" on it (review 21.12.2026).
  const pastAndOver = (b: any) => isPastBooking(b) && !notOverYet(b, new Date(nowMs));
  // לפי יום העבודה (bookingDate) ולא יום ההזמנה: ביקורי סדרה נקבעים עד 8 שבועות
  // מראש, והכסף של ינואר נרשם בנובמבר (סקירה 20.12.2026). כמו באתר.
  const inMonthOf = (b: any, y: number, m: number) => String(b.bookingDate ?? '').startsWith(`${y}-${String(m + 1).padStart(2, '0')}-`);
  const thisMonthBks    = incomingBks.filter(b => inMonthOf(b, nowDate.getFullYear(), nowDate.getMonth()));
  const thisMonthEarned = thisMonthBks.filter(isWork).reduce((sum, b) => sum + bookingAmount(b), 0);
  const completedBks    = incomingBks.filter(isWork);
  const cancelledBks    = incomingBks.filter(b => b.status === 'cancelled');
  // Those she called off herself, not the client or the management (24.12.2026).
  const cancelRate      = incomingBks.length > 0 ? Math.round((cancelledBks.filter((b: any) => b.cancelledBy === 'cleaner').length / incomingBks.length) * 100) : 0;
  const allTimeEarned   = incomingBks.filter(isWork).reduce((sum, b) => sum + bookingAmount(b), 0);
  const clientFreq: Record<string, number> = {};
  incomingBks.forEach(b => { if (b.clientUid) clientFreq[b.clientUid] = (clientFreq[b.clientUid] || 0) + 1; });
  const repeatClients   = Object.values(clientFreq).filter(n => n >= 2).length;
  // הדירוג שלה: הכוכבים שהלקוחות נתנו לה (cleanerRating), לא אלה שהיא נתנה להם.
  const ratedBks        = completedBks.filter(b => b.cleanerRating);
  const dashAvgRating   = ratedBks.length > 0 ? (ratedBks.reduce((s, b) => s + b.cleanerRating, 0) / ratedBks.length).toFixed(1) : '-';

  // Weekly schedule
  const weekStart = (() => { const d = new Date(nowDate); d.setDate(d.getDate() - d.getDay()); d.setHours(0,0,0,0); return d; })();
  const weekBookings = incomingBks.filter(b => { if (b.status === 'cancelled' || b.status === 'expired') return false; const d = new Date(b.bookingDate || b.createdAt); return d >= weekStart && d < new Date(weekStart.getTime() + 7*24*60*60*1000); });

  // Bar chart — last 6 months earnings
  const last6Months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - (5 - i), 1);
    return { year: d.getFullYear(), month: d.getMonth(), label: d.toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { month: 'short' }) };
  });
  const monthlyEarnings = last6Months.map(m =>
    incomingBks
      .filter(b => isWork(b) && inMonthOf(b, m.year, m.month))
      .reduce((sum, b) => sum + bookingAmount(b), 0)
  );
  const maxMonthly = Math.max(...monthlyEarnings, 1);
  const bestMonthLabel = last6Months[monthlyEarnings.indexOf(Math.max(...monthlyEarnings))]?.label || '-';

  // Schedule — current week bookings for calendar view


  const handleShareReferral = async () => {
    try {
      await Share.share({ message: `${t.referralShare || 'הצטרף/י ל-A&M Clean עם הקוד שלי:'} ${referralCode}` });
    } catch (_) {}
  };

  // ─── Status display ───────────────────────────────────────────────────────────
  // One after the other: approved in a row on a slow line, two requests for one
  // hour both looked before either wrote (lib/crossing).
  const handleConfirmBooking = (b: any) => takeTurn(() => approveBooking(b));
  const approveBooking = async (b: any) => {
    // ── מניעת חפיפה: אסור לאשר שתי הזמנות לאותו תאריך+שעה ──
    // רץ לפני כל מסלול, כולל הדחוף. קודם המסלול הדחוף יצא מהפונקציה בשורה
    // הראשונה ולא נבדק כלל: מנקה עם עבודה מאושרת ב-10:00–13:00 אישרה בקשה
    // דחופה ל-11:00, נכתב confirmed, ושני לקוחות קיבלו את אותה שעה. באתר
    // המסלול הזה כן נחסם (cleanerActions.ts), באפליקציה לא.
    //
    // הבדיקה שואלת את השרת ולא את המערך המקומי: incomingBks לא נטען בכלל
    // כשמגיעים לכאן מקישור עמוק, וגם מאזין שנכשל משאיר אותו ריק — ואז כל
    // בדיקה עוברת בשקט. ואם השאילתה נכשלת, נכשלים סגור.
    {
      const tDate = b.bookingDate;
      const tTime = b.startTime;
      // Not an hour that has already gone.
      // Opened from a push days later this approved a slot long past, and the
      // client's app then closed the job as done and asked for a review.
      if (tDate && tTime && slotIsPast(tDate, tTime)) {
        Alert.alert('', t.pastTimeError);
        return;
      }
      if (tDate && tTime) {
        try {
          const [mine, own] = await within(SAVE_WAIT_MS, Promise.all([
            // The day either side too: a job tonight can run into tomorrow morning.
            myBookingsAround(uid, tDate),
            // An urgent request is taken right here: the board and the website
            // refuse one over hours she blocked in her work diary (`p`), this
            // screen looked at her bookings only (simulation, 20.12.2026).
            b?.urgentUnclaimed ? getDoc(doc(db, 'users', uid)) : null,
          ]));
          const win = bookingBusyWindow({ bookingDate: tDate, startTime: tTime, hours: b.hours });
          // The booking this very approval makes is not another job. An urgent request
          // taken by a press whose answer never came stood in her own way as one (24.12.2026).
          const itself = b?.urgentUnclaimed && b?.urgentReq ? urgentBookingId(b.urgentReq.id, uid) : b.id;
          const clash = win && mine.some((d) => {
            const x: any = { ...d.data(), id: d.id };
            if (x.id === itself || !occupiesCleanerTime(x)) return false;
            const xw = bookingBusyWindow(x);
            // With the hours she has asked that job's client to add (23.12.2026):
            // held until the client answers, as holdsThatHour on the board and the website.
            return !!xw && windowsOverlap(win, windowWithAskedHours(xw, x));
          });
          const blocked = win && ((own?.data()?.busySlots ?? []) as any[]).some((x) => x?.p && typeof x.date === 'string'
            && windowsOverlap(win, { date: x.date, s: Number(x.s), e: Number(x.e) }));
          if (blocked) { Alert.alert('', (t as any).alreadyBookedThenMsg ?? 'כבר יש לך עבודה בשעה הזו — לא ניתן לקחת שתיים חופפות'); return; }
          if (clash) { Alert.alert(t.error, (t as any).overlapConfirmMsg ?? 'כבר יש לך הזמנה מאושרת בשעה זו — לא ניתן לאשר שתי הזמנות חופפות.'); return; }
        } catch (err) {
          logError('profile:overlapCheck', err);
          Alert.alert(t.error, (t as any).overlapCheckFailed ?? 'לא ניתן לבדוק חפיפה כרגע. נסה שוב כשיש חיבור.');
          return;
        }
      }
    }
    // הזמנה דחופה שעדיין לא נתפסה — תפיסה אטומית מתבצעת עכשיו, באישור בפועל
    if (b?.urgentUnclaimed && b?.urgentReq) {
      return claimAndConfirmUrgent(b.urgentReq);
    }
    // נעילה — אישור (כולל פוש/הודעה) ירוץ פעם אחת בלבד לכל הזמנה
    if (CONFIRM_SENT.has(b.id)) { setPendingConfirmBooking(null); return; }
    CONFIRM_SENT.add(b.id);
    try {
      SHOWN_PENDING.add(b.id); // לא להקפיץ שוב את אותה הזמנה
      const r = await changeBooking(b.id, toStatus(b, { status: 'confirmed' }), () => { void tellApproved(b); });
      if (r === 'busy') { CONFIRM_SENT.delete(b.id); return; }
      // Approved already, by a press whose answer never came: he may not have been
      // told. The server and the chat line each take one per booking.
      if (r === 'already') void tellApproved(b);
      const confirmed = { ...b, status: 'confirmed' };
      setIncomingBks(prev => prev.map(x => x.id === b.id ? { ...x, status: 'confirmed' } : x));
      // שני הצדדים סגורים (הלקוח הזמין, המנקה אישר) — ליומן המכשיר של המנקה
      // Same treatment as the client side: say why it didn't work rather than
      // dropping every failure on the floor.
      addBookingToCalendar(confirmed, { role: 'cleaner' })
        .then(res => {
          if (res === 'bad-slot' || res === 'no-id') {
            logError('profile:calendarSlot', { id: b.id, bookingDate: confirmed.bookingDate, startTime: confirmed.startTime, res });
            return;
          }
          // No access: the card's own "add to calendar" button says so.
          if (res === 'denied') return;
          const msg = calendarSyncMessage(res);
          if (msg) Alert.alert('', msg);
        })
        .catch(err => logError('profile:calendarAdd', err));
      setPendingConfirmBooking(null);
      setShowPendingTimeChange(false);
      // אחרי אישור — חזרה לפרופיל (רשימת ההזמנות), בלי שיקפוץ מסך אישור נוסף.
      // מסמנים את כל ההזמנות הממתינות הנוכחיות כ"הוצגו" — אפשר לאשר אותן מרשימת ההזמנות.
      incomingBks.forEach((x: any) => { if (x.status === 'pending') SHOWN_PENDING.add(x.id); });
      setActiveTab('bookings');
    } catch (err) {
      // The approval did not land (offline, refused) — let her press again.
      // The lock stayed set, so every later press closed the sheet and wrote
      // nothing until the app restarted, and the request expired at its hour.
      CONFIRM_SENT.delete(b.id);
      logError('profile:approve', err);
      sayNotSaved(err);
    }
  };

  // Once an approval was saved: a push, and a line in the chat.
  const tellApproved = async (b: any) => {
    try {
      // השרת קורא את ההזמנה אחרי העדכון, כך שהתאריך והשעה שבהתראה הם אלה שנשמרו.
      void notify({ event: 'booking_confirmed', bookingId: b.id });
      // שלח גם הודעת צ'אט אוטומטית ללקוח
      const chatId = [uid, b.clientUid].sort().join('_');
      const chatMsg = trNow('approvedMsg', { date: b.bookingDate || '', time: b.startTime || '' });
      // One line for an approval: at a fixed id, and a message is never written over (rules).
      await setDoc(doc(db, 'chats', chatId, 'messages', `approved_${b.id}`), {
        text: chatMsg, from: 'cleaner', fromUid: uid,
        createdAt: new Date().toISOString(),
      });
      const autoAt = new Date().toISOString();
      await setDoc(doc(db, 'chats', chatId), {
        participants: [uid, b.clientUid],
        lastMessage: chatMsg, lastMessageAt: autoAt,
        lastSenderUid: uid,
        unreadBy: [b.clientUid],
        // Nobody typed this. The client is already being shown a booking-
        // confirmed dialog for the very same event, so a "new message"
        // alert on top of it is the same news twice. The message still
        // lands in the chat to read; it just does not interrupt.
        // The message's own time, not `true`: nothing ever set it back, so
        // after one approval no later message in that chat popped up
        // (review 20.12.2026). _layout skips only the message it stamps.
        lastMessageAuto: autoAt,
      }, { merge: true });
    } catch (err) { logError('profile:write', err); }
  };

  const getStatusLabel = (status: string) => {
    if (status === 'pending')   return t.pendingStatus;
    if (status === 'confirmed') return (t as any).confirmedStatus || 'אושרה';
    if (status === 'active')    return t.activeStatus;
    if (status === 'onway')     return t.onwayStatus;
    if (status === 'done')      return t.doneStatus;
    if (status === 'cancelled') return t.cancelledStatus;
    if (status === 'expired')   return (t as any).statusExpired ?? 'פג תוקף';
    return status;
  };

  const getStatusStyle = (status: string) => {
    if (status === 'active')    return [s.detailPill, s.statusPillActive];
    if (status === 'onway')     return [s.detailPill, s.statusPillOnWay];
    if (status === 'confirmed') return [s.detailPill, s.statusPillConfirmed];
    if (status === 'done')      return [s.detailPill, s.statusPill];
    if (status === 'cancelled' || status === 'expired') return [s.detailPill, s.statusPillCancelled];
    return [s.detailPill, s.statusPillPending];
  };

  const getStatusTextStyle = (status: string) => {
    if (status === 'active')    return s.statusPillTextActive;
    if (status === 'onway')     return s.statusPillTextOnWay;
    if (status === 'confirmed') return s.statusPillTextConfirmed;
    if (status === 'done')      return s.statusPillText;
    if (status === 'cancelled' || status === 'expired') return s.statusPillTextCancelled;
    return s.statusPillTextPending;
  };

  // ─── Toggle Push Notifications ───────────────────────────────────────────────
  // Reflect the OS calendar permission whenever this screen comes into view —
  // the user may have changed it in system settings since last time.
  useEffect(() => {
    let alive = true;
    Calendar.getCalendarPermissionsAsync()
      .then(p => { if (alive) setCalGranted(p.status === 'granted'); })
      .catch(err => logError('profile:calPermRead', err));
    return () => { alive = false; };
  }, [activeTab]);

  /**
   * Ask for calendar access from the profile.
   *
   * Android stops showing the system dialog once the user has dismissed it
   * twice, so `canAskAgain === false` is a dead end no button can escape —
   * the only route left is the OS settings page, and we send them there rather
   * than leaving a button that silently does nothing.
   */
  const handleEnableCalendar = async () => {
    setCalToggleLoading(true);
    try {
      // The same as a card's "add to calendar": once given, every confirmed
      // booking is written in right away (lib/calendarSync, app/_layout).
      setCalGranted(await enableCalendarSync());
    } catch (err) {
      logError('profile:calPermRequest', err);
    } finally {
      setCalToggleLoading(false);
    }
  };

  const handleTogglePush = async () => {
    if (!uid) { Alert.alert(t.error, trNow('notSignedIn')); return; }
    const tt = t as any;
    if (hasPushToken) {
      // ── כיבוי — רק אחרי שאלה ──────────────────────────────────────────────
      // לחיצה אחת על הכפתור האדום כיבתה את ההתראות, בלי שאלה ובלי שום סימן
      // אחר כך: השרת מדלג על חשבון כבוי, אז עבודות דחופות המשיכו לקפוץ בתוך
      // האפליקציה — והטלפון לא צלצל ברגע שהיא נסגרה. שואלים, ואומרים מה המחיר.
      Alert.alert(
        tt.pushOffConfirmTitle ?? 'לכבות התראות פוש?',
        (userRole === 'cleaner' ? tt.pushOffConfirmCleaner : tt.pushOffConfirmClient)
          ?? 'בלי התראות הטלפון לא יצלצל כשהאפליקציה סגורה.',
        [
          { text: t.cancel, style: 'cancel' },
          { text: tt.pushOffConfirmBtn ?? 'כן, לכבות', style: 'destructive', onPress: () => { void switchPushOff(); } },
        ],
      );
      return;
    }
    // ── הפעלה — lib/pushSwitch, משותף עם האזהרה במסך הראשי ───────────────────
    setPushToggleLoading(true);
    try {
      const res = await turnPushOn(uid);
      if (res === 'on') {
        setHasPushToken(true);
      } else if (res === 'denied') {
        Alert.alert(
          t.notifSectionTitle,
          tt.pushBlockedMsg ?? 'יש לאפשר התראות בהגדרות המכשיר.',
          [
            { text: t.cancel, style: 'cancel' },
            { text: tt.openSettingsBtn ?? 'פתח הגדרות', onPress: () => { Linking.openSettings().catch(() => {}); } },
          ],
        );
      } else if (res === 'expo-go') {
        Alert.alert('גרסת פיתוח', 'Push Notifications אינם זמינים ב-Expo Go.\nהם יפעלו לאחר בניית ה-APK הסופי.');
      } else {
        Alert.alert(t.error, tt.pushNoTokenMsg ?? 'לא ניתן לקבל טוקן להתראות.');
      }
    } catch (e: any) {
      Alert.alert(t.error, e?.message || trNow('actionFailed'));
    }
    setPushToggleLoading(false);
  };

  const switchPushOff = async () => {
    if (!uid) return;
    setPushToggleLoading(true);
    try {
      // pushOptOut ולא רק מחיקת הטוקן: הכיבוי נגע רק ב-Firestore, בעוד
      // registerPushToken בודק את הרשאת ה-OS — שעדיין granted — ומושך טוקן
      // חדש וכותב אותו בחזרה בכל עלייה של האפליקציה ובכל שינוי אימות.
      // ההתראות חזרו, והכפתור המשיך להציג "כבוי". לא הייתה שום דרך לכבות
      // התראות מתוך האפליקציה.
      await within(SAVE_WAIT_MS, updateDoc(doc(db, 'users', uid), { pushToken: '', pushOptOut: true }));
      // The phone's address stays in the private copy (lib/pushTokenStore): with
      // alerts off the notification server still sends one thing — a cancelled
      // booking (Ofek, 30.11.2026) — and filters everything else by pushOptOut.
      // It was deleted here, and a client with alerts off waited at home for a
      // cleaner who had cancelled.
      // The day-before reminders this phone scheduled go too: off means off.
      try {
        const Notifs = require('expo-notifications');
        await Notifs.cancelAllScheduledNotificationsAsync();
      } catch (err) { logError('profile:cancelReminders', err); }
      setHasPushToken(false);
    } catch (e) {
      logError('profile:pushOff', e);
      sayNotSaved(e, trNow('actionFailed'));
    }
    setPushToggleLoading(false);
  };

  // Alerts outside her working hours, allowed or not. The notify server reads it
  // (worker/notify.js ringsNow), and so do both products before an urgent push.
  const setOffHours = async (allow: boolean) => {
    if (!uid || offHoursSaving || pushOffHours === allow) return;
    setOffHoursSaving(true);
    await saveSetting({ key: 'offHours', prev: pushOffHours, next: allow, show: setPushOffHours, write: (v) => putMine({ pushOffHours: v }) });
    setOffHoursSaving(false);
  };

  // ─── Accept urgent request ───────────────────────────────────────────────────
  const acceptingUrgentRef = useRef(false);
  const handleAcceptUrgent = async (req: any) => {
    // מנע לחיצה כפולה מקומית
    if (acceptingUrgentRef.current) return;
    acceptingUrgentRef.current = true;
    try {
      // ⚠️ לא תופסים עדיין! ההקשה רק פותחת את פרטי ההזמנה.
      // התפיסה האטומית (כולל ההודעה לשאר המנקים) קורית רק באישור בפועל (handleConfirmBooking).
      const hours = urgentHoursOf(req);
      const pseudo = {
        id: `urgent_${req.id}`,        // מזהה זמני — עדיין אין הזמנה אמיתית
        urgentUnclaimed: true,
        urgentReq: req,
        cleanerId: uid,
        clientUid: req.clientUid, clientName: req.clientName,
        hours, payment: req.paymentMethod, paymentStatus: `awaiting_${req.paymentMethod}`,
        // The city until she takes it: the street is in the request's private
        // half, which is hers to read once she holds it.
        address: req.address || req.addrCity || '', total: req.total,
        origin: 'urgent',
        status: 'pending', createdAt: new Date().toISOString(),
        bookingDate: req.dateStr, startTime: req.startTime,
        recurring: 'once', serviceType: req.serviceType || '',
        pricePerHour: Math.round(Number(req.total) / hours) || 0,
        source: 'urgent', urgentRequestId: req.id,
        publicNotes: req.publicNotes || '',
        // For the details line of the approval sheet (21.12.2026).
        ...roomsField(roomsOf(req.rooms), serviceListOf(req)),
      };
      setActiveTab('urgent');
      setPendingConfirmBooking(pseudo);
    } catch (_) {
      Alert.alert(t.error, t.acceptRequestError);
    } finally {
      acceptingUrgentRef.current = false;
    }
  };

  // תפיסה אטומית + אישור של בקשה דחופה — נקרא רק כשהמנקה לוחץ "אשר הזמנה"
  const claimAndConfirmUrgent = async (req: any) => {
    if (CONFIRM_SENT.has(req.id)) { setPendingConfirmBooking(null); return; }
    CONFIRM_SENT.add(req.id);
    try {
      const reqRef = doc(db, 'urgentRequests', req.id);
      const cleanerSnap = await getDoc(doc(db, 'users', uid));
      const cleanerName = cleanerSnap.data()?.name || 'נותן שירות';
      // The request's id and hers — the only booking id the rules accept for a
      // claim, so one claim makes one booking (audit 22.11.2026).
      const bookingRef = doc(db, 'bookings', urgentBookingId(req.id, uid));
      const hours = urgentHoursOf(req);
      // Hers already: by this very press, its answer lost on the way, or by one before
      // it that no answer came to (24.12.2026). It read "somebody else took it", or that
      // she has a job at that hour, and the client was told nothing. One who gave a
      // request back cannot take it again, so the two ids are mark enough (lib/ownSave).
      const mark = `urgent|${req.id}|${uid}`;
      const isHers = (d: any) => d?.status === 'taken' && d?.takenByUid === uid;
      try {
        const work = runTransaction(db, async (tx) => {
          const fresh = await tx.get(reqRef);
          // From an earlier run of the app too: he is told again, and the server drops a second word.
          if (isHers(fresh.data())) { markSent(mark); return { mark }; }
          if (!fresh.exists() || fresh.data()?.status !== 'open') throw new Error('TAKEN');
          // takenBy וגם takenByUid. החוק דורש את שניהם מאז 704cb3f, והאפליקציה
          // כתבה רק את השני — כל קבלה של בקשה דחופה נדחתה והטרנזקציה כולה
          // בוטלה. האתר כותב את שניהם, ולכן שם זה עבד.
          tx.update(reqRef, { status: 'taken', takenBy: uid, takenByUid: uid, takenByName: cleanerName, takenAt: new Date().toISOString() });
          tx.set(bookingRef, {
            cleanerId: uid, cleanerName,
            clientUid: req.clientUid, clientName: req.clientName,
            hours, payment: req.paymentMethod, paymentStatus: `awaiting_${req.paymentMethod}`,
            total: req.total, addrCity: req.addrCity || cityFromAddress(req.address || '', CITY_COORDS),
            origin: 'urgent',
            status: 'confirmed', createdAt: new Date().toISOString(),
            bookingDate: req.dateStr, startTime: req.startTime,
            recurring: 'once', serviceType: req.serviceType || '',
            pricePerHour: Math.round(Number(req.total) / hours) || 0,
            source: 'urgent', urgentRequestId: req.id,
            // ההערות של הלקוח מהבקשה כפי שנקראה בטרנזקציה — לכרטיס ההזמנה של נותן השירות.
            ...(fresh.data()?.publicNotes ? { publicNotes: fresh.data()?.publicNotes } : {}),
            // How many rooms, as the request now says: the client may have
            // changed it after the list was read (21.12.2026). The create rule
            // for a claim is a blacklist, so the field passes.
            ...roomsField(roomsOf(fresh.data()?.rooms), serviceListOf(fresh.data())),
            // השעות שהעבודה תופסת. בלעדיהן toSlots מפיל את ההזמנה — הוא מסנן
            // על busyFrom && busyUntil — ולכן busySlots נשאר ריק, המנקה הציגה
            // נקודה ירוקה "זמינה עכשיו" לאורך כל העבודה, ו-isCleanerBusy נתן
            // ללקוח שני להזמין את אותה שעה. מסלול הלוח קיבל את זה, הדחוף לא.
            ...busyFieldsOf({ bookingDate: req.dateStr, startTime: req.startTime, hours }),
          });
          // הכתובת בפרטים הפרטיים, באותה טרנזקציה — לא על ההזמנה, שרשימת המנקה
          // ממשיכה להחזיר גם אחרי ביטול.
          // בקשה מגרסה ישנה עדיין נושאת את הכתובת על השידור עצמו.
          if (req.address) tx.set(doc(db, 'bookings', bookingRef.id, 'private', 'details'), { address: req.address });
          markSent(mark);
          return { mark };
        }).catch(async (err: any) => {
          // Refused. Hers, when the same claim went out twice on a bad line. Not
          // readable: once another cleaner holds the request the rules no longer
          // let this one read it, so the transaction's own read is denied before
          // its check can run — and the cleaner was shown a generic error over a
          // form she could retry for ever. Still open: a real refusal.
          if (err?.code !== 'permission-denied') throw err;
          const live: any = await getDocFromServer(reqRef).then(x => x.data(), (e: any) => { if (e?.code !== 'permission-denied') throw e; return null; });
          if (isHers(live)) { markSent(mark); return { mark }; }
          throw live?.status === 'open' ? err : new Error('TAKEN');
        });
        // נתפס בהצלחה ע"י המנקה הזה — פוש ללקוח, פעם אחת, גם כשהתשובה איחרה או אבדה.
        // הכתובת מהחלק הפרטי של הבקשה מועתקת להזמנה ע"י שרת ההתראות, על הפוש
        // הזה (11.11.2026: המנקה לא קוראת את החלק הפרטי בעצמה).
        await ownSave(mark, work, () => { void notify({ event: 'urgent_claimed', requestId: req.id }); },
          async () => isHers((await getDocFromServer(reqRef)).data()));
      } catch (txErr: any) {
        if (txErr?.message === 'TAKEN') {
          CONFIRM_SENT.delete(req.id);
          Alert.alert('', t.urgentAlreadyTaken);
          setPendingConfirmBooking(null);
          return;
        }
        throw txErr;
      }
      // הערה: אין שולחים פוש "ההזמנה נתפסה" לשאר המנקים — מי שנמצא במסך האישור מקבל באנר באפליקציה.
      SHOWN_PENDING.add(bookingRef.id);
      incomingBks.forEach((x: any) => { if (x.status === 'pending') SHOWN_PENDING.add(x.id); });
      setActiveTab('bookings');
      setPendingConfirmBooking(null);
    } catch (err) {
      CONFIRM_SENT.delete(req.id);
      logError('profile:urgentClaim', err);
      sayNotSaved(err, t.acceptRequestError);
    }
  };

  const handleCancelBooking = (b: any) => {
    Alert.alert(
      t.cancelConfirmTitle,
      t.cancelConfirmMsg,
      [
      { text: t.cancelKeepBooking, style: 'cancel' },
      {
        text: t.cancelConfirmBtn,
        style: 'destructive',
        onPress: async () => {
          // בלי תפקיד ידוע אין מה לכתוב. userRole מאותחל ל-'' ונטען מהמסמך,
          // ו-`userRole || 'client'` חתם ביטול של מנקה בשם הלקוח בחלון שלפני
          // שהפרופיל הגיע. הלקוח אז לא מקבל את הדיאלוג "המנקה ביטלה" ולא את
          // ההצעה לפרסם מחדש, כי שניהם תלויים ב-cancelledBy === 'cleaner'.
          if (userRole !== 'cleaner' && userRole !== 'client') {
            Alert.alert(t.error, (t as any).roleNotLoadedYet ?? 'הפרופיל עדיין נטען. נסה שוב בעוד רגע.');
            return;
          }
          try {
            // מנקה שמוותרת על עבודה מהלוח מחזירה אותה ללקוח ולא הורסת אותה —
            // וזו החלטה אחת משותפת, לא כתיבה מאולתרת. הכתיבה הישירה שהייתה כאן
            // גם נדחתה ע"י החוקים על עבודת לוח, והציגה שגיאת הרשאות גולמית.
            const write = userRole === 'cleaner'
              ? rejectionUpdate(b)
              : { status: 'cancelled', cancelledBy: 'client', cancelledAt: new Date().toISOString() };
            const released = (write as any).open === true;
            const step = toStatus(b, write);
            const r = await changeBooking(b.id, (live) => {
              // The client's own booking, approved while the question was open: still theirs to call off.
              if (userRole === 'client' && b.status === 'pending' && live?.status === 'confirmed') return write;
              return step(live);
            }, () => {
              // Once it was saved, and only then.
              // אל תשאיר את הבקשה הדחופה שממנה נולדה ההזמנה נעולה על 'taken'
              releaseUrgentRequest(b, userRole === 'cleaner' ? 'cleaner' : 'client')
                .catch(err => logError('profile:write', err))
                .finally(() => {
                  // שלח פוש לצד השני על הביטול. עבודה שחזרה ללוח היא לא ביטול, והלקוח
                  // צריך לדעת שהיא עדיין פתוחה. השרת בוחר את הנמען מתוך ההזמנה, ובביטול
                  // מצרף לה את ה-uid שלו — המשימה ברקע מוחקת לפיו את הניקיון מהיומן.
                  // לקוח שמבטל עבודה מהלוח שאף מנקה עוד לא לקח/ה — אין צד שני להודיע לו.
                  if (released || b.cleanerId) {
                    void notify({ event: released ? 'booking_released' : 'booking_cancelled', bookingId: b.id });
                  }
                });
            });
            if (r === 'busy') return;
            // ללקוח היא עוברת להיסטוריה. בלי זה היא נעלמה משתי הלשוניות עד לעדכון הבא.
            // Called off by the other side meanwhile ('already'): the listener brings it as it is.
            if (r === 'written') {
              setBookings(prev => userRole === 'cleaner' ? prev.filter(x => x.id !== b.id) : prev.map(x => x.id === b.id ? { ...x, ...write } : x));
              setIncomingBks(prev => prev.filter(x => x.id !== b.id));
            }
            // הסר מהיומן של מי שביטל — הצד השני מסיר אצלו דרך המאזין שלו
            removeBookingFromCalendar(b.id, b).catch(() => {});
            // busySlots של המנקה לא נכתב מכאן: ללקוח החוקים אוסרים לכתוב למסמך
            // שלה (נדחה תמיד), ולמנקה arrayRemove של {from, until} לא תאם אף רשומה
            // ({date, s, e, from, until}). השעה משתחררת אצל המנקה כשהרשימה שלה
            // מתעדכנת, ובביטול של לקוח גם השרת משחרר אותה מיד (booking_cancelled).
            // נמצא בבדיקת העומס, 14.11.2026.
          } catch (err) {
            logError('profile:cancel', err);
            sayNotSaved(err);
          }
        },
      },
    ]);
  };

  // A request to one provider, not answered: called off and put on the board for
  // the same hour, at the client's word (lib/replaceRequest, 24.12.2026).
  const [replacing, setReplacing] = useState('');
  const handleReplace = (b: any) => {
    Alert.alert(trNow('replaceBtn'), trNow('reqReplaceAsk'), [
      { text: t.cancel, style: 'cancel' },
      { text: (t as any).okBtn ?? 'אישור', onPress: async () => {
        if (replacing) return;
        setReplacing(b.id);
        try {
          await replaceRequest(b, () => { void notify({ event: 'booking_cancelled', bookingId: b.id }); });
          setNote((t as any).replaceOkMsg ?? 'ההזמנה פורסמה — נותני שירות באזור שלך יראו אותה');
        } catch (err) {
          logError('profile:replace', err);
          sayNotSaved(err, (t as any).repostErrMsg ?? 'הפרסום מחדש נכשל — נסה/י שוב');
        } finally {
          setReplacing('');
        }
      } },
    ]);
  };
  // "Book again" on a card: the form is on the home screen (lib/rebookAsk). Once,
  // like the waiting request's button below.
  const rebookAsked = useRef(false);
  const rebookFrom = (b: any) => {
    if (rebookAsked.current) return;
    rebookAsked.current = true;
    askRebook(b.id, Date.now());
    router.dismissTo('/home');
  };

  // ─── Booking Card ─────────────────────────────────────────────────────────────
  // צ'אט לקוח↔נותן שירות, דרך מסך ההודעות הכללי כמו בלוח העבודות. אותו תנאי
  // כמו באתר (ClientBookings): יש מי לדבר איתו, וההזמנה לא בוטלה. עבודה בלוח
  // שאיש לא לקח עדיין היא בלי cleanerId, ולמנקת הדגמה (bot_/bot-, או מספר
  // קטן בנתונים ישנים) אין מי שיענה.
  const canChatWithCleaner = (b: any) =>
    !!b.cleanerId && !/^(bot[-_]|\d{1,2}$)/.test(String(b.cleanerId)) && b.status !== 'cancelled';
  const chatOpeningRef = useRef(false);
  // פרטי ההזמנה הם מודל, וכל מה שנפתח מכרטיס בתוכו נפתח מתחתיו: iOS לא מציג מודל
  // מעל מודל, לא קורה כלום והמסך נשאר תקוע. סוגרים קודם ומחכים. הדגל: בזמן שהחלון
  // נסגר הוא עדיין על המסך, ולחיצה שנייה הייתה פותחת את אותו הדבר פעמיים.
  const overSheet = (open: () => void) => {
    if (chatOpeningRef.current) return;
    if (!activeBookingDetail) { open(); return; }
    chatOpeningRef.current = true;
    setActiveBookingDetail(null);
    setTimeout(() => { chatOpeningRef.current = false; open(); }, 400);
  };

  // From the provider's payment sheet. What cannot be opened is said and logged
  // without the address: it carries the client's phone and the message.
  const openFromPaySheet = (url: string) => {
    Linking.openURL(url).catch(() => {
      logError('profile:paySheet', 'the link did not open');
      Alert.alert('', settleWords(lang).openFailed);
    });
  };
  // "Set up now" there: the sheet closes first, then the form opens on the fields.
  const editFromPaySheet = () => {
    setPaySheetOpen(false);
    setTimeout(() => { void openEditProfile(true); }, 400);
  };

  // מגיעים מהתפריט הצדדי: ישר ללשוניות, לא לראש הפרופיל. פעם אחת, כי מעבר בין
  // לשוניות משנה את הגובה ואסור לו להזיז את המסך.
  const profileScrollRef = useRef<ScrollView>(null);
  const jumpedToBookingsRef = useRef(false);
  // The card a push was about: where it stands in the list, under the list's own place.
  const listTopRef = useRef(0);
  const showWanted = (y: number) => {
    setTimeout(() => profileScrollRef.current?.scrollTo({ y: Math.max(0, listTopRef.current + y - 12), animated: true }), 150);
  };
  const jumpToBookings = (y: number) => {
    listTopRef.current = y;
    if (!section || jumpedToBookingsRef.current) return;
    jumpedToBookingsRef.current = true;
    profileScrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: false });
  };

  const openBookingChat = (b: any) => overSheet(() => router.push({ pathname: '/messages', params: {
    openChatId: [uid, b.cleanerId].sort().join('_'),
    openOtherUid: b.cleanerId,
    // בלי שם ממציא: מה שנשלח לכאן נשמר בשיחה וחוסם את חיפוש השם האמיתי.
    openOtherName: b.cleanerName || '',
  } }));

  /** Camera and gallery side by side, in the edit-profile sheet. */
  const sourceButtons = (onPick: (source: 'gallery' | 'camera') => void) => (
    <View style={[ep.sourceRow, { flexDirection: 'row-reverse' }]}>
      <TouchableOpacity style={ep.sourceBtn} onPress={() => onPick('camera')}>
        <T style={ep.sourceBtnText}>{t.cameraOption}</T>
      </TouchableOpacity>
      <TouchableOpacity style={ep.sourceBtn} onPress={() => onPick('gallery')}>
        <T style={ep.sourceBtnText}>{t.galleryOption}</T>
      </TouchableOpacity>
    </View>
  );

  // row-reverse in Hebrew and Arabic: the app never calls forceRTL, so a plain row
  // would put the first button on the physical left.
  const cardActions = [s.cardActions, { flexDirection: 'row-reverse' } as const];
  // hitSlop keeps the tap area near finger size now that the button itself is small.
  // off: grey — the tap still answers, with the reason (accessibilityState.disabled
  // would swallow it), and a screen reader hears the reason with the name.
  const cardBtn = (label: string, onPress: () => void, box?: object, text?: object, off = false) => (
    <TouchableOpacity style={[s.cardBtn, box]} hitSlop={{ top: 4, bottom: 4 }} onPress={onPress} {...(off ? { accessibilityRole: 'button' as const, accessibilityHint: trNow('dnyTitle') } : null)}>
      <T style={[s.cardBtnText, text]}>{label}</T>
    </TouchableOpacity>
  );

  // "עריכה או ביטול" on the waiting urgent request's row (23.12.2026). The
  // request, with ✏️ and cancel, lives in the urgent window of the home screen,
  // so the row goes BACK to the home screen that is already there:
  // router.dismissTo closes every screen above it — this one, and the diary,
  // the support chat or another copy of this screen it was opened over —
  // wherever the bookings were opened from (the header, the menu, a
  // notification). With no home screen underneath, this screen is replaced by
  // one, as before.
  //
  // Never a second home screen over the first. Until the review of 23.12.2026
  // this was router.replace('/home' + a parameter): the home screen underneath
  // stayed mounted with what it knew of the request and all its listeners (on
  // iOS a swipe from the edge went back to it, with no waiting line after an
  // edit), and every press left one more.
  //
  // The ask is left for the home screen, with its time, and not sent as a
  // route parameter (lib/urgentWait askUrgentWait): it takes it when it comes
  // to the front, reads the request again, and opens the window in its turn
  // among its own windows (home.tsx, urgentAsk). Once: this screen is on its
  // way out, and a second press while it slides away would leave an ask that
  // the home screen has already come to the front without.
  const urgentWaitAsked = useRef(false);
  const openUrgentWait = () => {
    if (urgentWaitAsked.current) return;
    urgentWaitAsked.current = true;
    askUrgentWait(Date.now());
    router.dismissTo('/home');
  };

  // compact: the client's history — the website's card, without the cleaning's details.
  const renderBookingCard = (b: any, forCleaner = false, compact = false, extra?: React.ReactNode) => {
    const isDone   = b.status === 'done';
    const isActive = b.status === 'active';
    const hasTimes = b.startedAt || b.finishedAt;

    // צבע גבול שמאלי לפי סטטוס
    const statusBorderColor =
      b.status === 'done'      ? '#10B981' :
      b.status === 'active'    ? '#3B82F6' :
      b.status === 'onway'     ? '#F59E0B' :
      b.status === 'confirmed' ? '#8B5CF6' :
      b.status === 'cancelled' ? '#EF4444' : C.blueBorder;

    const personName = forCleaner ? (b.clientName || t.clientWord) : (b.cleanerName || trNow('providerWord'));
    // יום העבודה עבר: "בדרך" ו"התחל" על עבודה משבוע שעבר היו שולחים ללקוח פוש.
    // אבל היא לא יכולה להיתקע: מנקה ששכחה ללחוץ עדיין מסיימת אותה, ומה שלא קרה
    // היא מבטלת. "סיום" בלי "התחל" מחייב לפי השעות שסוכמו (handleEndCleaning).
    // Not while its booked hours still run past midnight (pastAndOver).
    const pastDay = pastAndOver(b);
    // אף אחד לא לקח או אישר עד השעה שנקבעה — היא נגמרה, לא "ממתינה".
    // אין עריכה, והתווית "פג תוקף" (lib/bookingSlot, כמו באתר). גם אצל נותן
    // השירות (9.12.2026): בקשה שלא ענה עליה עוברת להיסטוריה, ושם היא הייתה
    // "ממתין" בזמן שהלקוח רואה "פג תוקף".
    const overdue = unansweredPast(b);
    // A request to one provider that he never answered: nobody called it off, so
    // there is nothing to cancel, to pay or to rate — only to book again
    // (24.12.2026). The server writes it 'expired' a little after its hour.
    const unanswered = !!b.cleanerId && (b.status === 'expired' || overdue);
    const toReplace = !forCleaner && !compact && canReplace(b, new Date(nowMs));
    const unclosedPastJob = pastDay && (b.status === 'confirmed' || b.status === 'onway');
    // Its day has not come: "on my way", "start", "end" and "got the money" are grey, a line says
    // when they open, and a tap says it again (Ofek, 23.12.2026).
    const notYet = forCleaner && !compact && ['confirmed', 'onway', 'active'].includes(b.status) && dayNotYet(b, new Date(nowMs));
    // The client's own two steps, by the one clock of the screen (23.12.2026,
    // as on the website). Rating opens once the job is over, not once it is
    // `done`: a provider who forgets "end" left the client with no way to rate.
    const now = new Date(nowMs);
    const w = settleWords(lang);
    const canPay = !forCleaner && !unanswered && payOffered(b, now);
    const canRate = !forCleaner && !unanswered && canRateNow(b, now);
    // A finished job says to both whether it was paid (lib/payWays moneyState), and
    // the provider can take a mark back that was pressed by mistake.
    const money = compact ? moneyState(b) : null;
    const undoGot = forCleaner && mayUndoGot(b, now) && (
      <TouchableOpacity accessibilityRole="button" hitSlop={8} onPress={() => { void undoGotMoney(b); }}>
        <T style={{ fontSize: 12, fontWeight: '700', color: C.textSub, textDecorationLine: 'underline' }}>{w.gotUndo}</T>
      </TouchableOpacity>
    );
    // Nor is a job called off once its hours are over: until midnight it could be.
    const overForClient = !forCleaner && jobOver(b, now);
    // What the client said, until she says the money is here: then it is as it was.
    // Hers also when more time was added after it — how much was marked and what is
    // left; his own button asks him for the rest.
    const saidWay = b.paymentStatus !== 'paid' ? paidWith(b) : null;
    const saidPaid = !saidWay ? ''
      : payDone(b) ? (forCleaner ? w.clientPaid(saidWay) : w.youPaid(saidWay))
      : forCleaner && amountMarked(b) > 0 ? w.clientPaidPart(saidWay, amountMarked(b), amountDue(b)) : '';
    // This job is to be paid by Bit, PayBox or a transfer and she has left nothing
    // to pay it to. By what she gave for payments: the phone on her profile may
    // not be the one in Bit. Only a way her clients are shown (payWaysOf), only
    // once her own details were read (myPay) — and from her history, only while
    // a client is still asked to pay. Not when he paid a part another way than the
    // booked one: that is how he pays. As the website's CleanerDashboard.
    const payGap = ((): PayWay | null => {
      const way = b.payment as PayWay;
      if (!forCleaner || !myPay || !['confirmed', 'onway', 'active', 'done'].includes(b.status)) return null;
      if (saidWay && saidWay !== way) return null;
      if (!payWaysOf(myWays, way).includes(way)) return null;
      if (!detailsMissing(way, { bitLink: myPay.bitLink, payboxLink: myPay.payboxLink, phone: myPay.bitPhone, bankAccount: myPay.bankAccount })) return null;
      return !payDone(b) && (!compact || payOffered(b, now)) ? way : null;
    })();
    // The hours booked — what the price is for. The time actually worked is in the
    // start/end/duration chips below.
    const hours = b.hours;
    // A finished job at what it came to — never below what was agreed
    // (lib/bookingAmount): jobs closed before 7.11.2026 recorded "₪1".
    const total = isDone ? bookingAmount(b) : b.total;

    return (
      <View key={b.id} style={[s.bookingCard, compact
        ? { borderRadius: 16, padding: 0, overflow: 'hidden' }
        : { borderEndWidth: 4, borderEndColor: statusBorderColor, borderRadius: 16, padding: 0, overflow: 'hidden' },
        flashId === b.id && { borderWidth: 2, borderColor: C.blue }]}>

        {compact ? (() => {
          // ההיסטוריה — של הלקוח ושל נותן השירות באותו כרטיס (כמו באתר): סוג הניקיון
          // ועם מי (הצד השני), הסטטוס, היום והשעה, הכתובת והמחיר. בלי פירוט הניקיון.
          const row = 'row-reverse' as const;
          // Hebrew's edge; the mirrored root (app/_layout) swaps it for the other five.
          const align = 'right' as const;
          const keys = Array.isArray(b.serviceTypes) && b.serviceTypes.length ? b.serviceTypes : String(b.serviceType || '').split(' + ').filter(Boolean);
          const st = overdue ? 'expired' : b.status;
          return (
            <View style={{ padding: 14, gap: 8 }}>
              <View style={{ flexDirection: row, alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flexDirection: row, alignItems: 'center', gap: 8, flex: 1 }}>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontSize: 15, fontWeight: '800', color: C.textDark, textAlign: align }}>{keys.map((k: string) => t.types[k] || k).join(', ') || '—'}</T>
                    <T style={{ fontSize: 12, color: C.textSub, textAlign: align }}>{(t as any).withCleanerLabel ?? 'עם'} {(forCleaner ? b.clientName : b.cleanerName) || '—'}</T>
                  </View>
                </View>
                <View style={getStatusStyle(st)}><T style={getStatusTextStyle(st)}>{unanswered ? trNow('reqExpired') : getStatusLabel(st)}</T></View>
              </View>
              <T style={{ fontSize: 13, color: C.textSub, textAlign: align, writingDirection: isRTL ? 'rtl' : 'ltr' }}>
                {b.bookingDate ? formatJobDate(String(b.bookingDate)) : '—'} {(t as any).atHour ?? 'בשעה'} {b.startTime || '--:--'}   {hours} {t.hoursUnit}{roomsTagOf(b) ? `   ${roomsTagOf(b)}` : ''}
              </T>
              {b.address ? <T style={{ fontSize: 13, color: C.textSub, textAlign: align, writingDirection: isRTL ? 'rtl' : 'ltr' }}>{addressText(b.address, trLang())}</T> : null}
              <T style={{ fontSize: 15, fontWeight: '800', color: C.textDark, textAlign: align }}>₪{total}</T>
              {(money === 'paid' || (money === 'open' && !saidPaid)) && (
                <View style={{ flexDirection: row, alignItems: 'center', gap: 10 }}>
                  <View style={money === 'paid' ? [s.detailPill, s.statusPill] : [s.detailPill, s.statusPillPending]}>
                    <T style={money === 'paid' ? s.statusPillText : s.statusPillTextPending}>{money === 'paid' ? w.paid : w.notMarkedPaid}</T>
                  </View>
                  {money === 'paid' && undoGot}
                </View>
              )}
            </View>
          );
        })() : (<>
        {/* ── שורה עליונה: שם + מחיר ── */}
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 14, paddingBottom: 8 }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10, flex: 1 }}>
            <View style={[s.bookingAvatar, { backgroundColor: statusBorderColor }]}>
              <T style={s.bookingAvatarText}>{String(personName).charAt(0)}</T>
            </View>
            <View style={{ flex: 1 }}>
              <T style={[s.bookingName, { fontSize: 16 }]}>{personName}</T>
              <T style={[s.bookingDate, { fontSize: 11 }]}>{t.bookedOnLabel} {formatDate(b.createdAt, lang)}</T>
            </View>
          </View>
          {/* מחיר */}
          <View style={{ alignItems: 'flex-end' }}>
            <T style={{ fontSize: 20, fontWeight: '900', color: statusBorderColor }}>₪{total}</T>
            {isDone && b.total != null && total !== b.total && (
              <T style={{ fontSize: 11, color: C.textSub, textDecorationLine: 'line-through' }}>₪{b.total}</T>
            )}
          </View>
        </View>

        {/* ── קו הפרדה ── */}
        <View style={{ height: 1, backgroundColor: C.blueBorder, marginHorizontal: 14 }} />

        {/* ── פרטי הניקיון ── */}
        <View style={{ paddingHorizontal: 14, paddingVertical: 10, gap: 8 }}>

          {/* תאריך + שעה */}
          {(b.bookingDate || b.startTime) && (
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
              <T style={{ fontSize: 13, color: C.textDark, fontWeight: '700' }}>
                {b.bookingDate ? dateOnly(b.bookingDate).toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' }).replace(/\u200F/g, '') : ''}
                {b.startTime ? `  ${b.startTime}` : ''}
              </T>
            </View>
          )}

          {/* סוג ניקיון */}
          {(() => {
            const svc = (Array.isArray(b.serviceTypes) && b.serviceTypes.length
              ? b.serviceTypes.map((st: string) => t.types[st] || st).join(', ')
              : (b.serviceType ? String(b.serviceType).split(' + ').map((st: string) => t.types[st] || st).join(', ') : ''));
            return svc ? <T style={{ fontSize: 13, fontWeight: '800', color: C.blue }}>{svc}</T> : null;
          })()}

          {/* שעות + תשלום + סטטוס */}
          <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
            <View style={s.detailPill}>
              <T style={s.detailPillText}>{hours} {t.hoursUnit}</T>
            </View>
            {!!roomsTagOf(b) && (
              <View style={s.detailPill}>
                <T style={s.detailPillText}>{roomsTagOf(b)}</T>
              </View>
            )}
            {/* No payment on the booking (an old one, or one written without it): no
                pill, rather than an empty one between the hours and the status. */}
            {!!b.payment && (
              <View style={s.detailPill}>
                <T style={s.detailPillText}>{b.payment === 'bit' ? t.payBit : b.payment === 'cash' ? t.payCash : b.payment === 'paybox' ? t.payPaybox : b.payment === 'bank' ? t.payBank : b.payment === 'card' ? t.payCard : b.payment}</T>
              </View>
            )}
            <View style={getStatusStyle(overdue ? 'expired' : b.status)}>
              <T style={getStatusTextStyle(overdue ? 'expired' : b.status)}>{unanswered ? trNow('reqExpired') : getStatusLabel(overdue ? 'expired' : b.status)}</T>
            </View>
            {b.recurring === 'weekly'  && <T style={s.recurBadge}>{b.seriesId ? trNow('serBadge') : t.recurBadgeWeekly}</T>}
            {b.recurring === 'monthly' && <T style={s.recurBadge}>{b.seriesId ? trNow('serBadge') : t.recurBadgeMonthly}</T>}
          </View>

          {/* Progress bar — cleaner side only */}
          {forCleaner && !['cancelled', 'expired', 'handled'].includes(b.status) && (() => {
            // Hebrew as drawn; the other languages had these five in Hebrew too.
            const tx = t as any;
            const heb = trLang() === 'he';
            const steps = [
              { key: 'pending',   label: heb ? 'ממתין'  : tx.pendingStatus },
              { key: 'confirmed', label: heb ? 'אושר'   : tx.confirmedStatus },
              { key: 'onway',     label: heb ? 'בדרך'   : tx.onwayStatus },
              { key: 'active',    label: heb ? 'פעיל'   : tx.activeStatus },
              { key: 'done',      label: heb ? 'הסתיים' : tx.doneStatus },
            ];
            const statusOrder: Record<string, number> = { pending: 0, confirmed: 1, onway: 2, active: 3, done: 4 };
            const currentIdx = statusOrder[b.status] ?? 0;
            const last = steps.length - 1;
            const seg = (on: boolean, hidden: boolean) => (
              <View style={{ flex: 1, height: 2, backgroundColor: hidden ? 'transparent' : on ? C.blue : C.grayBorder }} />
            );
            return (
              <View style={{ marginTop: 10, marginBottom: 2 }}>
                {/* "ממתין" first from the right in Hebrew, as the rest of the card reads.
                    Five equal columns, the line drawn in halves on each side of the dot:
                    a label gets a fifth of the card, not the ninth it had when the
                    lines were columns of their own ("Confirmed" broke mid-word). */}
                <View style={{ flexDirection: 'row-reverse' }}>
                  {steps.map((step, i) => (
                    <View key={step.key} style={{ flex: 1, alignItems: 'center' }}>
                      {/* Same direction as the row, so the first half faces the previous step.
                          -1 each side: the halves overlap by a point instead of leaving
                          a hairline gap where two columns meet on a fractional pixel. */}
                      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', alignSelf: 'stretch', marginHorizontal: -1 }}>
                        {seg(i <= currentIdx, i === 0)}
                        <View style={{
                          width: 22, height: 22, borderRadius: 11,
                          backgroundColor: i <= currentIdx ? C.blue : C.grayBorder,
                          alignItems: 'center', justifyContent: 'center',
                          borderWidth: i === currentIdx ? 2 : 0, borderColor: C.blueDark,
                        }}>
                          {i === currentIdx && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.white }} />}
                        </View>
                        {seg(i < currentIdx, i === last)}
                      </View>
                      <T
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                        style={{ fontSize: 8, color: i <= currentIdx ? C.textDark : C.textSub, marginTop: 3, textAlign: 'center', alignSelf: 'stretch', paddingHorizontal: 2 }}
                      >{step.label}</T>
                    </View>
                  ))}
                </View>
              </View>
            );
          })()}

          {/* סוג שירות + פירוט. The name over the list only when the card names
              more than one service above: with one it said "ניקיון רגיל" twice. */}
          {b.serviceType && (
            <View style={{ gap: 4 }}>
              {(Array.isArray(b.serviceTypes) ? b.serviceTypes.length : String(b.serviceType).split(' + ').length) > 1 && (
                <T style={{ fontSize: 12, fontWeight: '700', color: C.textDark }}>{String(b.serviceType).split(' + ').map((k: string) => t.types[k] || k).join(' + ')}</T>
              )}
              {SERVICE_DETAIL[b.serviceType] && (
                <View style={{ backgroundColor: C.bluePale, borderRadius: 8, padding: 8, borderWidth: 1, borderColor: C.blueBorder }}>
                  {serviceLinesFor(b.serviceType, lang).map((line: string, i: number) => (
                    <T key={i} style={{ fontSize: 11, color: C.textDark, lineHeight: 18 }}>{line}</T>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* כתובת */}
          {b.address ? (
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
              {/* LRM in a left-to-right language: a Hebrew address put the 📍 at
                  the end of the line there. */}
              <T style={[s.addressText, { fontSize: 13, flex: 1 }]}>{isRtlNow() ? '' : '\u200E'}{addressText(b.address, trLang())}</T>
              {/* Navigation, for the one who drives there, while the job is
                  still ahead of her (lib/navigate). */}
              {forCleaner && ['confirmed', 'onway', 'active'].includes(b.status) && !!navigationQuery(b.address) && (
                <TouchableOpacity
                  accessibilityRole="button"
                  style={s.navBtn}
                  onPress={() => Alert.alert((t as any).navigateTitle ?? 'ניווט לכתובת', navigationQuery(b.address), [
                    { text: 'Waze', onPress: () => { Linking.openURL(wazeUrl(b.address)).catch(() => {}); } },
                    { text: 'Google Maps', onPress: () => { Linking.openURL(googleMapsUrl(b.address)).catch(() => {}); } },
                    { text: t.cancel, style: 'cancel' },
                  ])}
                >
                  <T style={s.navBtnText}>{(t as any).navigateBtn ?? 'ניווט'}</T>
                </TouchableOpacity>
              )}
            </View>
          ) : forCleaner && (b.addrCity || b.status === 'pending') ? (
            // Before she approves: the town alone, so she can decide (Ofek,
            // 2.12.2026); the street, flat and phone come once she confirms.
            // A booking from before the town was required may have none. The
            // note is for a booking still waiting for her: a confirmed one whose
            // address has not loaded yet said "after you approve" (12.12.2026).
            <T style={[s.addressText, { fontSize: 13 }]}>
              {cityOf(t, b.addrCity)}{b.addrCity && b.status === 'pending' ? '\n' : ''}
              {b.status === 'pending' && <T style={{ fontSize: 12, color: C.textMid }}>{t.addressAfterApproval}</T>}
            </T>
          ) : null}

          {/* The client's phone, from the booking's private half — readable to
              the cleaner on the same terms as the street, once she has confirmed
              (lib/bookingDetails). Tap to call. The client's own card leaves it out. */}
          {forCleaner && b.phone && ['confirmed', 'onway', 'active', 'done'].includes(b.status) ? (
            <TouchableOpacity onPress={() => Linking.openURL(`tel:${String(b.phone).replace(/[^\d+]/g, '')}`).catch(() => {})} accessibilityRole="link">
              <T style={[s.addressText, { fontSize: 13, marginTop: 0, color: C.blue, textDecorationLine: 'underline' }]}>{isRtlNow() ? '' : '\u200E'}{b.phone}</T>
            </TouchableOpacity>
          ) : null}

          {/* What the client wrote about the job — from the private half once she holds it,
              or the public copy an urgent request or a board job carries. */}
          {(b.notes || b.publicNotes) ? <T style={{ fontSize: 13, color: C.textDark, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>{b.notes || b.publicNotes}</T> : null}

          {/* תשלום אושר */}
          {b.paymentStatus === 'paid' && (
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6, backgroundColor: '#D1FAE5', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 }}>
              <T style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#065F46', textAlign: 'right' }}>{t.paymentApproved}</T>
              {undoGot}
            </View>
          )}
        </View>
        </>)}

        {/* לכרטיס אין padding משלו, ובלי הבלוק הזה הכפתורים נמתחו מקצה לקצה */}
        <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 10 }}>

          {/* Start / End time row */}
          {hasTimes && !compact && (
            <View style={s.timesRow}>
              {b.startedAt && (
                <View style={s.timeChip}>
                  <T style={s.timeChipLabel}>{t.startedAtLabel}</T>
                  <T style={s.timeChipVal}>{formatTime(b.startedAt, lang)}</T>
                </View>
              )}
              {b.finishedAt && (
                <View style={s.timeChip}>
                  <T style={s.timeChipLabel}>{t.finishedAtLabel}</T>
                  <T style={s.timeChipVal}>{formatTime(b.finishedAt, lang)}</T>
                </View>
              )}
              {b.startedAt && b.finishedAt && !stampEarly(b, b.startedAt) && (
                <View style={[s.timeChip, { backgroundColor: C.greenBg }]}>
                  <T style={s.timeChipLabel}>{t.durationLabel}</T>
                  <T style={[s.timeChipVal, { color: C.green }]}>{calcDuration(b.startedAt, b.finishedAt)}</T>
                </View>
              )}
            </View>
          )}

          {/* Before / After photos — לקוח בלי תמונות לא צריך כותרת ריקה */}
          {isDone && (forCleaner || b.beforePhotos?.length > 0 || b.afterPhotos?.length > 0) && (
            <View>
              <T style={{ fontSize: 11, fontWeight: '700', color: C.textSub, marginBottom: 6, textAlign: 'right' }}>{t.photosTitle}</T>
              {forCleaner && (
                <View style={{ flexDirection: 'row-reverse', gap: 8, flexWrap: 'wrap' }}>
                  <TouchableOpacity style={s.photoBtn} onPress={() => uploadJobPhoto(b.id, 'before')}>
                    <T style={s.photoBtnText}>{t.beforePhotosLabel}</T>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.photoBtn, { backgroundColor: '#EDE9FE', borderColor: '#7C3AED' }]} onPress={() => uploadJobPhoto(b.id, 'after')}>
                    <T style={[s.photoBtnText, { color: '#7C3AED' }]}>{t.afterPhotosLabel}</T>
                  </TouchableOpacity>
                </View>
              )}
              {!forCleaner && ((b.beforePhotos?.length > 0) || (b.afterPhotos?.length > 0)) && (
                <TouchableOpacity style={s.photoBtn} onPress={() => {
                  const all = [...(b.beforePhotos || []), ...(b.afterPhotos || [])];
                  overSheet(() => { setPhotoViewerUris(all); setPhotoViewerIdx(0); setPhotoViewerOpen(true); });
                }}>
                  <T style={s.photoBtnText}>{t.viewPhotos} ({(b.beforePhotos?.length || 0) + (b.afterPhotos?.length || 0)})</T>
                </TouchableOpacity>
              )}
              {b.beforePhotos?.length > 0 && (
                <ScrollView horizontal style={{ marginTop: 8 }} showsHorizontalScrollIndicator={false}>
                  {b.beforePhotos.map((uri: string, i: number) => (
                    <TouchableOpacity key={i} onPress={() => overSheet(() => { setPhotoViewerUris(b.beforePhotos); setPhotoViewerIdx(i); setPhotoViewerOpen(true); })}>
                      <Image source={{ uri }} style={{ width: 56, height: 56, borderRadius: 8, marginEnd: 6 }} contentFit="cover" />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
              {b.afterPhotos?.length > 0 && (
                <ScrollView horizontal style={{ marginTop: 6 }} showsHorizontalScrollIndicator={false}>
                  {b.afterPhotos.map((uri: string, i: number) => (
                    <TouchableOpacity key={i} onPress={() => overSheet(() => { setPhotoViewerUris(b.afterPhotos); setPhotoViewerIdx(i); setPhotoViewerOpen(true); })}>
                      <Image source={{ uri }} style={{ width: 56, height: 56, borderRadius: 8, marginEnd: 6, borderWidth: 2, borderColor: '#7C3AED' }} contentFit="cover" />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>
          )}

          {!forCleaner && Number(b.cleanerRating) > 0 && (
            <View style={s.ratedRow}>
              <T style={s.ratedLabel}>{t.ratedLabel}: </T>
              {[1,2,3,4,5].map(i => (
                <T key={i} style={{ color: i <= b.cleanerRating ? C.gold : C.blueBorder, fontSize: 14 }}>★</T>
              ))}
            </View>
          )}
          {/* "שילמתי" is the client's own mark; "got the money" stays hers (lib/payWays). */}
          {!!saidPaid && (
            <View style={s.saidPaid}>
              <T style={s.saidPaidText}>{saidPaid}</T>
            </View>
          )}
          {!!payGap && (
            <View style={s.payGap}>
              <T style={s.payGapText}>{w.addDetails(payGap)}</T>
              {cardBtn(w.addDetailsBtn, () => overSheet(() => { void openEditProfile(true); }), { backgroundColor: C.blue, width: 'auto', paddingHorizontal: 14 })}
            </View>
          )}

          {/* More time, with the client's approval: her request and its answer,
              the client's approve / decline, what an extended job was first
              agreed at (lib/JobExtensionUI — the website draws the same). */}
          {!compact && <ExtensionStrip b={b} forCleaner={forCleaner} allowAsk={!pastDay && !notYet} />}

          {/* Into the phone's calendar: by itself when the app has access
              (app/_layout), so the button is here only when it has none — one
              tap asks, and every booking goes in (Ofek 18.12.2026). */}
          {!compact && b.status === 'confirmed' && calAccess === 'off' && (
            <TouchableOpacity
              style={s.calAddBtn}
              hitSlop={{ top: 4, bottom: 4 }}
              accessibilityRole="button"
              onPress={() => { void enableCalendarSync(); }}
            >
              <T style={s.calAddBtnText}>{trNow('calAddBtn')}</T>
            </TouchableOpacity>
          )}

          {/* A regular cleaning: its box inside the card, above the buttons, like
              everything else on it (Ofek 18.12.2026). */}
          {extra}
          {/* A booking that is no visit of a series: "שינוי מועד", or the request waiting on it (23.12.2026). */}
          {!compact && <OneOffMove b={b} forCleaner={forCleaner} />}

          {toReplace && (
            <T style={{ fontSize: 13, fontWeight: '700', color: C.textSub, textAlign: 'right' }}>{trNow('reqNoAnswer')}</T>
          )}

          {notYet && (
            <View style={s.dayNotYet}>
              <T style={s.dayNotYetText}>{`🔒 ${trNow('dnyLine', { date: jobDayText(b, true) })}`}</T>
              {b.status !== 'confirmed' && <T style={s.dayNotYetUndo}>{trNow('dnyUndo', { undo: String((b.status === 'onway' ? (t as any).undoOnWayBtn : (t as any).undoShortBtn) || '') })}</T>}
            </View>
          )}

          {/* כל הפעולות של הכרטיס בשורה אחת, בסדר של האתר: צ'אט ראשון, ביטול אחרון */}
          <View style={cardActions}>
            {/* בהיסטוריה כמו אצל הלקוח: אין צ'אט על הזמנה שבוטלה */}
            {forCleaner && !(compact && b.status === 'cancelled') && cardBtn(compact ? t.chatBtn : (t.chatWithClient || "צ'אט"), () => overSheet(() => openCleanerChat(b)), s.cardBtnOutline, s.cardBtnOutlineText)}
            {!forCleaner && canChatWithCleaner(b) && cardBtn(t.chatBtn, () => openBookingChat(b), s.cardBtnOutline, s.cardBtnOutlineText)}

            {/* Pay, and rate — the client's. Paying opens lib/PaySheet, rating the one
                window there is for it (lib/RateWindow); רק הלקוח מדרג את המנקה. */}
            {canPay && cardBtn(b.clientPaidAt ? w.payRest(amountDue(b)) : w.pay(amountDue(b)), () => overSheet(() => setPayTarget(b)), { backgroundColor: C.blue })}
            {canRate && cardBtn(`${t.rateTitle}`, () => overSheet(() => setRateTarget(b)), { backgroundColor: C.blue })}

            {/* A request to one provider: somebody else for the same hour while he has
                not answered, and "book again" once its hour went by unanswered. */}
            {toReplace && cardBtn(replacing === b.id ? '…' : trNow('replaceBtn'), () => handleReplace(b), { backgroundColor: C.blue })}
            {!forCleaner && unanswered && canChatWithCleaner(b) && cardBtn(trNow('recurRebookBtn'), () => rebookFrom(b), { backgroundColor: C.blue })}

            {/* Edit — the client's own job on the board, while nobody has taken it.
                Opens "ניקיון בזמן שלך" with its details (home.tsx, editJobId). */}
            {!forCleaner && b.open === true && !b.cleanerId && b.status === 'pending' && !overdue && cardBtn(
              `${(t as any).editJobBtn ?? 'עריכת המודעה'}`,
              () => router.replace({ pathname: '/home', params: { editJobId: b.id } }),
              s.cardBtnOutline, s.cardBtnOutlineText,
            )}

            {/* ─── הזמנה שממתינה להחלטה שלי — קודם מאשרים ─── */}
            {forCleaner && awaitsMyApproval(b, uid) && cardBtn(t.approveBookingBtn, () => setPendingConfirmBooking(b), { backgroundColor: '#16A34A' })}

            {/* Cleaner action buttons — רק אחרי אישור.
                "בדרך" ו"התחל ניקיון" כתבו onway/active ישירות מ-pending, כלומר
                עבודה יכלה לרוץ עד סופה בלי לעבור confirmed אף פעם — וסנכרון היומן
                וההודעה ללקוח תלויים שניהם ב-confirmed. קודם זה לא קרה כי תפיסה
                מהלוח קפצה ישר ל-confirmed; מרגע שהיא נשארת ממתינה, זה הפך למסלול
                אמיתי שמסתיים בלי יומן ובלי שהלקוח ידע שאושר. */}
            {forCleaner && !pastDay && b.status === 'confirmed' && cardBtn(t.onWayBtn, () => handleOnWay(b), notYet ? s.cardBtnNotYet : { backgroundColor: '#EA580C' }, notYet ? s.cardBtnNotYetText : undefined, notYet)}
            {forCleaner && !pastDay && (b.status === 'confirmed' || b.status === 'onway') && cardBtn(`${t.startCleaningBtn}`, () => handleStartCleaning(b), notYet ? s.cardBtnNotYet : { backgroundColor: C.blue }, notYet ? s.cardBtnNotYetText : undefined, notYet)}
            {forCleaner && b.status === 'onway' && cardBtn(`${(t as any).undoOnWayBtn ?? 'ביטול "אני בדרך"'}`, () => handleUndoProgress(b), s.cardBtnQuiet, s.cardBtnQuietText)}
            {forCleaner && (isActive || unclosedPastJob) && cardBtn(
              `${t.endCleaningBtn}`,
              () => {
                if (notYet) return tellDayNotYet(b, t.endCleaningBtn);
                // Under 15 minutes since "start": asked whether it is really over.
                // Either way the amount shown is the agreed one (handleEndCleaning).
                const tt = t as any;
                const mins = b.startedAt ? Math.max(0, Math.floor((Date.now() - new Date(b.startedAt).getTime()) / 60000)) : null;
                const early = mins !== null && mins < 15;
                const amount = String(tt.endAmountAgreed ?? 'הסכום נשאר כפי שסוכם: ₪{x}.').replace('{x}', String(Number(b.total) || 0));
                Alert.alert(
                  early ? (tt.endEarlyTitle ?? 'סיימת כבר?') : (tt.endConfirmTitle ?? 'לסיים את העבודה?'),
                  early ? `${String(tt.endEarlyStarted ?? 'העבודה התחילה לפני {m} דקות.').replace('{m}', String(mins))}\n${amount}` : amount,
                  [
                    { text: early ? (tt.endNotYetBtn ?? 'עוד לא') : (t.cancel ?? 'ביטול'), style: 'cancel' },
                    { text: early ? (tt.endYesBtn ?? 'כן, סיימתי') : (tt.endFinishBtn ?? 'סיום'), onPress: () => handleEndCleaning(b) },
                  ],
                );
              },
              notYet ? s.cardBtnNotYet : { backgroundColor: C.green }, notYet ? s.cardBtnNotYetText : undefined, notYet,
            )}
            {/* The short label, as on the site: the long one takes two lines at this
                size, and there is no cancel beside it here to confuse it with. */}
            {forCleaner && isActive && cardBtn(`${(t as any).undoShortBtn ?? 'ביטול'}`, () => handleUndoProgress(b), s.cardBtnQuiet, s.cardBtnQuietText)}

            {/* Payment received button */}
            {forCleaner && b.paymentStatus && b.paymentStatus !== 'paid' && ['confirmed', 'onway', 'active', 'done'].includes(b.status) && cardBtn(
              gotMoneyLabel(b),
              () => (notYet ? tellDayNotYet(b, gotMoneyLabel(b)) : askGotMoney(b)),
              notYet ? s.cardBtnNotYet : s.cardBtnOutline, notYet ? s.cardBtnNotYetText : s.cardBtnOutlineText, notYet,
            )}

            {/* Cancel button — pending/confirmed/onway, both client and cleaner (כולל דחוף) */}
            {!unanswered && (forCleaner || (!pastDay && !overForClient) || b.status === 'pending') && (b.status === 'pending' || b.status === 'confirmed' || b.status === 'onway') && cardBtn(t.cancelBookingBtn, () => handleCancelBooking(b), s.cardBtnCancel, s.cardBtnCancelText)}
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={s.wrap} edges={['left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor={C.blueDark} />

      <View style={[s.header, { paddingTop: (Platform.OS === 'ios' ? insets.top : (StatusBar.currentHeight || 0)) + 12 }, flipSide && { flexDirection: 'row-reverse' }]}>
        {/* One size and shape for both (Ofek, 30.11.2026): "חזרה" was a 52-point
            circle and "נגישות" a 44-point pill. lib/HeaderButton. */}
        <HeaderButton label={trNow('wordBack')} onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/home'); }} />
        <T style={s.headerTitle}>{bookingsOnly ? ((t as any).myBookingsTitle ?? 'ההזמנות שלי') : t.myProfileTitle}</T>
        <HeaderButton label={t.accessibilityTitle || 'נגישות'} onPress={() => setA11yOpen(true)} />
        <AccessibilityModal visible={a11yOpen} onClose={() => setA11yOpen(false)} />
      </View>

      {/* ── מסך טעינה כשמגיעים מפוש דחוף — מכסה את הפרופיל עד שמסך האישור נפתח ── */}
      {/* A cover, not a Modal: as a Modal it was closing in the same moment the
          confirm sheet below opened, and iOS presents nothing while another
          sheet is going away — "קח את העבודה" on an urgent job landed on the
          profile with no sheet at all (found making the tutorial video,
          25.11.2026). */}
      {acceptOverlay && !pendingConfirmBooking && (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000, elevation: 1000, backgroundColor: C.blueDark, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <ActivityIndicator size="large" color="#fff" />
          <T style={{ fontSize: 16, fontWeight: '900', color: '#fff' }}>{trNow('acceptingUrgent')}</T>
        </View>
      )}

      {/* ── מסך אישור הזמנה + צ'אט ── */}
      <Modal
        visible={!!pendingConfirmBooking}
        transparent={false}
        animationType="slide"
        onRequestClose={() => setPendingConfirmBooking(null)}
      >
        {/* Dark clock and battery on this sheet's light header: the screen's
            white ones were invisible on it (25.11.2026). */}
        <StatusBar barStyle="dark-content" />
        {/* No 'top' edge: the header below pads by insets.top itself. The
            SafeAreaView is usually 0 inside a Modal — but not always, and then
            the top was counted twice and the sheet opened under a blank band
            (found making the tutorial video, 26.11.2026). */}
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['left','right']}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>

            {/* ─── Header ─── (insets.top because SafeAreaView is 0 inside a Modal) */}
            <View style={{ backgroundColor: C.blueLight, paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: 12, borderBottomWidth: 1.5, borderBottomColor: C.blueBorder }}>
              {/* A way out for whoever wants to think it over: the iPhone has no
                  back button, and approve and turn down were the only two
                  (24.12.2026). The booking keeps waiting in the list. */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <HeaderButton label={trNow('closeBtn')} onDark={false} onPress={() => setPendingConfirmBooking(null)} />
                <T style={{ flex: 1, fontSize: 16, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>
                  {trNow('newBookingAwaiting')}
                </T>
                <View style={{ width: 72 }} />
              </View>
            </View>

            {pendingConfirmBooking && (
              <>
                {/* החלק העליון מוסתר כשהמקלדת פתוחה — כדי שהצ'אט יקבל את כל המקום */}
                {!keyboardOpen && (<>
                {/* ─── כרטיס הזמנה קומפקטי ─── */}
                <View style={{ backgroundColor: C.blueLight, marginHorizontal: 12, marginTop: 10, borderRadius: 16, padding: 14, gap: 6, borderWidth: 1.5, borderColor: C.blueBorder }}>
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
                    <T style={{ fontSize: 15, fontWeight: '900', color: C.textDark }}>{pendingConfirmBooking.clientName}</T>
                    <T style={{ fontSize: 16, fontWeight: '900', color: C.blue }}>₪{pendingConfirmBooking.total}</T>
                  </View>
                  {pendingConfirmBooking.address
                    ? <T style={{ fontSize: 13, color: C.textDark }}>{cityOf(t, pendingConfirmBooking.address)}</T>
                    : <T style={{ fontSize: 13, color: C.textDark }}>{pendingConfirmBooking.addrCity ? `${cityOf(t, pendingConfirmBooking.addrCity)}\n` : ''}<T style={{ fontSize: 12, color: C.textMid }}>{t.addressAfterApproval}</T></T>}
                  {(pendingConfirmBooking.notes || pendingConfirmBooking.publicNotes) ? <T style={{ fontSize: 13, color: C.textDark, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>{pendingConfirmBooking.notes || pendingConfirmBooking.publicNotes}</T> : null}
                  {/* Outside the days or hours she set — a booking from a build older
                      than that check, or her hours changed since. */}
                  {(() => {
                    const pb = pendingConfirmBooking;
                    const [y, mo, dd] = String(pb.bookingDate || '').split('-').map(Number);
                    const [h, mi] = String(pb.startTime || '').split(':').map(Number);
                    if (!y || !mo || !dd || !Number.isFinite(h)) return null;
                    const v = workingHoursVerdict(availability, new Date(y, mo - 1, dd).getDay(), h + (mi || 0) / 60, Number(pb.hours) || 2, availabilitySet).verdict;
                    if (v !== 'day-off' && v !== 'outside-hours') return null;
                    return <T style={{ fontSize: 12.5, fontWeight: '800', color: '#DC2626' }}>{(t as any).offHoursBookingWarn ?? 'ההזמנה מחוץ לימים או לשעות העבודה שסימנת'}</T>;
                  })()}
                  {(() => {
                    const svc = (Array.isArray(pendingConfirmBooking.serviceTypes) && pendingConfirmBooking.serviceTypes.length
                      ? pendingConfirmBooking.serviceTypes.map((st: string) => t.types[st] || st).join(', ')
                      : (pendingConfirmBooking.serviceType ? String(pendingConfirmBooking.serviceType).split(' + ').map((st: string) => t.types[st] || st).join(', ') : ''));
                    return svc ? <T style={{ fontSize: 13, fontWeight: '800', color: C.blue }}>{svc}</T> : null;
                  })()}
                  <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 }}>
                    <T style={{ fontSize: 12, color: C.textSub }}>{formatJobDate(String(pendingConfirmBooking.bookingDate || ''))}  {pendingConfirmBooking.startTime}</T>
                    <T style={{ fontSize: 12, color: C.textSub }}>{pendingConfirmBooking.hours} {t.hoursUnit}</T>
                    {!!roomsTagOf(pendingConfirmBooking) && <T style={{ fontSize: 12, color: C.textSub }}>{roomsTagOf(pendingConfirmBooking)}</T>}
                    <T style={{ fontSize: 12, color: C.textSub }}>
                      {pendingConfirmBooking.payment === 'bit' ? t.payBit : pendingConfirmBooking.payment === 'cash' ? t.payCash : pendingConfirmBooking.payment === 'paybox' ? t.payPaybox : pendingConfirmBooking.payment === 'bank' ? t.payBank : pendingConfirmBooking.payment === 'card' ? t.payCard : pendingConfirmBooking.payment}
                    </T>
                  </View>
                </View>

                {/* A regular cleaning: what approving books for her (17.12.2026). */}
                {isRecurring(pendingConfirmBooking.recurring) && !pendingConfirmBooking.seriesId && (
                  <View style={{ marginHorizontal: 12, marginTop: 8 }}>
                    <SeriesApproveBox b={pendingConfirmBooking} busy={seriesBusy} />
                  </View>
                )}

                {/* ─── כפתור שינוי שעה ─── רק בהזמנה ישירה (canSuggestTime) */}
                {canSuggestTime(pendingConfirmBooking) && (
                <TouchableOpacity
                  style={{ ...BTN, flexDirection: 'row-reverse', gap: 8, marginHorizontal: 12, marginTop: 10, backgroundColor: C.blue, paddingHorizontal: 18, alignSelf: 'flex-end', elevation: 3, shadowColor: C.blueDark, shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } }}
                  onPress={openTimeChange}
                  activeOpacity={0.82}
                >
                  <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{t.suggestTimeBtn}</T>
                </TouchableOpacity>
                )}

                {/* ─── פאנל שינוי שעה ─── */}
                {showPendingTimeChange && canSuggestTime(pendingConfirmBooking) && (
                  <View style={{ marginHorizontal: 12, marginTop: 6, backgroundColor: C.white, borderRadius: 16, padding: 14, gap: 12, borderWidth: 1.5, borderColor: C.blueBorder }}>
                    <T style={{ fontSize: 13, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>{t.altTimeForClient}</T>

                    {/* בחירת תאריך */}
                    <View style={{ gap: 4 }}>
                      <T style={{ fontSize: 12, fontWeight: '700', color: C.textSub }}>{t.dateShort}</T>
                      <TouchableOpacity
                        style={{ backgroundColor: C.bg, borderRadius: 10, borderWidth: 1.5, borderColor: C.blueBorder, paddingHorizontal: 14, paddingVertical: 12, alignItems: 'center' }}
                        onPress={() => { setShowTimePicker(false); setShowDatePicker(true); }}
                      >
                        <T style={{ fontSize: 15, fontWeight: '700', color: C.blue, textAlign: 'center' }}>
                          {pendingPickerDate.toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\u200F/g, '')}
                        </T>
                      </TouchableOpacity>
                    </View>

                    {/* לוח שנה */}
                    {showDatePicker && (
                      <DateTimePicker
                        value={pendingPickerDate}
                        mode="date"
                        display={Platform.OS === 'ios' ? 'inline' : 'calendar'}
                        minimumDate={new Date()}
                        onChange={(_, date) => {
                          if (date) {
                            setPendingPickerDate(prev => {
                              const d = new Date(date);
                              d.setHours(prev.getHours(), prev.getMinutes());
                              return d;
                            });
                          }
                          if (Platform.OS === 'android') setShowDatePicker(false);
                        }}
                      />
                    )}

                    {/* בחירת שעה */}
                    <View style={{ gap: 4 }}>
                      <T style={{ fontSize: 12, fontWeight: '700', color: C.textSub }}>{t.timeShort}</T>
                      <TouchableOpacity
                        style={{ backgroundColor: C.bg, borderRadius: 10, borderWidth: 1.5, borderColor: C.blueBorder, paddingHorizontal: 14, paddingVertical: 12, alignItems: 'center' }}
                        onPress={() => { setShowDatePicker(false); setShowTimePicker(true); }}
                      >
                        <T style={{ fontSize: 15, fontWeight: '700', color: C.blue, textAlign: 'center' }}>
                          {pendingPickerDate.toLocaleTimeString(LOCALE_MAP[lang] || 'he-IL', { hour: '2-digit', minute: '2-digit' })}
                        </T>
                      </TouchableOpacity>
                    </View>

                    {/* גלגלת שעה */}
                    {showTimePicker && (
                      <DateTimePicker
                        value={pendingPickerDate}
                        mode="time"
                        display={Platform.OS === 'ios' ? 'spinner' : 'spinner'}
                        is24Hour
                        onChange={(_, date) => {
                          if (date) {
                            setPendingPickerDate(prev => {
                              const d = new Date(prev);
                              d.setHours(date.getHours(), date.getMinutes());
                              return d;
                            });
                          }
                          if (Platform.OS === 'android') setShowTimePicker(false);
                        }}
                      />
                    )}

                    {/* כפתור שליחה */}
                    <TouchableOpacity
                      style={{ ...BTN, backgroundColor: C.blue, flexDirection: 'row', gap: 8 }}
                      onPress={suggestTimeChange}
                    >
                      <T style={{ color: '#fff', fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{t.sendProposalToClient}</T>
                    </TouchableOpacity>
                  </View>
                )}
                </>)}

                {/* ─── צ'אט ─── */}
                <T style={{ fontSize: 12, fontWeight: '800', color: C.textSub, paddingHorizontal: 16, marginTop: 10, marginBottom: 2 }}>{t.chatWithClient}</T>
                <FlatList
                  ref={pendingChatScrollRef}
                  data={pendingChatMsgs}
                  keyExtractor={m => m.id}
                  style={{ flex: 1, paddingHorizontal: 12 }}
                  contentContainerStyle={{ paddingVertical: 6, gap: 8 }}
                  keyboardDismissMode="on-drag"
                  keyboardShouldPersistTaps="handled"
                  {...pendingStick}
                  ListEmptyComponent={
                    <View style={{ alignItems: 'center', paddingVertical: 20, gap: 6 }}>
                      <T style={{ fontSize: 12, color: C.textSub, textAlign: 'center' }}>{t.msgBeforeApproval}</T>
                    </View>
                  }
                  renderItem={({ item, index }) => {
                    // identify "mine" by sender uid so it stays in sync with the
                    // main chat (which sends only fromUid, no `from` field)
                    const isMe = item.fromUid ? item.fromUid === uid : item.from === 'cleaner';
                    const timeLabel = item.createdAt ? new Date(item.createdAt).toLocaleTimeString(LOCALE_MAP[lang] || 'he-IL', { hour: '2-digit', minute: '2-digit' }) : '';
                    // הודעה קולית
                    if (item.type === 'audio') {
                      const isPlaying = chatPlayingId === item.id;
                      return (
                        <View style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                          <TouchableOpacity
                            onPress={() => playCleanerAudio(item, item.id)}
                            style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6, backgroundColor: isMe ? C.blue : C.white, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '80%', borderWidth: isMe ? 0 : 1, borderColor: C.blueBorder, elevation: 1 }}
                          >
                            <ChatPlayIcon playing={isPlaying} />
                            <T style={{ color: isMe ? '#fff' : C.textDark, fontSize: 13 }}>{isPlaying ? t.recordingAudio ?? trNow('voicePlaying') : trNow('voiceMessageLabel')}</T>
                          </TouchableOpacity>
                          <T style={{ fontSize: 10, color: C.textSub, marginTop: 2 }}>{timeLabel}</T>
                          <ChatWaiting pending={isMe && item.pending} createdAt={item.createdAt} />
                        </View>
                      );
                    }
                    // תמונה
                    if (item.type === 'image') {
                      const uri = chatImageUri(item);
                      return (
                        <View style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                          <TouchableOpacity onPress={() => uri && setChatViewerUri(uri)} activeOpacity={0.85}>
                            <Image source={{ uri }} style={{ width: 180, height: 135, borderRadius: 12, borderWidth: 1, borderColor: C.blueBorder }} contentFit="cover" />
                          </TouchableOpacity>
                          <T style={{ fontSize: 10, color: C.textSub, marginTop: 2 }}>{timeLabel}</T>
                          <ChatWaiting pending={isMe && item.pending} createdAt={item.createdAt} />
                        </View>
                      );
                    }
                    // תשלום בביט — בלי טקסט משלה, ולכן הופיעה כאן בועה ריקה
                    if (item.type === 'bit_payment') {
                      return <View style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}><BitCard m={item} mine={isMe} /></View>;
                    }
                    // טקסט
                    return (
                      <View style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                        <View style={{ backgroundColor: isMe ? C.blue : C.white, borderRadius: 16, borderBottomEndRadius: isMe ? 3 : 16, borderBottomStartRadius: isMe ? 16 : 3, paddingHorizontal: 13, paddingVertical: 9, maxWidth: '80%', elevation: 1, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }}>
                          {isMe
                            ? <T style={{ fontSize: 14, color: '#fff', lineHeight: 20 }}>{item.text}</T>
                            : <IncomingText chatId={[uid, pendingConfirmBooking.clientUid].sort().join('_')} messageId={item.id} text={item.text} recent={index >= pendingChatMsgs.length - TRANSLATE_LAST} style={{ fontSize: 14, color: C.textDark, lineHeight: 20 }} />}
                          <T style={{ fontSize: 10, color: isMe ? 'rgba(255,255,255,0.6)' : C.textSub, marginTop: 2 }}>{timeLabel}</T>
                        </View>
                        <ChatWaiting pending={isMe && item.pending} createdAt={item.createdAt} />
                      </View>
                    );
                  }}
                />

                {/* ─── שורת קלט ─── */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.white, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, borderTopWidth: 1, borderTopColor: C.blueBorder }}>
                  {cleanerVoice.recording && (
                    <View style={{ position: 'absolute', top: -30, start: 0, end: 0, alignItems: 'center' }}>
                      <T style={{ color: '#fff', fontWeight: '800', fontSize: 13, backgroundColor: '#EF4444', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' }}>{t.recordingAudio} {cleanerVoice.clock}</T>
                    </View>
                  )}
                  {/* תמונה והקלטה — בתוך שורת הכתיבה; "שליחה" מופיע לידה כשיש טקסט */}
                  <ChatField
                    fieldStyle={{ backgroundColor: C.bg, borderRadius: 20, borderWidth: 1, borderColor: C.blueBorder }}
                    inputStyle={{ color: C.textDark, maxHeight: 70 }}
                    textAlign={isRtlNow() ? 'right' : 'left'}
                    value={pendingChatInput}
                    onChangeText={setPendingChatInput}
                    placeholder={t.chatInputClientPh}
                    placeholderTextColor={C.textSub}
                    multiline
                    returnKeyType="send"
                    onSubmitEditing={() => sendPendingChat()}
                    onPhoto={sendCleanerImage}
                    onRecordStart={cleanerVoice.start}
                    onRecordEnd={cleanerVoice.stop}
                    recording={cleanerVoice.recording}
                    iconsAfter
                  />
                  {!!pendingChatInput.trim() && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={(t as any).sendBtn}
                      style={s.chatSendBtn}
                      onPress={() => sendPendingChat()}
                    >
                      <ChatIcon name="send" color={C.white} />
                    </TouchableOpacity>
                  )}
                </View>

                {/* ─── כפתורים — אשר/דחה רק אם ההזמנה עדיין ממתינה; אחרת רק סגור ─── */}
                {(() => {
                  const live = incomingBks.find((x: any) => x.id === pendingConfirmBooking?.id);
                  const status = live?.status || pendingConfirmBooking?.status || 'pending';
                  // נלקחה ע"י מנקה אחר (תוך כדי שאני במסך), או כבר לא ממתינה — רק כפתור סגור + הודעה
                  if (urgentTakenByOther || status !== 'pending') {
                    return (
                      <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: keyboardOpen ? 8 : insets.bottom + 10, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.blueBorder, gap: 8 }}>
                        {urgentTakenByOther && (
                          <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1.5, borderColor: '#FCA5A5', borderRadius: 12, paddingVertical: 10, alignItems: 'center' }}>
                            <T style={{ fontSize: 14, fontWeight: '900', color: '#DC2626' }}>{trNow('urgentTakenByOther')}</T>
                          </View>
                        )}
                        <TouchableOpacity style={{ ...BTN, backgroundColor: C.blue }} onPress={() => setPendingConfirmBooking(null)}>
                          <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{(t as any).understoodClose ?? 'סגור'}</T>
                        </TouchableOpacity>
                      </View>
                    );
                  }
                  return (
                <View style={{ flexDirection: 'row-reverse', gap: 10, paddingHorizontal: 12, paddingTop: 10, paddingBottom: keyboardOpen ? 8 : insets.bottom + 10, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.blueBorder }}>
                  <TouchableOpacity
                    style={{ ...BTN, flex: 1, backgroundColor: '#10B981' }}
                    onPress={() => handleConfirmBooking(pendingConfirmBooking)}
                  >
                    <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>
                      {isRecurring(pendingConfirmBooking?.recurring) && !pendingConfirmBooking?.seriesId ? trNow('serApproveBtn') : t.approveBookingBtn}
                    </T>
                    {/* What "approve" books: the day and hour the client ordered, whatever stands in the panel above. */}
                    <T style={{ fontSize: 12, fontWeight: '700', color: '#fff', textAlign: 'center' }}>
                      {formatJobDate(String(pendingConfirmBooking?.bookingDate || ''))}  {pendingConfirmBooking?.startTime}
                    </T>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={{ ...BTN, flex: 1, backgroundColor: '#FEE2E2', borderWidth: 1.5, borderColor: '#FCA5A5' }}
                    onPress={() => {
                      // דחוף שעדיין לא נתפס — סגירה מיידית בלי אישור כפול (אין מה לבטל)
                      if (pendingConfirmBooking?.urgentUnclaimed) { setPendingConfirmBooking(null); return; }
                      Alert.alert(
                        t.cancelConfirmTitle,
                        rejectionReleasesToBoard(pendingConfirmBooking)
                          ? ((t as any).releaseToBoardMsg ?? 'העבודה תחזור ללוח ונותני שירות אחרים יוכלו לקחת אותה.')
                          : t.cancelConfirmMsg,
                        [
                        { text: t.cancelKeepBooking, style: 'cancel' },
                        { text: t.cancelConfirmBtn, style: 'destructive', onPress: async () => {
                          const pcb = pendingConfirmBooking;
                          // דחוף שעדיין לא נתפס — פשוט סוגרים; הבקשה נשארת פתוחה למנקים אחרים
                          if (pcb?.urgentUnclaimed) { setPendingConfirmBooking(null); return; }
                          try {
                            // עבודה שהלקוח פרסם ללוח חוזרת ללוח ולא נמחקת —
                            // אותה החלטה כמו בצ'אט ובאתר. ראה lib/bookingActions.
                            const released = rejectionReleasesToBoard(pcb);
                            const r = await changeBooking(pcb.id, toStatus(pcb, rejectionUpdate(pcb)), () => {
                              // המנקה דחה — הבקשה הדחופה חוזרת ללוח של השאר
                              releaseUrgentRequest(pcb, 'cleaner')
                                .catch(err => logError('profile:write', err))
                                // פוש ללקוח על הדחייה — אבל לא "בוטלה" כשהעבודה
                                // רק חזרה ללוח. הלקוח היה מקבל "ההזמנה בוטלה"
                                // ורואה ברשימה שלו "ממתין", בלי שום הסבר.
                                .finally(() => { void notify({ event: released ? 'booking_released' : 'booking_cancelled', bookingId: pcb.id }); });
                            });
                            if (r === 'busy') return;
                          } catch (err) {
                            // הדחייה לא נשמרה: נאמר לה, והגיליון נשאר פתוח כדי
                            // שתלחץ שוב. קודם הגיליון נסגר כאילו נדחתה, וההזמנה
                            // נשארה ממתינה ולא קפצה לה שוב (סקירה 20.12.2026).
                            logError('profile:reject', err);
                            sayNotSaved(err);
                            return;
                          }
                          SHOWN_PENDING.add(pcb.id); // לא להקפיץ שוב את אותה הזמנה
                          setIncomingBks(prev => prev.filter(x => x.id !== pcb.id));
                          removeBookingFromCalendar(pcb.id, pcb).catch(() => {});
                          incomingBks.forEach((x: any) => { if (x.status === 'pending') SHOWN_PENDING.add(x.id); });
                          setPendingConfirmBooking(null);
                        }},
                      ]);
                    }}
                  >
                    <T style={{ fontSize: 15, fontWeight: '800', color: '#EF4444', textAlign: 'center' }}>{t.rejectBtn}</T>
                  </TouchableOpacity>
                </View>
                  );
                })()}
              </>
            )}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* ── מודל פרטי הזמנה פעילה (לקוח) ── */}
      <Modal
        visible={!!activeBookingDetail}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveBookingDetail(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', paddingHorizontal: 20 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 24, padding: 24, gap: 16 }}>

            {/* כותרת */}
            <T style={{ fontSize: 18, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>
              {trNow('bookingDetailsTitle')}
            </T>

            {activeBookingDetail && (() => {
              const b = activeBookingDetail;
              const statusColors: Record<string,string> = {
                pending: '#F59E0B', confirmed: '#8B5CF6', onway: '#F97316', active: '#3B82F6',
              };
              const statusColor = statusColors[b.status] || C.blue;
              const canCancel = ['pending','confirmed'].includes(b.status) && !jobOver(b, new Date(nowMs));
              return (
                <>
                  {/* כרטיס פרטים */}
                  <View style={{ backgroundColor: C.blueLight, borderRadius: 16, padding: 16, gap: 12, borderWidth: 1.5, borderColor: C.blueBorder }}>

                    {/* שם מנקה + סטטוס */}
                    <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                      <T style={{ fontSize: 17, fontWeight: '900', color: C.textDark }}>{b.cleanerName || trNow('providerWord')}</T>
                      <View style={{ backgroundColor: statusColor, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 }}>
                        <T style={{ fontSize: 12, fontWeight: '800', color: '#fff' }}>{getStatusLabel(b.status)}</T>
                      </View>
                    </View>

                    <View style={{ height: 1, backgroundColor: C.blueBorder }} />

                    {/* כתובת */}
                    <T style={{ fontSize: 15, color: C.textDark, lineHeight: 22 }}>{addressText(b.address, trLang())}</T>

                    {/* תאריך + שעה */}
                    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <T style={{ fontSize: 15, fontWeight: '700', color: C.textDark }}>
                        {b.bookingDate ? new Date(b.bookingDate).toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { weekday: 'long', day: '2-digit', month: '2-digit', year: '2-digit' }).replace(/\u200F/g, '') : b.bookingDate}
                      </T>
                      {b.startTime ? <T style={{ fontSize: 15, fontWeight: '700', color: C.textDark }}>{b.startTime}</T> : null}
                    </View>

                    {/* שעות + תשלום */}
                    <View style={{ flexDirection: 'row-reverse', gap: 16, flexWrap: 'wrap' }}>
                      <T style={{ fontSize: 15, fontWeight: '700', color: C.textDark }}>{b.hours} {t.hoursUnit}</T>
                      {!!roomsTagOf(b) && <T style={{ fontSize: 15, fontWeight: '700', color: C.textDark }}>{roomsTagOf(b)}</T>}
                      <T style={{ fontSize: 15, fontWeight: '700', color: C.textDark }}>
                        {b.payment === 'bit' ? t.payBit : b.payment === 'cash' ? t.payCash : b.payment === 'paybox' ? t.payPaybox : b.payment === 'bank' ? t.payBank : b.payment === 'card' ? t.payCard : b.payment}
                      </T>
                    </View>

                    {/* סה"כ */}
                    <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: C.blueBorder, paddingTop: 10 }}>
                      <T style={{ fontSize: 14, color: C.textSub }}>{t.totalLabel}</T>
                      <T style={{ fontSize: 24, fontWeight: '900', color: C.blue }}>₪{b.total}</T>
                    </View>
                  </View>

                  {/* כפתורי צ'אט וביטול, באותו גודל כמו בכרטיס */}
                  {(canChatWithCleaner(b) || canCancel) && (
                    <View style={cardActions}>
                      {canChatWithCleaner(b) && cardBtn(t.chatBtn, () => openBookingChat(b), s.cardBtnOutline, s.cardBtnOutlineText)}
                      {canCancel && cardBtn(t.cancelBookingBtn, () => {
                        setActiveBookingDetail(null);
                        setTimeout(() => handleCancelBooking(b), 300);
                      }, s.cardBtnCancel, s.cardBtnCancelText)}
                    </View>
                  )}

                  {/* כפתור סגירה */}
                  <TouchableOpacity
                    style={{ ...BTN, backgroundColor: C.blue }}
                    onPress={() => setActiveBookingDetail(null)}
                  >
                    <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{t.closeBtn}</T>
                  </TouchableOpacity>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      {/* ── מודל הזמנה מאושרת ── */}
      <Modal
        visible={!!confirmedBookingView}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmedBookingView(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', paddingHorizontal: 20 }}>
          <View style={{ backgroundColor: C.white, borderRadius: 24, padding: 24, gap: 16 }}>

            {/* כותרת */}
            <T style={{ fontSize: 19, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>
              {trNow('bookingApprovedBanner')}
            </T>

            {confirmedBookingView && (
              <>
                {/* כרטיס פרטים */}
                <View style={{ backgroundColor: C.blueLight, borderRadius: 16, padding: 18, gap: 13 }}>
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
                    <T style={{ fontSize: 18, fontWeight: '900', color: C.textDark }}>{confirmedBookingView.clientName}</T>
                  </View>
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
                    <T style={{ fontSize: 16, color: C.textDark, flex: 1, lineHeight: 22 }}>{addressText(confirmedBookingView.address, trLang())}</T>
                  </View>
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
                    <T style={{ fontSize: 17, fontWeight: '700', color: C.textDark }}>{confirmedBookingView.bookingDate ? String(confirmedBookingView.bookingDate).split('-').reverse().join('/') : ''}</T>
                    <T style={{ fontSize: 17, fontWeight: '700', color: C.textDark }}>{confirmedBookingView.startTime}</T>
                  </View>
                  <View style={{ flexDirection: 'row-reverse', gap: 20, flexWrap: 'wrap' }}>
                    <T style={{ fontSize: 16, fontWeight: '700', color: C.textDark }}>{confirmedBookingView.hours} {t.hoursUnit}</T>
                    {!!roomsTagOf(confirmedBookingView) && <T style={{ fontSize: 16, fontWeight: '700', color: C.textDark }}>{roomsTagOf(confirmedBookingView)}</T>}
                    <T style={{ fontSize: 16, fontWeight: '700', color: C.textDark }}>
                      {confirmedBookingView.payment === 'bit' ? t.payBit : confirmedBookingView.payment === 'cash' ? t.payCash : confirmedBookingView.payment === 'paybox' ? t.payPaybox : confirmedBookingView.payment === 'bank' ? t.payBank : confirmedBookingView.payment === 'card' ? t.payCard : confirmedBookingView.payment}
                    </T>
                  </View>
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1.5, borderTopColor: C.blueBorder, paddingTop: 12, marginTop: 2 }}>
                    <T style={{ fontSize: 15, fontWeight: '700', color: C.textSub }}>{t.totalLabel}</T>
                    <T style={{ fontSize: 26, fontWeight: '900', color: C.blue }}>₪{confirmedBookingView.total}</T>
                  </View>
                </View>

                {/* כפתור סגירה */}
                <TouchableOpacity
                  style={{ ...BTN, backgroundColor: C.blue }}
                  onPress={() => setConfirmedBookingView(null)}
                >
                  <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{t.understoodClose}</T>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {loading ? (
        <View style={s.loader}><ActivityIndicator size="large" color={C.blue} /></View>
      ) : (
        <ScrollView ref={profileScrollRef} contentContainerStyle={{ paddingBottom: insets.bottom + TAB_BAR_CONTENT_HEIGHT + 16 }}>

          {/* From the menu's "הזמנות פעילות" (section=active|history) the screen
              is the bookings alone (9.12.2026). It used to open the whole
              profile scrolled down to them, titled "הפרופיל שלי", with the push
              and calendar settings right under the cards. "הפרופיל שלי" in the
              menu still opens all of it. */}
          {!bookingsOnly && (<>
          {/* Hero */}
          <View style={s.hero}>
            <TouchableOpacity onPress={pickImage} disabled={uploading} style={s.avatarWrap}>
              {photoB64 ? (
                <Image source={{ uri: photoB64 }} style={s.avatarImg} contentFit="cover" />
              ) : (
                <View style={s.avatarFallback}>
                  <T style={s.avatarText}>{userName ? String(userName).charAt(0) : '?'}</T>
                </View>
              )}
              <View style={s.cameraBtn}>
                {uploading ? <ActivityIndicator size="small" color={C.white} /> : <T style={{ fontSize: 12, fontWeight: '800', color: C.white }}>{trNow('wordPhoto')}</T>}
              </View>
            </TouchableOpacity>
            <T style={s.name}>{userName}</T>
            <T style={s.email}>{userEmail}</T>
            {!!userPhone && (
              <T style={s.email}>{userPhone}</T>
            )}
            {/* Not before it is known: with no reception everybody was a client here. */}
            {!!userRole && (
            <View style={s.roleBadge}>
              <T style={s.roleBadgeText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{isCleaner ? t.cleanerRole : t.clientRole}</T>
            </View>
            )}
            <TouchableOpacity style={[s.editProfileBtn, editOpening && { opacity: 0.6 }]} disabled={editOpening} onPress={() => openEditProfile()}>
              <T style={s.editProfileBtnText}>{t.editProfileTitle}</T>
            </TouchableOpacity>
          </View>

          {/* Stats */}
          {/* מימין לשמאל, כמו באתר: "הזמנות" ראשון מימין. */}
          <View style={[s.statsRow, { flexDirection: 'row-reverse' }]}>
            <View style={s.statBox}>
              <T style={s.statVal}>{(isCleaner ? incomingBks : bookings).filter(b => b.status !== 'cancelled' && b.status !== 'expired').length}</T>
              <T style={s.statLabel}>{t.bookingsLabel}</T>
            </View>
            <View style={s.statDivider} />
            <View style={s.statBox}>
              <T style={s.statVal}>₪{isCleaner ? totalEarned : totalSpent}</T>
              <T style={s.statLabel}>{isCleaner ? ((t as any).statIncome ?? 'הכנסות') : t.totalSpentLabel}</T>
            </View>
            <View style={s.statDivider} />
            <View style={s.statBox}>
              <T style={s.statVal}>
                {isCleaner
                  ? incomingBks.filter(b => b.status === 'active' && (!isPastBooking(b) || stillUnderWay(b))).length
                  : bookings.filter(b => b.status === 'pending' && !isPastBooking(b)).length}
              </T>
              <T style={s.statLabel}>{isCleaner ? ((t as any).statActive ?? 'פעיל') : t.pendingLabel}</T>
            </View>
          </View>

          {/* הדירוג והביקורות של נותן השירות עצמו (23.12.2026), כמו באתר. */}
          {isCleaner && myRating !== null && !!auth.currentUser?.uid && (
            <MyReviews uid={auth.currentUser.uid} rating={myRating.rating} count={myRating.count} />
          )}

          {/* סטטוס זמינות — כמו בראש לוח המנקה באתר. לא מוצג עד שהפרופיל ענה:
              בלי זה מתג יכול להיראות דלוק אצל מי שכיבה אותו. */}
          {isCleaner && isAvailable !== null && (
            <TouchableOpacity
              style={[s.statusCard, { flexDirection: 'row-reverse' }]}
              onPress={toggleAvailable}
              activeOpacity={0.8}
              accessibilityRole="switch"
              accessibilityState={{ checked: isAvailable }}
              accessibilityLabel={(t as any).availabilityStatus}
            >
              <View style={{ flex: 1 }}>
                <T style={[s.statusTitle, { textAlign: 'right' }]}>{(t as any).availabilityStatus}</T>
                <T style={[s.statusSub, { textAlign: 'right' }]}>
                  {isAvailable ? (t as any).availableToClients : (t as any).hiddenFromClients}
                </T>
              </View>
              <View style={[s.statusToggle, isAvailable && s.statusToggleOn]}>
                <View style={s.statusThumb} />
              </View>
            </TouchableOpacity>
          )}

          </>)}

          {/* ── הזמנות: פעילות / היסטוריה, בשתי לשוניות כמו באתר ──────────────
              המספרים מחכים לתשובה מהשרת: לפניה הרשימה ריקה, ו-(0) היה ניחוש. */}
          {(() => {
            // מה שאף אחד לא לקח עד השעה שלו עובר להיסטוריה מיד, לא בחצות.
            // A job whose hours still run past midnight stays here (pastAndOver).
            const { active, history } = bookingTabs(isCleaner ? incomingBks : bookings, (b: any) => pastAndOver(b) || unansweredPast(b));
            const state = isCleaner ? cleanerBksState : clientBksState;
            // In date order; a visit of a regular cleaning is a card of its own
            // from two weeks before it, the ones further on under the series'
            // first card (lib/SeriesUI collapseSeries, 18.12.2026).
            const grouped = collapseSeries(active as any[]);
            const showing = bookingsTab === 'active' ? grouped.shown : history;
            const stripOf = (b: any) => (b?.seriesId ? grouped.strips.get(String(b.id)) : undefined);
            // The waiting urgent request is one of what is going on: first in
            // the list, and counted (23.12.2026).
            const waitRow = bookingsTab === 'active' && !!urgentWait;
            const tabs = [
              { key: 'active' as const,  label: (t as any).activeTabLabel,  count: grouped.shown.length + (urgentWait ? 1 : 0) },
              { key: 'history' as const, label: (t as any).historyTabLabel, count: history.length },
            ];
            return (
              <View style={s.section} onLayout={e => jumpToBookings(e.nativeEvent.layout.y)}>
                <View style={[s.seg, { flexDirection: 'row-reverse' }]}>
                  {tabs.map(tab => {
                    const on = bookingsTab === tab.key;
                    return (
                      <TouchableOpacity
                        key={tab.key}
                        style={[s.segBtn, on && s.segBtnOn]}
                        onPress={() => setBookingsTab(tab.key)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                      >
                        <T style={[s.segBtnText, on && s.segBtnTextOn]}>
                          {tab.label}{state === 'ready' ? ` (${tab.count})` : ''}
                        </T>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {isCleaner && bookingsTab === 'active' && <BlockedHoursLine uid={uid} />}
                {/* The client's urgent request still waiting for a provider, as the
                    first row (Ofek, 23.12.2026) — until then it showed only as the
                    waiting line on the home screen, and a client who looked for it
                    among his bookings found nothing. A booking card in the line's
                    purple, with the line's own three texts; fixed colours, as the
                    line's (the high-contrast palette would blacken them on the
                    lilac). Above the bookings and not waiting for them: it has a
                    listener of its own. Gone the moment a provider takes it — the
                    booking she made is then a row of its own below. There is no
                    provider yet, so no name, price or chat on it. Its button leads
                    to what the line opens: the request, with ✏️ and cancel, which
                    lives on the home screen (openUrgentWait above). */}
                {waitRow && urgentWait && (
                  <View style={[s.bookingCard, { borderEndWidth: 4, borderEndColor: '#7C3AED', borderRadius: 16, padding: 14, gap: 10, backgroundColor: '#F5F3FF', borderColor: '#DDD6FE' }]}>
                    <View>
                      <T style={{ fontSize: 15, fontWeight: '900', color: '#5B21B6', textAlign: 'right' }}>{urgentWaitTitle(urgentWait, new Date(nowMs), t as any)}</T>
                      <T style={{ fontSize: 12, fontWeight: '600', color: '#6D28D9', textAlign: 'right', marginTop: 1 }}>{(t as any).whenUrgentWaitSub ?? 'הבקשה ממתינה לאישור נותן שירות'}</T>
                    </View>
                    <View style={[cardActions, { justifyContent: 'flex-end' }]}>
                      {cardBtn(
                        (t as any).whenUrgentWaitBtn ?? 'עריכה או ביטול',
                        openUrgentWait,
                        { backgroundColor: '#7C3AED' }, { color: '#fff' },
                      )}
                    </View>
                  </View>
                )}
                {state === 'loading' ? (
                  <ActivityIndicator size="large" color={C.blue} style={{ marginVertical: 24 }} />
                ) : state === 'failed' && showing.length === 0 ? (
                  <View style={s.emptyBox}>
                    <T style={s.emptyText}>{t.error}</T>
                  </View>
                ) : showing.length === 0 ? (
                  bookingsTab === 'active' ? (
                    // With the waiting request on the list it is not empty.
                    waitRow ? null : (
                    <View style={s.emptyBox}>
                      <T style={s.emptyText}>{t.noActiveCleanings}</T>
                      <T style={s.emptySubText}>{t.newBookingsWillAppear}</T>
                    </View>
                    )
                  ) : (
                    <View style={s.emptyBox}>
                      <T style={s.emptyText}>{t.noBookingsText}</T>
                      {!isCleaner && <T style={s.emptySubText}>{t.noBookingsSub}</T>}
                    </View>
                  )
                ) : bookingsTab === 'active' && !isCleaner ? (
                  showing.map(b => (
                    <React.Fragment key={b.id}>
                      <TouchableOpacity onPress={() => setActiveBookingDetail(b)} activeOpacity={0.85} onLayout={b.id === openBookingId ? (e) => showWanted(e.nativeEvent.layout.y) : undefined}>
                        {renderBookingCard(b, false, false, !!stripOf(b) && <SeriesStrip inCard first={b} rest={stripOf(b)!.rest} all={stripOf(b)!.all} forCleaner={false} uid={uid} />)}
                      </TouchableOpacity>
                    </React.Fragment>
                  ))
                ) : bookingsTab === 'active' ? (
                  showing.map(b => (
                    <React.Fragment key={b.id}>
                      {renderBookingCard(b, isCleaner, false, !!stripOf(b) && <SeriesStrip inCard first={b} rest={stripOf(b)!.rest} all={stripOf(b)!.all} forCleaner={isCleaner} uid={uid} />)}
                    </React.Fragment>
                  ))
                ) : (
                  showing.map(b => (b.id === openBookingId
                    ? <View key={b.id} onLayout={(e) => showWanted(e.nativeEvent.layout.y)}>{renderBookingCard(b, isCleaner, true)}</View>
                    : renderBookingCard(b, isCleaner, true)))
                )}
              </View>
            );
          })()}

          {!bookingsOnly && (<>
          {/* ── Push + calendar: BOTH roles ──────────────────────────────────
              This card used to sit inside the cleaner-only branch below, so a
              client could not see whether either setting was on, nor switch
              calendar sync back on after refusing the permission — the two
              things that decide whether their own bookings reach their own
              phone. Clients need it at least as much as cleaners do. */}
          <View style={s.section}>

              {/* התראות והודעות פוש — מוסתר עד שידוע, ולא מנחש */}
              {hasPushToken !== null && (
              <View style={{ backgroundColor: hasPushToken ? '#ECFDF5' : '#FEF2F2', borderRadius: 16, borderWidth: 1.5, borderColor: hasPushToken ? '#6EE7B7' : '#FCA5A5', padding: 14, marginBottom: 16 }}>
                <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <T style={{ fontSize: 15, fontWeight: '800', color: C.textDark }}>{t.notifSectionTitle}</T>
                  <T style={{ fontSize: 13, fontWeight: '800', color: hasPushToken ? '#059669' : '#DC2626' }}>{hasPushToken ? t.notifStatusOn : t.notifStatusOff}</T>
                </View>
                <T style={{ fontSize: 12, color: C.textSub, textAlign: 'right', marginBottom: 4 }}>{t.notifHint}</T>
                {/* Off still lets a cancelled booking through (30.11.2026). */}
                <T style={{ fontSize: 12, color: C.textDark, fontWeight: '700', textAlign: 'right', marginBottom: 12 }}>{(t as any).notifOffCancelNote}</T>
                {/* Two buttons, on and off (Ofek, 29.11.2026): the one in force is
                    filled, the other is the one to press. */}
                <SegPair
                  first={{ label: (t as any).notifOnBtn ?? 'הפעלה', on: hasPushToken === true, color: '#10B981' }}
                  second={{ label: (t as any).notifOffBtn ?? 'כיבוי', on: hasPushToken === false, color: '#EF4444' }}
                  busy={pushToggleLoading}
                  onPress={(first) => { if (first !== hasPushToken) handleTogglePush(); }}
                />

                {/* A provider's alerts outside the working hours she set. */}
                {isCleaner && pushOffHours !== null && (<>
                  <View style={{ height: 1, backgroundColor: hasPushToken ? '#A7F3D0' : '#FECACA', marginVertical: 12 }} />
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <T style={{ fontSize: 15, fontWeight: '800', color: C.textDark, flexShrink: 1, textAlign: 'right' }}>{(t as any).offHoursTitle}</T>
                    <T style={{ fontSize: 13, fontWeight: '800', color: pushOffHours ? '#059669' : '#475569' }}>{pushOffHours ? (t as any).offHoursOn : (t as any).offHoursOff}</T>
                  </View>
                  <T style={{ fontSize: 12, color: C.textSub, textAlign: 'right', marginBottom: 12, lineHeight: 18 }}>{(t as any).offHoursHint}</T>
                  <SegPair
                    first={{ label: (t as any).offHoursAllow ?? 'אישור', on: pushOffHours === true, color: '#10B981' }}
                    second={{ label: (t as any).offHoursDeny ?? 'ביטול', on: pushOffHours === false, color: '#475569' }}
                    busy={offHoursSaving}
                    onPress={(first) => setOffHours(first)}
                  />
                </>)}

                {/* Calendar access, in the same card as push. Both are OS
                    permissions the user grants once and then forgets; having no
                    place to see or change the calendar one meant a refusal made
                    early — or Android's silent block after two dismissals — was
                    invisible and unrecoverable from inside the app. */}
                <View style={{ height: 1, backgroundColor: hasPushToken ? '#A7F3D0' : '#FECACA', marginVertical: 12 }} />
                <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <T style={{ fontSize: 15, fontWeight: '800', color: C.textDark }}>{(t as any).calSectionTitle ?? 'סנכרון עם היומן'}</T>
                  <T style={{ fontSize: 13, fontWeight: '800', color: calGranted ? '#059669' : '#DC2626' }}>
                    {calGranted ? ((t as any).notifStatusOn ?? 'מופעל') : ((t as any).notifStatusOff ?? 'כבוי')}
                  </T>
                </View>
                <T style={{ fontSize: 12, color: C.textSub, textAlign: 'right', marginBottom: 12 }}>
                  {(t as any).calHint ?? 'הזמנות מאושרות נוספות ליומן המכשיר עם תזכורת שעה לפני, ויורדות ממנו בביטול.'}
                </T>
                {!calGranted && (
                  <TouchableOpacity
                    onPress={handleEnableCalendar}
                    disabled={calToggleLoading}
                    style={{ ...BTN, backgroundColor: '#10B981', opacity: calToggleLoading ? 0.6 : 1 }}
                  >
                    {calToggleLoading
                      ? <ActivityIndicator size="small" color="#fff" />
                      : <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{(t as any).calEnableBtn ?? 'אפשר סנכרון יומן'}</T>}
                  </TouchableOpacity>
                )}
              </View>
              )}
              <TranslateSetting />
          </View>

          </>)}

          {/* ── CLEANER: דף אחד ─────────────────────────────────────────────── */}
          {isCleaner && (
            <View style={s.section}>

              {/* 1. בקשות דחופות — רק אם יש. Only under "פעילות": under
                  "היסטוריה" they read as part of the past (21.12.2026). The board keeps them. */}
              {bookingsTab === 'active' && urgentRequests.length > 0 && (
                <>
                  <T style={[s.sectionTitle, { color: '#4C1D95', textAlign: 'center' }]}>{t.urgentTabLabel} ({urgentRequests.length})</T>
                  {urgentRequests.map((req: any) => {
                    // The day, worked out from the request's date. It printed the
                    // word stored when the request was sent, so one sent at 23:30
                    // for "tomorrow" still read "tomorrow" after midnight.
                    const urgentDayLabel = (r: any) => {
                      const ymd = (ms: number) => { const x = new Date(ms); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
                      if (r.dateStr === ymd(nowMs)) return t.urgentToday;
                      // The calendar's next day, not now + 24 h: on the night the clocks
                      // go forward that was two days on (review 20.12.2026).
                      const nx = new Date(nowMs); nx.setDate(nx.getDate() + 1);
                      if (r.dateStr === ymd(nx.getTime())) return t.urgentTomorrow;
                      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(r.dateStr || ''));
                      return m ? `${m[3]}/${m[2]}` : (r.date === 'today' ? t.urgentToday : t.urgentTomorrow);
                    };
                    const expiresIn = Math.max(0, Math.ceil((new Date(req.expiresAt).getTime() - nowMs) / 60000));
                    const receivedAt = req.createdAt
                      ? new Date(req.createdAt).toLocaleTimeString(LOCALE_MAP[lang] || 'he-IL', { hour: '2-digit', minute: '2-digit' })
                      : '';
                    return (
                      <View key={req.id} style={{ backgroundColor: '#F5F3FF', borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 2, borderColor: '#7C3AED', gap: 8 }}>
                        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                          <T style={{ fontSize: 16, fontWeight: '900', color: '#4C1D95' }}>{t.urgentCardTitle}</T>
                          <View style={{ alignItems: 'flex-end', gap: 2 }}>
                            <T style={{ fontSize: 11, color: '#6D28D9', fontWeight: '700' }}>{trNow('durMin', { m: expiresIn })}</T>
                            {receivedAt ? <T style={{ fontSize: 10, color: '#9CA3AF' }}>{t.receivedAtLabel}{receivedAt}</T> : null}
                          </View>
                        </View>
                        <T style={{ fontSize: 14, color: C.textDark, fontWeight: '700' }}>{req.clientName}</T>
                        <T style={{ fontSize: 13, color: C.textDark }}>{(req.address ? addressText(req.address, trLang()) : '') || cityOf(t, req.addrCity)}</T>
                        {req.publicNotes ? <T style={{ fontSize: 13, color: C.textDark, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>{req.publicNotes}</T> : null}
                        {/* Wraps: a fourth fact (the rooms) no longer fits one line in every language. */}
                        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 }}>
                          <T style={{ fontSize: 12, color: C.textSub }}>{urgentDayLabel(req)} {req.startTime}</T>
                          <T style={{ fontSize: 12, color: C.textSub }}>{req.hours} {t.hoursUnit}</T>
                          {!!roomsTagOf(req) && <T style={{ fontSize: 12, color: C.textSub }}>{roomsTagOf(req)}</T>}
                          <T style={{ fontSize: 12, color: C.textSub }}>₪{req.total}</T>
                        </View>
                        <T style={{ fontSize: 12, color: C.textSub }}>
                          {req.paymentMethod === 'cash' ? t.payCash : req.paymentMethod === 'bit' ? t.payBit : req.paymentMethod === 'paybox' ? t.payPaybox : req.paymentMethod === 'bank' ? t.payBank : req.paymentMethod === 'card' ? t.payCard : req.paymentMethod}
                        </T>
                        <TouchableOpacity
                          style={{ ...BTN, backgroundColor: '#10B981', marginTop: 4 }}
                          onPress={() => handleAcceptUrgent(req)}
                        >
                          <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{t.urgentAcceptBtn}</T>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                  <View style={{ height: 1, backgroundColor: C.blueBorder, marginVertical: 20 }} />
                </>
              )}

              {!bookingsOnly && (<>
              {/* 2. Dashboard */}
              <T style={[s.sectionTitle, { marginBottom: 10, textAlign: 'center' }]}>{t.dashboardTitle}</T>
              <View style={[s.dashRow, { flexDirection: 'row-reverse' }]}>
                <View style={s.dashCard}>
                  <T style={s.dashVal}>₪{thisMonthEarned}</T>
                  <T style={s.dashLabel}>{t.thisMonthLabel}</T>
                </View>
                <View style={s.dashCard}>
                  <T style={s.dashVal}>{completedBks.length}</T>
                  <T style={s.dashLabel}>{t.completedJobsLabel}</T>
                </View>
                <View style={s.dashCard}>
                  <T style={s.dashVal}>{repeatClients}</T>
                  <T style={s.dashLabel}>{t.repeatClientsLabel}</T>
                </View>
                <View style={s.dashCard}>
                  <T style={s.dashVal}>{dashAvgRating}</T>
                  <T style={s.dashLabel}>{t.avgRatingLabel}</T>
                </View>
              </View>
              <View style={[s.dashRow, { marginTop: 10, flexDirection: 'row-reverse' }]}>
                <View style={s.dashCard}>
                  <T style={s.dashVal}>₪{allTimeEarned}</T>
                  <T style={s.dashLabel}>{t.allTimeEarningsLabel}</T>
                </View>
                <View style={s.dashCard}>
                  <T style={s.dashVal}>{cancelRate}%</T>
                  <T style={s.dashLabel}>{t.cancelRateLabel}</T>
                </View>
              </View>
              <View style={{ marginTop: 16 }}>
                <T style={[s.sectionTitle, { textAlign: 'center' }]}>{t.earningsChartLabel}</T>
                <View style={{ flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 6, height: 100, marginTop: 8 }}>
                  {monthlyEarnings.map((val, i) => {
                    const pct = val / maxMonthly;
                    const barH = Math.max(pct * 80, val > 0 ? 4 : 0);
                    return (
                      <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                        <T style={{ fontSize: 9, color: C.textSub }}>{val > 0 ? `₪${val}` : ''}</T>
                        <View style={{ height: barH, backgroundColor: C.blue, borderRadius: 4, width: '100%' }} />
                        <T style={{ fontSize: 9, color: C.textSub }}>{last6Months[i].label}</T>
                      </View>
                    );
                  })}
                </View>
                {maxMonthly > 1 && (
                  <T style={{ fontSize: 11, color: C.textSub, marginTop: 4 }}>
                    {t.bestMonthLabel}: {bestMonthLabel}
                  </T>
                )}
              </View>

              <View style={{ height: 1, backgroundColor: C.blueBorder, marginVertical: 20 }} />

              {/* 3. לוח שבועי */}
              <T style={[s.sectionTitle, { textAlign: 'center', marginBottom: 12 }]}>{t.scheduleWeekTitle}</T>
              <View style={{ flexDirection: 'row-reverse', gap: 4 }}>
                {((t as any).dayNamesShort || ['א','ב','ג','ד','ה','ו','ש']).map((day: string, di: number) => {
                  const dayDate = new Date(weekStart);
                  dayDate.setDate(weekStart.getDate() + di);
                  const dayBks = weekBookings.filter(b => {
                    const bd = new Date(b.bookingDate || b.createdAt);
                    return bd.getDate() === dayDate.getDate() && bd.getMonth() === dayDate.getMonth();
                  });
                  const isToday = dayDate.toDateString() === nowDate.toDateString();
                  return (
                    <View key={di} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                      <T style={{ fontSize: 11, fontWeight: '700', color: isToday ? C.blue : C.textSub }}>{day}</T>
                      <T style={{ fontSize: 10, color: C.textSub }}>{dayDate.getDate()}</T>
                      <View style={{ width: '100%', gap: 2, minHeight: 32 }}>
                        {dayBks.map((b: any, bi: number) => (
                          <View key={bi} style={[s.scheduleBlock, { backgroundColor: b.status === 'active' ? '#D1FAE5' : b.status === 'confirmed' ? '#EDE9FE' : C.blueLight }]}>
                            <T style={{ fontSize: 8, color: C.textDark, fontWeight: '700' }}>{b.startTime || '?'}</T>
                            <T style={{ fontSize: 7, color: C.textSub }} numberOfLines={1}>{String(b.clientName || '').split(' ')[0]}</T>
                          </View>
                        ))}
                      </View>
                    </View>
                  );
                })}
              </View>
              {/* רק אחרי שההזמנות נטענו: בזמן הטעינה זה אמר "אין הזמנות" למי שיש לו. */}
              {weekBookings.length === 0 && cleanerBksState === 'ready' && (
                <T style={{ textAlign: 'center', color: C.textSub, fontSize: 12, marginTop: 8, marginBottom: 20 }}>{t.scheduleEmpty}</T>
              )}

              {/* פורטפוליו */}
              <View style={{ marginBottom: 16 }}>
                <View style={{ alignItems: 'center', marginBottom: 12, gap: 4 }}>
                  <T style={[s.sectionTitle, { textAlign: 'center' }]}>{t.portfolioTitle}</T>
                  <TouchableOpacity onPress={pickPortfolioPhoto}>
                    <T style={{ fontSize: 13, color: C.blue, fontWeight: '700', textAlign: 'center' }}>+ {t.portfolioAdd}</T>
                  </TouchableOpacity>
                </View>
                {portfolio.length === 0 ? (
                  <View style={s.emptyBox}>
                    <T style={s.emptyText}>{t.portfolioEmpty}</T>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
                    {portfolio.map((uri, i) => (
                      <TouchableOpacity key={i} onLongPress={() => removePortfolioPhoto(i)}>
                        <Image source={{ uri }} style={{ width: 88, height: 88, borderRadius: 14 }} contentFit="cover" />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                <T style={{ fontSize: 10, color: C.textSub, marginTop: 6 }}>{t.longPressDeletePhoto}</T>
              </View>
              </>)}

            </View>
          )}

          {/* שפת האפליקציה נבחרת מהתפריט הצדדי, לא כאן. */}

          {!bookingsOnly && (<>
          {/* ── הכתובות שלי (לקוח) ── */}
          {!isCleaner && (
            <View style={s.section}>
              <T style={[s.sectionTitle, { textAlign: 'center' }]}>{t.myAddressesTitle}</T>

              {savedAddrs.length === 0 ? (
                <View style={s.emptyBox}>
                  <T style={s.emptyText}>{t.noSavedAddrs}</T>
                  <T style={s.emptySubText}>{t.savedAddrsHint}</T>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {savedAddrs.map((a) => (
                    <View key={a.id} style={{
                      backgroundColor: a.isPrimary ? C.blueLight : C.white,
                      borderRadius: 14, padding: 14,
                      borderWidth: a.isPrimary ? 2 : 1,
                      borderColor: a.isPrimary ? C.blue : C.blueBorder,
                      flexDirection: 'row-reverse', alignItems: 'center', gap: 10,
                    }}>
                      {/* כתובת + תווית ראשית */}
                      <View style={{ flex: 1, gap: 2 }}>
                        {a.isPrimary && (
                          <T style={{ fontSize: 10, fontWeight: '800', color: C.blue, textAlign: 'right' }}>{t.primaryAutoFill}</T>
                        )}
                        <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, textAlign: 'right' }}>{addressText(a.address, trLang())}</T>
                        <T style={{ fontSize: 10, color: C.textSub, textAlign: 'right' }}>
                          {t.lastUsedLabel}: {new Date(a.lastUsed).toLocaleDateString(LOCALE_MAP[lang] || 'he-IL').replace(/\u200F/g, '')}
                        </T>
                      </View>
                      {/* כפתורים */}
                      <View style={{ gap: 6 }}>
                        {!a.isPrimary && (
                          <TouchableOpacity
                            style={{ ...BTN_SM, backgroundColor: C.blueLight, paddingHorizontal: 10 }}
                            onPress={() => handleSetPrimary(a.id)}
                          >
                            <T style={{ fontSize: 13, fontWeight: '800', color: C.blue, textAlign: 'center' }}>{t.primaryShort}</T>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={{ ...BTN_SM, backgroundColor: '#FEE2E2', paddingHorizontal: 10 }}
                          onPress={() => Alert.alert(t.deleteAddressTitle, `${t.deleteAddressTitle} "${addressText(a.address, trLang())}"?`, [
                            { text: t.cancel, style: 'cancel' },
                            { text: t.portfolioDeleteBtn, style: 'destructive', onPress: () => handleDeleteAddr(a.id) },
                          ])}
                        >
                          <T style={{ fontSize: 13, fontWeight: '800', color: '#EF4444', textAlign: 'center' }}>{t.deleteX}</T>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {/* הוסף כתובת חדשה */}
              {savedAddrs.length < 5 && (
                <View style={{ marginTop: 12, gap: 8 }}>
                  <TextInput
                    style={{
                      backgroundColor: C.white, borderRadius: 12, padding: 12,
                      fontSize: 14, color: C.textDark, borderWidth: 1, borderColor: C.blueBorder,
                      textAlign: 'right',
                    }}
                    placeholder={t.addNewAddrPh}
                    placeholderTextColor={C.textSub}
                    value={newAddrInput}
                    onChangeText={setNewAddrInput}
                    returnKeyType="done"
                    onSubmitEditing={handleAddAddr}
                  />
                  <TouchableOpacity
                    style={{ ...BTN, backgroundColor: C.blue }}
                    onPress={handleAddAddr}
                  >
                    <T style={{ fontSize: 15, fontWeight: '800', color: C.white, textAlign: 'center' }}>
                      {savedAddrs.length > 0 ? ((t as any).addAnotherAddrBtn ?? '+ הוסף כתובת נוספת') : t.addAddressBtn}
                    </T>
                  </TouchableOpacity>
                  <T style={{ fontSize: 11, color: C.textSub, textAlign: 'center' }}>
                    {savedAddrs.length}/5 {(t as any).savedAddressesWord}
                  </T>
                </View>
              )}
              {savedAddrs.length >= 5 && (
                <T style={{ fontSize: 12, color: C.textSub, textAlign: 'center', marginTop: 8 }}>
                  {trNow('maxAddresses')}
                </T>
              )}
            </View>
          )}


          {/* כפתור דיווח — סוף הדף */}
          <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 12 }}>
            <TouchableOpacity style={s.reportBtn} onPress={() => setReportOpen(true)}>
              <T style={s.reportBtnText}>{t.reportBtn}</T>
            </TouchableOpacity>
            {/* The privacy policy and the terms, on the website (8.12.2026: the
                stores ask that the app reach them too). */}
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16 }}>
              <TouchableOpacity accessibilityRole="link" onPress={() => Linking.openURL(`https://smartclean1-db1fb.web.app/privacy?lang=${trLang()}`).catch(() => {})}>
                <T style={{ fontSize: 13, fontWeight: '700', color: C.blue, textAlign: 'center' }}>{(t as any).privacyLink ?? 'מדיניות פרטיות'}</T>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="link" onPress={() => Linking.openURL(`https://smartclean1-db1fb.web.app/terms?lang=${trLang()}`).catch(() => {})}>
                <T style={{ fontSize: 13, fontWeight: '700', color: C.blue, textAlign: 'center' }}>{(t as any).termsLink ?? 'תנאי שימוש'}</T>
              </TouchableOpacity>
            </View>
            {/* Deleting the account (Ofek, 2.12.2026; the App Store requires it):
                last on the page, quiet, and asked twice. */}
            <TouchableOpacity
              accessibilityRole="button"
              disabled={deletingAccount}
              style={{ ...BTN_SM, alignSelf: 'center', backgroundColor: 'transparent', opacity: deletingAccount ? 0.5 : 1 }}
              onPress={confirmDeleteAccount}
            >
              <T style={{ fontSize: 13, fontWeight: '800', color: '#DC2626', textDecorationLine: 'underline', textAlign: 'center' }}>
                {deletingAccount ? '…' : ((t as any).deleteAccountBtn ?? 'מחיקת חשבון')}
              </T>
            </TouchableOpacity>
          </View>
          </>)}

        </ScrollView>
      )}

      {/* ── Payment Sheet Modal ── */}
      <Modal visible={paySheetOpen} transparent animationType="slide" onRequestClose={() => setPaySheetOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: C.white, borderTopStartRadius: 28, borderTopEndRadius: 28, paddingHorizontal: 20, paddingTop: 20, paddingBottom: insets.bottom + 20 }}>

            {/* כותרת */}
            <T style={{ fontSize: 18, fontWeight: '900', color: C.textDark, textAlign: 'center', marginBottom: 4 }}>{t.paySheetTitle}</T>
            <View style={{ backgroundColor: C.blueLight, borderRadius: 12, padding: 14, alignItems: 'center', marginBottom: 16 }}>
              <T style={{ fontSize: 13, color: C.textSub }}>{t.paySheetAmount}</T>
              <T style={{ fontSize: 36, fontWeight: '900', color: C.blue }}>₪{paySheetAmount}</T>
              {paySheetClientName ? <T style={{ fontSize: 13, color: C.textSub }}>{paySheetClientName}</T> : null}
            </View>

            {/* טאבים */}
            <View style={{ flexDirection: 'row-reverse', gap: 8, marginBottom: 16 }}>
              {(['bit','paybox','bank'] as const).map(tab => (
                <TouchableOpacity
                  key={tab}
                  style={{ flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
                    backgroundColor: paySheetTab === tab ? C.blue : C.blueLight,
                    borderWidth: 1.5, borderColor: paySheetTab === tab ? C.blue : C.blueBorder }}
                  onPress={() => setPaySheetTab(tab)}
                >
                  <T style={{ fontSize: 12, fontWeight: '800', color: paySheetTab === tab ? C.white : C.textDark, textAlign: 'center' }}>
                    {tab === 'bit' ? t.paySheetBitTab : tab === 'paybox' ? t.paySheetPayboxTab : t.paySheetBankTab}
                  </T>
                </TouchableOpacity>
              ))}
            </View>

            {/* ── Bit ── */}
            {paySheetTab === 'bit' && (
              <View style={{ gap: 12 }}>
                {cleanerBitPhone ? (
                  <>
                    <TouchableOpacity
                      style={{ ...BTN, backgroundColor: C.blueLight, borderWidth: 1.5, borderColor: C.blueBorder }}
                      onPress={() => {
                        Clipboard.setString(cleanerBitPhone);
                        setPayCopied('bit');
                        setTimeout(() => setPayCopied(''), 2000);
                      }}
                    >
                      <T style={{ fontSize: 11, color: C.textSub, marginBottom: 2 }}>{t.paySheetCopyTooltip}</T>
                      <T style={{ fontSize: 26, fontWeight: '900', color: C.blue, letterSpacing: 2 }}>{cleanerBitPhone}</T>
                      {payCopied === 'bit' && <T style={{ fontSize: 12, color: C.green, marginTop: 4 }}>{t.paySheetCopied}</T>}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ ...BTN, backgroundColor: '#2563EB' }}
                      onPress={() => {
                        const phone = cleanerBitPhone.replace(/\D/g, '').replace(/^0/, '');
                        const msg = encodeURIComponent(
                          trNow('payReqHello', { name: paySheetClientName }) + '\n' + trNow('payReqBit', { amount: paySheetAmount, phone: cleanerBitPhone, me: userName })
                        );
                        if (paySheetClientPhone) openFromPaySheet(`https://wa.me/972${paySheetClientPhone}?text=${msg}`);
                        else Alert.alert('', t.noClientPhone);
                      }}
                    >
                      <T style={{ color: '#fff', fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{t.paySheetBitSend} </T>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ ...BTN, backgroundColor: C.blueLight, borderWidth: 1, borderColor: C.blueBorder }}
                      onPress={() => openFromPaySheet('https://www.bitpay.co.il')}
                    >
                      <T style={{ color: C.blue, fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{t.paySheetBitOpen}</T>
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={{ alignItems: 'center', paddingVertical: 20, gap: 8 }}>
                    <T style={{ color: C.textSub, textAlign: 'center' }}>{t.paySheetBitNoPhone}</T>
                    <TouchableOpacity onPress={editFromPaySheet}
                      style={{ backgroundColor: C.blue, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 }}>
                      <T style={{ color: C.white, fontWeight: '700', textAlign: 'center' }}>{t.setupNow}</T>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* ── Paybox ── */}
            {paySheetTab === 'paybox' && (
              <View style={{ gap: 12 }}>
                {cleanerPayboxLink ? (
                  <>
                    <TouchableOpacity
                      style={{ ...BTN, backgroundColor: '#F3E8FF', borderWidth: 1.5, borderColor: '#C084FC' }}
                      onPress={() => {
                        Clipboard.setString(cleanerPayboxLink);
                        setPayCopied('paybox');
                        setTimeout(() => setPayCopied(''), 2000);
                      }}
                    >
                      <T style={{ fontSize: 11, color: '#9333EA', marginBottom: 4 }}>{t.paySheetCopyTooltip}</T>
                      <T style={{ fontSize: 13, fontWeight: '700', color: '#7C3AED', textAlign: 'center' }} numberOfLines={1}>{cleanerPayboxLink}</T>
                      {payCopied === 'paybox' && <T style={{ fontSize: 12, color: C.green, marginTop: 4 }}>{t.paySheetCopied}</T>}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ ...BTN, backgroundColor: '#7C3AED' }}
                      onPress={() => {
                        // Her link as it is: PayBox takes no amount in one (lib/payWays), and
                        // the message says it. `?amount=` was added here until 23.12.2026.
                        const link = cleanerPayboxLink;
                        const msg = encodeURIComponent(
                          trNow('payReqHello', { name: paySheetClientName }) + '\n' + trNow('payReqPaybox', { amount: paySheetAmount, link })
                        );
                        if (paySheetClientPhone) openFromPaySheet(`https://wa.me/972${paySheetClientPhone}?text=${msg}`);
                        else openFromPaySheet(link);
                      }}
                    >
                      <T style={{ color: '#fff', fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{t.paySheetPayboxSend} </T>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ ...BTN, backgroundColor: '#F3E8FF', borderWidth: 1, borderColor: '#C084FC' }}
                      onPress={() => openFromPaySheet(cleanerPayboxLink)}
                    >
                      <T style={{ color: '#7C3AED', fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{t.openPaybox}</T>
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={{ alignItems: 'center', paddingVertical: 20, gap: 8 }}>
                    <T style={{ color: C.textSub, textAlign: 'center' }}>{t.paySheetPayboxNoLink}</T>
                    <TouchableOpacity onPress={editFromPaySheet}
                      style={{ backgroundColor: '#7C3AED', borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 }}>
                      <T style={{ color: C.white, fontWeight: '700', textAlign: 'center' }}>{t.setupNow}</T>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* ── העברה בנקאית ── */}
            {paySheetTab === 'bank' && (
              <View style={{ gap: 10 }}>
                {(cleanerBankNum || cleanerBankAccount) ? (
                  <>
                    {[
                      { label: t.payBankNameLabel,    value: cleanerBankName,    key: 'name' },
                      { label: t.payBankNumLabel,      value: cleanerBankNum,     key: 'num' },
                      { label: t.payBankBranchLabel,   value: cleanerBankBranch,  key: 'branch' },
                      { label: t.payBankAccountLabel,  value: cleanerBankAccount, key: 'acc' },
                    ].filter(r => r.value).map(row => (
                      <TouchableOpacity
                        key={row.key}
                        style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.blueLight, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: C.blueBorder }}
                        onPress={() => {
                          Clipboard.setString(row.value);
                          setPayCopied(row.key);
                          setTimeout(() => setPayCopied(''), 2000);
                        }}
                      >
                        <View>
                          <T style={{ fontSize: 11, color: C.textSub }}>{row.label}</T>
                          <T style={{ fontSize: 16, fontWeight: '800', color: C.textDark }}>{row.value}</T>
                        </View>
                        <T style={{ fontSize: 13, fontWeight: '800', color: payCopied === row.key ? C.green : C.blue }}>
                          {payCopied === row.key ? trNow('wordCopied') : trNow('wordCopy')}
                        </T>
                      </TouchableOpacity>
                    ))}
                    <TouchableOpacity
                      style={{ ...BTN, backgroundColor: '#1E3A5F', marginTop: 4 }}
                      onPress={() => {
                        const details =
                          trNow('payReqHello', { name: paySheetClientName }) + '\n\n' +
                          trNow('payReqBank', { amount: paySheetAmount }) + '\n' +
                          (cleanerBankName    ? trNow('payReqName', { v: cleanerBankName }) + '\n' : '') +
                          (cleanerBankNum     ? trNow('payReqBankNo', { v: cleanerBankNum }) + '\n' : '') +
                          (cleanerBankBranch  ? trNow('payReqBranch', { v: cleanerBankBranch }) + '\n' : '') +
                          (cleanerBankAccount ? trNow('payReqAccount', { v: cleanerBankAccount }) + '\n' : '') +
                          '\n' + trNow('payReqThanks');
                        const msg = encodeURIComponent(details);
                        if (paySheetClientPhone) openFromPaySheet(`https://wa.me/972${paySheetClientPhone}?text=${msg}`);
                        else Alert.alert('', t.noClientPhone);
                      }}
                    >
                      <T style={{ color: '#fff', fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{t.paySheetBankSend} </T>
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={{ alignItems: 'center', paddingVertical: 20, gap: 8 }}>
                    <T style={{ color: C.textSub, textAlign: 'center' }}>{t.paySheetBankNoDetails}</T>
                    <TouchableOpacity onPress={editFromPaySheet}
                      style={{ backgroundColor: '#1E3A5F', borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 }}>
                      <T style={{ color: C.white, fontWeight: '700', textAlign: 'center' }}>{t.setupNow}</T>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* כפתור דלג */}
            <TouchableOpacity
              style={{ marginTop: 16, paddingVertical: 12, alignItems: 'center' }}
              onPress={() => setPaySheetOpen(false)}
            >
              <T style={{ color: C.textSub, fontSize: 13, fontWeight: '600', textAlign: 'center' }}>{t.paySheetSkip}</T>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* The client's payment sheet and rating window, over the bookings (23.12.2026). */}
      {payTarget && (
        <PaySheet
          b={liveJob(payTarget, bookings)}
          onClose={() => setPayTarget(null)}
          onMarked={(msg) => { setPayTarget(null); setNote(msg); }}
          // The sheet is a Modal of its own: closed first, as overSheet does.
          onChat={(b) => { setPayTarget(null); setTimeout(() => openBookingChat(b), 400); }}
        />
      )}
      {rateTarget && (
        <RateWindow
          b={liveJob(rateTarget, bookings)}
          onClose={() => setRateTarget(null)}
          onAlready={() => { setRateTarget(null); setNote(settleWords(lang).rateAlready); }}
          onDone={(stars) => {
            const rated = rateTarget;
            setBookings(prev => prev.map(b => (b.id === rated.id ? { ...b, cleanerRating: stars } : b)));
            setRateTarget(null);
            setNote(settleWords(lang).rateSent);
            // `done` for the question alone: he may rate a job she has not closed yet.
            // Once the window has slid away: an iPhone shows one at a time.
            if (shouldOfferRebook({ ...rated, status: 'done' }, stars, bookings)) setTimeout(() => setRebookOffer(rated), 400);
          }}
        />
      )}
      {/* "Yes": the booking form is on the home screen, which takes the ask when it
          comes to the front (lib/rebookAsk). The website goes to /home?rebook=<id>. */}
      {rebookOffer && (
        <RebookOffer
          b={rebookOffer}
          onClose={() => setRebookOffer(null)}
          onYes={() => {
            askRebook(rebookOffer.id, Date.now());
            setRebookOffer(null);
            setTimeout(() => router.dismissTo('/home'), 400);
          }}
        />
      )}

      {/* Cleaner Chat Modal */}
      <Modal visible={chatOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { setChatOpen(false); if (chatUnsubRef.current) chatUnsubRef.current(); }}>
        <View style={{ flex: 1, backgroundColor: C.bluePale }}>
          {/* safe-area-context insets are 0 inside a Modal, so use the screen's
              insets.top directly to clear the notch */}
          <View style={{ backgroundColor: C.blue, paddingTop: insets.top }}>
            <View style={s.header}>
              <HeaderButton label={trNow('wordBack')} onPress={() => { setChatOpen(false); if (chatUnsubRef.current) chatUnsubRef.current(); }} />
              <T style={s.headerTitle}>{chatClientName}</T>
              <View style={{ width: 72 }} />
            </View>
          </View>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
          <ScrollView ref={chatScrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 8 }} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" {...chatStick}>
            {chatMessages.map((m, i) => {
              const isMe = m.fromUid === uid;
              if (m.type === 'audio') {
                const isPlaying = chatPlayingId === m.id;
                return (
                  <View key={m.id} style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                    <TouchableOpacity
                      style={[s.chatAudioBubble, isMe ? s.chatAudioBubbleMe : s.chatAudioBubbleOther]}
                      onPress={() => playCleanerAudio(m, m.id)}
                    >
                      <ChatPlayIcon playing={isPlaying} />
                      <T style={{ color: isMe ? C.textDark : C.white, fontSize: 13, marginStart: 6 }}>
                        {isPlaying ? trNow('voicePlaying') : trNow('voiceMessageLabel')}
                      </T>
                    </TouchableOpacity>
                    <ChatWaiting pending={isMe && m.pending} createdAt={m.createdAt} />
                  </View>
                );
              }
              if (m.type === 'image') {
                const uri = chatImageUri(m);
                return (
                  <View key={m.id} style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                    <TouchableOpacity onPress={() => uri && setChatViewerUri(uri)} activeOpacity={0.85}>
                      <Image
                        source={{ uri }}
                        style={{ width: 200, height: 150, borderRadius: 12, borderWidth: 1, borderColor: C.blueBorder, marginVertical: 2 }}
                        contentFit="cover"
                      />
                    </TouchableOpacity>
                    <ChatWaiting pending={isMe && m.pending} createdAt={m.createdAt} />
                  </View>
                );
              }
              if (m.type === 'bit_payment') {
                return <View key={m.id} style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}><BitCard m={m} mine={isMe} /></View>;
              }
              return (
                <View key={m.id} style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                  <View style={[s.chatBubble, isMe ? s.chatBubbleMe : s.chatBubbleOther]}>
                    {isMe
                      ? <T style={{ color: C.textDark, fontSize: 14 }}>{m.text}</T>
                      : <IncomingText chatId={[uid, chatClientUid].sort().join('_')} messageId={m.id} text={m.text} recent={i >= chatMessages.length - TRANSLATE_LAST} style={{ color: C.white, fontSize: 14 }} />}
                  </View>
                  <ChatWaiting pending={isMe && m.pending} createdAt={m.createdAt} />
                </View>
              );
            })}
          </ScrollView>
            <SafeAreaView edges={['bottom']} style={{ backgroundColor: C.white }}>
              <View style={[s.chatInputRow, { alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8 }]}>
                {cleanerVoice.recording && (
                  <View style={{ position: 'absolute', top: -34, start: 0, end: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ color: '#fff', fontWeight: '800', fontSize: 13, backgroundColor: '#EF4444', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' }}>{t.recordingAudio} {cleanerVoice.clock}</T>
                  </View>
                )}
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={(t as any).sendBtn} style={[s.chatSendBtn, !chatInput.trim() && { opacity: 0.5 }]} onPress={sendCleanerMessage}>
                  <ChatIcon name="send" color={C.white} />
                </TouchableOpacity>
                <ChatField
                  fieldStyle={s.chatField}
                  inputStyle={{ color: C.textDark }}
                  placeholder={t.chatInputPh}
                  value={chatInput}
                  onChangeText={setChatInput}
                  placeholderTextColor={C.textSub}
                  textAlign={isRtlNow() ? 'right' : 'left'}
                  onSubmitEditing={sendCleanerMessage}
                  onPhoto={sendCleanerImage}
                  onRecordStart={cleanerVoice.start}
                  onRecordEnd={cleanerVoice.stop}
                  recording={cleanerVoice.recording}
                />
              </View>
            </SafeAreaView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
      {/* end cleaner chat */}

      {/* Chat Image Viewer */}
      <Modal visible={!!chatViewerUri} transparent animationType="fade" onRequestClose={() => setChatViewerUri(null)}>
        <TouchableOpacity style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', alignItems: 'center', justifyContent: 'center' }} activeOpacity={1} onPress={() => setChatViewerUri(null)}>
          <HeaderButton label={trNow('closeBtn')} onPress={() => setChatViewerUri(null)} style={{ position: 'absolute', top: 50, end: 20, zIndex: 10 }} />
          {chatViewerUri && (
            <Image source={{ uri: chatViewerUri }} style={{ width: '92%', height: '75%' }} contentFit="contain" />
          )}
        </TouchableOpacity>
      </Modal>

      {/* Photo Viewer Modal */}
      <Modal visible={photoViewerOpen} transparent animationType="fade" onRequestClose={() => setPhotoViewerOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.93)', justifyContent: 'center', alignItems: 'center' }}>
          <HeaderButton label={trNow('closeBtn')} onPress={() => setPhotoViewerOpen(false)} style={{ position: 'absolute', top: 50, end: 20, zIndex: 10 }} />
          {photoViewerUris.length > 0 && (
            <Image
              source={{ uri: photoViewerUris[photoViewerIdx] }}
              style={{ width: '90%', height: '70%', borderRadius: 12 }}
              contentFit="contain"
            />
          )}
          {photoViewerUris.length > 1 && (
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
              {/* Wraps around, as the home screen's viewer and the website's do. */}
              <HeaderButton label={trNow('a11yPrev')} onPress={() => setPhotoViewerIdx(i => (i - 1 + photoViewerUris.length) % photoViewerUris.length)} />
              <T style={{ color: C.white, alignSelf: 'center' }}>{photoViewerIdx + 1} / {photoViewerUris.length}</T>
              <HeaderButton label={trNow('a11yNext')} onPress={() => setPhotoViewerIdx(i => (i + 1) % photoViewerUris.length)} />
            </View>
          )}
        </View>
      </Modal>

      {/* Insurance Modal */}
      <Modal visible={insuranceOpen} transparent animationType="slide" onRequestClose={() => setInsuranceOpen(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
            <View style={{ backgroundColor: C.white, borderTopStartRadius: 28, borderTopEndRadius: 28, padding: 24, gap: 16 }}>
              <View style={{ alignItems: 'center' }}>
                <T style={{ fontSize: 20, fontWeight: '900', color: '#1E3A8A', marginBottom: 4 }}>{t.insuranceFormTitle}</T>
              </View>
              {insuranceSent ? (
                <View style={{ alignItems: 'center', paddingVertical: 24, gap: 12 }}>
                  <T style={{ fontSize: 16, fontWeight: '700', color: C.green, textAlign: 'center' }}>{t.insuranceSentMsg}</T>
                  <TouchableOpacity style={[s.insuranceBtnLarge, { marginTop: 8 }]} onPress={() => setInsuranceOpen(false)}>
                    <T style={s.insuranceBtnLargeText}>{t.closeBtn}</T>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <View style={{ gap: 6 }}>
                    <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark }}>{t.insuranceNameLabel}: {userName}</T>
                    <T style={{ fontSize: 13, color: C.textSub }}>{t.insurancePhoneLabel}: {userPhone || '—'}</T>
                    {bookings[0] && (
                      <T style={{ fontSize: 13, color: C.textSub }}>{t.insuranceBookingLabel}: {bookings[0].cleanerName} • {bookings[0].bookingDate ? String(bookings[0].bookingDate).split('-').reverse().join('/') : ''}</T>
                    )}
                  </View>
                  <View style={{ gap: 6 }}>
                    <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark }}>{t.insuranceMsgLabel}</T>
                    <TextInput
                      style={{ backgroundColor: C.bg, borderRadius: 12, padding: 13, fontSize: 14, color: C.textDark, borderWidth: 1, borderColor: C.blueBorder, textAlign: 'right', minHeight: 90, textAlignVertical: 'top' }}
                      value={insuranceMsg}
                      maxLength={4000}
                      onChangeText={setInsuranceMsg}
                      placeholder={t.insuranceMsgPlaceholder}
                      placeholderTextColor={C.textSub}
                      multiline
                    />
                  </View>
                  <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                    <TouchableOpacity
                      style={{ ...BTN, flex: 1, backgroundColor: C.grayBg, borderWidth: 1, borderColor: C.grayBorder }}
                      onPress={() => setInsuranceOpen(false)}
                    >
                      <T style={{ fontWeight: '700', color: C.textSub, textAlign: 'center' }}>{t.cancel}</T>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[{ ...BTN, flex: 2 }, s.insuranceBtnLarge, (!insuranceMsg.trim() || insuranceSending) && { opacity: 0.5 }]}
                      onPress={handleInsuranceSubmit}
                      disabled={!insuranceMsg.trim() || insuranceSending}
                    >
                      <T style={s.insuranceBtnLargeText}>{insuranceSending ? t.insuranceSending : t.insuranceSubmitBtn}</T>
                    </TouchableOpacity>
                  </View>
                  <View style={{ height: insets.bottom }} />
                </>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── מודל עריכת פרופיל מנקה ── */}
      <Modal visible={editOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEditOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bluePale }}>
          {Platform.OS === 'android' && <StatusBar barStyle="dark-content" />}
          <View style={[s.header, { justifyContent: 'space-between' }]}>
            <HeaderButton label={trNow('closeBtn')} onPress={() => setEditOpen(false)} />
            <T style={s.headerTitle}>{t.editProfileTitle}</T>
            <View style={{ width: 72 }} />
          </View>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
            <ScrollView ref={editScrollRef} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: insets.bottom + 16 }}>

              {/* תמונת פרופיל — ראשונה, כמו באתר */}
              <View style={{ alignItems: 'center', gap: 12 }}>
                {photoB64 ? (
                  <Image source={{ uri: photoB64 }} style={ep.avatar} contentFit="cover" />
                ) : (
                  <View style={ep.avatarEmpty}>
                    <T style={ep.avatarLetter}>{(editName || userName || '?').charAt(0)}</T>
                  </View>
                )}
                {uploading ? <ActivityIndicator size="small" color={C.blue} /> : sourceButtons(pickAvatarFrom)}
              </View>

              {/* שם */}
              <View>
                <T style={ep.label}>{t.editFullNameLabel}</T>
                <TextInput style={ep.input} value={editName} onChangeText={setEditName} placeholder={t.editFullNameLabel} placeholderTextColor={C.textSub} textAlign={isRtlNow() ? 'right' : 'left'} />
              </View>

              {/* כתובת מלאה — לקוח בלבד */}
              {!isCleaner && (
                <View style={{ gap: 10 }}>
                  <T style={ep.label}>{t.homeAddressLabel}</T>

                  {/* עיר */}
                  <View>
                    <T style={[ep.label, { fontSize: 12, color: C.textSub }]}>{t.cityRequiredLabel}</T>
                    <TextInput
                      style={ep.input}
                      value={editCity}
                      onChangeText={setEditCity}
                      placeholder={t.cityExamplePh}
                      placeholderTextColor={C.textSub}
                      textAlign={isRtlNow() ? 'right' : 'left'}
                    />
                  </View>

                  {/* רחוב + מספר בית */}
                  <View>
                    <T style={[ep.label, { fontSize: 12, color: C.textSub }]}>{t.streetNumLabel}</T>
                    <TextInput
                      style={ep.input}
                      value={editStreet}
                      onChangeText={setEditStreet}
                      placeholder={t.streetExamplePh}
                      placeholderTextColor={C.textSub}
                      textAlign={isRtlNow() ? 'right' : 'left'}
                    />
                  </View>

                  {/* סוג דיור */}
                  <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                    <TouchableOpacity
                      style={{ flex: 1, flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: !editAddrPrivate ? C.blue : C.bluePale, borderRadius: 12, padding: 12, borderWidth: 1.5, borderColor: !editAddrPrivate ? C.blue : C.blueBorder }}
                      onPress={() => setEditAddrPrivate(false)}
                    >
                      <T style={{ fontWeight: '700', color: !editAddrPrivate ? C.white : C.textDark, fontSize: 14, textAlign: 'center' }}>{t.apartmentLabel}</T>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ flex: 1, flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: editAddrPrivate ? C.blue : C.bluePale, borderRadius: 12, padding: 12, borderWidth: 1.5, borderColor: editAddrPrivate ? C.blue : C.blueBorder }}
                      onPress={() => setEditAddrPrivate(true)}
                    >
                      <T style={{ fontWeight: '700', color: editAddrPrivate ? C.white : C.textDark, fontSize: 14, textAlign: 'center' }}>{t.privateHouseLabel}</T>
                    </TouchableOpacity>
                  </View>

                  {/* קומה + דירה */}
                  {!editAddrPrivate && (
                    <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <T style={[ep.label, { fontSize: 12, color: C.textSub }]}>{t.floorPh}</T>
                        <TextInput
                          style={ep.input}
                          value={editFloor}
                          onChangeText={setEditFloor}
                          placeholder="3"
                          keyboardType="numeric"
                          placeholderTextColor={C.textSub}
                          textAlign={isRtlNow() ? 'right' : 'left'}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <T style={[ep.label, { fontSize: 12, color: C.textSub }]}>{t.aptNumberPh}</T>
                        <TextInput
                          style={ep.input}
                          value={editApt}
                          onChangeText={setEditApt}
                          placeholder="12"
                          keyboardType="numeric"
                          placeholderTextColor={C.textSub}
                          textAlign={isRtlNow() ? 'right' : 'left'}
                        />
                      </View>
                    </View>
                  )}

                  {/* תצוגה מקדימה */}
                  {(editCity || editStreet) && (
                    <View style={{ backgroundColor: C.bluePale, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: C.blueBorder }}>
                      <T style={{ fontSize: 11, color: C.textSub, marginBottom: 2, textAlign: 'right' }}>{t.fullAddrLabel}</T>
                      <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, textAlign: 'right' }}>
                        {addressText([editStreet.trim(), townInHebrew(editCity), editAddrPrivate ? 'בית פרטי' : (editFloor ? `קומה ${editFloor}` : ''), (!editAddrPrivate && editApt) ? `דירה ${editApt}` : ''].filter(Boolean).join(', '), trLang())}
                      </T>
                    </View>
                  )}
                </View>
              )}

              {/* טלפון */}
              <View>
                <T style={ep.label}>{t.editPhoneLabel}</T>
                <TextInput style={ep.input} value={editPhone} onChangeText={setEditPhone} placeholder="05X-XXXXXXX" keyboardType="phone-pad" placeholderTextColor={C.textSub} textAlign={isRtlNow() ? 'right' : 'left'} />
              </View>

              {/* שדות מנקה בלבד */}
              {isCleaner && (<>

              {/* כתובת מנקה מלאה — מתחת לטלפון */}
              <View>
                <T style={ep.label}>{t.cleanerAddressLabel}</T>
                <TextInput style={ep.input} value={editCleanerAddress} onChangeText={setEditCleanerAddress} placeholder={t.cleanerAddressPlaceholder} placeholderTextColor={C.textSub} textAlign={isRtlNow() ? 'right' : 'left'} />
              </View>
              {askTown && (
                <View>
                  <T style={ep.label}>{(t as any).homeTownLabel} *</T>
                  <TextInput style={ep.input} value={homeTownField} onChangeText={setHomeTownField} placeholder={(t as any).homeTownLabel} placeholderTextColor={C.textSub} textAlign={isRtlNow() ? 'right' : 'left'} />
                </View>
              )}

              {/* גיל + אזרחות — כמו בהרשמה */}
              <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <T style={ep.label}>{t.ageLabel}</T>
                  <TextInput style={ep.input} value={editAge} onChangeText={setEditAge} placeholder={t.agePlaceholder} keyboardType="number-pad" placeholderTextColor={C.textSub} textAlign="center" />
                  {/* In the private half (lib/profileFields): said where they are asked for (24.12.2026). */}
                  <T style={{ fontSize: 11, color: C.textSub, marginTop: 4, textAlign: 'center' }}>{trNow('onlyMgmtSees')}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <T style={ep.label}>{t.citizenshipLabel}</T>
                  <TextInput style={ep.input} value={editCitizenship} onChangeText={setEditCitizenship} placeholder={t.citizenshipPlaceholder} placeholderTextColor={C.textSub} textAlign="center" />
                  <T style={{ fontSize: 11, color: C.textSub, marginTop: 4, textAlign: 'center' }}>{trNow('onlyMgmtSees')}</T>
                </View>
              </View>

              {/* ניסיון + מרחק הגעה מקסימלי — כמו בהרשמה */}
              <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <T style={ep.label}>{t.experienceLabel}</T>
                  <TextInput style={ep.input} value={editExperience} onChangeText={setEditExperience} placeholder={t.experiencePlaceholder} keyboardType="number-pad" placeholderTextColor={C.textSub} textAlign="center" />
                </View>
                <View style={{ flex: 1 }}>
                  <T style={ep.label}>{t.maxDistanceLabel}</T>
                  <TextInput style={ep.input} value={editMaxDistance} onChangeText={setEditMaxDistance} placeholder="30" keyboardType="number-pad" placeholderTextColor={C.textSub} textAlign="center" />
                </View>
              </View>

              {/* שפות — נשמרות כקודים, כך שלקוח רואה אותן בשפה שלו */}
              <View>
                <T style={ep.label}>{(t as any).traitLanguages ?? 'דובר שפות'}</T>
                <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
                  {LANGUAGE_CODES.map(code => {
                    const on = editLanguages.includes(code);
                    return (
                      <TouchableOpacity
                        key={code}
                        onPress={() => setEditLanguages(cur =>
                          cur.includes(code) ? cur.filter(c => c !== code) : [...cur, code])}
                        style={[ep.traitChip, on && ep.traitChipOn]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                      >
                        <T style={[ep.traitChipTxt, on && ep.traitChipTxtOn]}>
                          {LANGUAGE_FLAGS[code]} {(t as any).langNames?.[code] ?? code}
                        </T>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>


              {/* תיאור */}
              <View>
                <T style={ep.label}>
                  {t.editBioLabel} ({editBio.trim().split(/\s+/).filter(Boolean).length}/30)
                </T>
                <TextInput
                  style={[ep.input, { height: 90, textAlignVertical: 'top' }]}
                  value={editBio}
                  onChangeText={v => {
                    const words = v.trim().split(/\s+/).filter(Boolean);
                    if (words.length < 30) setEditBio(v);
                    else if (words.length === 30) setEditBio(words.join(' '));
                    else setEditBio(words.slice(0, 30).join(' '));
                  }}
                  placeholder={t.editBioShortPlaceholder}
                  multiline
                  placeholderTextColor={C.textSub}
                  textAlign={isRtlNow() ? 'right' : 'left'}
                />
              </View>

              {/* נייד */}
              <View>
                <T style={ep.label}>{t.editMobileLabel}</T>
                <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                  {[{ v: true, label: t.editMobileYes }, { v: false, label: t.editMobileNo }].map(opt => (
                    <TouchableOpacity key={String(opt.v)} style={[ep.pill, editIsMobile === opt.v && ep.pillActive, { flex: 1, alignItems: 'center', paddingVertical: 12 }]} onPress={() => setEditIsMobile(opt.v)}>
                      <T style={[ep.pillText, editIsMobile === opt.v && ep.pillTextActive]}>{opt.label}</T>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* ציוד */}
              <View>
                <T style={ep.label}>{t.suppliesLabel}</T>
                <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                  {[{ v: true, label: t.suppliesYesShort }, { v: false, label: t.suppliesNoShort }].map(opt => (
                    <TouchableOpacity key={String(opt.v)} style={[ep.pill, editBringSupplies === opt.v && ep.pillActive, { flex: 1, alignItems: 'center', paddingVertical: 12 }]} onPress={() => setEditBringSupplies(opt.v)}>
                      <T style={[ep.pillText, editBringSupplies === opt.v && ep.pillTextActive]}>{opt.label}</T>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* סוגי שירות + מחיר */}
              <View>
                <T style={ep.label}>{t.editServicePricingLabel}</T>
                <View style={{ gap: 8, marginTop: 6 }}>
                  {[
                    { key: 'ניקיון רגיל',           icon: '' },
                    { key: 'ניקוי לפסח',           icon: '' },
                    { key: 'חלונות',               icon: '' },
                    { key: 'שטיפת רכב',            icon: '' },
                    { key: 'לאחר שיפוץ',           icon: '' },
                    { key: 'ניקיון משרדים',         icon: '' },
                    { key: 'ניקיון אחרי אירוע',     icon: '' },
                    { key: 'מחסן ועליית גג',        icon: '' },
                    { key: 'סידורי בגדים וארונות',  icon: '' },
                    { key: 'ניקוי חדר מדרגות',     icon: '' },
                  ].map(svc => {
                    const active = editTypes.includes(svc.key);
                    return (
                      <React.Fragment key={svc.key}>
                      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
                        {/* כפתור בחירה */}
                        <TouchableOpacity
                          style={[ep.pill, active && ep.pillActive, { flex: 1, alignItems: 'flex-end' }]}
                          onPress={() => toggleEdit(editTypes, setEditTypes, svc.key)}
                        >
                          {/* The service's name in the reader's language — the key is Hebrew. */}
                          <T style={[ep.pillText, active && ep.pillTextActive, { textAlign: 'right' }]}>{t.types[svc.key] || svc.key}</T>
                        </TouchableOpacity>
                        {/* שדה מחיר */}
                        <TextInput
                          style={[ep.input, { width: 72, marginBottom: 0, textAlign: 'center', opacity: active ? 1 : 0.4 }]}
                          value={editServicePricing[svc.key] || ''}
                          onChangeText={v => {
                            setEditServicePricing(prev => ({ ...prev, [svc.key]: v }));
                            if (v && !active) toggleEdit(editTypes, setEditTypes, svc.key);
                          }}
                          placeholder="₪"
                          keyboardType="numeric"
                          placeholderTextColor={C.textSub}
                          editable={active}
                        />
                        <ServiceInfoBtn serviceKey={svc.key} />
                      </View>
                      {/* What a client pays by home size, worked out from the hourly
                          price as she types it (Ofek chose option A, 21.12.2026).
                          Read only: nothing new is saved. */}
                      {svc.key === ROOMS_SERVICE && active && (
                        <RoomPrices rate={Number(String(editServicePricing[svc.key] ?? '').trim())} lang={lang} />
                      )}
                      </React.Fragment>
                    );
                  })}
                </View>
              </View>

              {/* אמצעי תשלום */}
              <View onLayout={(e) => {
                editPayY.current = e.nativeEvent.layout.y;
                if (!editToPayRef.current) return;
                editToPayRef.current = false;
                setTimeout(showEditPay, 60);
              }}>
                <T style={ep.label}>{t.editPaymentLabel}</T>
                {/* ארבעה כפתורים קטנים בשורה אחת */}
                <View style={{ flexDirection: 'row-reverse', gap: 6, marginTop: 6 }}>
                  {[{ key: 'cash', label: '' + t.payCash }, { key: 'bit', label: '' + t.payBit }, { key: 'paybox', label: '' + t.payPaybox }, { key: 'bank', label: '' + t.payBank }].map(p => (
                    <TouchableOpacity key={p.key} style={[ep.pill, editPayment.includes(p.key) && ep.pillActive, { flex: 1, alignItems: 'center', paddingHorizontal: 4, paddingVertical: 7 }]} onPress={() => toggleEdit(editPayment, setEditPayment, p.key)}>
                      <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[ep.pillText, { fontSize: 12 }, editPayment.includes(p.key) && ep.pillTextActive]}>{p.label}</T>
                    </TouchableOpacity>
                  ))}
                </View>
                {/* Where a client's Bit, PayBox or transfer goes. Gone from here on
                    15.6.2026, back with the client's payment sheet (23.12.2026). */}
                <PayDetailsFields ways={editPayment} value={payForm} opened={payOpened} checked={payChecked}
                  onChange={(k, text) => setPayForm(cur => ({ ...cur, [k]: text }))} />
              </View>

              {/* תיק עבודות */}
              <View>
                <T style={[ep.label, { textAlign: 'center', fontSize: 15 }]}>
                  {t.portfolioTitle} ({portfolio.length}/{MAX_PORTFOLIO_IMAGES})
                </T>
                {portfolio.length > 0 && (
                  <View style={ep.pfGrid}>
                    {portfolio.map((uri, i) => (
                      <View key={i}>
                        <Image source={{ uri }} style={ep.pfImg} contentFit="cover" />
                        <TouchableOpacity
                          style={ep.pfDel}
                          onPress={() => removePortfolioPhoto(i)}
                          accessibilityRole="button"
                          accessibilityLabel={t.portfolioDeleteBtn}
                        >
                          <T style={ep.pfDelText}>{trNow('deleteBtn')}</T>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
                {portfolio.length < MAX_PORTFOLIO_IMAGES && (
                  portfolioBusy ? <ActivityIndicator size="small" color={C.blue} /> : sourceButtons(addPortfolioPhoto)
                )}
              </View>

              {/* אימות זהות */}
              <View>
                <T style={[ep.label, { textAlign: 'center', fontSize: 15 }]}>{t.idVerifyTitle}</T>
                <View style={{ backgroundColor: C.white, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.blueBorder, gap: 10, marginTop: 6 }}>
                  <T style={{ fontSize: 12, color: C.textSub, lineHeight: 18 }}>{t.idVerifyInfo}</T>
                  {idVerified ? (
                    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: '#DCFCE7', borderRadius: 12, padding: 12 }}>
                      <T style={{ fontSize: 14, fontWeight: '900', color: '#15803D' }}>{t.idVerifyDone}</T>
                    </View>
                  ) : idSubmitted ? (
                    <View style={{ gap: 8 }}>
                      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: '#FEF3C7', borderRadius: 12, padding: 12 }}>
                        <T style={{ flex: 1, fontSize: 14, fontWeight: '800', color: '#92400E' }}>{(t as any).idVerifyPending ?? 'ממתין לאישור'}</T>
                      </View>
                      <TouchableOpacity onPress={pickIdPhoto}>
                        <T style={{ fontSize: 13, color: C.textSub, textAlign: 'center', textDecorationLine: 'underline' }}>{t.idVerifyUpload}</T>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity style={ep.saveBtn} onPress={pickIdPhoto}>
                      <T style={ep.saveBtnText}>{t.idVerifyUpload}</T>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* בלי בחירת שפת האפליקציה כאן: היא בתפריט הצד. השפות שנותן השירות
                  מדבר (בתכונות) נשארות — הן מופיעות ללקוחות בכרטיס שלו. */}

              {/* ימים ושעות עבודה */}
              <View>
                <T style={[ep.label, { textAlign: 'center', fontSize: 15 }]}>{t.availTitle}</T>
                {/* מימין לשמאל, ראשון מימין — כמו באתר. */}
                <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {DAYS_KEYS.map((day, i) => {
                    const d = availability[day] || { active: false, start: 9, end: 18 };
                    return (
                      <TouchableOpacity key={day} style={[s.dayBtn, d.active && s.dayBtnActive]} onPress={() => toggleDay(day)}>
                        <T style={[s.dayBtnText, d.active && s.dayBtnTextActive]}>{DAYS_LABELS[i]}</T>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {DAYS_KEYS.some(day => availability[day]?.active) && (
                  <View style={{ marginTop: 12, gap: 8 }}>
                    {DAYS_KEYS.map((day, i) => {
                      const d = availability[day];
                      if (!d?.active) return null;
                      return (
                        <View key={day} style={[s.dayRow, { flexDirection: 'row-reverse' }]}>
                          <T style={s.dayHourLabel}>{DAYS_LABELS[i]}</T>
                          <View style={[s.hoursRow, { flexDirection: 'row-reverse' }]}>
                            <View style={s.hourCtrl}>
                              <TouchableOpacity onPress={() => updateDayHours(day, 'start', -1)} style={s.hourArrow}><T style={s.hourArrowText}>−</T></TouchableOpacity>
                              <T style={s.hourVal}>{String(d.start).padStart(2,'0')}:00</T>
                              <TouchableOpacity onPress={() => updateDayHours(day, 'start', 1)} style={s.hourArrow}><T style={s.hourArrowText}>+</T></TouchableOpacity>
                            </View>
                            <T style={s.hourDash}>—</T>
                            <View style={s.hourCtrl}>
                              <TouchableOpacity onPress={() => updateDayHours(day, 'end', -1)} style={s.hourArrow}><T style={s.hourArrowText}>−</T></TouchableOpacity>
                              <T style={s.hourVal}>{String(d.end).padStart(2,'0')}:00</T>
                              <TouchableOpacity onPress={() => updateDayHours(day, 'end', 1)} style={s.hourArrow}><T style={s.hourArrowText}>+</T></TouchableOpacity>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* סוף שדות מנקה */}
              </>)}

              {/* שמור */}
              <TouchableOpacity
                style={[ep.saveBtn, editSaving && { opacity: 0.6 }]}
                onPress={saveEditProfile}
                disabled={editSaving}
              >
                <T style={ep.saveBtnText}>{editSaving ? t.savingText : t.editSaveBtn}</T>
              </TouchableOpacity>

            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* ── מודל דיווח ── */}
      <Modal visible={reportOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setReportOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bluePale }}>
          {Platform.OS === 'android' && <StatusBar barStyle="dark-content" />}
          <View style={[s.header, { justifyContent: 'space-between' }]}>
            <HeaderButton label={trNow('closeBtn')} onPress={() => setReportOpen(false)} />
            <T style={s.headerTitle}>{t.reportTitle}</T>
            <View style={{ width: 72 }} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: insets.bottom + 16 }}>
            {/* סוג דיווח */}
            <View style={{ gap: 8 }}>
              {[
                { key: 'bug',     label: t.reportTypeBug },
                { key: 'cleaner', label: t.reportTypeCleaner },
                { key: 'client',  label: t.reportTypeClient },
              ].map(opt => (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => setReportType(opt.key as any)}
                  style={{
                    flexDirection: 'row-reverse', alignItems: 'center', gap: 12,
                    backgroundColor: reportType === opt.key ? C.blue : C.white,
                    borderRadius: 12, padding: 14,
                    borderWidth: 1.5, borderColor: reportType === opt.key ? C.blue : C.blueBorder,
                  }}
                >
                  <T style={{ fontSize: 15, fontWeight: '700', color: reportType === opt.key ? C.white : C.textDark, textAlign: 'center' }}>{opt.label}</T>
                </TouchableOpacity>
              ))}
            </View>

            {/* שם האדם */}
            {reportType !== 'bug' && (
              <View style={{ gap: 6 }}>
                <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, textAlign: 'right' }}>
                  {reportType === 'cleaner' ? trNow('reportCleanerName') : trNow('reportClientName')}
                </T>
                <TextInput
                  style={{ backgroundColor: C.white, borderRadius: 10, padding: 12, fontSize: 14, color: C.textDark, borderWidth: 1, borderColor: C.blueBorder }}
                  placeholder={t.reportTargetPlaceholder}
                  placeholderTextColor={C.textSub}
                  textAlign={isRTL ? 'right' : 'left'}
                  value={reportTarget}
                  maxLength={200}
                  onChangeText={setReportTarget}
                />
              </View>
            )}

            {/* פירוט */}
            <View style={{ gap: 6 }}>
              <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, textAlign: 'right' }}>{t.reportDescLabel}</T>
              <TextInput
                style={{ backgroundColor: C.white, borderRadius: 10, padding: 12, fontSize: 14, color: C.textDark, borderWidth: 1, borderColor: C.blueBorder, minHeight: 110, textAlignVertical: 'top' }}
                placeholder={t.reportDescPlaceholder}
                placeholderTextColor={C.textSub}
                textAlign={isRTL ? 'right' : 'left'}
                value={reportDesc}
                maxLength={4000}
                onChangeText={setReportDesc}
                multiline
              />
            </View>

            {/* שליחה */}
            <TouchableOpacity
              style={{ ...BTN, backgroundColor: reportDesc.trim() ? C.error : '#94A3B8' }}
              onPress={handleSendReport}
              disabled={!reportDesc.trim() || reportSending}
            >
              <T style={{ fontSize: 15, fontWeight: '800', color: C.white, textAlign: 'center' }}>
                {reportSending ? '...' : t.reportSubmit}
              </T>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* The home screen's green line (its Toast), for what was saved in the two windows above. */}
      <NoteToast text={note} onGone={() => setNote('')} />
    </SafeAreaView>
  );
}

/**
 * Automatic chat translation, on or off (20.12.2026). Shown once the server
 * translates at all, or to whoever already agreed: the way to take it back.
 */
function TranslateSetting() {
  const { t: tBase } = useLanguage();
  const t = tBase as any;
  const C = useAppColors();
  const agreed = useTranslateConsent(true);
  const available = useSyncExternalStore(translator.subscribe, translator.isOn);
  useEffect(() => translator.needOn(), []);
  if (agreed === undefined || (!agreed && !available)) return null;
  // Nothing to wait for: the switch moves with the phone's own write, and back
  // if the server refuses it. Waited for, it stayed locked with no connection.
  const choose = (yes: boolean) => { setTranslateConsent(yes).catch(() => Alert.alert(t.error)); };
  return (
    <View style={{ backgroundColor: C.white, borderRadius: 16, borderWidth: 1.5, borderColor: C.grayBorder, padding: 14, marginBottom: 16 }}>
      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <T style={{ fontSize: 15, fontWeight: '800', color: C.textDark, flexShrink: 1, textAlign: 'right' }}>{t.trTitle}</T>
        <T style={{ fontSize: 13, fontWeight: '800', color: agreed ? '#059669' : '#475569' }}>{agreed ? t.notifStatusOn : t.notifStatusOff}</T>
      </View>
      <T style={{ fontSize: 12, color: C.textSub, textAlign: 'right', marginBottom: 12, lineHeight: 18 }}>{t.trHint}</T>
      <SegPair
        first={{ label: t.notifOnBtn, on: agreed, color: '#10B981' }}
        second={{ label: t.notifOffBtn, on: !agreed, color: '#475569' }}
        busy={false}
        onPress={choose}
      />
    </View>
  );
}

/**
 * The provider's price of a regular cleaning for each home size, under its
 * hourly price in the profile edit (option A, Ofek 21.12.2026): the hours a
 * size fills in (ROOM_HOURS) times her rate. Nothing on a rate that is not a
 * positive number — an empty field, or one half typed.
 */
function RoomPrices({ rate, lang }: { rate: number; lang: string }) {
  const C = useAppColors();
  if (!Number.isFinite(rate) || rate <= 0) return null;
  const w = roomsWords(lang);
  // The word under each size ("חדרים"; Russian and Ukrainian "комнат" from five on).
  const caption = (r: Rooms) => w.caption(r);
  return (
    <View style={{ backgroundColor: C.bluePale, borderRadius: 12, padding: 10, gap: 8 }}>
      <View>
        <T style={{ fontSize: 13, fontWeight: '800', color: C.textDark, textAlign: 'right' }}>{w.priceTitle}</T>
        <T style={{ fontSize: 12, color: C.textSub, textAlign: 'right', marginTop: 1 }}>{w.priceSub(rate)}</T>
      </View>
      <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
        {ROOMS.map(r => (
          <View key={r} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
            <T numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 13, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>{w.button(r)}</T>
            {!!caption(r) && <T numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 11, color: C.textSub, textAlign: 'center' }}>{caption(r)}</T>}
            <T numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 16, fontWeight: '900', color: C.blue, textAlign: 'center' }}>{`₪${Math.round(rate * ROOM_HOURS[r])}`}</T>
            <T numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 11, color: C.textSub, textAlign: 'center' }}>{w.hours(ROOM_HOURS[r])}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Two buttons side by side, one of them in force (filled in its colour) — the
 * alerts card's on/off and allow/block (Ofek, 29.11.2026). Right to left, the
 * first on the right.
 */
function SegPair({ first, second, busy, onPress }: {
  first: { label: string; on: boolean; color: string };
  second: { label: string; on: boolean; color: string };
  busy: boolean;
  onPress: (first: boolean) => void;
}) {
  const C = useAppColors();
  const one = (o: { label: string; on: boolean; color: string }, isFirst: boolean) => (
    <TouchableOpacity
      key={isFirst ? 'a' : 'b'}
      onPress={() => { if (!o.on) onPress(isFirst); }}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ selected: o.on, disabled: busy }}
      style={{
        flex: 1, borderRadius: 12, paddingVertical: 11, alignItems: 'center', justifyContent: 'center',
        backgroundColor: o.on ? o.color : C.white, borderWidth: 1.5, borderColor: o.on ? o.color : C.grayBorder,
        opacity: busy ? 0.6 : 1,
      }}
    >
      <T style={{ fontSize: 14, fontWeight: '900', color: o.on ? '#fff' : C.textSub, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit>{o.label}</T>
    </TouchableOpacity>
  );
  return (
    <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
      {one(first, true)}
      {one(second, false)}
    </View>
  );
}
