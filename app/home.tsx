import { ALL_SERVICE_TYPES } from '../lib/serviceDescriptions';
import { addressText } from '../lib/addressText';
import HeaderButton, { CHAT_BTN, CHAT_FIELD_RADIUS } from '../lib/HeaderButton';
import { ChatIcon, ChatPlayIcon } from '../lib/ChatIcon';
import { ChatField } from '../lib/ChatField';
import { ChatNote } from '../lib/ChatNote';
import { isAdminEmail } from '../lib/authRoute';
import type { ChatSide } from '../lib/chatNames';
import { ChatBlockedLine, ChatMore, useChatBlock } from '../lib/ChatSafety';
import { blockWith } from '../lib/chatBlock';
import { useBlocks } from '../lib/useBlocks';
import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { signOutOfDevice } from '../lib/signOutDevice';
import { pushSilence } from '../lib/pushState';
import { turnPushOn, pushPermission } from '../lib/pushSwitch';
import * as NavigationBar from 'expo-navigation-bar';
import { useSafeAreaInsets , SafeAreaView as SafeAreaViewCtx } from 'react-native-safe-area-context';
import {
  View, StyleSheet, FlatList, TouchableOpacity,
   ScrollView, Modal, StatusBar,
  Alert, useWindowDimensions, PixelRatio, Animated, Platform, Linking, Switch,
  KeyboardAvoidingView, ActivityIndicator, BackHandler, Keyboard, AppState, Pressable, type LayoutChangeEvent,
} from 'react-native';
import TextInput from '../lib/DirTextInput';
import { useAnimatedValue } from '../lib/useAnimatedValue';
import { useFieldOnTop } from '../lib/useFieldOnTop';
import { useNow } from '../lib/useNow';
import { markHasBooked } from '../lib/firstBooking';
import { firstNameOf } from '../lib/firstName';
import { hadACleaning, hasBookedACleaner, rebookableBookings, repeatPlace, rowParts } from '../lib/rebookList';
import { bringUp, datePickStart } from '../lib/whenDatePick';
import { urgentWaitOf, urgentWaitTitle, urgentWaitAskStands, takeUrgentWaitAsk, URGENT_WAIT_ASK_MS } from '../lib/urgentWait';
import { takeRateAsk, onRateAsk, rateAskOutcome } from '../lib/rateAsk';
import { takeRebookAsk } from '../lib/rebookAsk';
import { liveJob } from '../lib/liveJob';
import { closesByItself, ratePopupJob } from '../lib/jobBanner';
import { settleWords } from '../lib/settleWords';
import { takeRatingAsk } from '../lib/reviews';
import { ReportReview } from '../lib/ReportSheet';
import { JobBanner } from '../lib/ClientJobBanner';
import { PaySheet } from '../lib/PaySheet';
import { RateWindow } from '../lib/RateWindow';
import { RebookOffer } from '../lib/RebookOffer';
import { NoteToast } from '../lib/NoteToast';
import { visitorHeaderText } from '../lib/visitorHeader';
import { toFront } from '../lib/authRoute';
import { linkedPublic, usePublicProviders, usePublicFree } from '../lib/publicProviders';
import { visitorMapStep } from '../lib/publicData';
import { saveIntent, clearIntent, takeIntent, hasIntent, resumeGate, resumeAction, type IntentKind, type IntentWhen, type GuestIntent } from '../lib/guestIntent';
import { withBookingDetails, migrateOpenJobDetails, healJobTown, fetchBookingDetails, readBookingDetails, storedDetails, urgentDetailsRef, DETAIL_KEYS } from '../lib/bookingDetails';

/**
 * The slots a cleaner's document holds against the ones just worked out, field
 * by field — what is stored may lack a field an older build did not write, and
 * then it is rewritten.
 */
function sameSlotsStored(stored: unknown, next: { date: string; s: number; e: number; from: string; until: string }[]): boolean {
  if (!Array.isArray(stored) || stored.length !== next.length) return false;
  // `p`: hours she blocked herself, which a booking's cancellation must not free (worker/notify.js).
  const key = (x: any) => `${x?.date}|${x?.s}|${x?.e}|${x?.from}|${x?.until}|${x?.p ?? 0}|${x?.every ?? 0}`;
  return stored.every((x, i) => key(x) === key(next[i]));
}

/** The private-half fields a held booking row carries (lib/bookingDetails). */
function detailsOf(b: any): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of DETAIL_KEYS) if (b?.[k] !== undefined) out[k] = b[k];
  return out;
}
import { pushTokenRef } from '../lib/pushTokenStore';
import { trNow, isRtlNow, chevron, trLang } from '../lib/trNow';
import { fetchOwnProfile, migrateProfile, ownPhone, publicCoord } from '../lib/privateProfile';

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import MapView, { Marker, Callout, Circle, PROVIDER_GOOGLE } from 'react-native-maps';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';

import * as SecureStore from 'expo-secure-store';
import { collection, addDoc, documentId, getDocs, getDocFromServer, getDocsFromServer, query, where, doc, getDoc, setDoc, onSnapshot, updateDoc, arrayUnion, runTransaction, writeBatch } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useScreenCovered } from '../lib/screenCover';
import { setAnnouncedBooking, wasAnnounced } from '../lib/confirmPresence';
import {
  upsertStructuredAddress, setPrimaryAddress, deleteAddressById,
  MAX_ADDRESSES, upsertAddress, type OrderAddress,
} from '../lib/savedAddresses';
import { resolvePhoto, chatImageUri } from '../lib/photos';
import { BitCard, useBitCards } from '../lib/BitCard';
import { useAvatar } from '../lib/useAvatar';
import { fetchPortfolio } from '../lib/portfolio';
import { demoCleanersEnabled } from '../lib/demoMode';
import { isDemoId } from '../lib/chatName';
import { suggestAddresses } from '../lib/addressSuggest';
import { confirmLangChange } from '../lib/confirmLang';
import { endJob } from '../lib/endJob';
import { cityNamesFor, townNamed } from '../lib/cityNames';
import { townShown } from '../lib/townName';

/**
 * A town in the language on screen, as the website's board shows it. The
 * cleaner's cards gave "רמת גן" in English. By its one name, whatever spelling
 * or language it was saved in (lib/townName, 24.12.2026); a town with no
 * translation: as stored.
 */
const cityNameCache: Record<string, Record<string, string>> = {};
function cityShown(city: string, lang: string): string {
  if (!city) return city;
  const names = cityNameCache[lang] ?? (cityNameCache[lang] = lang === 'he' ? (translations.he.cities as Record<string, string>) : cityNamesFor(lang));
  return townShown(city, names);
}
import { canRepost, bookingOrigin, cancelledNotice, repostCopyId } from '../lib/bookingOrigin';
import { boardPlace } from '../lib/boardPlace';
import { repostJob, writeRepost } from '../lib/repostJob';
import { putUpAgain, shouldOfferRebook, cleanerLevel, levelName, levelExplain, LEVEL_COLORS } from '../lib/retention';
import { activeFreeSlots, hhmm, cancelledOnClient, freeMeetsCancelled, type CancelledWindow } from '../lib/freeSlots';
import FreeSlotSheet, { FREE_TEAL, FREE_TEAL_BG, FREE_TEAL_TEXT, freeWhen, freeDayLabel } from '../lib/FreeSlotSheet';
import { cityFromAddress } from '../lib/cityFromAddress';
import {
  LANGUAGE_FLAGS, groupConsecutiveDays, normalizeLanguages, workDaysFromAvailability,
  workingHoursVerdict, bookableStarts, freeStretches, busyWindowsOn, isOnShiftNow, serviceNow, offersKinds,
} from '../lib/cleanerTraits';
import { urgentReach, type ReachProfile } from '../lib/urgentReach';
import { lookUpStreet, lookUpTown, ownPlace } from '../lib/townLookup';
import { emptyBoardReason, filterBoard, nearestCity } from '../lib/jobSearch';
import { EmptyBoard } from '../lib/EmptyBoard';
import { notify } from '../lib/notify';
import { CANCEL_SEEN_MS, cancelReadReport } from '../lib/missedCancels';
import { whenInFront } from '../lib/inFront';
import { SeriesPreview, SeriesDateChips, seriesHeadline } from '../lib/SeriesUI';
import { askToRemind } from '../lib/dayBeforeReminder';
import { isRecurring } from '../lib/recurringSeries';
import { devicePosition } from '../lib/devicePosition';
import { JobPhotosField, JobPhotosNote, jobPhotosOf, pickPhotoUri } from '../lib/JobPhotos';
import { PhotoNote } from '../lib/PhotoNote';
import { normText, resolvePlace, searchCleaners, searchHints, servesPlace, servicesAsked, suggestTowns, type SearchHint } from '../lib/search';
import { findTownPoint, jobPoint, townPoint } from '../lib/townPoints';
import { MAP_HEADERS, useTownsFound } from '../lib/useTownsFound';
import {
  CITY_COORDS, regionFromLat,
  cityNameOf, getCoordsForCleaner, getJobCoords, hasKnownPlace, isRegionGuess, spreadStacked,
  getDistanceKm,
  formatJobDate, bookingBusyWindow, windowsOverlap,
  stripEmoji, countWords, limitWords, buildFullAddress,
  mapGoesTo,
} from '../lib/jobUtils';
import { phonePlace } from '../lib/phonePlace';
import { busyUntilNow, compareCleaners, compareJobs, fixPlace, holdOff, holdReach, isAvailableNow, PLACE_WAIT_MS, rotationRank } from '../lib/displayOrder';
import { useEntry } from '../lib/useEntry';
import { isUrgentRequestLive, releasedByMe, URGENT_FIRST_START_HOUR, URGENT_LAST_START_HOUR, urgentStartAllowed, urgentTodayClosed, urgentFirstSlot, hourOfTime, urgentEditContext, urgentPushPlan, urgentAlertedAfter, urgentAlertOutcome, URGENT_PUSH_FIRST_HOUR, URGENT_PUSH_LAST_HOUR, israelNow, urgentExpiresAt, expiryOf, slotOf, urgentBackOut } from '../lib/urgentRequest';
import { canRateNow, startsLater, startDateOf, clashesWith } from '../lib/bookingSlot';
import { clashText, clashingRequests, clientHeldAround, HoursHeldError, OffElsewhereError, postComesOff, postOnly, PostStaysError, postSwapText, sendInPlaceOf, urgentOnly, type HeldRequest } from '../lib/clientClash';
import { busyFieldsOf, occupiesCleanerTime, pendingSlotMissed, pendingSlotExpired, expiryUpdate, rejectionUpdate, isBoardJobOfferable, busySlotOf, heldRequests, declinedByCleaner } from '../lib/bookingActions';
import { daysAround, diaryBusySlots, everyDate, slotsThatFit, todayYmd, type DiaryEntry } from '../lib/workDiary';
import { myBookingsAround } from '../lib/bookingsAround';
import { nextJob, dayWord } from '../lib/nextJob';
import { AppWindow, WindowKeys } from '../lib/AppWindow';
import { useWindowBar } from '../lib/ownWindow';
import { cardColumns, cardWidth, CARD_GAP, columnWidth, LIST_EDGE, mapHeight, MID, sheetAway, sheetBox, sheetHost, windowColumn } from '../lib/wide';
import { ChatWaiting } from '../lib/ChatWaiting';
import { ChatTime, CHAT_TIME_ON_COLOR } from '../lib/ChatTime';
import { ChatPhotoViewer } from '../lib/ChatPhotoViewer';
import { useBlocked } from '../lib/useBlocked';
import { BlockedStrip } from '../lib/BlockedStrip';
import { ListNotLoaded } from '../lib/ListNotLoaded';
import { useChatMessages } from '../lib/useChatMessages';
import { useVoicePlayer } from '../lib/useVoicePlayer';
import { useTyping } from '../lib/useTyping';
import { typingWord } from '../lib/typing';
import { onCloseChats } from '../lib/openChat';
import { listWatch, type ListLoad } from '../lib/listLoad';
import { withSlowNotice } from '../lib/slowAnswer';
import { sendOrSay } from '../lib/sendOrSay';
import { listAnswer } from '../lib/listAnswer';
import { onUrgentNews, takeUrgentNews } from '../lib/urgentNews';
import { onJobAsk, takeJobAsk } from '../lib/jobNewsAsk';
import { jobAgainForm, jobNewsOf, jobNotes, jobNotesSaved, jobStanding, type JobNews } from '../lib/jobNews';
import { nightRowKey, quietNoteKey, quietNoteText, quietWaitKey } from '../lib/urgentNight';
import { QuietNote } from '../lib/QuietNote';
import { HolidayStrip } from '../lib/HolidayStrip';
import { homeAsk } from '../lib/homePlace';
import { noRoleState, ROLE_WAIT_MS } from '../lib/noRole';
import { handedBack, heldGone, heldJobs, isBackOnBoard, type HeldJob } from '../lib/heldReleased';
import { SAVE_WAIT_MS, notSavedText, whyNotSaved } from '../lib/statusChange';
import { changeBooking } from '../lib/bookingChange';
import { keepUnsent, dropUnsent } from '../lib/unsentBooking';
import { sendChatText, useUnsentText } from '../lib/unsentChat';
import { markSent, ownSave } from '../lib/ownSave';
import { within } from '../lib/within';
import { splitAddressLine, joinAddressLine, addressGap, addressLeft, addressParts, addressTidy, addressTyped, addressWhole, doorOwner, postAddressGap, ADDRESS_GAP_TEXT, type AddressParts, type DoorOwner } from '../lib/addressLine';
import { shownPrice, withinMaxPrice, bookingRate } from '../lib/providerPrice';
import { factsNow, offOn, refusedNow } from '../lib/orderFacts';
import { resolveRole } from '../lib/resolveRole';
import { MAP_STYLE_LIGHT, MAP_STYLE_DARK } from '../lib/mapStyle';
import { useTheme } from '../lib/ThemeContext';

// Re-exported so the screens that already import these from `home` keep working
// while the helpers themselves live in lib/jobUtils.
export {
  getJobCoords, formatJobDate, stripEmoji,
  countWords, limitWords, buildFullAddress,
};
// For the providers' preview (app/providers), drawn as the provider's own home.
export { createS, JobMapMarker, cityShown };
import { setActiveChat } from '../lib/chatPresence';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useLanguage, HC, T, useAppColors, AppColors, rtlRows } from '../lib/LanguageContext';
import { SERVICE_DESCRIPTIONS } from '../lib/serviceDescriptions';
import ServiceInfoBtn from '../lib/ServiceInfoBtn';
import translations, { Lang } from '../lib/translations';
import AccessibilityModal from '../lib/AccessibilityModal';
import { TAB_BAR_CONTENT_HEIGHT } from '../lib/BottomTabBar';
import { removeBookingFromCalendar, primeCalendarPermission } from '../lib/calendarSync';
import * as ImageManipulator from 'expo-image-manipulator';
import { useHoldToRecord } from '../lib/useHoldToRecord';
import { logError } from '../lib/logError';
import { closedAsDone, pendingExtension, bookingAmount, jobTotal, termsBeforeExtension, windowWithAskedHours } from '../lib/bookingAmount';
import { ExtensionAskSheet } from '../lib/JobExtensionUI';
import { BTN, BTN_SM, priceChipBox } from '../lib/buttonStyles';
import { hoursOver, saidNoShow, statusLabel } from '../lib/statusPill';
import { unansweredPast } from '../lib/bookingTabs';
import { StatePill } from '../lib/StatePill';
import { threadNames } from '../lib/sendChatLine';
import { topInset } from '../lib/topInset';
import { newestReviews, reviewDate, shapeCleaner, shapeJob, shapeChat, shapeReview, shapeDetails, shapeOwnProfile } from '../lib/docShape';
import { IncomingText } from '../lib/IncomingText';
import { ChatGone, ChatText } from '../lib/ChatText';
import { chatLine } from '../lib/chatAria';
import { TRANSLATE_LAST } from '../lib/chatTranslate';
import { useLineInSight } from '../lib/useLineInSight';
import { useStickToEnd } from '../lib/useStickToEnd';
import { ROOMS, ROOM_HOURS, FORM_HOURS, formHours, formRooms, roomsApply, roomsField, roomsOf, roomsWords, type Rooms } from '../lib/rooms';
import { rememberOrder, rememberRooms, SERVICE_KEYS, useHomeKnown, useHomeRooms, useOrderPrice, useOrderServices } from '../lib/homeRooms';
import { changedInEdit, formPrice, formServices, houseAt, houseSaidIn, priceChips, repeatAddress, repeatServices, repeatStart, sameHourNext, type OrderSent } from '../lib/orderMemory';
import { useOrderAddresses, type OrderAddresses } from '../lib/useOrderAddresses';
import { useShown } from '../lib/useShown';
import { useLeaveAsk } from '../lib/leaveAsk';
import LinkOpening, { readLinked, useLinkAsk } from '../lib/LinkOpening';
import UsualPriceLine from '../lib/UsualPriceLine';
import { awaitingState, payWaysOf, payWordKey } from '../lib/payWays';
import { TEXT } from '../lib/textColors';

/** A town in the screen's language, by its one name (lib/townName) — own keys only, so typed text such as
 *  "__proto__" can't come back as an object and crash the render (review 26.11.2026). */
function cityOf(t: any, x: any): string {
  const c = t?.cities;
  const town = typeof x === 'string' ? townShown(x) : '';
  return town && c && Object.prototype.hasOwnProperty.call(c, town) ? String(c[town]) : town || (x ?? '');
}
/** Where the town begins in an address being typed: after the last comma, else after the house number. */
function townTyped(line: string): { head: string; tail: string } {
  const comma = line.lastIndexOf(',');
  const num = /^(.*\d\S*)\s+(.*)$/.exec(line);
  if (comma >= 0) return { head: line.slice(0, comma), tail: line.slice(comma + 1) };
  return num ? { head: num[1], tail: num[2] } : { head: '', tail: line };
}



const REGION_DEFAULTS: Record<string, { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number }> = {
  all:    { latitude: 31.8,  longitude: 34.9,  latitudeDelta: 4.0, longitudeDelta: 4.0 },
  north:  { latitude: 32.8,  longitude: 35.2,  latitudeDelta: 0.9, longitudeDelta: 0.9 },
  center: { latitude: 32.0,  longitude: 34.85, latitudeDelta: 0.7, longitudeDelta: 0.7 },
  south:  { latitude: 31.0,  longitude: 34.8,  latitudeDelta: 1.5, longitudeDelta: 1.5 },
};

const RL = [
  { name: 'דנה ל.',  stars: 5, text: 'עבודה מצוינת! ממליצה בחום.' },
  { name: 'יוסי מ.', stars: 5, text: 'מקצועי מאוד, תמיד בזמן.' },
  { name: 'רחל כ.',  stars: 4, text: 'ממליצה, עבודה יסודית.' },
];

// ── מנקי דמו קשיחים — לפיתוח בלבד ────────────────────────────────────────────
//
// ⚠️ DEVELOPMENT ONLY, בדיוק כמו BOTS למטה: דירוגים מומצאים (4.9), מאות
// "ביקורות" בדויות וביקורות טקסט כתובות מראש (RL). הצגת נותני שירות ודירוגים
// בדויים לצרכן היא הטעיה לפי חוק הגנת הצרכן.
//
// המערך הזה כבר לא נכנס ל-ALL_CLEANERS, כלומר הוא אינו מוצג כרשימת מנקים —
// הוא נשאר כאן רק בשביל חיפוש/השלמה בפיתוח. בבילד פרודקשן הוא ריק, ולכן גם
// אין לו יותר השפעה על שום חישוב אמיתי (ראה getCoordsForCleaner במקום החיפוש
// הישן שהסתמך עליו).
const CLEANERS = !__DEV__ ? [] : [
  { id:'1',  name:'מירה כהן',    initials:'מכ', city:'חיפה',         region:'north',  workAreas:['north'],  types:['ניקוי לפסח','חלונות'],      price:80,  rating:4.9, reviews:142, available:true,  payment:['cash','bit','paybox'], lat:32.794, lng:34.989, bio:'נותנת שירות מקצועית.', reviewsList:RL },
  { id:'2',  name:'כרמל אבו',    initials:'כא', city:'חיפה',         region:'north',  workAreas:['north'],  types:['שטיפת רכב','חלונות'],       price:65,  rating:4.6, reviews:87,  available:false, payment:['cash','bit'],        lat:32.800, lng:34.995, bio:'מומחה לשטיפת רכב.', reviewsList:RL },
  { id:'3',  name:'נועה לוי',    initials:'נל', city:'חיפה',         region:'north',  workAreas:['north'],  types:['חלונות','לאחר שיפוץ'],      price:70,  rating:4.7, reviews:63,  available:true,  payment:['cash'],               lat:32.788, lng:34.980, bio:'נותנת שירות אמינה ויסודית.', reviewsList:RL },
  { id:'4',  name:'סאמי חסן',    initials:'סח', city:'נצרת',         region:'north',  workAreas:['north'],  types:['חלונות','שטיפת רכב'],       price:60,  rating:4.5, reviews:44,  available:true,  payment:['cash','bit'],         lat:32.699, lng:35.303, bio:'מומחה לניקוי חלונות.', reviewsList:RL },
  { id:'5',  name:'רינה ברק',    initials:'רב', city:'נצרת',         region:'north',  workAreas:['north'],  types:['ניקוי לפסח','חלונות'],      price:75,  rating:4.8, reviews:91,  available:true,  payment:['paybox','cash'],        lat:32.705, lng:35.298, bio:'נותנת שירות מקצועית.', reviewsList:RL },
  { id:'6',  name:'אמיר שלום',   initials:'אש', city:'עכו',          region:'north',  workAreas:['north'],  types:['שטיפת רכב','ניקוי לפסח'],  price:65,  rating:4.6, reviews:55,  available:true,  payment:['cash'],               lat:32.928, lng:35.082, bio:'נותן שירות סדיר ואמין.', reviewsList:RL },
  { id:'7',  name:'חאלד נאסר',   initials:'חנ', city:'טבריה',        region:'north',  workAreas:['north'],  types:['ניקוי לפסח','לאחר שיפוץ'], price:85,  rating:4.8, reviews:72,  available:true,  payment:['cash','bit'],         lat:32.795, lng:35.531, bio:'מומחה לניקוי לאחר שיפוצים.', reviewsList:RL },
  { id:'8',  name:'יואב גל',     initials:'יג', city:'חריש',         region:'north',  workAreas:['north','center'],  types:['ניקוי לפסח','שטיפת רכב'],  price:70,  rating:4.6, reviews:41,  available:true,  payment:['bit','cash'],         lat:32.458, lng:35.041, bio:'נותן שירות בחריש ואזור השרון.', reviewsList:RL },
  { id:'9',  name:'שלי אדם',     initials:'שא', city:'חריש',         region:'north',  workAreas:['north','center'],  types:['חלונות','ניקיון משרדים'],   price:65,  rating:4.5, reviews:33,  available:true,  payment:['cash'],                lat:32.453, lng:35.036, bio:'ניקיון משרדים ובתים.', reviewsList:RL },
  { id:'10', name:'דנה שמיר',    initials:'דש', city:'חריש',         region:'north',  workAreas:['north','center'],  types:['לאחר שיפוץ','ניקוי לפסח'], price:90,  rating:4.9, reviews:28,  available:true,  payment:['paybox','cash'],        lat:32.462, lng:35.044, bio:'מתמחה בניקוי לאחר שיפוצים.', reviewsList:RL },
  { id:'11', name:'רחל גולדברג', initials:'רג', city:'תל אביב',      region:'center', workAreas:['center'], types:['ניקוי לפסח','לאחר שיפוץ'], price:95,  rating:4.9, reviews:211, available:true,  payment:['paybox','bit','cash'],  lat:32.087, lng:34.789, bio:'נותנת שירות בכירה.', reviewsList:RL },
  { id:'12', name:'דוד אזולאי',  initials:'דא', city:'תל אביב',      region:'center', workAreas:['center'], types:['חלונות','ניקיון משרדים'],   price:85,  rating:4.7, reviews:166, available:true,  payment:['paybox','cash'],        lat:32.075, lng:34.775, bio:'מקצועי ומהיר.', reviewsList:RL },
  { id:'13', name:'ליאת שמש',    initials:'לש', city:'תל אביב',      region:'center', workAreas:['center'], types:['שטיפת רכב','ניקוי לפסח'],  price:75,  rating:4.6, reviews:88,  available:true,  payment:['bit','cash'],         lat:32.095, lng:34.800, bio:'אמינה ויסודית.', reviewsList:RL },
  { id:'14', name:'נועם לוי',    initials:'נל', city:'תל אביב',      region:'center', workAreas:['center'], types:['לאחר שיפוץ','ניקוי לפסח'], price:100, rating:4.9, reviews:97,  available:false, payment:['paybox','bit','cash'],  lat:32.080, lng:34.770, bio:'פרפקציוניסט מוחלט.', reviewsList:RL },
  { id:'15', name:'אנה פטרוב',   initials:'אפ', city:'ירושלים',      region:'center', workAreas:['center'], types:['חלונות','ניקוי לפסח'],      price:70,  rating:4.6, reviews:55,  available:true,  payment:['cash','bit'],         lat:31.782, lng:35.218, bio:'אמינה ותמיד בזמן.', reviewsList:RL },
  { id:'16', name:'יוסי מזרחי',  initials:'ימ', city:'ירושלים',      region:'center', workAreas:['center'], types:['ניקוי לפסח','חלונות'],      price:75,  rating:4.7, reviews:82,  available:true,  payment:['cash'],                lat:31.790, lng:35.225, bio:'נותן שירות בירושלים ואזוריה.', reviewsList:RL },
  { id:'17', name:'לימור שפירא', initials:'לש', city:'נתניה',        region:'center', workAreas:['center'], types:['ניקוי לפסח','לאחר שיפוץ'], price:80,  rating:4.8, reviews:103, available:true,  payment:['bit','cash'],         lat:32.329, lng:34.857, bio:'מתמחה בניקוי לאחר שיפוצים.', reviewsList:RL },
  { id:'18', name:'מוחמד עבאס',  initials:'מע', city:'ראשון לציון',  region:'center', workAreas:['center','south'], types:['לאחר שיפוץ','חלונות'],      price:110, rating:5.0, reviews:87,  available:true,  payment:['paybox','bit','cash'],  lat:31.971, lng:34.789, bio:'פרפקציוניסט מוחלט.', reviewsList:RL },
  { id:'19', name:'שרית לוי',    initials:'של', city:'פתח תקוה',     region:'center', workAreas:['center'], types:['חלונות','ניקיון משרדים'],   price:65,  rating:4.5, reviews:44,  available:true,  payment:['cash'],                lat:32.089, lng:34.888, bio:'ניקיון משרדים ובתים.', reviewsList:RL },
  { id:'20', name:'דנה כץ',      initials:'דכ', city:'כפר סבא',      region:'center', workAreas:['center'], types:['שטיפת רכב','ניקוי לפסח'],  price:70,  rating:4.6, reviews:57,  available:true,  payment:['cash','bit'],         lat:32.175, lng:34.907, bio:'נותנת שירות אמינה ומהירה.', reviewsList:RL },
  { id:'21', name:'מיה גולן',    initials:'מג', city:'הרצליה',       region:'center', workAreas:['center'], types:['ניקוי לפסח','לאחר שיפוץ'], price:90,  rating:4.8, reviews:79,  available:true,  payment:['paybox','bit','cash'],  lat:32.165, lng:34.843, bio:'נותנת שירות בהרצליה ואזוריה.', reviewsList:RL },
  { id:'22', name:"ג'ורג' נסר",  initials:'גנ', city:'באר שבע',      region:'south',  workAreas:['south'],  types:['ניקוי לפסח','חלונות'],      price:65,  rating:4.7, reviews:83,  available:true,  payment:['cash','bit'],         lat:31.252, lng:34.791, bio:'נותן שירות מקצועי בדרום הארץ.', reviewsList:RL },
  { id:'23', name:'אורי מזרחי',  initials:'אמ', city:'באר שבע',      region:'south',  workAreas:['south'],  types:['שטיפת רכב','חלונות'],       price:60,  rating:4.5, reviews:47,  available:true,  payment:['cash'],                lat:31.245, lng:34.800, bio:'מומחה לשטיפת רכב.', reviewsList:RL },
  { id:'24', name:'נעמי כהן',    initials:'נכ', city:'באר שבע',      region:'south',  workAreas:['south'],  types:['לאחר שיפוץ','ניקוי לפסח'], price:80,  rating:4.8, reviews:61,  available:true,  payment:['paybox','cash'],        lat:31.255, lng:34.780, bio:'מתמחה בניקוי לאחר שיפוצים.', reviewsList:RL },
  { id:'25', name:'יעל שמש',     initials:'יש', city:'אשדוד',        region:'south',  workAreas:['south'],  types:['שטיפת רכב','ניקוי לפסח'],  price:70,  rating:4.8, reviews:129, available:false, payment:['paybox','bit','cash'],  lat:31.804, lng:34.655, bio:'נותנת שירות מנוסה ואמינה.', reviewsList:RL },
  { id:'26', name:'רמי עמר',     initials:'רע', city:'אשדוד',        region:'south',  workAreas:['south'],  types:['לאחר שיפוץ','חלונות'],      price:90,  rating:4.9, reviews:96,  available:true,  payment:['paybox','cash'],        lat:31.810, lng:34.648, bio:'מתמחה בניקוי לאחר שיפוצים.', reviewsList:RL },
  { id:'27', name:'עמי נחום',    initials:'ענ', city:'אשקלון',       region:'south',  workAreas:['south'],  types:['ניקוי לפסח','חלונות'],      price:70,  rating:4.7, reviews:58,  available:true,  payment:['cash','bit'],         lat:31.668, lng:34.571, bio:'נותן שירות באשקלון ואזוריה.', reviewsList:RL },
  { id:'28', name:'פאטמה סאלח',  initials:'פס', city:'אילת',         region:'south',  workAreas:['south'],  types:['ניקוי לפסח','שטיפת רכב'],  price:85,  rating:5.0, reviews:64,  available:true,  payment:['cash','bit'],         lat:29.558, lng:34.952, bio:'הטובה ביותר באילת!', reviewsList:RL },
  { id:'29', name:'משה גבאי',    initials:'מג', city:'אילת',         region:'south',  workAreas:['south'],  types:['שטיפת רכב','חלונות'],       price:75,  rating:4.7, reviews:41,  available:true,  payment:['paybox','cash'],        lat:29.552, lng:34.948, bio:'מומחה לשטיפת רכב.', reviewsList:RL },
  // ── קריות (צפון) ──
  { id:'30', name:'תמר כץ',      initials:'תכ', city:'קריית אתא',    region:'north',  workAreas:['north'],  types:['ניקוי לפסח','חלונות'],      price:72,  rating:4.8, reviews:93,  available:true,  payment:['cash','bit'],         lat:32.804, lng:35.107, bio:'נותנת שירות מקצועית בקריות.', reviewsList:RL },
  { id:'31', name:'אריאל דוד',   initials:'אד', city:'קריית ביאליק', region:'north',  workAreas:['north'],  types:['שטיפת רכב','ניקיון משרדים'],price:68,  rating:4.6, reviews:51,  available:true,  payment:['cash'],               lat:32.831, lng:35.090, bio:'שטיפת רכב מקצועית.', reviewsList:RL },
  { id:'32', name:'מיכל רוזן',   initials:'מר', city:'קריית מוצקין', region:'north',  workAreas:['north'],  types:['ניקיון אחרי אירוע','חלונות'],price:90, rating:4.9, reviews:77,  available:false, payment:['paybox','bit','cash'],  lat:32.836, lng:35.075, bio:'מומחית לניקיון אחרי אירועים.', reviewsList:RL },
  { id:'33', name:'יגאל שמעון',  initials:'יש', city:'קריית ים',     region:'north',  workAreas:['north'],  types:['לאחר שיפוץ','ניקוי לפסח'], price:80,  rating:4.7, reviews:44,  available:true,  payment:['cash','bit'],         lat:32.851, lng:35.068, bio:'מתמחה בשיפוצים וניקוי לפסח.', reviewsList:RL },
  // ── נהריה / כרמיאל (צפון) ──
  { id:'34', name:'לילה חדד',    initials:'לח', city:'נהריה',        region:'north',  workAreas:['north'],  types:['חלונות','ניקוי לפסח'],      price:65,  rating:4.6, reviews:38,  available:true,  payment:['cash'],               lat:33.005, lng:35.098, bio:'נותנת שירות בנהריה והסביבה.', reviewsList:RL },
  { id:'35', name:'רון אביב',    initials:'רא', city:'כרמיאל',       region:'north',  workAreas:['north'],  types:['שטיפת רכב','חלונות'],       price:60,  rating:4.5, reviews:29,  available:true,  payment:['cash','bit'],         lat:32.916, lng:35.298, bio:'נותן שירות בכרמיאל.', reviewsList:RL },
  { id:'36', name:'סוזן נסאר',   initials:'סנ', city:'עפולה',        region:'north',  workAreas:['north'],  types:['ניקוי לפסח','ניקיון משרדים'],price:70, rating:4.7, reviews:56,  available:true,  payment:['cash','bit'],         lat:32.608, lng:35.289, bio:'נותנת שירות מקצועית בעמק.', reviewsList:RL },
  { id:'37', name:'בנימין לוי',  initials:'בל', city:'צפת',          region:'north',  workAreas:['north'],  types:['לאחר שיפוץ','חלונות'],      price:75,  rating:4.8, reviews:33,  available:false, payment:['cash'],               lat:32.965, lng:35.497, bio:'נותן שירות בצפת והסביבה.', reviewsList:RL },
  { id:'38', name:'חנה אורלוב',  initials:'חא', city:'בית שאן',      region:'north',  workAreas:['north'],  types:['ניקוי לפסח','שטיפת רכב'],  price:60,  rating:4.5, reviews:22,  available:true,  payment:['cash'],               lat:32.499, lng:35.499, bio:'נותנת שירות אמינה ויסודית.', reviewsList:RL },
  { id:'39', name:'קרים חסן',    initials:'קח', city:'יוקנעם',       region:'north',  workAreas:['north'],  types:['ניקיון אחרי אירוע','חלונות'],price:85, rating:4.8, reviews:47,  available:true,  payment:['cash','bit'],         lat:32.658, lng:35.098, bio:'מומחה לניקיון אחרי אירועים.', reviewsList:RL },
  // ── רמת גן / גבעתיים (מרכז) ──
  { id:'40', name:'שירה כהן',    initials:'שכ', city:'רמת גן',       region:'center', workAreas:['center'], types:['ניקוי לפסח','חלונות'],      price:88,  rating:4.9, reviews:134, available:true,  payment:['paybox','bit','cash'],  lat:32.082, lng:34.813, bio:'נותנת שירות ברמת גן ואזוריה.', reviewsList:RL },
  { id:'41', name:'אלון גרין',   initials:'אג', city:'רמת גן',       region:'center', workAreas:['center'], types:['שטיפת רכב','ניקיון משרדים'],price:80,  rating:4.7, reviews:61,  available:false, payment:['paybox','cash'],        lat:32.078, lng:34.820, bio:'מקצועי ומהיר.', reviewsList:RL },
  { id:'42', name:'נטע שפר',     initials:'נש', city:'גבעתיים',      region:'center', workAreas:['center'], types:['ניקיון אחרי אירוע','ניקוי לפסח'],price:95, rating:4.9, reviews:88, available:true, payment:['paybox','bit','cash'],  lat:32.071, lng:34.813, bio:'נותנת שירות בגבעתיים ורמת גן.', reviewsList:RL },
  // ── חולון / בת ים (מרכז) ──
  { id:'43', name:'אוסמה עבאס',  initials:'אע', city:'חולון',        region:'center', workAreas:['center'], types:['לאחר שיפוץ','ניקוי לפסח'], price:82,  rating:4.7, reviews:72,  available:true,  payment:['cash','bit'],         lat:32.011, lng:34.779, bio:'נותן שירות בחולון ובת ים.', reviewsList:RL },
  { id:'44', name:'רינת אזולאי', initials:'רא', city:'בת ים',        region:'center', workAreas:['center'], types:['חלונות','ניקיון אחרי אירוע'],price:78,  rating:4.6, reviews:55,  available:true,  payment:['cash'],               lat:32.023, lng:34.752, bio:'נותנת שירות בבת ים וחולון.', reviewsList:RL },
  { id:'45', name:'יצחק פרץ',    initials:'יפ', city:'חולון',        region:'center', workAreas:['center'], types:['שטיפת רכב','חלונות'],       price:70,  rating:4.5, reviews:39,  available:false, payment:['cash','bit'],         lat:32.018, lng:34.772, bio:'שטיפת רכב מקצועית.', reviewsList:RL },
  // ── רחובות / נס ציונה (מרכז) ──
  { id:'46', name:'מרינה פדיה',  initials:'מפ', city:'רחובות',       region:'center', workAreas:['center'], types:['ניקוי לפסח','לאחר שיפוץ'], price:85,  rating:4.8, reviews:96,  available:true,  payment:['paybox','bit','cash'],  lat:31.895, lng:34.811, bio:'נותנת שירות מקצועית ברחובות.', reviewsList:RL },
  { id:'47', name:'שמואל כהן',   initials:'שכ', city:'נס ציונה',     region:'center', workAreas:['center'], types:['שטיפת רכב','ניקיון משרדים'],price:72,  rating:4.6, reviews:44,  available:true,  payment:['cash'],               lat:31.929, lng:34.798, bio:'נותן שירות בנס ציונה.', reviewsList:RL },
  { id:'48', name:'לאה גרוס',    initials:'לג', city:'רחובות',       region:'center', workAreas:['center'], types:['ניקיון אחרי אירוע','חלונות'],price:92,  rating:4.9, reviews:67,  available:true,  payment:['paybox','cash'],        lat:31.890, lng:34.817, bio:'מומחית לאירועים.', reviewsList:RL },
  // ── מודיעין (מרכז) ──
  { id:'49', name:'תומר שני',    initials:'תש', city:'מודיעין',      region:'center', workAreas:['center'], types:['ניקוי לפסח','חלונות'],      price:90,  rating:4.8, reviews:81,  available:true,  payment:['paybox','bit','cash'],  lat:31.893, lng:35.010, bio:'נותן שירות במודיעין.', reviewsList:RL },
  { id:'50', name:'כלנית מור',   initials:'כמ', city:'מודיעין',      region:'center', workAreas:['center'], types:['לאחר שיפוץ','שטיפת רכב'],  price:85,  rating:4.7, reviews:53,  available:false, payment:['cash','bit'],         lat:31.898, lng:35.004, bio:'מתמחה בשיפוצים.', reviewsList:RL },
  // ── רמלה / לוד (מרכז) ──
  { id:'51', name:'חאלד יוסף',   initials:'חי', city:'רמלה',         region:'center', workAreas:['center'], types:['ניקוי לפסח','ניקיון אחרי אירוע'],price:70, rating:4.6, reviews:48, available:true, payment:['cash'],              lat:31.929, lng:34.873, bio:'נותן שירות ברמלה ולוד.', reviewsList:RL },
  { id:'52', name:'שושנה מזרחי', initials:'שמ', city:'לוד',          region:'center', workAreas:['center'], types:['חלונות','ניקוי לפסח'],      price:65,  rating:4.5, reviews:37,  available:true,  payment:['cash','bit'],         lat:31.951, lng:34.898, bio:'נותנת שירות בלוד ואזוריה.', reviewsList:RL },
  // ── רעננה / הוד השרון (מרכז) ──
  { id:'53', name:'אורית שמיר',  initials:'אש', city:'רעננה',        region:'center', workAreas:['center'], types:['ניקוי לפסח','חלונות'],      price:95,  rating:4.9, reviews:118, available:true,  payment:['paybox','bit','cash'],  lat:32.184, lng:34.870, bio:'נותנת שירות ברעננה והסביבה.', reviewsList:RL },
  { id:'54', name:'גיל אלון',    initials:'גא', city:'הוד השרון',    region:'center', workAreas:['center'], types:['שטיפת רכב','ניקיון משרדים'],price:80,  rating:4.7, reviews:62,  available:true,  payment:['paybox','cash'],        lat:32.151, lng:34.888, bio:'מקצועי ומהיר.', reviewsList:RL },
  { id:'55', name:'מיכל עמית',   initials:'מע', city:'הוד השרון',    region:'center', workAreas:['center'], types:['ניקיון אחרי אירוע','ניקוי לפסח'],price:100, rating:4.9, reviews:74, available:false, payment:['paybox','bit','cash'],  lat:32.148, lng:34.892, bio:'מומחית לאירועים ופסח.', reviewsList:RL },
  // ── בני ברק (מרכז) ──
  { id:'56', name:'אסתר פרידמן', initials:'אפ', city:'בני ברק',      region:'center', workAreas:['center'], types:['ניקוי לפסח','חלונות'],      price:82,  rating:4.8, reviews:107, available:true,  payment:['cash'],               lat:32.084, lng:34.833, bio:'נותנת שירות בבני ברק.', reviewsList:RL },
  { id:'57', name:'משה שטרן',    initials:'מש', city:'בני ברק',      region:'center', workAreas:['center'], types:['לאחר שיפוץ','מחסן ועליית גג'],price:75, rating:4.6, reviews:43, available:true, payment:['cash'],              lat:32.082, lng:34.837, bio:'מתמחה בשיפוצים ומחסנים.', reviewsList:RL },
  // ── פתח תקוה (מרכז) ──
  { id:'58', name:'דינה לוי',    initials:'דל', city:'פתח תקוה',     region:'center', workAreas:['center'], types:['ניקוי לפסח','ניקיון אחרי אירוע'],price:87, rating:4.8, reviews:91, available:true, payment:['paybox','bit','cash'],  lat:32.094, lng:34.888, bio:'נותנת שירות בפתח תקוה.', reviewsList:RL },
  { id:'59', name:'עמנואל דסה',  initials:'עד', city:'פתח תקוה',     region:'center', workAreas:['center'], types:['שטיפת רכב','חלונות'],       price:70,  rating:4.5, reviews:35,  available:false, payment:['cash','bit'],         lat:32.089, lng:34.882, bio:'שטיפת רכב מהירה.', reviewsList:RL },
  // ── קריית אונו / אור יהודה (מרכז) ──
  { id:'60', name:'יעל ברק',     initials:'יב', city:'קריית אונו',   region:'center', workAreas:['center'], types:['ניקוי לפסח','חלונות'],      price:88,  rating:4.8, reviews:66,  available:true,  payment:['paybox','cash'],        lat:32.058, lng:34.856, bio:'נותנת שירות בקריית אונו.', reviewsList:RL },
  { id:'61', name:'זיו שלום',    initials:'זש', city:'אור יהודה',    region:'center', workAreas:['center'], types:['ניקיון משרדים','לאחר שיפוץ'],price:78,  rating:4.7, reviews:49,  available:true,  payment:['cash','bit'],         lat:32.028, lng:34.857, bio:'נותן שירות באור יהודה.', reviewsList:RL },
  // ── ירושלים נוספים ──
  { id:'62', name:'רחל אברהם',   initials:'רא', city:'ירושלים',      region:'center', workAreas:['center'], types:['ניקוי לפסח','ניקיון אחרי אירוע'],price:85, rating:4.9, reviews:122, available:true, payment:['cash','bit'],         lat:31.775, lng:35.230, bio:'נותנת שירות בירושלים.', reviewsList:RL },
  { id:'63', name:'ג\'ראח נסר',  initials:'גנ', city:'ירושלים',      region:'center', workAreas:['center'], types:['שטיפת רכב','חלונות'],       price:72,  rating:4.6, reviews:58,  available:true,  payment:['cash'],               lat:31.787, lng:35.220, bio:'שטיפת רכב מקצועית.', reviewsList:RL },
  { id:'64', name:'שרה גולד',    initials:'שג', city:'ירושלים',      region:'center', workAreas:['center'], types:['מחסן ועליית גג','לאחר שיפוץ'],price:80, rating:4.7, reviews:41,  available:false, payment:['cash','bit'],         lat:31.793, lng:35.213, bio:'מתמחה במחסנים ושיפוצים.', reviewsList:RL },
  // ── נתניה נוספים ──
  { id:'65', name:'איריס לוי',   initials:'אל', city:'נתניה',        region:'center', workAreas:['center'], types:['ניקוי לפסח','ניקיון אחרי אירוע'],price:82, rating:4.8, reviews:77, available:true, payment:['paybox','bit','cash'],  lat:32.321, lng:34.854, bio:'נותנת שירות בנתניה.', reviewsList:RL },
  { id:'66', name:'בוריס קוגן',  initials:'בק', city:'נתניה',        region:'center', workAreas:['center'], types:['שטיפת רכב','חלונות'],       price:68,  rating:4.5, reviews:34,  available:true,  payment:['cash'],               lat:32.335, lng:34.861, bio:'שטיפת רכב נתניה.', reviewsList:RL },
  // ── אשדוד נוספים ──
  { id:'67', name:'לימור אוחיון',initials:'לא', city:'אשדוד',        region:'south',  workAreas:['south'],  types:['ניקוי לפסח','חלונות'],      price:74,  rating:4.8, reviews:88,  available:true,  payment:['cash','bit'],         lat:31.800, lng:34.650, bio:'נותנת שירות באשדוד.', reviewsList:RL },
  { id:'68', name:'מנשה חדד',    initials:'מח', city:'אשדוד',        region:'south',  workAreas:['south'],  types:['ניקיון אחרי אירוע','לאחר שיפוץ'],price:90, rating:4.7, reviews:52, available:false, payment:['paybox','cash'],       lat:31.807, lng:34.643, bio:'מתמחה באירועים ושיפוצים.', reviewsList:RL },
  // ── נתיבות / שדרות (דרום) ──
  { id:'69', name:'חיה אסולין',  initials:'חא', city:'נתיבות',       region:'south',  workAreas:['south'],  types:['ניקוי לפסח','חלונות'],      price:60,  rating:4.6, reviews:31,  available:true,  payment:['cash'],               lat:31.421, lng:34.589, bio:'נותנת שירות בנתיבות.', reviewsList:RL },
  { id:'70', name:'אריק בוסו',   initials:'אב', city:'שדרות',        region:'south',  workAreas:['south'],  types:['שטיפת רכב','ניקוי לפסח'],  price:65,  rating:4.5, reviews:28,  available:true,  payment:['cash','bit'],         lat:31.524, lng:34.596, bio:'נותן שירות בשדרות.', reviewsList:RL },
  // ── קריית גת / קריית מלאכי (דרום) ──
  { id:'71', name:'שני ממן',     initials:'שמ', city:'קריית גת',     region:'south',  workAreas:['south'],  types:['ניקוי לפסח','ניקיון אחרי אירוע'],price:72, rating:4.7, reviews:45, available:true, payment:['cash','bit'],         lat:31.608, lng:34.770, bio:'נותנת שירות בקריית גת.', reviewsList:RL },
  { id:'72', name:'אורן פלד',    initials:'אפ', city:'קריית מלאכי',  region:'south',  workAreas:['south'],  types:['לאחר שיפוץ','חלונות'],      price:65,  rating:4.5, reviews:23,  available:true,  payment:['cash'],               lat:31.732, lng:34.743, bio:'נותן שירות בקריית מלאכי.', reviewsList:RL },
  // ── דימונה (דרום) ──
  { id:'73', name:'שלמה גפני',   initials:'שג', city:'דימונה',       region:'south',  workAreas:['south'],  types:['ניקוי לפסח','שטיפת רכב'],  price:58,  rating:4.5, reviews:27,  available:true,  payment:['cash'],               lat:31.069, lng:35.033, bio:'נותן שירות בדימונה והנגב.', reviewsList:RL },
  // ── באר שבע נוספים ──
  { id:'74', name:'ורד אזולאי',  initials:'וא', city:'באר שבע',      region:'south',  workAreas:['south'],  types:['ניקוי לפסח','ניקיון אחרי אירוע'],price:75, rating:4.8, reviews:67, available:true, payment:['paybox','bit','cash'],  lat:31.248, lng:34.795, bio:'נותנת שירות בב״ש.', reviewsList:RL },
  { id:'75', name:'גדי שמש',     initials:'גש', city:'באר שבע',      region:'south',  workAreas:['south'],  types:['מחסן ועליית גג','לאחר שיפוץ'],price:70, rating:4.6, reviews:38, available:false, payment:['cash'],              lat:31.260, lng:34.788, bio:'מתמחה במחסנים ושיפוצים.', reviewsList:RL },
  // ── תל אביב נוספים ──
  { id:'76', name:'יונתן לוי',   initials:'יל', city:'תל אביב',      region:'center', workAreas:['center'], types:['ניקוי לפסח','ניקיון משרדים'],price:105, rating:5.0, reviews:189, available:true, payment:['paybox','bit','cash'],  lat:32.068, lng:34.780, bio:'נותן שירות בכיר בת״א.', reviewsList:RL },
  { id:'77', name:'דנית שרון',   initials:'דש', city:'תל אביב',      region:'center', workAreas:['center'], types:['ניקיון אחרי אירוע','חלונות'],price:98,  rating:4.9, reviews:143, available:true,  payment:['paybox','bit','cash'],  lat:32.077, lng:34.767, bio:'מומחית אירועים ת״א.', reviewsList:RL },
  { id:'78', name:'עמיר בן דוד', initials:'עב', city:'תל אביב',      region:'center', workAreas:['center'], types:['שטיפת רכב','מחסן ועליית גג'],price:88, rating:4.7, reviews:76, available:false, payment:['paybox','cash'],        lat:32.090, lng:34.793, bio:'נותן שירות בת״א.', reviewsList:RL },
  // ── חיפה נוספים ──
  { id:'79', name:'טל כהן',      initials:'טכ', city:'חיפה',         region:'north',  workAreas:['north'],  types:['ניקוי לפסח','ניקיון אחרי אירוע'],price:82, rating:4.8, reviews:99, available:true, payment:['paybox','bit','cash'],  lat:32.790, lng:34.994, bio:'נותן שירות בחיפה.', reviewsList:RL },
  { id:'80', name:'נדיה פטרוב',  initials:'נפ', city:'חיפה',         region:'north',  workAreas:['north'],  types:['מחסן ועליית גג','לאחר שיפוץ'],price:75, rating:4.6, reviews:48, available:true, payment:['cash'],              lat:32.797, lng:34.982, bio:'נותנת שירות בחיפה והכרמל.', reviewsList:RL },
  { id:'81', name:'רמי כהן',     initials:'רכ', city:'חיפה',         region:'north',  workAreas:['north'],  types:['שטיפת רכב','חלונות'],       price:68,  rating:4.5, reviews:34,  available:false, payment:['cash','bit'],         lat:32.801, lng:34.987, bio:'שטיפת רכב חיפה.', reviewsList:RL },
  // ── כפר סבא / רמלה נוספים ──
  { id:'82', name:'אנה ברון',    initials:'אב', city:'כפר סבא',      region:'center', workAreas:['center'], types:['ניקוי לפסח','ניקיון אחרי אירוע'],price:90, rating:4.9, reviews:83, available:true, payment:['paybox','bit','cash'],  lat:32.179, lng:34.911, bio:'נותנת שירות בכפר סבא.', reviewsList:RL },
  { id:'83', name:'מוחמד סעיד',  initials:'מס', city:'רמלה',         region:'center', workAreas:['center'], types:['לאחר שיפוץ','שטיפת רכב'],  price:72,  rating:4.6, reviews:41,  available:true,  payment:['cash','bit'],         lat:31.925, lng:34.869, bio:'נותן שירות ברמלה.', reviewsList:RL },
  // ── הרצליה נוספים ──
  { id:'84', name:'גל ויס',      initials:'גו', city:'הרצליה',       region:'center', workAreas:['center'], types:['ניקיון משרדים','ניקוי לפסח'],price:100, rating:4.9, reviews:112, available:true, payment:['paybox','bit','cash'],  lat:32.162, lng:34.848, bio:'נותן שירות בהרצליה.', reviewsList:RL },
  { id:'85', name:'ציפי חן',     initials:'צח', city:'הרצליה',       region:'center', workAreas:['center'], types:['ניקיון אחרי אירוע','חלונות'],price:95,  rating:4.8, reviews:68,  available:false, payment:['paybox','cash'],        lat:32.168, lng:34.841, bio:'מומחית אירועים הרצליה.', reviewsList:RL },
  // ── ראשון לציון נוספים ──
  { id:'86', name:'ניר שלום',    initials:'נש', city:'ראשון לציון',  region:'center', workAreas:['center'], types:['ניקוי לפסח','לאחר שיפוץ'], price:88,  rating:4.8, reviews:95,  available:true,  payment:['paybox','bit','cash'],  lat:31.967, lng:34.801, bio:'נותן שירות בראשל״צ.', reviewsList:RL },
  { id:'87', name:'פנינה אוחיון',initials:'פא', city:'ראשון לציון',  region:'center', workAreas:['center'], types:['חלונות','ניקיון אחרי אירוע'],price:82,  rating:4.7, reviews:59,  available:true,  payment:['cash','bit'],         lat:31.975, lng:34.794, bio:'נותנת שירות בראשל״צ.', reviewsList:RL },
  { id:'88', name:'ג\'ורג סמיר', initials:'גס', city:'ראשון לציון',  region:'center', workAreas:['center'], types:['שטיפת רכב','מחסן ועליית גג'],price:75, rating:4.6, reviews:44, available:false, payment:['cash'],               lat:31.970, lng:34.808, bio:'שטיפת רכב ראשל״צ.', reviewsList:RL },
  // ── אשקלון נוספים ──
  { id:'89', name:'יפית דוד',    initials:'יד', city:'אשקלון',       region:'south',  workAreas:['south'],  types:['ניקוי לפסח','ניקיון אחרי אירוע'],price:76, rating:4.7, reviews:62, available:true, payment:['cash','bit'],         lat:31.672, lng:34.565, bio:'נותנת שירות באשקלון.', reviewsList:RL },
  { id:'90', name:'אמנון ביטון', initials:'אב', city:'אשקלון',       region:'south',  workAreas:['south'],  types:['לאחר שיפוץ','חלונות'],      price:68,  rating:4.5, reviews:31,  available:true,  payment:['cash'],               lat:31.664, lng:34.575, bio:'נותן שירות באשקלון.', reviewsList:RL },
  // ── אילת נוספים ──
  { id:'91', name:'חן מזרחי',    initials:'חמ', city:'אילת',         region:'south',  workAreas:['south'],  types:['ניקיון אחרי אירוע','חלונות'],price:95,  rating:4.9, reviews:53,  available:true,  payment:['paybox','bit','cash'],  lat:29.560, lng:34.946, bio:'נותן שירות באילת.', reviewsList:RL },
  { id:'92', name:'עינב לוי',    initials:'על', city:'אילת',         region:'south',  workAreas:['south'],  types:['ניקוי לפסח','מחסן ועליית גג'],price:80, rating:4.7, reviews:37, available:false, payment:['cash'],              lat:29.555, lng:34.955, bio:'נותנת שירות באילת.', reviewsList:RL },
  // ── נצרת / טבריה נוספים ──
  { id:'93', name:'אימן ח\'טיב', initials:'אח', city:'נצרת',         region:'north',  workAreas:['north'],  types:['ניקוי לפסח','ניקיון אחרי אירוע'],price:68, rating:4.7, reviews:54, available:true, payment:['cash','bit'],         lat:32.701, lng:35.297, bio:'נותנת שירות בנצרת.', reviewsList:RL },
  { id:'94', name:'שולה אבו',    initials:'שא', city:'טבריה',        region:'north',  workAreas:['north'],  types:['חלונות','שטיפת רכב'],       price:62,  rating:4.6, reviews:39,  available:true,  payment:['cash'],               lat:32.789, lng:35.524, bio:'נותנת שירות בטבריה.', reviewsList:RL },
  { id:'95', name:'קייס נסר',    initials:'קנ', city:'טבריה',        region:'north',  workAreas:['north'],  types:['לאחר שיפוץ','ניקוי לפסח'], price:72,  rating:4.7, reviews:46,  available:false, payment:['cash','bit'],         lat:32.793, lng:35.528, bio:'נותן שירות בטבריה.', reviewsList:RL },
  // ── נוספים מרכז ──
  { id:'96', name:'איילת גל',    initials:'אג', city:'ראש העין',     region:'center', workAreas:['center'], types:['ניקוי לפסח','ניקיון משרדים'],price:80,  rating:4.7, reviews:57,  available:true,  payment:['cash','bit'],         lat:32.095, lng:34.957, bio:'נותנת שירות בראש העין.', reviewsList:RL },
  { id:'97', name:'עמית פורת',   initials:'עפ', city:'יהוד',         region:'center', workAreas:['center'], types:['ניקיון אחרי אירוע','חלונות'],price:85,  rating:4.8, reviews:63,  available:true,  payment:['paybox','cash'],        lat:32.032, lng:34.888, bio:'נותן שירות ביהוד ואזוריה.', reviewsList:RL },
  { id:'98', name:'נעה שפירא',   initials:'נש', city:'מזכרת בתיה',   region:'center', workAreas:['center'], types:['ניקוי לפסח','לאחר שיפוץ'], price:74,  rating:4.6, reviews:33,  available:true,  payment:['cash'],               lat:31.856, lng:34.847, bio:'נותנת שירות במזכרת בתיה.', reviewsList:RL },
  { id:'99', name:'איתי כהן',    initials:'אכ', city:'גדרה',         region:'center', workAreas:['center','south'], types:['שטיפת רכב','ניקיון אחרי אירוע'],price:76, rating:4.7, reviews:48, available:true, payment:['cash','bit'],         lat:31.812, lng:34.778, bio:'נותן שירות בגדרה ואזוריה.', reviewsList:RL },
];

/**
 * Latest hour a job may start. The time picker has always been capped at 20,
 * but nothing capped the computed minimum, so late at night the two
 * disagreed and the minimum won. Naming it once keeps them in step.
 */
const MAX_BOOKING_HOUR = 20;
// The first hour a job can be posted on the board for (PostJobModal: 06:00 on
// any day but today) — the blue range of the home screen's "when" card.
const BOARD_FIRST_HOUR = 6;

const TYPE_ICONS: Record<string, string> = {
  'ניקיון רגיל': '', 'ניקוי לפסח': '', 'חלונות': '', 'לאחר שיפוץ': '',
  'שטיפת רכב': '', 'ניקיון משרדים': '',
  'ניקיון אחרי אירוע': '', 'מחסן ועליית גג': '',
  'סידורי בגדים וארונות': '', 'ניקוי חדר מדרגות': '',
};

/* getBadges / badgeLabel / BADGE_COLORS lived here. The profile hero was their
   last caller; the cards dropped their badges earlier. Kept out rather than
   left dangling -- the thresholds (4.8 with 20 reviews, 50 reviews) were the
   whole definition of "super cleaner" and "top rated", and nothing surfaced
   them to either side. */
const PAY_ICONS: Record<string, string> = { bit: '', cash: '', paybox: '', bank: '' };
const PAYBOX_BLUE = '#11AEE8';

// סמל PayBox — דמות עם ידיים מורמות, בנוי מ-View (ניתן לצביעה, ללא תלות ב-svg/אמוג'י)
function PayboxIcon({ size = 16, color = PAYBOX_BLUE }: { size?: number; color?: string }) {
  const S = size;
  return (
    <View style={{ width: S, height: S, position: 'relative' }}>
      {/* ראש */}
      <View style={{ position: 'absolute', top: 0, start: S * 0.34, width: S * 0.32, height: S * 0.32, borderRadius: S * 0.16, backgroundColor: color }} />
      {/* יד שמאל */}
      <View style={{ position: 'absolute', top: S * 0.30, start: S * 0.02, width: S * 0.42, height: S * 0.13, borderRadius: S * 0.07, backgroundColor: color, transform: [{ rotate: '42deg' }] }} />
      {/* יד ימין */}
      <View style={{ position: 'absolute', top: S * 0.30, end: S * 0.02, width: S * 0.42, height: S * 0.13, borderRadius: S * 0.07, backgroundColor: color, transform: [{ rotate: '-42deg' }] }} />
      {/* גוף — צורת U פתוחה למעלה */}
      <View style={{ position: 'absolute', bottom: 0, start: S * 0.29, width: S * 0.42, height: S * 0.44, borderStartWidth: S * 0.12, borderEndWidth: S * 0.12, borderBottomWidth: S * 0.12, borderColor: color, borderBottomStartRadius: S * 0.12, borderBottomEndRadius: S * 0.12 }} />
    </View>
  );
}

const LANGS: { code: Lang; label: string; flag: string; nativeName: string }[] = [
  { code: 'he', label: 'עברית',    flag: '🇮🇱', nativeName: 'עברית' },
  { code: 'en', label: 'English',  flag: '🇬🇧', nativeName: 'English' },
  { code: 'ru', label: 'Русский',  flag: '🇷🇺', nativeName: 'Русский' },
  { code: 'ar', label: 'العربية', flag: '🇸🇦', nativeName: 'العربية' },
  { code: 'fr', label: 'Français', flag: '🇫🇷', nativeName: 'Français' },
  { code: 'hi', label: 'हिन्दी',  flag: '🇮🇳', nativeName: 'हिन्दी' },
  { code: 'uk', label: 'Українська', flag: '🇺🇦', nativeName: 'Українська' },
];

const NEARBY_KM = 30;


// Leaving for another screen from inside a sheet: close it first, then go once
// it has slid away. Pushed while the sheet was still closing, iOS left its
// invisible layer over home — back from "ההזמנות שלי" after booking, not one
// button on home answered (found making the tutorial video, 25.11.2026).
const SHEET_EXIT_MS = 500;
/** How long a sheet that waits for its turn is still what he asked for (nextSheet), as the ask of "order again" (lib/rebookAsk). */
const SHEET_ASK_MS = 2 * 60000;
/** How long an order kept from before the sign-in waits for the client's home to be read. */
const RESUME_HOME_MS = 4000;
function pushAfterSheet(router: { push: (p: any) => void }, path: string) {
  setTimeout(() => router.push(path as any), SHEET_EXIT_MS);
}

// ── 200 בוטים מפוזרים בכל הערים בארץ — לפיתוח בלבד ───────────────────────────
//
// ⚠️ DEVELOPMENT ONLY. מגודר מאחורי `__DEV__` ולא קיים בבילד פרודקשן.
// הגידור אינו קוסמטי:
//   • לבוטים דירוגים מומצאים (4.3–5.0) ועד 200 "ביקורות", מעורבבים ברשימה
//     ובמפה בלי שום סימון. הצגת נותני שירות ודירוגים בדויים לצרכן היא הטעיה
//     לפי חוק הגנת הצרכן — חשיפה משפטית, לא פגם ויזואלי.
//   • התמונות נמשכות מ-randomuser.me: שירות של מישהו אחר, דמות של מישהו אחר,
//     בתוך מוצר מסחרי.
//   • שום דבר לא מנע הזמנה של בוט — ההזמנה נכתבה ל-Firestore וחיכתה לנצח
//     למנקה שלא קיים.
// ──────────────────────────────────────────────────────────────────────────────
const BOT_FEMALE_NAMES = ['יעל כהן','דנה לוי','מירי אבני','רונית שגב','שירה דהן','נועה ברק','תמר גל','מיכל אזולאי','אורית פרץ','גלית מזרחי','ליאת שמש','רחל גולן','שרה כץ','לאה אדרי','חנה ביטון','אסתר נחום','רותי אשר','סיגל רון','ענת בר','מאיה לב','קרן שגיא','הילה נווה','אורלי מימון','שני דרור'];
const BOT_MALE_NAMES = ['אבי דוד','יוסי חזן','משה עמר','דוד שלום','עמית רז','איל נוי','רן הראל','גיא ספיר','ניר אלון','עומר טל','דור שביט','אלון מור','יובל סער','ליאור דגן','אסף יונה','עידן כרמי','נדב גבע','ארז שדה','חיים פרי','יעקב נסים','אהרון רחמים','מאיר אביב','שלמה בן דוד','אורי הדר','בני זיו','גד אוחיון','זיו שני','איתי כספי'];
// Given to demo profiles of both genders, so worded without one.
const BOT_BIOS = ['שירות מקצועי ואמין.','שירות יסודי ומהיר.','ניקיון מושלם בכל פעם.','ניסיון של שנים ושירות מנוסה.','דייקנות ואחריות בכל עבודה.','שירות אדיב ומקצועי.','מומחיות בניקיון בתים ומשרדים.','עבודה נקייה ומדויקת.'];
const BOT_PAYMENTS: string[][] = [['cash'],['cash','bit'],['cash','bit','paybox'],['paybox','cash'],['bit','cash'],['cash','bit','paybox','bank']];
// Service-details traits for demo cleaners. Without them a bot's profile shows
// a "service details" card holding nothing but its city, because every other
// row is skipped when its field is unset -- so the card that is supposed to be
// the reason to book reads as empty. Demo data only: the generator is not even
// called unless demo mode is on.
//
// Mirrored in the other repo's generator; the two should stay in step.
const BOT_RANGES = [5, 10, 15, 20, 30];
const BOT_LANGUAGE_SETS: string[][] = [['he'], ['he','en'], ['he','ru'], ['he','ar'], ['he','en','ru']];
/** The shapes an Israeli working week actually takes -- not random day sets. */
const BOT_WEEKS: number[][] = [[0,1,2,3,4], [0,1,2,3,4,5], [1,2,3,4], [0,1,2,3,4,5,6]];
const BOT_DAY_KEYS = ['sun','mon','tue','wed','thu','fri','sat'];
/** The `availability` map shape the profile screen writes, so a bot's days are
 *  read by exactly the same workDaysFromAvailability a real cleaner's are. */
function botAvailability(days: number[]) {
  const out: Record<string, { active: boolean; start: number; end: number }> = {};
  BOT_DAY_KEYS.forEach((k, i) => { out[k] = { active: days.includes(i), start: 8, end: 18 }; });
  return out;
}
const pick = <X,>(arr: X[]): X => arr[Math.floor(Math.random() * arr.length)];
/** מזהה מנקה דמו (`bot_0`, `bot_1`, …) — הזמנה וצ'אט מסרבים עליו בכל בילד. */
export function isDemoCleanerId(id: any): boolean {
  return typeof id === 'string' && id.startsWith('bot_');
}

// Built lazily and cached: the opt-in is a runtime flag now (see
// lib/demoMode), so this can no longer be decided at module load.
let BOTS_CACHE: any[] | null = null;
function getBots(): any[] {
  if (!demoCleanersEnabled()) return [];
  if (BOTS_CACHE) return BOTS_CACHE;
  BOTS_CACHE = ((() => {
  const cities = Object.entries(CITY_COORDS);
  const typeKeys = Object.keys(TYPE_ICONS);
  const out: any[] = [];
  let i = 0;
  while (out.length < 200 && cities.length > 0) {
    const [city, c] = cities[i % cities.length]; i++;
    const isFemale = Math.random() < 0.55;
    const pool = isFemale ? BOT_FEMALE_NAMES : BOT_MALE_NAMES;
    const name = pool[Math.floor(Math.random() * pool.length)];
    // No photo, deliberately: these were photographs of real people
    // hot-linked from randomuser.me, inside a commercial product. The card
    // already falls back to initials when a cleaner has no picture.
    const photo = '';
    const region = regionFromLat(c.lat);
    const t1 = typeKeys[Math.floor(Math.random() * typeKeys.length)];
    let t2 = typeKeys[Math.floor(Math.random() * typeKeys.length)];
    if (t2 === t1) t2 = typeKeys[(typeKeys.indexOf(t1) + 1) % typeKeys.length];
    out.push({
      id: 'bot_' + out.length,
      name,
      photo,
      initials: name.replace(/[^א-תA-Za-z ]/g, '').split(' ').map(w => w[0]).join('').slice(0, 2),
      city,
      region,
      workAreas: [region],
      types: [t1, t2],
      price: 60 + Math.floor(Math.random() * 8) * 5,
      rating: Math.round((4.3 + Math.random() * 0.7) * 10) / 10,
      reviews: 10 + Math.floor(Math.random() * 200),
      available: Math.random() > 0.2,
      payment: BOT_PAYMENTS[Math.floor(Math.random() * BOT_PAYMENTS.length)],
      lat: c.lat + (Math.random() - 0.5) * 0.03,
      lng: c.lng + (Math.random() - 0.5) * 0.03,
      bio: BOT_BIOS[Math.floor(Math.random() * BOT_BIOS.length)],
      isMobile: Math.random() < 0.85,
      maxDistance: pick(BOT_RANGES),
      languages: pick(BOT_LANGUAGE_SETS),
      availability: botAvailability(pick(BOT_WEEKS)),
      reviewsList: [],
      isBot: true,
    });
  }
  return out;
})()) as any[];
  return BOTS_CACHE;
}

// city names sorted longest-first so e.g. "קריית אתא" matches before "אתא"

// cleaners whose address we've already geocoded this session (avoid re-hitting the geocoder)
const _geocodedCleaners = new Set<string>();

// ── Word-limited free text (job notes) ───────────────────────────────────────
export const JOB_NOTES_MAX_WORDS = 15;


// בקשה שנגמרה — פגה, בוטלה או הוחלפה במתוקנת — נמחקת, החלק הפרטי (כתובת
// וטלפון) קודם: אחרי שהבקשה עצמה איננה, החוקים כבר לא יודעים של מי הוא. כך
// עושים האתר וה"ניקוי" שבפרופיל; ביטול ועריכה כאן רק סימנו `cancelled` והשאירו
// את המסמך ואת הכתובת לתמיד. רק בקשה שעדיין פתוחה (או שכבר סומנה כגמורה):
// נבדק בטרנזקציה, כדי לא לדרוס בקשה שנותן שירות לקח בינתיים.
async function removeUrgentRequest(id: string) {
  const ref = doc(db, 'urgentRequests', id);
  try {
    await runTransaction(db, async (tx) => {
      const cur = await tx.get(ref);
      if (!cur.exists()) return;
      const st = String((cur.data() as any)?.status ?? '');
      if (st !== 'open' && st !== 'cancelled' && st !== 'expired') return;
      tx.delete(urgentDetailsRef(id));
      tx.delete(ref);
    });
  } catch (err) { logError('home:urgentRemove', err); }
}

/** The rules read a document's own fields: one of his that is not there any more is "denied". No connection is no answer. */
function goneIfRefused(err: any): null {
  if (err?.code !== 'permission-denied') throw err;
  return null;
}

/**
 * The client's own cancel of an urgent request nobody has taken; throws
 * 'URGENT_TAKEN' when one has.
 * בטרנזקציה, כמו עריכה: נותן שירות יכול לקחת אותה באותו רגע, ועדכון רגיל דרס
 * אותו — הלקוח ראה "בוטלה" והמנקה נשאר עם הזמנה. גם בלי רשת זה נכשל מיד,
 * ולא נכתב בחזרה כשהיא חוזרת.
 */
async function cancelOwnUrgentRequest(id: string) {
  const ref = doc(db, 'urgentRequests', id);
  await within(SAVE_WAIT_MS, runTransaction(db, async (tx) => {
    const d: any = (await tx.get(ref).catch(goneIfRefused))?.data();
    if (d?.status === 'taken') throw new Error('URGENT_TAKEN');
    if (d?.status === 'open') tx.update(ref, { status: 'cancelled' });
  }).then(() => { void removeUrgentRequest(id); }));
}

const newUrgentId = () => doc(collection(db, 'urgentRequests')).id;

/** ✏️ on the urgent request that is out: it stays out until the corrected one is sent in its place. */
interface UrgentEdit {
  /** The request, and the id of the one that goes in its place: the same from press to press. */
  id: string;
  newId: string;
  /** The day and the hour the request is for, as it is out: that hour stays on offer (urgentMinHour). */
  at?: { day: string; hour: number };
  /** Somebody was rung for it: they are not rung again, and the form says nothing of an alert to come (lib/urgentNight). */
  rung?: boolean;
  /** What of it an order remembers, as it is out: only what the correction changes is kept (lib/orderMemory). */
  was?: OrderSent;
  /** The form as the request filled it, and as each press sent it, by the time of the press. */
  form: string;
  presses: Record<string, string>;
  /** The last press on "send", until its answer; 'next' on its way to the save. 'off': called off, whatever became of it. */
  press: string;
  /** The press that is known to be out: what follows it has run. */
  known: string;
  /** The form is up. */
  open: boolean;
  /** The request was heard to be over, and whether his own send or his other phone ended it is being looked for: what is done if neither did. */
  heard?: () => void;
  /** The request that is over and has nothing in its place: what is sent is a new one. */
  alone?: string;
}

/**
 * His request that took the place of `id` from another phone, or from the
 * website: a corrected one lists in `editChain` the ids it has had. Out, or
 * taken already; null when there is none. An urgent request is for today or for
 * tomorrow, so it is looked for by its day, as lib/clientClash does.
 */
async function urgentInPlaceOf(uid: string, id: string): Promise<{ id: string; r: any } | null> {
  const now = new Date();
  const days = await within(SAVE_WAIT_MS, Promise.all(daysAround(ymdOf(israelNow(now))).map(day =>
    getDocsFromServer(query(collection(db, 'urgentRequests'), where('clientUid', '==', uid), where('dateStr', '==', day))))));
  const there = days.flatMap(x => x.docs).map(d => ({ id: d.id, r: d.data() as any }))
    .filter(({ r }) => Array.isArray(r.editChain) && r.editChain.includes(id) && (r.status === 'taken' || (r.status === 'open' && isUrgentRequestLive(r, now))));
  return there.find(x => x.r.status === 'open') ?? there[0] ?? null;
}

/**
 * ✏️, sent: the request that is out is called off and the corrected one goes out,
 * both or neither (Ofek, 24.12.2026; until then ✏️ itself called it off, and
 * whoever closed the form was left with none). A new one and not a change of the
 * old, so a provider never takes one thing and gets another. Throws
 * 'URGENT_TAKEN' when one has it. Over by itself meanwhile, or called off on
 * another phone: the corrected one is a new request, and rings everyone. Corrected
 * there: the one that took its place is the one this press corrects.
 *
 * Answers with the request that is out now. null: nothing was sent — the form is
 * as the request went out, or a later press has it in hand. `onOut` hears of it
 * late too, and after an answer that was lost (lib/ownSave).
 */
async function replaceUrgentRequest(edit: UrgentEdit, form: string, request: any, details: { address: string; phone: string }, onOut: (id: string, r: any) => void): Promise<{ id: string; r: any } | null> {
  // Called off while the send was on its way here: nothing goes out after that.
  if (edit.press === 'off') return null;
  const at = String(request.createdAt);
  const from = doc(db, 'urgentRequests', edit.id), to = doc(db, 'urgentRequests', edit.newId);
  const mark = (x: string) => `urgent|${to.id}|${x}`;
  edit.press = at;
  edit.presses[at] = form;
  let out: any = null;
  let elsewhere = false;
  const work = runTransaction(db, async (tx) => {
    elsewhere = false;
    const old: any = (await tx.get(from).catch(goneIfRefused))?.data();
    // Off already: by this very press, its answer lost, or by one before it?
    const up: any = old?.status === 'open' ? null : (await tx.get(to).catch(goneIfRefused))?.data();
    if (old?.status === 'taken' || up?.status === 'taken') throw new Error('URGENT_TAKEN');
    if (edit.press !== at || (old?.status === 'open' && form === edit.form)) return null;
    if (up?.status === 'open') {
      out = up;
      if (edit.presses[up.createdAt] !== form) return { mark: '' };
      markSent(mark(up.createdAt));
      return { mark: mark(up.createdAt) };
    }
    // Off, and not by this phone.
    if (old?.status !== 'open' && edit.alone !== edit.id) { elsewhere = true; return { mark: '' }; }
    // Whoever was alerted about this request is not alerted again. `editOf`: which
    // one it corrects, and the ids it has had (a push for an older version leads
    // here — profile.tsx acceptReqId).
    const was = old?.status === 'open' && isUrgentRequestLive(old) ? urgentEditContext(edit.id, old) : null;
    out = { ...request, ...(was ? { editOf: edit.id, editChain: was.chain, alertedBefore: was.alerted } : {}) };
    if (old?.status === 'open') tx.update(from, { status: 'cancelled' });
    tx.set(to, out);
    tx.set(urgentDetailsRef(to.id), details);
    markSent(mark(at));
    return { mark: mark(at) };
  });
  const saved = await ownSave(mark(at), work, () => { if (edit.press === at) onOut(to.id, out); },
    () => getDocFromServer(to).then(s => s.data()?.createdAt === at, err => !!goneIfRefused(err)));
  if (!saved) {
    if (edit.press === at) edit.press = '';
    return null;
  }
  if (saved.mark) return { id: to.id, r: out };
  if (elsewhere) {
    const there = await urgentInPlaceOf(request.clientUid, edit.id);
    Object.assign(edit, there ? { id: there.id } : { alone: edit.id });
  } else {
    // The press before this one was saved after all, with other details: that is the
    // request that is out, and this press corrects it.
    void removeUrgentRequest(edit.id);
    Object.assign(edit, { id: edit.newId, newId: newUrgentId(), form: edit.presses[out.createdAt] ?? '' });
  }
  return replaceUrgentRequest(edit, form, request, details, onOut);
}

/**
 * A job of the client's own that waits on the board, taken down; throws
 * 'JOB_TAKEN' when a provider has it. עבודה מהלוח שאף נותן שירות לא לקח: אין צד
 * שני להודיע לו. בטרנזקציה, כי נותן שירות יכול לקחת אותה רגע לפני — ואז לא
 * מבטלים בשקט מאחורי גבו. Off at his own word already — this very press, its
 * answer lost on the way, or the one before it — is done, and not "a provider
 * took it" (24.12.2026).
 */
async function removeOwnOpenJob(id: string) {
  const ref = doc(db, 'bookings', id);
  await within(SAVE_WAIT_MS, runTransaction(db, async tx => {
    const cur: any = (await tx.get(ref)).data();
    if (cur?.status === 'cancelled' && cur.cancelledBy === 'client' && !cur.cleanerId && !cur.replacedBy) return;
    if (!cur || cur.cleanerId || cur.open !== true || cur.status !== 'pending') throw new Error('JOB_TAKEN');
    tx.update(ref, { status: 'cancelled', cancelledBy: 'client', cancelledAt: new Date().toISOString() });
  }));
}

/**
 * Thrown when the availability check couldn't run. Distinct from "busy" so the
 * caller can say "try again" instead of wrongly claiming the slot is taken.
 */
export class AvailabilityUnknownError extends Error {
  constructor() { super('AVAILABILITY_UNKNOWN'); this.name = 'AvailabilityUnknownError'; }
}

/**
 * Her document as it is now, for the check at the press (lib/orderFacts refusedNow):
 * her price, services, days and hours, and what is taken of them (1.1.2027). From the
 * server: an answer out of this phone's memory is what the form already shows.
 *
 * Her own document and not the bookings: those carry other clients' addresses and
 * phones, and the rules keep them from him. Her app keeps the hours in it in step.
 *
 * FAILS CLOSED. This used to answer "free" when the read threw, so a flaky network
 * silently produced the double bookings the check exists to prevent.
 */
async function herNow(cleanerId: string): Promise<unknown> {
  try {
    return (await getDocFromServer(doc(db, 'users', cleanerId))).data();
  } catch {
    throw new AvailabilityUnknownError();
  }
}

// No fix, fresh or recent (lib/devicePosition). Says what to do about it — the
// bare "שגיאת מיקום" it replaces told the user nothing.
function alertNoPosition(t: any) {
  Alert.alert(
    t.locationFailedTitle ?? 'לא הצלחנו לקבוע מיקום',
    t.locationFailedMsg ?? 'בדוק/י שהמיקום מופעל במכשיר ונסה/י שוב.',
  );
}



// סמן מנקה על המפה — עוקב קצרות כדי להצטייר, ואז מפסיק (חוסך זיכרון, מונע קריסה)
// `free`: a day is chosen, and only who is free then is on the map — red or blue is
// about now, and stood beside a green card one can book (24.12.2026).
// `label`: his name and price, as on the website's pin.
function CleanerMapMarker({ c, free, isSel, label, onPress }: { c: any; free: boolean; isSel: boolean; label?: string; onPress: () => void }) {
  const C = useAppColors();
  const dotColor = !free && !c.available ? '#EF4444' : C.blue;
  const dotSize  = isSel ? 18 : 13;
  // Again with every change of the dot: a marker that has stopped tracking keeps its old picture on Android.
  const look = `${dotColor}|${dotSize}`;
  const [drawn, setDrawn] = React.useState(look);
  const [track, setTrack] = React.useState(true);
  if (drawn !== look) { setDrawn(look); setTrack(true); }
  React.useEffect(() => {
    const id = setTimeout(() => setTrack(false), 900);
    return () => clearTimeout(id);
  }, [look]);
  return (
    <Marker
      coordinate={{ latitude: c.lat, longitude: c.lng }}
      tracksViewChanges={track || isSel}
      onPress={onPress}
      accessibilityLabel={label}
      anchor={{ x: 0.5, y: 0.5 }}
    >
      <View style={{ width: dotSize, height: dotSize, borderRadius: dotSize / 2, backgroundColor: dotColor, borderWidth: 2, borderColor: C.white, elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.3, shadowRadius: 2 }} />
    </Marker>
  );
}

/**
 * The ring on a job picked on the map, and on its card in the list.
 *
 * The brand blue, not a warning colour: amber read as an alert and fought with
 * the orange "my location" dot. The picked pin also gets a soft halo, so it
 * stands out among pins of its own colour.
 */
const JOB_SELECTED = '#185FA5';
const JOB_SELECTED_HALO = 'rgba(24,95,165,0.25)';

/** A job on the map in words, as its card has them: the town, never the address, and what it pays (24.12.2026). */
function jobPinLabel(j: any): string {
  const pay = j.total ?? j.maxPrice ?? j.pricePerHour;
  return [cityShown(cityFromAddress(j.addrCity || j.city || j.address || j._city || '', CITY_COORDS), trLang()), pay == null ? '' : `₪${pay}`].filter(Boolean).join(' · ');
}

// סמן עבודה על מפת המנקה — סגול לדחופה, כחול לעבודה מהלוח, כמו באתר. הנבחרת
// גדולה יותר, עם טבעת כחולה והילה — אותו סימון שהכרטיס שלה מקבל ברשימה.
// Keyed by selection at the call site, so a change remounts it and it tracks
// long enough to redraw at its new size — a marker that has stopped tracking
// keeps its old picture on Android.
// Memoised with a stable onPick, so panning the map does not re-render every pin.
const JobMapMarker = React.memo(function JobMapMarker({ id, lat, lng, urgent, isSel, label, onPick }: { id: string; lat: number; lng: number; urgent: boolean; isSel: boolean; label?: string; onPick: (id: string) => void }) {
  const [track, setTrack] = React.useState(true);
  React.useEffect(() => {
    const id = setTimeout(() => setTrack(false), 900);
    return () => clearTimeout(id);
  }, []);
  const size = isSel ? 24 : urgent ? 18 : 15;
  return (
    <Marker
      coordinate={{ latitude: lat, longitude: lng }}
      tracksViewChanges={track}
      onPress={() => onPick(id)}
      accessibilityLabel={label}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={isSel ? 998 : urgent ? 2 : 1}
    >
      <View style={isSel
        ? { width: size + 14, height: size + 14, borderRadius: (size + 14) / 2, backgroundColor: JOB_SELECTED_HALO, alignItems: 'center', justifyContent: 'center' }
        : undefined}>
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: urgent ? '#7C3AED' : '#1E63D6', borderWidth: isSel ? 3 : 2, borderColor: isSel ? JOB_SELECTED : '#fff', elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.3, shadowRadius: 2 }} />
      </View>
    </Marker>
  );
});

function Stars({ rating, size = 13 }: { rating: number; size?: number }) {
  const C = useAppColors();
  const { highContrast } = useLanguage();
  return (
    <View style={{ flexDirection: 'row-reverse', gap: 1 }}>
      {/* High contrast: the empty ones are drawn as outlines — black beside dark brown, all five looked full. */}
      {[1,2,3,4,5].map(i => (
        <T key={i} style={{ color: i <= Math.round(rating) ? C.gold : C.grayBorder, fontSize: size }}>{highContrast && i > Math.round(rating) ? '☆' : '★'}</T>
      ))}
    </View>
  );
}

/** The windows "approved" and "called off": with large text they are longer than a small screen, and scroll (24.12.2026). */
const NEWS_SHEET = (C: AppColors) => ({ flexGrow: 0, maxHeight: '94%', backgroundColor: C.white, borderTopStartRadius: 28, borderTopEndRadius: 28 } as const);
/** Their corners, last in the style: Android's scroll view knows left and right only, and drew them square (31.12.2026). */
const newsCorners = (w: number) => (w < MID ? { borderTopLeftRadius: 28, borderTopRightRadius: 28 } : { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 });
const NEWS_INSIDE = { padding: 28, paddingBottom: 40, alignItems: 'center', gap: 14 } as const;

// ─── BackHandler בתוך Modal ───────────────────────────────────────────────────
function ModalBackHandler({ onBack }: { onBack: () => void }) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);
  return null;
}

// ─── Drawer ──────────────────────────────────────────────────────────────────
const PANEL_W = 270;

function DrawerMenu({ visible, onClose, onProfile, onLogout, onMessages, unread = 0, onReport, onSupport, onActiveBookings, onAccessibility, onDiary, visitor = false, onLogin, onRegister, onProviders }: any) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t, lang, setLang, flipSide, setFlipSide, isRTL } = useLanguage();
  const C = useAppColors();
  const s = createS(C);
  const ds = rtlRows(createDS(C), isRTL, ['langItem']);
  const [showLangs, setShowLangs] = useState(false);
  const insets = useSafeAreaInsets();
  // Read as it is now: on an iPad that was turned, a width read once put the panel in mid-screen.
  const { width: winW } = useWindowDimensions();

  // ─── מיקום פיזי בפיקסלים — עוקף לגמרי את RTL right/left ───────────────────
  // flipSide=false → פאנל בצד ימין פיזי:  left = winW - PANEL_W
  // flipSide=true  → פאנל בצד שמאל פיזי: left = 0
  const panelLeft = flipSide ? 0 : winW - PANEL_W;
  // כיוון אנימציה: יוצא מחוץ למסך ואז נכנס ל-0. translateX פיזי, ו-start
  // מתהפך עם השורש בשפות משמאל לימין — שם הפאנל בצד השמאלי ויוצא שמאלה.
  const onLeft = isRTL ? flipSide : !flipSide;
  const offscreen  = onLeft ? -PANEL_W : PANEL_W;

  const slideAnim = useAnimatedValue(offscreen);

  useEffect(() => {
    const off = (isRTL ? flipSide : !flipSide) ? -PANEL_W : PANEL_W;
    if (visible) {
      // תמיד נתחיל מחוץ למסך — מונע "תקיעות" אחרי החלפת שפה
      slideAnim.setValue(off);
      Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, speed: 20, bounciness: 0 }).start();
    } else {
      Animated.timing(slideAnim, { toValue: off, useNativeDriver: true, duration: 200 }).start();
      setShowLangs(false);
    }
  }, [visible, flipSide, isRTL]);

  // Toggle row helper
  const ToggleRow = ({ icon, label, value, onToggle }: { icon: string; label: string; value: boolean; onToggle: () => void }) => (
    <TouchableOpacity
      style={ds.item}
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
    >
      <T style={[ds.itemText, { flex: 1 }]}>{label}</T>
      <View style={[ds.toggle, value && ds.toggleOn]}>
        <View style={[ds.toggleThumb, value && ds.toggleThumbOn]} />
      </View>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <ModalBackHandler onBack={onClose} />
      <TouchableOpacity
        style={ds.backdrop}
        onPress={onClose}
        activeOpacity={1}
        accessibilityLabel={trNow('a11yCloseMenu')}
        accessibilityRole="button"
      />
      {/* left מחושב בפיקסלים פיזיים — לא מושפע מ-RTL כלל */}
      <Animated.View style={[
        ds.panel,
        { start: panelLeft },
        { transform: [{ translateX: slideAnim }] },
      ]}>
        {/* header */}
        <View style={ds.panelHeader}>
          <Image
            source={require('../assets/images/logo-trimmed.png')}
            style={{ width: 160, height: 133, marginBottom: 6 }}
            contentFit="contain"
          />
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: (Platform.OS === 'android' ? insets.bottom : 0) + 24 }} accessibilityLabel={trNow('a11yNavMenu')}>

          {/* The visitor's menu, as on the website: sign in, sign up, "נותן
              שירות?", the language at once (nothing to lose before signing in,
              as on the sign-in screen), the privacy policy and the terms.
              Accessibility too — the app's only way to text size and contrast. */}
          {visitor && (
            <>
              <TouchableOpacity style={ds.item} onPress={() => { onClose(); onLogin(); }} accessibilityRole="button" accessibilityLabel={t.loginBtn}>
                <T style={[ds.itemText, { flex: 1 }]}>{t.loginBtn}</T>
              </TouchableOpacity>
              <TouchableOpacity style={ds.item} onPress={() => { onClose(); onRegister(); }} accessibilityRole="button" accessibilityLabel={t.registerLink}>
                <T style={[ds.itemText, { flex: 1 }]}>{t.registerLink}</T>
              </TouchableOpacity>
              <TouchableOpacity style={ds.item} onPress={() => { onClose(); onProviders(); }} accessibilityRole="button" accessibilityLabel={(t as any).guestProviderBtn ?? 'נותן שירות?'}>
                <T style={[ds.itemText, { flex: 1 }]}>{(t as any).guestProviderBtn ?? 'נותן שירות?'}</T>
              </TouchableOpacity>
              {onAccessibility && (
                <TouchableOpacity style={ds.item} onPress={() => { onClose(); onAccessibility(); }} accessibilityRole="button" accessibilityLabel={t.accessibilityTitle || 'נגישות'}>
                  <T style={[ds.itemText, { flex: 1 }]}>{t.accessibilityTitle || 'נגישות'}</T>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={ds.item}
                onPress={() => setShowLangs(v => !v)}
                accessibilityRole="button"
                accessibilityLabel={t.drawerLanguage}
                accessibilityState={{ expanded: showLangs }}
              >
                <T style={[ds.itemText, { flex: 1 }]}>{t.drawerLanguage}</T>
              </TouchableOpacity>
              {showLangs && (
                <View style={ds.langList}>
                  {LANGS.map(l => (
                    <TouchableOpacity
                      key={l.code}
                      style={[ds.langItem, lang === l.code && ds.langItemActive]}
                      // At once, also for the language on screen: on a first
                      // launch that is the phone's guess, and this makes it the
                      // one picked (lib/deviceLang) — as on the sign-in screen.
                      onPress={() => { setShowLangs(false); setLang(l.code); }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: lang === l.code }}
                      accessibilityLabel={l.label}
                    >
                      <T style={ds.langFlag}>{l.flag}</T>
                      <T style={[ds.langLabel, lang === l.code && { color: C.blue, fontWeight: '700' }]}>{l.label}</T>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              <TouchableOpacity style={ds.item} onPress={() => { Linking.openURL(`https://smartclean1-db1fb.web.app/privacy?lang=${trLang()}`).catch(() => {}); }} accessibilityRole="link" accessibilityLabel={(t as any).privacyLink ?? 'מדיניות פרטיות'}>
                <T style={[ds.itemText, { flex: 1 }]}>{(t as any).privacyLink ?? 'מדיניות פרטיות'}</T>
              </TouchableOpacity>
              <TouchableOpacity style={ds.item} onPress={() => { Linking.openURL(`https://smartclean1-db1fb.web.app/terms?lang=${trLang()}`).catch(() => {}); }} accessibilityRole="link" accessibilityLabel={(t as any).termsLink ?? 'תנאי שימוש'}>
                <T style={[ds.itemText, { flex: 1 }]}>{(t as any).termsLink ?? 'תנאי שימוש'}</T>
              </TouchableOpacity>
            </>
          )}

          {!visitor && (
          <>
          {/* ── קבוצה ראשית ── */}
          <TouchableOpacity
            style={ds.item}
            onPress={() => { onClose(); onProfile(); }}
            accessibilityRole="button"
            accessibilityLabel={t.drawerProfile}
          >
            <T style={ds.itemText}>{t.drawerProfile}</T>
          </TouchableOpacity>

          {onAccessibility && (
            <TouchableOpacity
              style={ds.item}
              onPress={() => { onClose(); onAccessibility(); }}
              accessibilityRole="button"
              accessibilityLabel={t.accessibilityTitle || 'נגישות'}
            >
              <T style={[ds.itemText, { flex: 1 }]}>{t.accessibilityTitle || 'נגישות'}</T>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={ds.item}
            onPress={() => { onClose(); onActiveBookings(); }}
            accessibilityRole="button"
            accessibilityLabel={t.activeBookingsTitle}
          >
            <T style={[ds.itemText, { flex: 1 }]}>{t.activeBookingsTitle}</T>
          </TouchableOpacity>

          {/* The work diary — service providers only (app/diary.tsx). */}
          {!!onDiary && (
            <TouchableOpacity
              style={ds.item}
              onPress={() => { onClose(); onDiary(); }}
              accessibilityRole="button"
              accessibilityLabel={(t as any).diaryTitle ?? 'יומן עבודה'}
            >
              <T style={[ds.itemText, { flex: 1 }]}>{(t as any).diaryTitle ?? 'יומן עבודה'}</T>
            </TouchableOpacity>
          )}

          {/* בלי "היסטוריית הזמנות" נפרד: ההיסטוריה היא לשונית בחלון ההזמנות
              הפעילות, נגיעה אחת מהפריט שמעל. */}

          <TouchableOpacity
            style={ds.item}
            onPress={() => setShowLangs(v => !v)}
            accessibilityRole="button"
            accessibilityLabel={t.drawerLanguage}
            accessibilityState={{ expanded: showLangs }}
          >
            <T style={[ds.itemText, { flex: 1 }]}>{t.drawerLanguage}</T>
          </TouchableOpacity>

          {showLangs && (
            <View style={ds.langList}>
              {LANGS.map(l => (
                <TouchableOpacity
                  key={l.code}
                  style={[ds.langItem, lang === l.code && ds.langItemActive]}
                  onPress={() => { setShowLangs(false); if (l.code !== lang) confirmLangChange(t, l.nativeName, () => setLang(l.code)); }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: lang === l.code }}
                  accessibilityLabel={l.label}
                >
                  <T style={ds.langFlag}>{l.flag}</T>
                  <T style={[ds.langLabel, lang === l.code && { color: C.blue, fontWeight: '700' }]}>{l.label}</T>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <TouchableOpacity
            style={ds.item}
            onPress={() => { onClose(); onMessages(); }}
            accessibilityRole="button"
            accessibilityLabel={unread > 0 ? trNow('a11yMessagesUnread', { n: unread }) : t.drawerMessages}
          >
            <T style={[ds.itemText, { flex: 1 }]}>{t.drawerMessages}</T>
            {unread > 0 && (
              <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: C.error, alignItems: 'center', justifyContent: 'center' }}>
                <T style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>{unread > 99 ? '99+' : unread}</T>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={ds.item}
            onPress={() => { onClose(); onSupport(); }}
            accessibilityRole="button"
            accessibilityLabel={trNow('a11ySupport')}
          >
            <T style={[ds.itemText, { flex: 1 }]}>{t.drawerSupport}</T>
          </TouchableOpacity>

          {/* ── קבוצת פעולות רגישות ── */}
          <TouchableOpacity
            style={ds.item}
            onPress={onReport}
            accessibilityRole="button"
            accessibilityLabel={t.reportBtn}
          >
            {/* Not red (9.12.2026): reporting a problem is not a danger, and in
                red beside "התנתקות" it read like one. */}
            <T style={[ds.itemText, { flex: 1 }]}>{t.reportBtn}</T>
          </TouchableOpacity>

          <TouchableOpacity
            style={ds.item}
            onPress={() => { onClose(); onLogout(); }}
            accessibilityRole="button"
            accessibilityLabel={t.drawerLogout}
          >
            <T style={[ds.itemText, { flex: 1, color: C.error }]}>{t.drawerLogout}</T>
          </TouchableOpacity>
          </>
          )}

          {/* זכויות יוצרים */}
          <View style={{ marginTop: 18, paddingTop: 14, alignItems: 'center', gap: 2 }}>
            <T style={{ fontSize: 11, color: C.textSub, fontWeight: '600', textAlign: 'center' }}>© {new Date().getFullYear()} A&M Clean</T>
            <T style={{ fontSize: 10, color: C.textSub, textAlign: 'center' }}>{(t as any).allRightsReserved}</T>
          </View>

        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

// ─── Reviews modal ────────────────────────────────────────────────────────────
/** Her average as the website shows it: "4.7", "5" for a round one, and a dash with none. It read "4.666666666666667", or 0 (24.12.2026). */
const shownRating = (c: any): string => (Number(c?.rating) > 0 ? Number(c.rating).toFixed(1).replace(/\.0$/, '') : '—');

function ReviewsModal({ cleaner, visible, onClose }: any) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t } = useLanguage();
  const C = useAppColors();
  const s = createS(C);
  const [loadedReviews, setLoadedReviews] = React.useState<any[]>([]);
  const [state, setState] = React.useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    if (!visible || !cleaner?.id) { setLoadedReviews([]); return; }
    let alive = true;
    setState('loading');
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'users', cleaner.id, 'reviews'));
        // Text as text (lib/docShape): the client who wrote a review can put a
        // map in its text or name, and printing it threw (security review, 21.12.2026).
        // With no connection the read does not fail: it answers "none", from the cache.
        if (snap.empty && snap.metadata.fromCache) throw new Error('reviews: no connection');
        const arr = newestReviews(snap.docs.map(d => ({ ...(shapeReview(d.data()) as any), id: d.id })));
        if (alive) { setLoadedReviews(arr); setState('ready'); }
      } catch (_) { if (alive) { setLoadedReviews([]); setState('failed'); } }
    })();
    return () => { alive = false; };
  }, [visible, cleaner?.id, attempt]);
  if (!cleaner) return null;
  const reviewsToShow = loadedReviews.length > 0 ? loadedReviews : (cleaner.reviewsList || []);
  return (
    <AppWindow visible={visible} onRequestClose={onClose} color={C.bluePale}>
        <View style={s.modalHeader}>
          <HeaderButton label={trNow('closeBtn')} onPress={onClose} />
          <T style={s.modalTitle}>{(t as any).reviewsLabel} — {cleaner.name}</T>
          <View style={{ width: 72 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          <View style={s.ratingBigCard}>
            <T style={s.ratingBigNum}>{shownRating(cleaner)}</T>
            <Stars rating={cleaner.rating} size={24} />
            <T style={s.ratingBigCount}>{cleaner.reviews || loadedReviews.length} {t.reviewsSuffix}</T>
          </View>
          {reviewsToShow.length === 0 && (
            <T style={{ fontSize: 13, color: C.textSub, textAlign: 'center' }}>
              {state === 'loading' ? (t as any).reviewsLoading : state === 'failed' ? (t as any).reviewsFailed : Number(cleaner.reviews) > 0 ? (t as any).reviewsNoText : (t as any).noReviewsYet}
            </T>
          )}
          {state === 'failed' && (
            <TouchableOpacity style={s.allReviewsBtn} onPress={() => setAttempt((n) => n + 1)} accessibilityRole="button">
              <T style={s.allReviewsBtnText}>{(t as any).tryAgainBtn}</T>
            </TouchableOpacity>
          )}
          {reviewsToShow.map((r: any, i: number) => {
            const rName = r.name || r.clientName || r.authorName || t.clientWord || 'לקוח';
            const rDate = reviewDate(r)?.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }) ?? '';
            return (
            <View key={i} style={s.reviewCard}>
              <View style={s.reviewTop}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <T style={s.reviewName}>{rName}</T>
                    {!!rDate && <T style={{ fontSize: 11, color: C.textSub }}>{rDate}</T>}
                  </View>
                  <Stars rating={r.stars} size={12} />
                </View>
              </View>
              <T style={s.reviewText}>{r.text}</T>
              <ReportReview r={r} cleanerId={cleaner.id} cleanerName={cleaner.name || ''} />
            </View>
            );
          })}
        </ScrollView>
    </AppWindow>
  );
}

// ─── Cleaner profile modal ───────────────────────────────────────────────────
/**
 * "Service details" rows on a cleaner's profile. Kept as its own component so
 * the empty-field logic lives in one place rather than five inline guards.
 *
 * Languages and days are stored as codes and labelled from the VIEWER's
 * dictionary — a cleaner who ticked "עברית" reads as "Hebrew" to an English
 * client. See lib/cleanerTraits.ts.
 */
function CleanerTraitsSection({ cleaner, s, t }: any) {
  const { lang } = useLanguage();
  const languages = normalizeLanguages(cleaner?.languages);
  // From the `availability` map the profile screen writes — the single place a
  // cleaner sets their days. A parallel `workDays` array briefly existed and was
  // removed: two editors for one fact means the last screen used silently wins.
  // The visitor's list (lib/publicData) carries her days, not her week.
  const workDays  = cleaner?.isPublic ? (Array.isArray(cleaner.workDays) ? cleaner.workDays : []) : workDaysFromAvailability(cleaner?.availability);
  const place     = cleaner?.cleanerAddress || cleaner?.city;
  // A whole address line too: the town in it, and the floor, in the reader's language (24.12.2026).
  const cityLabel = place ? addressText(cityOf(t, place), lang) : '';
  const distance  = Number(cleaner?.maxDistance) || 0;
  // Absent means mobile: cleaners predating the flag all travelled to clients.
  const isMobile  = cleaner?.isMobile;
  const showDistance = isMobile !== false && distance > 0;

  if (!cityLabel && !languages.length && !workDays.length
      && isMobile === undefined && !showDistance) return null;

  const dayName = (d: number) => (t.dayNames?.[d] ?? String(d));
  const daysLabel = () => {
    if (workDays.length === 7) return t.daysEveryDay ?? 'כל השבוע';
    return groupConsecutiveDays(workDays)
      .map((g: number[]) => (g.length >= 3
        ? `${dayName(g[0])}–${dayName(g[g.length - 1])}`
        : g.map(dayName).join(', ')))
      .join(', ');
  };

  // Collected as data rather than rendered inline, so the hairline can go
  // between rows only. The web draws it with `.ctrait-row + .ctrait-row`, which
  // leaves the first row clean; with rows that each decide their own border,
  // and each one optional, "first" is not knowable at the call site.
  const rows: { label: string; value: string }[] = [];
  if (cityLabel) {
    rows.push({ label: t.traitLocation ?? 'מיקום', value: `${cityLabel}` });
  }
  if (isMobile !== undefined) {
    rows.push({
      label: t.traitMobile ?? 'ניידות',
      value: isMobile ? (t.traitMobileYes ?? 'מגיע/ה אליך') : (t.traitMobileNo ?? 'עבודה במקום קבוע'),
    });
  }
  if (showDistance) {
    rows.push({
      label: t.traitDistance ?? 'טווח הגעה',
      value: String(t.traitDistanceVal ?? 'עד {km} ק״מ').replace('{km}', String(distance)),
    });
  }
  if (languages.length > 0) {
    rows.push({
      label: t.traitLanguages ?? 'דובר שפות',
      value: languages.map((c: string) => `${LANGUAGE_FLAGS[c as never] ?? ''} ${t.langNames?.[c] ?? c}`.trim()).join(', '),
    });
  }
  if (workDays.length > 0) {
    rows.push({ label: t.traitWorkDays ?? 'ימי עבודה', value: daysLabel() });
  }

  return (
    <View style={s.profileSection}>
      <T style={s.profileSectionTitle}>{t.traitsSection ?? 'פרטי שירות'}</T>
      <View style={s.traitList}>
        {rows.map((r, i) => (
          <View key={r.label} style={[s.traitRow, i > 0 && s.traitRowDivided]}>
            <T style={s.traitLabel}>{r.label}</T>
            <T style={s.traitValue} numberOfLines={2}>{r.value}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

// `visitor`: opened from the visitor's home (lib/publicData) — no reviews, phone,
// bio or gallery are read or shown, one line says they come after signing in,
// and "הזמן" and chat ask for an account over the profile, which stays open
// (`askNode`, drawn inside this Modal: iOS shows no second Modal over a pageSheet).
export function CleanerProfile({ cleaner, visible, onClose, onBook, onChat, initialShowReviews, atChosenTime = false, visitor = false, viewOnly = false, onHere, askNode = null, onAskBack }: any) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t, isRTL } = useLanguage();
  const C = useAppColors();
  const s = rtlRows(createS(C), isRTL, ['statsRow']);
  const insets = useSafeAreaInsets();
  // An iPad's own window has its buttons where a photo has its "close" (lib/ownWindow).
  const windowBar = useWindowBar();
  const [showReviews, setShowReviews] = useState(false);
  const [loadedReviews, setLoadedReviews] = React.useState<any[]>([]);
  const scrollRef = React.useRef<ScrollView>(null);
  const reviewsY = React.useRef(0);
  const [reviewsState, setReviewsState] = React.useState<'loading' | 'ready' | 'failed'>('loading');
  const [reviewsTry, setReviewsTry] = React.useState(0);
  const movedByHand = React.useRef(false);
  // The photo isn't on the cleaner document any more — see lib/useAvatar.
  const avatarUri = useAvatar(cleaner?.uid || cleaner?.id, cleaner);
  // Nor is the gallery: it lives in userPortfolios/{uid} so the cleaner LIST
  // doesn't drag everybody's photos down with it. `cleaner.portfolio` is the
  // legacy inline copy, read until that cleaner next saves. See lib/portfolio.
  const [gallery, setGallery] = React.useState<string[]>([]);
  // The photo of it on the whole screen, by its place; null: none.
  const [photoAt, setPhotoAt] = React.useState<number | null>(null);
  React.useEffect(() => {
    setPhotoAt(null);
    const uid = cleaner?.uid || cleaner?.id;
    if (!visible || !uid || visitor) { setGallery([]); return; }
    if (cleaner.opening) return; // a personal link: once she is read
    let alive = true;
    fetchPortfolio(String(uid), cleaner?.portfolio).then(list => {
      if (alive) setGallery(list);
    });
    return () => { alive = false; };
  }, [visible, cleaner?.uid, cleaner?.id, visitor, cleaner?.opening]);
  // כשנפתח מלחיצה על ביקורת בכרטיס — לגלול אל חלק הביקורות
  React.useEffect(() => {
    // Again once the reviews are in: until then the page may be too short to
    // reach them. Not after the client has scrolled it.
    if (visible && initialShowReviews) {
      const id = setTimeout(() => {
        if (!movedByHand.current) scrollRef.current?.scrollTo({ y: Math.max(0, reviewsY.current - 12), animated: true });
      }, 450);
      return () => clearTimeout(id);
    }
  }, [visible, initialShowReviews, cleaner?.id, reviewsState]);
  React.useEffect(() => { movedByHand.current = false; }, [visible, cleaner?.id]);
  React.useEffect(() => {
    if (!visible || !cleaner?.id || visitor) { setLoadedReviews([]); return; }
    if (cleaner.opening) return;
    let alive = true;
    setReviewsState('loading');
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'users', cleaner.id, 'reviews'));
        // Text as text (lib/docShape): the client who wrote a review can put a
        // map in its text or name, and printing it threw (security review, 21.12.2026).
        // With no connection the read does not fail: it answers "none", from the cache.
        if (snap.empty && snap.metadata.fromCache) throw new Error('reviews: no connection');
        const arr = newestReviews(snap.docs.map(d => ({ ...(shapeReview(d.data()) as any), id: d.id })));
        if (alive) { setLoadedReviews(arr); setReviewsState('ready'); }
      } catch (_) { if (alive) { setLoadedReviews([]); setReviewsState('failed'); } }
    })();
    return () => { alive = false; };
  }, [visible, cleaner?.id, visitor, reviewsTry, cleaner?.opening]);
  if (!cleaner) return null;
  const reviewsToShow = loadedReviews.length > 0 ? loadedReviews : (cleaner.reviewsList || []);
  const noReviews = !(Number(cleaner.reviews) > 0);
  const head = (
    <View style={s.profileHeader}>
      <HeaderButton label={trNow('wordBack')} accessibilityLabel={trNow('a11yBack')} onPress={onClose} />
      <T style={s.profileHeaderTitle} numberOfLines={2}>{t.cleanerProfileTitle}</T>
      <View style={{ width: 72 }} />
    </View>
  );
  // By her personal link, and not read yet (1.1.2027): the same window, so that hers takes its place in it.
  if (cleaner.opening) return (
    <AppWindow visible={visible} onRequestClose={onClose} color={C.bluePale}>
      {head}
      <LinkOpening id={cleaner.id} find={visitor ? linkedPublic : linkedCleaner} onHere={onHere} onClose={onClose} />
    </AppWindow>
  );
  return (
    <AppWindow
      visible={visible} onRequestClose={askNode ? onAskBack : onClose} color={C.bluePale}
      over={<>
        {askNode}
        <ReviewsModal cleaner={cleaner} visible={showReviews} onClose={() => setShowReviews(false)} />
        {/* In this window, not beside it: home drew it, an iPhone refused it while the
            profile was up, and once the profile closed nothing on home answered (31.12.2026). */}
        <Modal visible={photoAt !== null} transparent animationType="fade" onRequestClose={() => setPhotoAt(null)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.93)', justifyContent: 'center', alignItems: 'center' }}>
            <HeaderButton label={trNow('closeBtn')} onPress={() => setPhotoAt(null)} style={{ position: 'absolute', top: 50 + windowBar, end: 20, zIndex: 10 }} />
            {photoAt !== null && (
              <Image
                source={{ uri: gallery[photoAt] }}
                style={{ width: '90%', height: '70%', borderRadius: 12 }}
                contentFit="contain"
              />
            )}
            {photoAt !== null && gallery.length > 1 && (
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
                {/* Wraps around rather than clamping, so the two platforms
                    behave the same — the web viewer does too. */}
                <HeaderButton label={trNow('a11yPrev')} onPress={() => setPhotoAt((photoAt - 1 + gallery.length) % gallery.length)} />
                <T style={{ color: C.white, alignSelf: 'center' }}>{photoAt + 1} / {gallery.length}</T>
                <HeaderButton label={trNow('a11yNext')} onPress={() => setPhotoAt((photoAt + 1) % gallery.length)} />
              </View>
            )}
          </View>
        </Modal>
      </>}
    >
        {head}
        <ScrollView ref={scrollRef} onScrollBeginDrag={() => { movedByHand.current = true; }} contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}>
          <View style={s.profileHero}>
            <View style={s.profileAvatar}>
              {(() => {
                // Her own photo or her initials — never a stock face. A uid that
                // happened to start with a digit drew a stranger from pravatar.cc
                // on her profile (found making the tutorial video, 25.11.2026).
                const uri = avatarUri || null;
                return uri
                  ? <Image source={{ uri }} style={{ width: 90, height: 90, borderRadius: 45 }} contentFit="cover" />
                  : <T style={s.profileAvatarText}>{cleaner.initials}</T>;
              })()}
            </View>
            <T style={s.profileName}>{cleaner.name}</T>
            {!!cityOf(t, cleaner.city) && <T style={s.profileCity}>{cityOf(t, cleaner.city)}</T>}
            {/* Same answer as the dot on her card: "● available now" only while she is
                inside today's hours. Booking below still follows `available` — a
                client can book her for a time she does work. */}
            {/* Not with a day chosen on the home screen's "when" card: the list
                showed her free at that time, and "now" is beside the point
                (21.12.2026) — as on her card. */}
            {!atChosenTime && (
            <View style={[s.availBadge, !(cleaner.onShift ?? cleaner.available) && s.availBadgeOff]}>
              <T style={[s.availBadgeText, !(cleaner.onShift ?? cleaner.available) && { color: '#fff' }]}>
                {(cleaner.onShift ?? cleaner.available) ? t.availNow
                  : cleaner.busyNow
                    ? (cleaner.busyUntil ? String((t as any).busyUntilBadge ?? 'תפוס כרגע · עד {time}').replace('{time}', cleaner.busyUntil) : ((t as any).busyNowBtn ?? 'תפוס כרגע'))
                    : t.notAvailNow}
              </T>
            </View>
            )}
            {/* The badge row -- verified / super cleaner / top rated -- used to
                sit here. Removed with the same badges on the card: they were
                awarded by thresholds this product does not explain anywhere, so
                a client could not tell what any of them meant or how a cleaner
                earned one. The rating, review count and price below say the same
                thing with numbers the client can check. */}
            <View style={s.statsRow}>
              {/* Nobody rated them yet: the card's "חדש", and that in words — not a dash and a zero (30.12.2026). */}
              {noReviews ? <>
                <View style={s.statBox}><T style={s.statVal} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{(t as any).newTag ?? 'חדש'}</T><T style={s.statLabel}>{t.ratingLabel}</T></View>
                <View style={s.statDivider} />
                <View style={[s.statBox, { justifyContent: 'center' }]}><T style={{ fontSize: 12, fontWeight: '700', color: '#fff', textAlign: 'center' }}>{(t as any).noReviewsYet ?? 'אין ביקורות עדיין'}</T></View>
              </> : <>
                <View style={s.statBox}><T style={s.statVal}>{shownRating(cleaner)}</T><T style={s.statLabel}>{t.ratingLabel}</T></View>
                <View style={s.statDivider} />
                <View style={s.statBox}><T style={s.statVal}>{cleaner.reviews}</T><T style={s.statLabel}>{t.reviewsSuffix}</T></View>
              </>}
              <View style={s.statDivider} />
              {/* No price set: a dash, never ₪0 (lib/providerPrice, 24.12.2026). */}
              <View style={s.statBox}><T style={s.statVal}>{shownPrice(cleaner) === null ? '—' : `₪${shownPrice(cleaner)}`}</T><T style={s.statLabel}>{shownPrice(cleaner) === null ? trNow('noPriceYet') : t.perHour}</T></View>
            </View>
            {/* The level, said in full: what it is and how it is earned — the
                badges removed above failed exactly there. */}
            {(() => {
              const lv = cleanerLevel(cleaner);
              if (!lv) return null;
              return (
                <T style={{ marginTop: 10, fontSize: 13, color: '#fff', textAlign: 'center', lineHeight: 19 }}>
                  {levelExplain(lv, trLang())}
                </T>
              );
            })()}
            {/* The mark of her card, with what it means under it (25.12.2026). */}
            {cleaner.identityVerified && (
              <T style={{ marginTop: 10, fontSize: 13, color: '#fff', textAlign: 'center', lineHeight: 19 }}>
                <T style={{ fontWeight: '800', color: '#fff' }}>{trNow('wordVerified')}</T>{' '}{trNow('idShownExplain')}
              </T>
            )}
          </View>
          {visitor ? (
            // In the bio's place: what comes after signing in (the website's line).
            <View
              onLayout={e => { reviewsY.current = e.nativeEvent.layout.y; }}
              style={{ marginHorizontal: 16, marginVertical: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#EAF3FC' }}>
              <T style={{ color: '#264A6E', fontSize: 14, fontWeight: '700', lineHeight: 20, textAlign: 'center' }}>
                {(t as any).guestMoreAfterLogin ?? 'את הביקורות והפרופיל המלא רואים אחרי כניסה'}
              </T>
            </View>
          ) : !!String(cleaner.bio || '').trim() && (
          // Her words whole, all 30 she may write, and no empty card when she wrote none, as on
          // the website (31.12.2026): they stopped after four lines, with no way to the rest.
          <View style={s.profileSection}>
            <T style={s.profileSectionTitle}>{t.aboutLabel}</T>
            <T style={s.profileBio}>
              {cleaner.bio
                ? cleaner.bio.split(/\s+/).slice(0, 30).join(' ') +
                  (cleaner.bio.split(/\s+/).length > 30 ? '...' : '')
                : ''}
            </T>
          </View>
          )}

          {/* Service details: where they are, whether they travel, how far,
              which languages they speak and which days they work. Each row is
              skipped when unset, so a sparse profile shows a short card rather
              than a column of "not specified". Mirrors the web's CleanerTraits. */}
          <CleanerTraitsSection cleaner={cleaner} s={s} t={t} />

          {/* Supplies badge */}
          {cleaner.bringSupplies !== null && cleaner.bringSupplies !== undefined && (
            <View style={s.profileSection}>
              <T style={s.profileSectionTitle}>{t.suppliesDisplay}</T>
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'center' }}>
                <View style={{ backgroundColor: cleaner.bringSupplies ? '#D1FAE5' : '#FEF3C7', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7, borderWidth: 1, borderColor: cleaner.bringSupplies ? '#6EE7B7' : '#FCD34D' }}>
                  <T style={{ fontSize: 14, fontWeight: '700', color: cleaner.bringSupplies ? '#065F46' : '#92400E' }}>
                    {cleaner.bringSupplies ? t.suppliesCleaner : t.suppliesClient}
                  </T>
                </View>
              </View>
            </View>
          )}

          {/* Phone */}
          {/* No number here, only where it will be (24.12.2026): it is given with an
              approved booking (lib/ContactLines). */}
          {!visitor && cleaner.isReal && (
            <View style={s.profileSection}>
              <T style={s.profileSectionTitle}>{t.phoneLabel}</T>
              <View style={[s.phonePill, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' }]}>
                <T style={[s.phonePillText, { color: TEXT.grey }]}>{(t as any).phoneInBooking}</T>
              </View>
            </View>
          )}

          <View style={s.profileSection}>
            <T style={s.profileSectionTitle}>{t.servicesLabel}</T>
            {/* תפריט אנכי במרווחים שווים — פירוט נפתח רק בלחיצה */}
            <View style={{ flexDirection: 'column', gap: 8, alignItems: 'stretch', width: '100%' }}>
              {cleaner.types.map((tp: string) => {
                const svcPrice = bookingRate(cleaner, [tp]);
                return (
                  // השירות בתחילת השורה והמחיר בסופה: מימין לשמאל בעברית ובערבית. האפליקציה
                  // לא מפעילה forceRTL, ושורה רגילה שמה את המחיר מימין.
                  <View key={tp} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, alignSelf: 'stretch' }}>
                    <View style={{ flex: 1 }}>
                      <ServiceInfoBtn
                        serviceKey={tp}
                        inlinePill
                        pillStyle={[s.servicePill, { alignSelf: 'stretch', justifyContent: 'center', paddingVertical: 11 }]}
                        pillTextStyle={s.servicePillText}
                        label={stripEmoji(t.types[tp] || tp)}
                      />
                    </View>
                    {svcPrice != null && (
                      <View style={{ backgroundColor: '#FFF4E5', borderWidth: 1, borderColor: '#FFD9A6', borderRadius: 9, paddingHorizontal: 9, paddingVertical: 9, minWidth: 58, alignItems: 'center' }}>
                        <T style={{ fontSize: 13, fontWeight: '800', color: TEXT.amber }}>₪{svcPrice}</T>
                        <T style={{ fontSize: 9, color: TEXT.amber }}>{(t as any).perHourShort ?? 'לשעה'}</T>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
          <View style={s.profileSection}>
            <T style={s.profileSectionTitle}>{(t as any).paymentMethodSection}</T>
            <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {cleaner.payment.map((p: string) => <View key={p} style={[s.payPill, p === 'paybox' && { flexDirection: 'row-reverse', alignItems: 'center', gap: 3 }]}><T style={s.payPillText}>{p === 'paybox' ? t.payPaybox : `${p === 'bit' ? t.payBit : p === 'cash' ? t.payCash : p === 'bank' ? t.payBank : p === 'card' ? t.payCard : p === 'kochavit' ? ((t as any).payKochavit ?? 'כוכבית') : p}`}</T></View>)}
            </View>
          </View>
          {!visitor && (
          <View style={s.profileSection} onLayout={e => { reviewsY.current = e.nativeEvent.layout.y; }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'center', marginBottom: 12, gap: 10 }}>
              <T style={s.profileSectionTitle}>{(t as any).reviewsLabel} ({cleaner.reviews || loadedReviews.length})</T>
            </View>
            <Stars rating={cleaner.rating} size={20} />
            {reviewsToShow.length === 0 && (
              <T style={{ marginTop: 8, fontSize: 13, color: C.textSub, textAlign: 'center' }}>
                {reviewsState === 'loading' ? (t as any).reviewsLoading : reviewsState === 'failed' ? (t as any).reviewsFailed : Number(cleaner.reviews) > 0 ? (t as any).reviewsNoText : (t as any).noReviewsYet}
              </T>
            )}
            {reviewsState === 'failed' && (
              <TouchableOpacity style={s.allReviewsBtn} onPress={() => setReviewsTry((n) => n + 1)} accessibilityRole="button">
                <T style={s.allReviewsBtnText}>{(t as any).tryAgainBtn}</T>
              </TouchableOpacity>
            )}
            {reviewsToShow.slice(0, 3).map((r: any, i: number) => {
              const rName = r.name || r.clientName || r.authorName || t.clientWord || 'לקוח';
              const rDate = reviewDate(r)?.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }) ?? '';
              return (
              <View key={i} style={[s.reviewCard, { marginTop: 10 }]}>
                <View style={s.reviewTop}>
                    <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <T style={s.reviewName}>{rName}</T>
                      {!!rDate && <T style={{ fontSize: 11, color: C.textSub }}>{rDate}</T>}
                    </View>
                    <Stars rating={r.stars} size={12} />
                  </View>
                </View>
                <T style={s.reviewText}>{r.text}</T>
                <ReportReview r={r} cleanerId={cleaner.id} cleanerName={cleaner.name || ''} />
              </View>
              );
            })}
            {reviewsToShow.length > 3 && (
              <TouchableOpacity style={s.allReviewsBtn} onPress={() => setShowReviews(true)}>
                {/* How many open, as on the website: stars without words are not among them (31.12.2026). */}
                <T style={s.allReviewsBtnText}>{t.allReviewsPrefix} ({reviewsToShow.length})</T>
              </TouchableOpacity>
            )}
          </View>
          )}

          {/* Portfolio gallery */}
          {!visitor && gallery.length > 0 && (
            <View style={s.profileSection}>
              <T style={s.profileSectionTitle}>{t.portfolioTitle}</T>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {gallery.map((uri: string, i: number) => (
                    <TouchableOpacity
                      key={i}
                      onPress={() => setPhotoAt(i)}
                      accessibilityRole="imagebutton"
                      accessibilityLabel={`${t.portfolioTitle} ${i + 1}/${gallery.length}`}
                    >
                      <Image
                        source={{ uri }}
                        style={{ width: 100, height: 100, borderRadius: 14 }}
                        contentFit="cover"
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}
        </ScrollView>
        {/* על אנדרואיד עם ניווט 3 כפתורים insets.bottom הוא 0, אז +6 בלבד הצמיד
            את הכפתורים לסרגל המערכת. Math.max מבטיח מרווח נשימה בכל מכשיר. */}
        {/* A provider and the management come here by a personal link, to look (1.1.2027):
            an order and a chat are a client's. */}
        {!viewOnly && <View style={[s.profileFooter, { paddingBottom: Math.max(insets.bottom, 12) + 10 }]}>
          {/* A visitor's ask opens over the profile, which stays (the website's). */}
          <TouchableOpacity style={s.footerChat} onPress={() => { if (!visitor) onClose(); onChat(cleaner); }}>
            <T style={s.footerChatText}>{t.chatBtn}</T>
          </TouchableOpacity>
          <TouchableOpacity
            style={s.footerBook}
            onPress={() => { if (!visitor) onClose(); onBook(cleaner); }}>
            {/* "Now" only while the badge above says she is at work now: outside
                today's hours she is still bookable, for later — and "לא זמין"
                over "הזמן עכשיו" contradicted itself (9.12.2026). With a day
                chosen on the "when" card it books that time: just "הזמן". */}
            <T style={s.footerBookText}>{atChosenTime ? t.bookBtnShort : cleaner.available
              ? ((cleaner.onShift ?? true) ? t.bookNowBtn : ((t as any).bookLaterBtn ?? 'הזמנה למועד אחר'))
              // In the middle of a job now: still bookable, for after it — the
              // form starts at her first free hour (Ofek, 17.12.2026). Switched off:
              // for another day, which the form opens on (1.1.2027).
              : ((t as any).bookLaterBtn ?? 'הזמנה למועד אחר')}</T>
          </TouchableOpacity>
        </View>}
    </AppWindow>
  );
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function Toast({ msg, visible, type = 'success' }: { msg: string; visible: boolean; type?: 'success' | 'error' | 'info' }) {
  const { isRTL } = useLanguage();
  const opacity = useAnimatedValue(0);
  const translateY = useAnimatedValue(20);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity,     { toValue: 1, duration: 280, useNativeDriver: true }),
        Animated.timing(translateY,  { toValue: 0, duration: 280, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(opacity,     { toValue: 0, duration: 220, useNativeDriver: true }),
        Animated.timing(translateY,  { toValue: 20, duration: 220, useNativeDriver: true }),
      ]).start();
    }
  }, [visible]);

  const bg = type === 'error' ? '#DC2626' : type === 'info' ? '#2563EB' : TEXT.green;

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', bottom: insets.bottom + 70, start: 20, end: 20, zIndex: 9999,
        backgroundColor: bg, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 18,
        flexDirection: 'row-reverse', alignItems: 'center', gap: 10, elevation: 12,
        shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10,
        opacity, transform: [{ translateY }],
      }}
    >
      <T style={{ flex: 1, fontSize: 14, fontWeight: '700', color: '#fff', textAlign: 'right' }}>{msg}</T>
    </Animated.View>
  );
}

// ─── Hourglass Animation ─────────────────────────────────────────────────────

// ─── Address Autocomplete (OpenStreetMap Nominatim — חינמי, ללא מפתח) ─────────
function AddressAutocomplete({ value, onChange, placeholder, onFocus, onBlur, onLayout, error }: {
  value: string; onChange: (v: string, chosen?: boolean) => void; placeholder?: string; onFocus?: () => void; onBlur?: () => void; onLayout?: (e: LayoutChangeEvent) => void; error?: boolean;
}) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  const s = createS(C);
  const acStyles = StyleSheet.create({
    dropdown:  { position: 'absolute', top: '100%', marginTop: 4, start: 0, end: 0, backgroundColor: C.white, borderRadius: 12, borderWidth: 1, borderColor: C.blueBorder, elevation: 8, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, zIndex: 9999 },
    row:       { paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.grayBg },
    main:      { fontSize: 14, fontWeight: '700', color: C.textDark, textAlign: 'right' },
    secondary: { fontSize: 12, color: C.textSub, textAlign: 'right', marginTop: 2 },
  });
  const [suggestions, setSuggestions] = useState<{ id: string; main: string; secondary: string }[]>([]);
  const [showSugg,    setShowSugg]    = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const askRef = useRef<AbortController | null>(null);
  // Android's Back shuts the keyboard and leaves the field focused: the list stayed over the
  // floor, the flat and the whole address, which nobody saw as he pressed "book" (31.12.2026).
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      askRef.current?.abort();
      setSuggestions([]); setShowSugg(false);
    });
    return () => sub.remove();
  }, []);

  const fetchSuggestions = (text: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    askRef.current?.abort();
    if (text.length < 2) { setSuggestions([]); setShowSugg(false); return; }
    const ask = askRef.current = new AbortController();
    debounceRef.current = setTimeout(async () => {
      const found = await suggestAddresses(text, ask.signal);
      if (ask.signal.aborted) return;
      setSuggestions(found.map((o, i) => ({ id: String(i), ...o })));
      setShowSugg(found.length > 0);
    }, 500);
  };

  const handleChange = (text: string) => {
    onChange(text);
    fetchSuggestions(text);
  };

  const select = (item: { main: string; secondary: string }) => {
    const full = item.secondary ? `${item.main}, ${item.secondary}` : item.main;
    onChange(full, true);
    askRef.current?.abort();
    setSuggestions([]); setShowSugg(false);
  };

  return (
    <View style={{ position: 'relative', zIndex: 999 }} onLayout={onLayout}>
      <TextInput
        style={[s.input, { textAlign: 'right' }, error && { borderColor: '#DC2626', borderWidth: 1.5 }]}
        accessibilityLabel={trNow('addressLabel')}
        placeholder={placeholder ?? trNow('addressPlaceholder')}
        placeholderTextColor={C.textSub}
        value={value}
        onChangeText={handleChange}
        onFocus={onFocus}
        // An answer still on its way does not open the list again once she has left it.
        onBlur={() => { onBlur?.(); setTimeout(() => { askRef.current?.abort(); setSuggestions([]); setShowSugg(false); }, 200); }}
      />
      {showSugg && suggestions.length > 0 && (
        <View style={acStyles.dropdown}>
          {suggestions.slice(0, 6).map(item => (
            <TouchableOpacity key={item.id} style={acStyles.row} onPress={() => select(item)}>
              <T style={acStyles.main}>{item.main}</T>
              {!!item.secondary && <T style={acStyles.secondary} numberOfLines={1}>{item.secondary}</T>}
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

// ─── Booking modal ───────────────────────────────────────────────────────────
// ─── Calendar Picker ─────────────────────────────────────────────────────────
// 'ar' and not 'ar-SA': that one titles these Gregorian weeks with a Hijri month.
const CAL_LOCALES: Record<string, string> = { he: 'he-IL', en: 'en-GB', ru: 'ru-RU', ar: 'ar-u-nu-latn', fr: 'fr-FR', hi: 'hi-IN', uk: 'uk-UA' };
const monthTitle = (year: number, month: number, lang: string) =>
  new Date(year, month, 1).toLocaleDateString(CAL_LOCALES[lang] || 'he-IL', { month: 'long', year: 'numeric' });

function CalendarPicker({ visible, value, onChange, onClose, minDate }: {
  visible: boolean; value: Date; onChange: (d: Date) => void; onClose: () => void;
  /** The first day on offer, when it is later than today: the home screen's
   *  "when" card leaves today out once no board hour is left in it (21.12.2026). */
  minDate?: Date;
}) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t, lang, isRTL, textScale } = useLanguage();
  const { width: winW } = useWindowDimensions();
  const today = israelNow(); today.setHours(0,0,0,0);
  const firstDay0 = minDate ? new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate()) : today;
  const firstOpen = firstDay0 > today ? firstDay0 : today;
  const [viewYear,  setViewYear]  = useState(value.getFullYear());
  const [viewMonth, setViewMonth] = useState(value.getMonth());
  // On the month of the day in the form, each time it opens: it kept the one it was first
  // drawn on, and on the first of the month every day in it had passed (31.12.2026).
  const [wasOpen, setWasOpen] = useState(visible);
  if (visible !== wasOpen) {
    setWasOpen(visible);
    if (visible) { setViewYear(value.getFullYear()); setViewMonth(value.getMonth()); }
  }

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(y => y - 1); }
    else setViewMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(y => y + 1); }
    else setViewMonth(m => m + 1);
  };

  // build grid
  const firstDay = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  // pad to full rows
  while (cells.length % 7 !== 0) cells.push(null);

  const selY = value.getFullYear(), selM = value.getMonth(), selD = value.getDate();

  // Larger text, or a narrow phone: the month over its two buttons. Between them it pushed
  // "Suivant" out of the window (31.12.2026). The website's .mcal-head does the same.
  const monthAbove = textScale * PixelRatio.getFontScale() > 1 || winW < 360;
  const month = (
    <T style={{ fontSize:17, fontWeight:'900', color:'#1E3A5F', textAlign: 'center', ...(monthAbove ? { width: '100%', marginBottom: 6 } : { flex: 1 }) }}>
      {monthTitle(viewYear, viewMonth, lang)}
    </T>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex:1, backgroundColor:'rgba(0,0,0,0.45)', justifyContent:'center', alignItems:'center', padding:20 }}>
        <TouchableOpacity style={{ position:'absolute', top:0, left:0, right:0, bottom:0 }} activeOpacity={1} onPress={onClose} />
        <View style={{ backgroundColor:'#fff', borderRadius:20, padding:20, width:'100%', maxWidth:360,
              shadowColor:'#000', shadowOpacity:0.2, shadowRadius:12, elevation:10 }}>

            {/* Header */}
            <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems:'center', justifyContent:'space-between', marginBottom:16 }}>
              {monthAbove && month}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={trNow('a11yPrev')} onPress={prevMonth} style={{ padding:8 }}>
                <T style={{ fontSize:14, color:'#2563EB', fontWeight:'800', textAlign: 'center' }}>{trNow('a11yPrev')}</T>
              </TouchableOpacity>
              {!monthAbove && month}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={trNow('a11yNext')} onPress={nextMonth} style={{ padding:8 }}>
                <T style={{ fontSize:14, color:'#2563EB', fontWeight:'800', textAlign: 'center' }}>{trNow('a11yNext')}</T>
              </TouchableOpacity>
            </View>

            {/* Day names */}
            <View style={{ flexDirection: 'row-reverse', marginBottom:6 }}>
              {((t as any).dayNamesShort as string[]).map((d, i) => (
                <View key={i} style={{ flex:1, alignItems:'center' }}>
                  <T style={{ fontSize:12, fontWeight:'700', color: TEXT.grey }}>{d}</T>
                </View>
              ))}
            </View>

            {/* Grid */}
            {Array.from({ length: cells.length / 7 }, (_, row) => (
              <View key={row} style={{ flexDirection: 'row-reverse', marginBottom:4 }}>
                {cells.slice(row * 7, row * 7 + 7).map((day, col) => {
                  if (!day) return <View key={col} style={{ flex:1 }} />;
                  const cellDate = new Date(viewYear, viewMonth, day);
                  cellDate.setHours(0,0,0,0);
                  const isPast     = cellDate < firstOpen;
                  const isSelected = day === selD && viewMonth === selM && viewYear === selY;
                  const isToday    = cellDate.getTime() === today.getTime();
                  return (
                    <TouchableOpacity key={col} disabled={isPast}
                      onPress={() => { onChange(new Date(viewYear, viewMonth, day)); onClose(); }}
                      style={{ flex:1, aspectRatio:1, alignItems:'center', justifyContent:'center',
                        borderRadius:100,
                        backgroundColor: isSelected ? '#2563EB' : isToday ? '#EFF6FF' : 'transparent' }}>
                      <T style={{ fontSize:14, fontWeight: isSelected || isToday ? '900' : '400',
                        color: isPast ? '#CBD5E1' : isSelected ? '#fff' : isToday ? '#2563EB' : '#1E3A5F', textAlign: 'center' }}>
                        {day}
                      </T>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}

            {/* Close */}
            <TouchableOpacity onPress={onClose}
              style={{ ...BTN, marginTop:14, backgroundColor:'#F1F5F9' }}>
              <T style={{ color: TEXT.grey, fontWeight:'700', textAlign: 'center' }}>{t.closeBtn}</T>
            </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}


// ─── Post Open Job (client) ───────────────────────────────────────────────────
// `editJob`: the client's own job on the board, not yet taken, to change. Saving
// replaces it — the old one is cancelled and the new one posted in one
// transaction — because the rules freeze a posted job's price and hours
// (bookingMoneyUnchanged) against tampering, and those are exactly what a
// client wants to change. A job a cleaner took meanwhile is not touched.
// כפתורי "עריכה" ו"ביטול" במסך "ממתינה לאישור": זה לצד זה, באותו גודל.
const pendingBtn = (bg: string, border: string) => ({
  flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
  borderRadius: 12, borderWidth: 1.5, backgroundColor: bg, borderColor: border,
} as const);

/**
 * "כמה חדרים בבית?" — four buttons in the three client forms (21.12.2026).
 * Picking one sets the hours to ROOM_HOURS; the client can still change them.
 * Optional: nothing waits for it. Shown only while the service asked is a
 * regular cleaning, or none is chosen yet (lib/rooms roomsApply).
 */
function RoomsRow({ value, onPick, accent }: { value: Rooms | null; onPick: (r: Rooms) => void; accent: string }) {
  const { lang } = useLanguage();
  const C = useAppColors();
  const w = roomsWords(lang);
  return (
    <View style={{ gap: 6 }}>
      <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, textAlign: 'right' }}>{w.question}</T>
      <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
        {ROOMS.map(r => {
          const on = value === r;
          return (
            // Pressable, not TouchableOpacity: picking one also sets the hours, and the
            // re-render left the chosen button stuck at its pressed opacity — faded,
            // white on pale (simulator, 21.12.2026).
            <Pressable key={r} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={w.tag(r)} onPress={() => onPick(r)}
              style={({ pressed }) => ({ flex: r === '5+' ? 1.35 : 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: 12, borderWidth: 1.5, borderColor: on ? accent : C.blueBorder, backgroundColor: on ? accent : C.white, opacity: pressed ? 0.75 : 1 })}>
              <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 14, fontWeight: '800', color: on ? '#fff' : C.textDark, textAlign: 'center' }}>{w.button(r)}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * One time, or the same provider every week or month — framed as its own
 * question in the post and booking forms (21.12.2026), in place of the bare
 * "תדירות" pills. The values written stay 'once' | 'weekly' | 'monthly'.
 */
function RecurBox({ value, onChange }: { value: string; onChange: (v: 'once' | 'weekly' | 'monthly') => void }) {
  const { t } = useLanguage();
  const C = useAppColors();
  const tt = t as any;
  const opts: ['once' | 'weekly' | 'monthly', string][] = [
    ['once', tt.recurBoxOnce ?? 'פעם אחת'], ['weekly', tt.recurBoxWeekly ?? 'כל שבוע'], ['monthly', tt.recurBoxMonthly ?? 'כל חודש'],
  ];
  return (
    <View style={{ gap: 8, borderRadius: 14, borderWidth: 1.5, borderColor: C.blue, backgroundColor: '#EAF3FC', padding: 10 }}>
      <View>
        <T style={{ fontSize: 15, fontWeight: '900', color: C.textDark, textAlign: 'right' }}>{tt.recurBoxTitle ?? 'פעם אחת או ניקיון קבוע?'}</T>
        <T style={{ fontSize: 12, color: C.textSub, textAlign: 'right', marginTop: 1 }}>{tt.recurBoxSub ?? 'בקבוע מגיע אותו נותן שירות, באותו יום ובאותה שעה'}</T>
      </View>
      <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
        {opts.map(([k, label]) => {
          const on = value === k;
          return (
            <TouchableOpacity key={k} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(k)}
              style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: 12, borderWidth: 1.5, borderColor: on ? C.blue : C.blueBorder, backgroundColor: on ? C.blue : C.white }}>
              <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 14, fontWeight: '800', color: on ? '#fff' : C.textDark, textAlign: 'center' }}>{label}</T>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

/** A day picked in the "when" card's calendar and its start, handed to the post form. */
type WhenPreset = { ymd: string; h: number; seq: number };
const ymdOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOfYmd = (ymd: string) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };

function PostJobModal({ visible, onClose, onPosted, editJob, openJobs, onEditJob, startAt, sameAs, addresses, providers }: {
  visible: boolean; onClose: () => void; onPosted?: (edited: boolean) => void; editJob?: any | null;
  /** The client's own jobs nobody has taken yet, listed here with an ✏️ each. */
  openJobs?: any[];
  /** Open one of them for editing; `fromForm` when this form is the one on screen. */
  onEditJob?: (id: string, fromForm?: boolean) => void;
  /** The day picked on the home screen's "when" card (21.12.2026) and its start
   *  hour: a new job opens on them, straight to the form, with the length
   *  worked out anew. The rest of an unfinished draft stays as the client left it. */
  startAt?: WhenPreset | null;
  /** A booking of his to put on the board again for another day (30.12.2026): its hour had
   *  passed when he asked for it to go up again, or the management called it off. The form
   *  opens on what it had, the day aside; it was empty. As on the website. */
  sameAs?: any | null;
  /** His saved addresses, the one a form opens on first (lib/useOrderAddresses). */
  addresses: OrderAddresses;
  /** The providers on his list, for what is usual to pay (lib/UsualPriceLine). */
  providers: readonly any[];
}) {
  const { t, lang, textScale } = useLanguage();
  const C = useAppColors();
  const insets = useSafeAreaInsets();
  // Editing starts from the job's own values. The modal is keyed per job
  // (see <PostJobModal key=…>), so these initialisers run for each one.
  // `editJob.again`: not an edit, but the same job as one that nobody took, on another day
  // (lib/jobNews jobAgainForm, 30.12.2026): it has no id, and is sent as a new job.
  const ej = editJob?.id || editJob?.again ? editJob : null;
  const editing = !!ej?.id;
  // The same job again, on another day: one of his to go up again (sameAs), or one
  // nobody took (`ej.again`, its day left blank). A new job on that one's own values;
  // what it does not say is filled from what is remembered (lib/orderMemory).
  const again = editing ? null : ej?.again ? ej : sameAs?.id ? sameAs : null;
  // Home closes this form and says so the moment the job is taken; a save still
  // in flight then must not say it a second time.
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const ejDate = (() => {
    const [y, m, d] = String(ej?.bookingDate || '').split('-').map(Number);
    return y && m && d ? new Date(y, m - 1, d) : null;
  })();
  // With its minutes: a job posted on the website, or reposted, may start on
  // the half hour, and an edit here saved 09:30 as 09:00. The stepper below
  // moves whole hours and keeps them.
  const ejHour = (() => {
    const [h, m] = String(ej?.startTime || '').split(':').map(Number);
    return ej && Number.isFinite(h) ? h + (Number.isFinite(m) ? m / 60 : 0) : NaN;
  })();
  const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
  // A new job on the kinds he sent last, a regular cleaning on a first order; the same job
  // again on its own (lib/orderMemory, 30.12.2026). Only what is said in this form is kept
  // here, so what is remembered still lights when it comes after the form has opened.
  const lastKinds = useOrderServices(visible);
  const [pickedTypes, setTypes] = useState<string[] | undefined>(() => (editing ? bookedTypes(ej) : undefined));
  const types = pickedTypes ?? (again ? repeatServices(bookedTypes(again), lastKinds, SERVICE_KEYS) : formServices(undefined, lastKinds));
  // 20:00, the latest start of any cleaning in both products (Ofek, 2.12.2026);
  // it was 22 here and 23:30 on the website.
  const POST_LAST_HOUR = 20;
  // ברירת מחדל: מסונכרן עם השעה הנוכחית (השעה הבאה), כדי שלא ייפול בעבר
  const defaultSlot = (() => {
    const n = israelNow(); const d = new Date(n);
    let h = n.getHours() + 1;
    // Tomorrow 08:00 once the next half-hour slot is past the last start: at
    // 20:00–22:59 it opened on today 21:00 or 22:00, clamped and in the past.
    const closed = Math.ceil((n.getHours() * 60 + n.getMinutes() + 30) / 30) * 30 / 60 > POST_LAST_HOUR;
    if (closed || h > POST_LAST_HOUR) { d.setDate(d.getDate() + 1); h = 8; }
    if (h < 6) h = 8;
    d.setHours(h, 0, 0, 0);
    return { d, h };
  })();
  // One of his to go up again: at its own hour, on the first day it is still ahead.
  // One nobody took: at its own hour too, and its day is for him to choose.
  const [slotAgain] = useState(() => (again && !ej ? sameHourNext(again.startTime, israelNow(), BOARD_FIRST_HOUR, POST_LAST_HOUR) : null));
  const [date, setDate]         = useState<Date>(() => {
    if (!ej?.again) return ejDate ?? (slotAgain ? dateOfYmd(slotAgain.ymd) : defaultSlot.d);
    const n = israelNow(); n.setDate(n.getDate() + 1); n.setHours(8, 0, 0, 0); return n; // where the calendar opens
  });
  // …and its day is for him to choose: none is filled in for him.
  const [dayMissing, setDayMissing] = useState(!!ej?.again);
  const [hour, setHour]         = useState(Number.isFinite(ejHour) ? ejHour : slotAgain?.h ?? defaultSlot.h);
  // "כמה חדרים בבית?" (21.12.2026): optional, an edited job starts from its own.
  // Only what was said in this form is kept; the rest follows the rooms the
  // client pressed last, in any of the three (lib/rooms formRooms, 23.12.2026).
  // `undefined` is "nothing said"; `null`, a job being edited that was sent without.
  const remembered = useHomeRooms(visible);
  const [pickedRooms, setPickedRooms] = useState<Rooms | null | undefined>(() => (editing ? roomsOf(ej.rooms) : roomsOf(again?.rooms) ?? undefined));
  const [pickedHours, setPickedHours] = useState<number | undefined>(() => (
    editing ? (Number(ej.hours) > 0 ? Number(ej.hours) : FORM_HOURS) : Number(again && termsBeforeExtension(again).hours) || undefined));
  const rooms = formRooms(pickedRooms, remembered);
  // Not said: from the rooms, and not past midnight (lib/whenDatePick).
  const hours = pickedHours ?? datePickStart({ lo: hour, hi: hour }, formHours(undefined, again ? rooms : remembered, types)).n;
  // The draft lives with the home screen, and its day and hour were those of the moment the
  // app came up: left open overnight, the form opened on yesterday and could not be sent
  // (31.12.2026). An hour that has passed as it opens, or a day that passes under it: the
  // first slot, as a new form's. An edited job says so instead, and keeps its own.
  const jobAt = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(hour), Math.round((hour % 1) * 60));
  const [wasVisible, setWasVisible] = useState(false);
  if (visible !== wasVisible) setWasVisible(visible);
  if (visible && !ej && (wasVisible ? ymdOf(date) < ymdOf(israelNow()) : jobAt <= israelNow())) {
    setDate(defaultSlot.d);
    setHour(defaultSlot.h);
  }
  // The card's choice, applied once per press of its send row — adjusted during
  // render, so the form never paints the draft's old day first.
  const [presetSeen, setPresetSeen] = useState(0);
  if (visible && !ej && startAt && startAt.seq !== presetSeen) {
    setPresetSeen(startAt.seq);
    setDate(dateOfYmd(startAt.ymd));
    setHour(startAt.h);
    setPickedHours(undefined); // the calendar asked for a day, not for a length
  }
  // A regular cleaning on the board too (Ofek, 17.12.2026): whoever takes it
  // and approves gets the whole series (lib/recurringSeries).
  const [jobRecurring, setJobRecurring] = useState<'once' | 'weekly' | 'monthly'>(
    ej?.recurring === 'weekly' || ej?.recurring === 'monthly' ? ej.recurring : 'once');
  // The address he ordered to last, else his primary one; the same job again on its own,
  // completed from the same door when it is not whole (lib/orderMemory). undefined: he has
  // not touched it. An answer that came late was written into the field (30.12.2026).
  const { rows: saved, reread: rereadSaved } = addresses;
  const [own, setOwn] = useState<{ uid: string; house: unknown; home: string } | null>(null);
  const opensOn = (): string => {
    // With none saved, the address or the town he signed up with.
    if (!again) return (saved && (saved[0]?.address || (own?.uid === auth.currentUser?.uid && own?.home))) || '';
    // On its way from that booking's private half, or it did not come (openSameJob): none,
    // and never another address in its place, which would pass for that booking's.
    if (again.place) return '';
    // Its own line word for word, while it is whole.
    if (again.address && !postAddressGap(again.address, CITY_COORDS)) return again.address;
    const was = addressParts(again.address || again.addrStreet, CITY_COORDS);
    return addressWhole(repeatAddress(was, (saved ?? []).map(a => rowParts(a, CITY_COORDS)), a => !postAddressGap(addressWhole(a), CITY_COORDS)));
  };
  const [typedCity, setCity]    = useState<string | undefined>(editing ? (ej.address || ej.addrCity || '') : undefined);
  const opens = opensOn();
  // Once he has seen it whole it stays, for as long as the form is open.
  const shown = useShown((visible && auth.currentUser?.uid) || '', opens, !postAddressGap(opens, CITY_COORDS));
  const city = typedCity ?? shown;
  // House or flat goes with the address: as that booking had it; as he said it the last time
  // he ordered there; as the address itself says; and then as his profile says of his home,
  // which stood first, and a job at his mother's flat went up as his own house (30.12.2026).
  // A new job always said "בית פרטי" once (25.11.2026).
  const houseOf = (line: string) => {
    const here = (saved ?? []).find(a => a.address === line);
    return here?.house ?? houseAt(here ? rowParts(here, CITY_COORDS) : addressParts(line, CITY_COORDS));
  };
  const [pickedPrivate, setIsPrivate] = useState<boolean | undefined>(undefined);
  // Said by anybody, or only what the form lights by itself? What was not said is not kept
  // and not passed on: "private house" nobody had pressed went to his next booking, which
  // was sent to a block of flats with no floor and no flat (30.12.2026).
  const jobLine = String(ej?.address || ej?.addrCity || again?.address || '');
  const saidAt = (line: string) => (line === jobLine ? houseSaidIn(ej ?? again) : undefined) ?? houseOf(line);
  const litAt = (line: string) => saidAt(line) ?? (again && (again.place || line === jobLine) ? again.isPrivateHouse ?? again.addrPrivate : undefined);
  // What was said of the address he began to write over stays lit while nothing is said of the
  // new one. It turned by itself to "private house", with the two buttons out of sight over
  // the keyboard, and the job went up so (31.12.2026).
  const [litThen, setLitThen] = useState<boolean | undefined>(undefined);
  const isPrivate = pickedPrivate ?? (editing ? ej.isPrivateHouse !== false : litAt(city) ?? litThen)
    ?? houseAt(null, own?.uid === auth.currentUser?.uid ? own?.house : undefined) ?? true;
  /** …at this address, of what is lit: undefined when nobody said it. */
  const houseSaid = (line: string, lit: boolean) => (saidAt(line) === lit ? lit : undefined);
  const [citySugg, setCitySugg] = useState<string[]>([]);
  // Chosen from the same row of amounts as an urgent request, not typed. The
  // free-text field took 0, 5 or 99999, and blank posted a job with no price.
  // A new job starts at what he offered last, ₪80 on a first one. An edited one starts at
  // its own price — and one posted without a price starts with none chosen, to be picked
  // before saving: it used to come back as ₪80 without the client having chosen that.
  const lastPrice = useOrderPrice(visible);
  const [pickedBudget, setBudget] = useState<number | undefined>(
    editing ? (Number(ej.pricePerHour) > 0 ? Number(ej.pricePerHour) : 0) : Number(again?.pricePerHour) > 0 ? Number(again.pricePerHour) : undefined);
  const budget = formPrice(pickedBudget, lastPrice);
  // One of his to go up again: only the notes that were on the board; its private ones
  // are not for everybody. One nobody took opens on its own, and those that were kept
  // private stay so (publicNotes, below).
  const [notes, setNotes]       = useState<string>(ej?.notes || again?.publicNotes || '');
  const [photos, setPhotos]     = useState<string[]>(jobPhotosOf((ej ?? again)?.photos));   // base64 (data URIs) — עד 3
  const [photoBusy, setPhotoBusy] = useState(false);   // a photo still being picked/compressed
  const [busy, setBusy]         = useState(false);
  // The service types are laid out open (Ofek, 22.12.2026: all ten to choose
  // from at a glance); the head row still folds them away.
  const [svcOpen, setSvcOpen]   = useState(true);    // רשימת סוגי הניקיון
  const [jobsOpen, setJobsOpen] = useState(false);   // המודעות שכבר פורסמו
  const [tried, setTried]       = useState(false);   // נלחץ "פרסם" על טופס חסר
  const formScrollRef = useRef<ScrollView>(null);
  // חוזרים לכפתור בזמן שמודעה עדיין מחכה לנותן שירות: קודם אומרים את זה, עם
  // ✏️ וביטול — ולא טופס ריק. בכל פתיחה מחדש, ואף פעם לא בעריכה.
  // מחושב בכל רינדור ולא פעם אחת בפתיחה: אחרת הטופס הבזיק לרגע לפני מסך ההמתנה.
  const [wantsAnother, setWantsAnother] = useState(false);
  const [, setPressCount] = useState(0);
  const [cancellingId, setCancellingId] = useState('');
  // מתאפס בפתיחה ולא בסגירה: אחרת החלון הראה את מסך ההמתנה בזמן שהוא יורד.
  // The service types open again on every opening (22.12.2026), even if they
  // were folded away last time: the form is kept between openings.
  useLayoutEffect(() => { if (visible) { setWantsAnother(false); setSvcOpen(true); } }, [visible]);
  // Sent from the card's "תאריך אחר" (a day picked in its calendar, since
  // 22.12.2026): the client asked for a new job, so the form opens even while
  // others wait — the waiting line on the home screen is the way to those
  // (21.12.2026).
  const pendingNow = !ej && !startAt && !again && !wantsAnother && (openJobs?.length ?? 0) > 0;
  const cancelOpenJob = async (j: any) => {
    if (cancellingId) return;
    setCancellingId(j.id);
    try {
      await removeOwnOpenJob(j.id);
      // האחרונה בוטלה — אין מה שמחכה, חוזרים למסך הראשי.
      if ((openJobs?.length ?? 0) <= 1) onClose();
    } catch (err: any) {
      if (err?.message === 'JOB_TAKEN') {
        Alert.alert('', (t as any).jobEditTakenMsg ?? 'נותן שירות כבר לקח את העבודה. אפשר לבטל אותה מהפרופיל.');
        return;
      }
      logError('home:cancelOpenJob', err);
      const why = notSavedText(err);
      Alert.alert(why ? '' : t.error, why ? trNow(why) : (t as any).errGeneric ?? 'שגיאה — נסה שוב');
    } finally {
      setCancellingId('');
    }
  };
  // עם מה שכבר נבחר: במודעה ישנה יכול להיות סוג שכבר לא ברשימה, והוא חייב להישאר
  // ניתן להסרה.
  const svcKeys = [...new Set([...Object.keys(SERVICE_DESCRIPTIONS), ...types])];
  const cityYRef = useRef(0);
  const svcYRef = useRef(0);
  const formKeys = useFieldOnTop(formScrollRef, visible);

  // עריכה: הכתובת המלאה וההערות נטענו לפני שהטופס נפתח (editJobId).
  // The same job again may lack an address, or whether it is a house: those are asked.
  const ejId = editing ? ej.id : undefined;

  // מהפרופיל שלו: בית או דירה, והכתובת או העיר שמההרשמה למי שאין לו כתובת שמורה.
  useEffect(() => {
    const uid = auth.currentUser?.uid || '';
    if (!visible || ejId || !uid) return;
    fetchOwnProfile(uid)
      .then((d: any) => setOwn({ uid, house: d?.isPrivate ?? d?.isPrivateHouse, home: String(d?.address || d?.cleanerAddress || d?.city || '') }))
      .catch(() => {});
  }, [visible, ejId]);

  // השלמת ערים — מתוך רשימת הערים המובנית
  // Only the town of the address: a street already typed stays (24.12.2026,
  // when the street became required), and a town is found by any of its names
  // and spellings (lib/search suggestTowns), each offered once.
  const computeCitySugg = (txt: string) => {
    if (typedCity === undefined) setLitThen(litAt(city));
    setCity(txt);
    setCitySugg(suggestTowns(townTyped(txt).tail, CITY_COORDS));
  };
  const pickCity = (c: string) => {
    const head = townTyped(city).head.trim();
    setCity(head ? `${head}, ${c}` : c);
    setCitySugg([]);
  };
  const toggle = (k: string) => setTypes(types.includes(k) ? types.filter(x => x !== k) : [...types, k]);
  // אי אפשר לפרסם לתאריך/שעה שכבר עברו (היום ושעה שחלפה)
  const jobInPast = () => {
    const n = israelNow();
    const dOnly = new Date(date); dOnly.setHours(0, 0, 0, 0);
    const tOnly = new Date(n);    tOnly.setHours(0, 0, 0, 0);
    if (dOnly.getTime() < tOnly.getTime()) return true;
    if (dOnly.getTime() !== tOnly.getTime()) return false;
    // With the minutes: an edited job may start on the half hour, and 10:30
    // has passed at 10:40 though its hour has not.
    return hour <= n.getHours() + n.getMinutes() / 60;
  };
  const isPastJob = jobInPast();
  // The town is all a board job shows of its address; a saved address with
  // none ("הרצל 5, קומה 2") went up with no place at all (12.12.2026). A town
  // alone went up too, and whoever took the job got no street to go to
  // (24.12.2026): the same check as on the website, for an edit as well.
  const postGap = postAddressGap(city, CITY_COORDS);
  const valid = types.length > 0 && !postGap && !isPastJob && budget > 0 && !dayMissing;
  // מה חסר נאמר רק אחרי לחיצה על "פרסם", במקום אחד ליד הכפתור. אזהרה ליד כל שדה
  // הופיעה עוד לפני שנגעו בטופס, והכפתור היה אפור בלי להסביר למה.
  const missing = types.length === 0 ? ((t as any).pickServiceHint ?? 'יש לבחור לפחות סוג ניקיון אחד')
    : dayMissing ? ((t as any).selectDate ?? 'בחר תאריך')
    : city.trim().length < 2 ? ((t as any).pickCityHint ?? 'יש להזין עיר')
    : postGap ? trNow(ADDRESS_GAP_TEXT[postGap])
    : budget <= 0 ? ((t as any).pickBudgetNote ?? 'בחר/י מחיר לשעה')
    : '';

  const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  // התאריך: שדה אחד, ולחיצה פותחת את החודש שלו בלוח שנה (CalendarPicker). השעה
  // על − / + כמו ב"ניקיון דחוף".
  const dayOffset = (() => {
    const a = new Date(date); a.setHours(0, 0, 0, 0);
    const b = israelNow(); b.setHours(0, 0, 0, 0);
    return Math.round((a.getTime() - b.getTime()) / 86400000);
  })();
  const postTodayClosed = urgentFirstSlot(israelNow(), 30) > POST_LAST_HOUR;
  const postMinHour = dayOffset === 0 ? Math.min(POST_LAST_HOUR, urgentFirstSlot(israelNow(), 30)) : 6;
  // רק כשהיום משתנה. בפתיחת עריכה זה הזיז בשקט את שעת העבודה, גם למי שרק תיקן
  // הערה, ומודעה שהשעה שלה עברה קפצה קדימה בלי שהאזהרה תופיע.
  const clampedDayRef = useRef(dateStr);
  useEffect(() => {
    if (ej && clampedDayRef.current === dateStr) return;
    clampedDayRef.current = dateStr;
    if (hour < postMinHour) setHour(postMinHour);
    else if (hour > POST_LAST_HOUR) setHour(POST_LAST_HOUR);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateStr]);
  const [calOpen, setCalOpen] = useState(false);
  const dayLocale = CAL_LOCALES[lang] || 'he-IL';
  // What the presses of this edit sent, in their order: the id of the job each one
  // makes, and that job. One no answer came to may stand there (24.12.2026).
  const editsSent = useRef<{ id: string; job: string }[]>([]);

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    // המודעה מופיעה ברשימה מקומית עוד לפני שהכתיבה נגמרה, ובלי זה הטופס התחלף
    // למסך ההמתנה באמצע הפרסום.
    setWantsAnother(true);
    try {
      const uid = auth.currentUser?.uid || '';
      const startStr = hhmm(hour);
      // מניעת פרסום כפול — כולל בקשה דחופה קיימת לאותו תאריך+שעה
      const clash = await clashingRequests(uid, dateStr, startStr, hours, editJob?.id ? [editJob.id, ...editsSent.current.map(x => x.id)] : []);
      if (clash.length) {
        setBusy(false);
        Alert.alert('', clashText(clash));
        return;
      }
      // The first name alone, whatever is saved: every provider reads the board (lib/firstName).
      let clientName = firstNameOf(auth.currentUser?.displayName) || 'לקוח';   // stored so for no name; lib/docShape reads it as none
      try { clientName = firstNameOf((await getDoc(doc(db, 'users', uid))).data()?.name) || clientName; } catch (_) {}
      // עבודה על הלוח קריאה לכל מחובר — זה מה שלוח הוא — וחוקי Firestore לא
      // יכולים להסתיר שדה בודד. לכן הכתובת המדויקת וההערות של הלקוח יורדות
      // ל-bookings/{id}/private, וכאן נשאר רק מה שמנקה צריכה כדי להחליט.
      // One batch: written apart, a failed second write left the job live on
      // the board with no address at all, and nothing to heal it.
      const jobRef = doc(collection(db, 'bookings'));
      const said = jobNotesSaved(notes, ej);
      // A flat that stayed lit is kept as he sent it: the next form opens on it.
      const house = pickedPrivate ?? houseSaid(city, isPrivate) ?? (litThen === false && !isPrivate ? false : undefined);
      const jobDoc = {
        open: true, cleanerId: '', clientUid: uid, clientName,
        origin: 'open',
        serviceTypes: types, serviceType: types.join(' + '),
        hours, isPrivateHouse: isPrivate,
        // It was said, so booked again of one provider it is not asked (lib/orderMemory houseSaidIn).
        ...(house ? { addrPrivate: true } : {}),
        ...roomsField(rooms, types),
        // העיר בלבד. השדה הזה יושב על מסמך הלוח הציבורי, והקלט ממולא מראש
        // מכתובת שמורה מלאה — רחוב, עיר, קומה, דירה. ראה lib/cityFromAddress:
        // "שדרות ירושלים 5, חריש" פורסם בירושלים, והמנקות בחריש לא ראו אותו.
        addrCity: cityFromAddress(city, CITY_COORDS),
        // What the providers' distance is measured from: the street, as an urgent
        // request's, and rounded as there (1.1.2027). Never waited for past that.
        ...(await boardPlace({ address: city }, ej ?? again)),
        pricePerHour: budget,
        total: jobTotal(budget, hours),
        photos,
        // The notes, for the cleaners deciding whether to take it: the form tells
        // the client they are visible to all. A copy — the private half keeps its own.
        // Not the notes a job keeps private: editing its hour must not publish them
        // (lib/jobNews).
        ...(said.publicNotes ? { publicNotes: said.publicNotes } : {}),
        // An edited job keeps its payment method (a repost may carry bit/paybox).
        payment: (ej ?? again)?.payment || 'cash', paymentStatus: awaitingState((ej ?? again)?.payment), status: 'pending',
        bookingDate: dateStr, startTime: startStr,
        recurring: jobRecurring, recurringDates: [], createdAt: new Date().toISOString(),
        // The one nobody took that this is a copy of: its alert and its card lead here from now on (lib/jobNews).
        ...(ej?.again || ej?.againOf ? { againOf: String(ej.again || ej.againOf) } : {}),
      };
      // The phone too: the cleaner who takes the job reads it from here, not from
      // a profile everyone can read. See lib/privateProfile.
      const details = { address: city.trim(), notes: said.notes, phone: await ownPhone(uid) };
      const detailsRef = doc(db, 'bookings', jobRef.id, 'private', 'details');
      let postedId = jobRef.id;
      if (editJob?.id) {
        const sent = editsSent.current;
        // (The map may answer one press and not the next: it is the same job.)
        const job = JSON.stringify([{ ...jobDoc, createdAt: '', lat: 0, lng: 0 }, details]);
        const nth = sent.push({ id: jobRef.id, job }) - 1;
        await within(SAVE_WAIT_MS, runTransaction(db, async (tx) => {
          let oldRef = doc(db, 'bookings', editJob.id);
          let d: any = (await tx.get(oldRef)).data();
          // Saved by this very press, its answer lost, or by one before it that said
          // "no connection": then the job that one made is the one to change now — or
          // it is this very job, and there is nothing to do. It was read as "a provider
          // took it", or as saved with the new hour never written. (Past this press:
          // one after it has gone further.)
          for (let n = 0; (n = sent.findIndex(x => x.id === d?.replacedBy)) >= 0;) {
            if (n >= nth || sent[n].job === job) { postedId = sent[n].id; return; }
            oldRef = doc(db, 'bookings', sent[n].id);
            d = (await tx.get(oldRef)).data();
          }
          if (!d || d.cleanerId || d.open !== true || d.status !== 'pending') throw new Error('JOB_TAKEN');
          postedId = jobRef.id;
          tx.set(jobRef, jobDoc);
          tx.set(detailsRef, details);
          // `replacedBy`: an edit, not a cancellation — the client's list hides it.
          tx.update(oldRef, { status: 'cancelled', cancelledBy: 'client', cancelledAt: new Date().toISOString(), replacedBy: jobRef.id });
        }));
      } else {
        const jobBatch = writeBatch(db);
        jobBatch.set(jobRef, jobDoc);
        jobBatch.set(detailsRef, details);
        // Said when it waits for a connection; the form stays shut till the answer.
        await keepUnsent({ uid, path: 'bookings', id: jobRef.id, name: '', date: dateStr, time: startStr });
        await withSlowNotice(SAVE_WAIT_MS, jobBatch.commit(), () => Alert.alert('', trNow('bookNoNet')))
          .finally(() => dropUnsent(jobRef.id));
      }
      // It is on the board: the server rings the providers it suits (worker/notify.js
      // open_job, 30.12.2026). Not waited for: one it was not told of it finds by itself.
      void notify({ event: 'open_job', bookingId: postedId });
      // …and what the next order opens on; of a correction, only what it changed.
      const now = { address: city.trim(), house, price: budget, services: types };
      rememberOrder(!editing ? now : changedInEdit(now, {
        address: jobLine, house: houseSaid(jobLine, ej.isPrivateHouse !== false), price: Number(ej.pricePerHour) || 0, services: bookedTypes(ej),
      }));
      upsertAddress(city.trim()).then(rereadSaved).catch(() => {});   // שמור את הכתובת למילוי אוטומטי בפעם הבאה
      onPosted?.(!!editJob?.id);
      // נשלח: חזרה למסך הראשי, בלי חלון נוסף. לחיצה חוזרת על "ניקיון בזמן שלך"
      // מראה את המודעה ממתינה, עם ✏️ וביטול, כל עוד אף נותן שירות לא לקח אותה.
      onClose();
      setTypes(undefined); setCity(undefined); setIsPrivate(undefined); setLitThen(undefined); setCitySugg([]); setBudget(undefined); setNotes(''); setPhotos([]);
      setPickedRooms(undefined); setPickedHours(undefined);
      setSvcOpen(true); setTried(false);
    } catch (err: any) {
      if (err?.message === 'JOB_TAKEN') {
        if (visibleRef.current) Alert.alert('', (t as any).jobEditTakenMsg ?? 'נותן שירות כבר לקח את העבודה ולכן אי אפשר לערוך אותה. אפשר לדבר איתו בצ\'אט או לבטל את ההזמנה.');
        onClose();
        return;
      }
      logError('home:postJob', err);
      const why = notSavedText(err);
      Alert.alert(why ? '' : t.error, why ? trNow(why) : (t as any).jobPostError ?? 'שגיאה בפרסום העבודה — נסה שוב');
    } finally { setBusy(false); }
  };

  const pressPublish = () => {
    // שוב מול השעון: טופס שנשאר פתוח עובר את השעה שנבחרה בלי שום רינדור.
    if (valid && !jobInPast()) { submit(); return; }
    setTried(true);
    setPressCount(n => n + 1);   // השעה עברה בלי רינדור: בלי זה הכפתור לא ענה כלום
    // The list may have been folded away, so nobody saw it was missing. To
    // the field itself, not the top: since 22.12.2026 the day and the hours
    // sit above it.
    if (types.length === 0) { setSvcOpen(true); formScrollRef.current?.scrollTo({ y: Math.max(0, svcYRef.current - 8), animated: true }); }
    else if (postGap) revealCity();
  };

  // עיר והערות הם שדות הכתיבה, ושניהם בתחתית הטופס: בלי זה המקלדת עלתה והשדה
  // נשאר מוסתר מתחת לכפתור הקבוע. לעיר גוללים אליה, כי במסך קטן סוף הטופס רחוק
  // ממנה יותר מהמקום שנשאר מעל המקלדת.
  const revealNotes = () => { setTimeout(() => formScrollRef.current?.scrollToEnd({ animated: true }), 300); };
  const revealCity = () => formKeys.show(() => cityYRef.current);

  const fieldLabel = { fontSize: 13, fontWeight: '700', color: C.textDark, textAlign: 'right' } as const;

  // Closed by hand with something changed in it: asked first (lib/leaveAsk, 31.12.2026). One
  // on its way is not asked about, nor the list of those that wait.
  const { by, leave } = useLeaveAsk(visible && !pendingNow ? 'open' : '', () => JSON.stringify([
    [...types].sort(), rooms, hours, dayMissing || dateStr, hour, jobRecurring, budget, isPrivate, city.trim(), notes.trim(), photos]));
  // A new one is not lost: it stands here as he left it for the next opening, and "leave
  // without saving?" was not true of it (1.1.2027). An edit, and the same job again, are.
  const askClose = () => (busy || (!ej && !again) ? onClose() : leave(onClose));

  return (
    <AppWindow visible={visible} onRequestClose={askClose} color={C.bluePale}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.blueDark, padding: 16 }}>
          <HeaderButton label={trNow('closeBtn')} onPress={askClose} />
          <T style={{ fontSize: 17, fontWeight: '900', color: '#fff', flex: 1, marginHorizontal: 8, textAlign: 'center' }} numberOfLines={2}>{editJob?.id ? `${(t as any).editJobTitle ?? 'עריכת מודעה'}` : `${(t as any).postJobTitle ?? 'פרסם עבודה פתוחה'}`}</T>
          <View style={{ width: 72 }} />
        </View>
        {/* הפער נמדד: ה-pageSheet מתחיל מתחת לשורת המצב, ובלעדיו המקלדת מכסה את
            הכפתור הקבוע שבתחתית. */}
        {pendingNow ? (
          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
            <View style={{ backgroundColor: C.white, borderRadius: 20, padding: 20, alignItems: 'center', gap: 12, borderWidth: 2, borderColor: C.blue }}>
              <T style={{ fontSize: 18, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>{(t as any).jobWaitingMsg ?? 'המודעה ממתינה לאישור נותן שירות'}</T>
              {openJobs!.map(j => (
                <View key={j.id} style={{ alignSelf: 'stretch', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: C.blueBorder, backgroundColor: C.bluePale }}>
                  <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, textAlign: 'right' }}>
                    {formatJobDate(String(j.bookingDate || ''))}{j.startTime ? ` ${(t as any).atHour ?? 'בשעה'} ${j.startTime}` : ''}
                  </T>
                  <T style={{ fontSize: 12, color: C.textSub, textAlign: 'right' }} numberOfLines={1}>
                    {String(j.serviceType || '').split(' + ').filter(Boolean).map((st: string) => stripEmoji(String(t.types[st] || st))).join(', ')}
                    {j.addrCity ? ` · ${cityOf(t, j.addrCity)}` : ''}
                  </T>
                  <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
                    <TouchableOpacity accessibilityRole="button" disabled={!!cancellingId} onPress={() => onEditJob?.(j.id, true)} style={pendingBtn('#EFF6FF', C.blue)}>
                      <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 14, fontWeight: '800', color: C.blue, textAlign: 'center' }}>{(t as any).urgentEditBtn ?? 'עריכת הבקשה'}</T>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" disabled={!!cancellingId} onPress={() => cancelOpenJob(j)} style={pendingBtn('#FEE2E2', '#FCA5A5')}>
                      <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 14, fontWeight: '800', color: TEXT.red, textAlign: 'center' }}>{cancellingId === j.id ? '…' : t.urgentCancelBtn}</T>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
              <TouchableOpacity accessibilityRole="button" onPress={() => setWantsAnother(true)} style={{ paddingVertical: 8 }}>
                <T style={{ fontSize: 14, fontWeight: '800', color: C.blue, textAlign: 'center' }}>+ {(t as any).postAnotherJob ?? 'פרסום עבודה נוספת'}</T>
              </TouchableOpacity>
            </View>
          </ScrollView>
        ) : (
        <WindowKeys style={{ flex: 1 }} behavior="padding">
        {/* Not 'height' on Android: turned while the keyboard is up, it swung without end (31.12.2026). */}
        <ScrollView ref={formScrollRef} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
          {/* Its hour came and nobody took it: the same job, with only the day to choose. */}
          {!!ej?.again && (
            <View accessibilityLiveRegion="polite" style={{ backgroundColor: '#EEF2FF', borderWidth: 1, borderColor: '#C7D2FE', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
              <T style={{ fontSize: 13, color: '#3730A3', lineHeight: 20, textAlign: 'right' }}>{trNow('jobNobodyTook')}</T>
            </View>
          )}

          {/* תאריך, שעה ומספר שעות — שורה אחת. התאריך פותח את החודש בלוח שנה.
              The first thing in the form (Ofek, 22.12.2026): the day is what
              the client came with, and the "when" card's words name the hour
              and the length — "שעת התחלה", "כמה שעות". The three boxes on one line
              also where a long label is drawn smaller (French, large text). */}
          <View style={{ flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 8 }}>
            <View style={{ flex: 1.3, gap: 6 }}>
              <T style={fieldLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{(t as any).dateLabel ?? 'תאריך'}</T>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={(t as any).selectDate ?? 'בחר תאריך'} onPress={() => setCalOpen(true)}
                style={{ minHeight: 46, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingHorizontal: 8, backgroundColor: isPastJob ? '#FEF2F2' : C.white, borderRadius: 12, borderWidth: 1.5, borderColor: isPastJob ? '#DC2626' : tried && dayMissing ? '#B45309' : C.blueBorder }}>
                <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2} style={{ flexShrink: 1, fontSize: 13, fontWeight: '800', color: isPastJob ? TEXT.red : C.textDark }}>
                  {dayMissing ? ((t as any).selectDate ?? 'בחר תאריך') : `${date.toLocaleDateString(dayLocale, { weekday: 'short' })} ${date.getDate()}.${date.getMonth() + 1}`}
                </T>
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1.25, gap: 6 }}>
              <T style={fieldLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{(t as any).whenStartLbl ?? 'שעת התחלה'}</T>
              <TimeWheelPicker compact accent={C.blue} value={hour} onChange={by(setHour)} minHour={postMinHour} maxHour={POST_LAST_HOUR} />
            </View>
            <View style={{ flex: 0.9, gap: 6 }}>
              <T style={fieldLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{(t as any).whenLenLbl ?? 'כמה שעות'}</T>
              <HoursWheelPicker compact accent={C.blue} value={hours} onChange={by(setPickedHours)} values={[...new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, hours])].sort((x, y) => x - y)} />
            </View>
          </View>

          <QuietNote day={dayMissing ? '' : dateStr} />

          {/* המודעות שהלקוח כבר פרסם ועוד לא נלקחו — עם ✏️ לכל אחת. בלי זה
              כפתור העריכה היה רק בכרטיס ההזמנה בפרופיל, ומי שחזר לכאן כדי
              לתקן מודעה מצא טופס ריק. שורה אחת שנפתחת, כדי לא לדחוף את הטופס. */}
          {!ej && (openJobs?.length ?? 0) > 0 && (
            <View style={{ backgroundColor: C.white, borderRadius: 12, borderWidth: 1, borderColor: C.blueBorder }}>
              <TouchableOpacity
                onPress={() => setJobsOpen(o => !o)}
                accessibilityRole="button"
                accessibilityState={{ expanded: jobsOpen }}
                style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10 }}
              >
                {/* What it lists by name (22.12.2026): the client's own jobs still
                    waiting — "הזמנות קודמות" read as past bookings. The home
                    screen's waiting line says the same. */}
                <T style={{ ...fieldLabel, flexShrink: 1 }}>
                  {openJobs!.length === 1
                    ? ((t as any).whenJobsWaitOne ?? 'עבודה שפרסמת ממתינה לנותן שירות')
                    : String((t as any).whenJobsWaitMany ?? '{n} עבודות שפרסמת ממתינות').replace('{n}', String(openJobs!.length))}
                </T>
              </TouchableOpacity>
              {jobsOpen && (
                <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 10 }}>
                  {openJobs!.map(j => (
                    <View key={j.id} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, textAlign: 'right' }}>
                          {formatJobDate(String(j.bookingDate || ''))}{j.startTime ? ` ${(t as any).atHour ?? 'בשעה'} ${j.startTime}` : ''}
                        </T>
                        <T style={{ fontSize: 12, color: C.textSub, textAlign: 'right' }} numberOfLines={1}>
                          {String(j.serviceType || '').split(' + ').filter(Boolean).map((st: string) => String(t.types[st] || st)).join(', ')}
                          {j.addrCity ? ` · ${cityOf(t, j.addrCity)}` : ''}
                        </T>
                      </View>
                      <TouchableOpacity
                        onPress={() => onEditJob?.(j.id, true)}
                        accessibilityRole="button"
                        style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5, borderColor: C.blue, backgroundColor: C.white }}
                      >
                        <T style={{ fontSize: 13, fontWeight: '800', color: C.blue, textAlign: 'center' }}>{(t as any).editShortBtn ?? 'עריכה'}</T>
                      </TouchableOpacity>
                    </View>
                  ))}
                  <T style={{ fontSize: 11, color: C.textSub, textAlign: 'right' }}>{(t as any).myOpenJobsHint ?? 'אפשר לערוך מודעה כל עוד אף נותן שירות לא לקח אותה.'}</T>
                </View>
              )}
            </View>
          )}

          {/* סוג ניקיון — שורה אחת שנפתחת. אפשר לבחור כמה, אז היא נשארת פתוחה */}
          <View style={{ gap: 6 }} onLayout={e => { svcYRef.current = e.nativeEvent.layout.y; }}>
            <T style={fieldLabel}>{(t as any).serviceTypeLabel ?? 'סוג ניקיון'}</T>
            <TouchableOpacity
              onPress={() => setSvcOpen(o => !o)}
              accessibilityRole="button"
              accessibilityState={{ expanded: svcOpen }}
              style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, minHeight: 46, backgroundColor: C.white, borderRadius: 12, borderWidth: 1.5, borderColor: tried && types.length === 0 ? '#B45309' : C.blueBorder, paddingHorizontal: 12 }}
            >
              <T numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: types.length ? '700' : '400', color: types.length ? C.textDark : C.textSub, textAlign: 'right' }}>
                {types.length ? types.map(k => stripEmoji(String(t.types[k] || k))).join(', ') : ((t as any).pickServicePh ?? 'בחר/י סוג ניקיון')}
              </T>
            </TouchableOpacity>
            {svcOpen && (
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 }}>
                {svcKeys.map(k => {
                  const on = types.includes(k);
                  return (
                    <TouchableOpacity
                      key={k}
                      onPress={by(() => toggle(k))}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      style={{ width: '48.5%', minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, borderRadius: 12, borderWidth: 1.5, borderColor: on ? C.blue : C.blueBorder, backgroundColor: on ? C.blue : C.white }}
                    >
                      <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 13, fontWeight: '700', color: on ? '#fff' : C.textDark, textAlign: 'center' }}>{stripEmoji(String(t.types[k] || k))}</T>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>

          {/* כמה חדרים — fills the hours on the top row (since 22.12.2026 the day
              and the hours sit above the service types); optional (21.12.2026). */}
          {roomsApply(types) && <RoomsRow value={rooms} accent={C.blue} onPick={by((r: Rooms) => { setPickedRooms(r); setPickedHours(ROOM_HOURS[r]); rememberRooms(r); })} />}

          {/* תדירות — ניקיון קבוע גם בלוח (17.12.2026), as its own framed
              question since 21.12.2026 (RecurBox). */}
          <View style={{ gap: 6 }}>
            <RecurBox value={jobRecurring} onChange={by(setJobRecurring)} />
            {jobRecurring !== 'once' && (
              <SeriesPreview date={dayMissing ? '' : dateStr} startTime={hhmm(hour)} hours={hours} recurring={jobRecurring} />
            )}
          </View>

          {/* המחיר לשעה — אותה בחירה כמו בבקשה דחופה */}
          <View style={{ gap: 6 }}>
            <T style={fieldLabel}>{(t as any).urgentMaxPriceLabel ?? 'המחיר לשעה שתשלמו'}</T>
            <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
              {priceChips(budget).map(p => (
                <TouchableOpacity
                  key={p}
                  onPress={by(() => setBudget(p))}
                  activeOpacity={0.8}
                  style={{ ...priceChipBox(textScale * PixelRatio.getFontScale()), alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 1.5, backgroundColor: budget === p ? C.blue : C.white, borderColor: budget === p ? C.blue : C.blueBorder }}
                >
                  <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 12, fontWeight: '800', color: budget === p ? '#fff' : C.textDark, textAlign: 'center' }}>₪{p}</T>
                </TouchableOpacity>
              ))}
            </View>
            <UsualPriceLine providers={providers} services={types} address={city} />
          </View>

          <View style={{ gap: 6 }}>
            <T style={fieldLabel}>{(t as any).propertyTypeLabel ?? 'סוג נכס'}</T>
            <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
              <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: isPrivate }} onPress={by(() => setIsPrivate(true))} style={{ flex: 1, paddingVertical: 11, borderRadius: 12, borderWidth: 1.5, borderColor: isPrivate ? C.blue : C.blueBorder, backgroundColor: isPrivate ? C.blue : C.white, alignItems: 'center' }}><T style={{ fontSize: 13, fontWeight: '700', color: isPrivate ? '#fff' : C.textDark, textAlign: 'center' }}>{(t as any).privateHouseLabel ?? 'בית פרטי'}</T></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: !isPrivate }} onPress={by(() => setIsPrivate(false))} style={{ flex: 1, paddingVertical: 11, borderRadius: 12, borderWidth: 1.5, borderColor: !isPrivate ? C.blue : C.blueBorder, backgroundColor: !isPrivate ? C.blue : C.white, alignItems: 'center' }}><T style={{ fontSize: 13, fontWeight: '700', color: !isPrivate ? '#fff' : C.textDark, textAlign: 'center' }}>{(t as any).aptBuildingLabel ?? 'דירה'}</T></TouchableOpacity>
            </View>
          </View>

          <View style={{ gap: 6 }} onLayout={e => { cityYRef.current = e.nativeEvent.layout.y; }}>
            <T style={fieldLabel}>{(t as any).cityStreetLabel ?? 'עיר ורחוב'}</T>
            <TextInput style={{ backgroundColor: C.white, borderRadius: 12, borderWidth: 1.5, borderColor: tried && !!postGap ? '#B45309' : C.blueBorder, padding: 12, textAlign: 'right', color: C.textDark }} value={city} onChangeText={by(computeCitySugg)} onFocus={revealCity} accessibilityLabel={(t as any).cityStreetLabel ?? 'עיר ורחוב'} onBlur={() => setTimeout(() => setCitySugg([]), 180)} placeholder={(t as any).cityStreetPh ?? 'הקלד עיר ורחוב…'} placeholderTextColor={C.textSub} />
            {citySugg.length > 0 && (
              <View style={{ backgroundColor: C.white, borderRadius: 12, borderWidth: 1, borderColor: C.blueBorder, overflow: 'hidden' }}>
                {citySugg.map((c, i) => (
                  <TouchableOpacity key={c} onPress={by(() => pickCity(c))} style={{ paddingVertical: 11, paddingHorizontal: 14, borderBottomWidth: i < citySugg.length - 1 ? 1 : 0, borderBottomColor: C.blueBorder }}>
                    <T style={{ fontSize: 14, color: C.textDark, textAlign: 'right' }}>{cityOf(t, c)}</T>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!!again?.place && typedCity === undefined && (
              <T style={{ fontSize: 13, lineHeight: 19, color: '#92400E', backgroundColor: '#FEF3C7', borderRadius: 10, padding: 10, textAlign: 'right', overflow: 'hidden' }}>
                {trNow(again.place === 'wait' ? 'sameJobPlaceWait' : 'sameJobPlaceUnread')}
              </T>
            )}
            {/* So that nobody is afraid to write the street. */}
            <T style={{ fontSize: 12, lineHeight: 17, color: C.textSub, textAlign: 'right' }}>{trNow('boardTownOnly')} {trNow('addressPrivateNote')}</T>
          </View>

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
              <T style={fieldLabel}>{(t as any).notesLabel ?? 'הערות (לא חובה)'}</T>
              <T style={{ fontSize: 12, fontWeight: '700', color: countWords(notes) >= JOB_NOTES_MAX_WORDS ? '#B45309' : C.textSub }}>
                {countWords(notes)}/{JOB_NOTES_MAX_WORDS} {(t as any).bioWordCount ?? 'מילים'}
              </T>
            </View>
            <TextInput style={{ backgroundColor: C.white, borderRadius: 12, borderWidth: 1.5, borderColor: C.blueBorder, padding: 12, textAlign: 'right', color: C.textDark, height: 56, textAlignVertical: 'top' }} value={notes} onChangeText={by((v: string) => setNotes(limitWords(v, JOB_NOTES_MAX_WORDS)))} onFocus={revealNotes} accessibilityLabel={(t as any).notesLabel ?? 'הערות (לא חובה)'} multiline placeholder={(t as any).notesPh ?? 'פרטים נוספים לנותן השירות…'} placeholderTextColor={C.textSub} />
            <T style={{ fontSize: 12, color: '#B45309' }}>{(t as any).notesPublicHint ?? 'ההערות גלויות לכל נותני השירות — בלי קוד כניסה או מספר טלפון.'}</T>
          </View>

          {/* צירוף תמונות (לא חובה) — מצלמה או גלריה, lib/JobPhotos */}
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
            <T style={[fieldLabel, { flex: 1 }]}>{(t as any).jobPhotosLabel ?? 'תמונות (לא חובה)'}</T>
            <JobPhotosField photos={photos} onChange={by(setPhotos)} onBusy={setPhotoBusy} />
          </View>
          <JobPhotosNote date={dayMissing ? '' : dateStr} />
        </ScrollView>

        {/* הכפתור קבוע בתחתית, ומה שחסר נאמר לידו. באייפון SafeAreaView כבר מרחיק
            אותו מהקצה; באנדרואיד הוא View רגיל, והכפתור היה נופל תחת סרגל הניווט. */}
        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: (Platform.OS === 'ios' || formKeys.up ? 0 : insets.bottom) + 12, gap: 8, backgroundColor: C.bluePale, borderTopWidth: 1, borderTopColor: C.blueBorder }}>
          {isPastJob ? (
            <T style={{ color: '#991B1B', fontSize: 13, fontWeight: '800', textAlign: 'center' }}>
              {(t as any).pastTimeError ?? 'לא ניתן לפרסם לתאריך/שעה שכבר עברו'}
            </T>
          ) : tried && !!missing && (
            <T style={{ color: '#B45309', fontSize: 13, fontWeight: '800', textAlign: 'center' }}>{missing}</T>
          )}
          {/* What it comes to, as the urgent form says it: an hour's price and the hours
              were chosen apart, and the sum was nowhere (24.12.2026). Not while he writes: the
              room is the form's, for the field and what is suggested under it. */}
          {budget > 0 && !formKeys.up && (
            <View style={{ backgroundColor: C.blueLight, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
              <T style={{ fontSize: 14, color: '#0C447C' }}>{t.estimatedTotal}</T>
              <T style={{ fontSize: 20, fontWeight: '900', color: C.blue }}>
                ₪{jobTotal(budget, hours)}{isRecurring(jobRecurring) ? <T style={{ fontSize: 13, fontWeight: '700', color: C.blue }}>{` ${trNow('serPerVisit')}`}</T> : null}
              </T>
            </View>
          )}
          <TouchableOpacity disabled={busy || photoBusy} onPress={pressPublish} style={{ ...BTN, backgroundColor: !busy && !photoBusy ? C.greenText : C.grayBorder }}>
            <T style={{ color: '#fff', fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{busy ? '…' : editJob?.id ? `${(t as any).saveChangesBtn ?? 'שמור שינויים'}` : `${(t as any).postJobBtn ?? 'פרסם עבודה'}`}</T>
          </TouchableOpacity>
        </View>
        </WindowKeys>
        )}
        {/* key: נפתח תמיד על החודש של התאריך שנבחר */}
        <CalendarPicker key={calOpen ? `open-${dateStr}` : 'closed'} visible={calOpen} value={date} onChange={by((d: Date) => { const nd = new Date(d); nd.setHours(Math.floor(hour), 0, 0, 0); setDate(nd); setDayMissing(false); })} onClose={() => setCalOpen(false)} />
    </AppWindow>
  );
}

// ─── Spinner Picker (+/−) ─────────────────────────────────────────────────────
function SpinnerPicker({ value, onChange, values, display, compact, accent = '#7C3AED' }: {
  value: number; onChange: (v: number) => void; values: number[]; display?: (v: number) => string;
  /** One field in a row of three, as in the client forms. */
  compact?: boolean;
  /** The − / + colour: purple in "ניקיון דחוף", blue in "ניקיון בזמן שלך". */
  accent?: string;
}) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  const idx = values.indexOf(value);
  const dec = () => { if (idx > 0) onChange(values[idx - 1]); };
  const inc = () => { if (idx < values.length - 1) onChange(values[idx + 1]); };
  const label = display ? display(value) : String(value);
  // − on the left and + on the right in every language. `direction: 'ltr'`
  // pins it: the whole tree is mirrored for English and the other
  // left-to-right languages (app/_layout LayoutDirection), which put + on the
  // left there.
  if (compact) {
    return (
      <View style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 46, backgroundColor: C.white, borderRadius: 12, borderWidth: 1.5, borderColor: C.blueBorder, paddingHorizontal: 2 }}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={trNow('a11yDecrease')} onPress={dec} disabled={idx === 0} style={{ paddingHorizontal: 8, paddingVertical: 8 }}>
          <T style={{ fontSize: 18, color: idx === 0 ? '#CBD5E1' : accent, textAlign: 'center' }}>−</T>
        </TouchableOpacity>
        {/* Shrinks before it is cut: on a small iPhone with large text 12:30 read "12:…" (31.12.2026). */}
        <T accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2} style={{ flexShrink: 1, fontSize: 14, fontWeight: '800', color: C.textDark }}>{label}</T>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={trNow('a11yIncrease')} onPress={inc} disabled={idx === values.length - 1} style={{ paddingHorizontal: 8, paddingVertical: 8 }}>
          <T style={{ fontSize: 18, color: idx === values.length - 1 ? '#CBD5E1' : accent, textAlign: 'center' }}>+</T>
        </TouchableOpacity>
      </View>
    );
  }
  return (
    <View style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: 0, alignSelf: 'center',
      backgroundColor: '#F1F5F9', borderRadius: 16, overflow: 'hidden', borderWidth: 1.5, borderColor: '#2563EB' }}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={trNow('a11yDecrease')} onPress={dec} disabled={idx === 0}
        style={{ paddingHorizontal: 20, paddingVertical: 14, backgroundColor: idx === 0 ? '#E2E8F0' : '#EDE9FE' }}>
        <T style={{ fontSize: 22, fontWeight: '900', color: idx === 0 ? '#CBD5E1' : '#7C3AED', textAlign: 'center' }}>−</T>
      </TouchableOpacity>
      <View style={{ paddingHorizontal: 28, paddingVertical: 14, backgroundColor: '#fff', minWidth: 90, alignItems: 'center' }}>
        <T accessibilityLiveRegion="polite" style={{ fontSize: 26, fontWeight: '900', color: '#2563EB' }}>{label}</T>
      </View>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={trNow('a11yIncrease')} onPress={inc} disabled={idx === values.length - 1}
        style={{ paddingHorizontal: 20, paddingVertical: 14, backgroundColor: idx === values.length - 1 ? '#E2E8F0' : '#EDE9FE' }}>
        <T style={{ fontSize: 22, fontWeight: '900', color: idx === values.length - 1 ? '#CBD5E1' : '#7C3AED', textAlign: 'center' }}>+</T>
      </TouchableOpacity>
    </View>
  );
}

function TimeWheelPicker({ value, onChange, minHour = 7, maxHour = 23.5, compact, accent }: { value: number; onChange: (v: number) => void; minHour?: number; maxHour?: number; compact?: boolean; accent?: string }) {
  // From 06:00: the earliest a cleaner can set her working day to start
  // (normalizeAvailability), and the wheel now opens at her own hours.
  const timeValues: number[] = Array.from({ length: 36 }, (_, i) => 6 + i * 0.5).filter(h => h >= minHour && h <= maxHour);
  const display = (v: number) => {
    const hh = String(Math.floor(v)).padStart(2, '0');
    const mm = v % 1 === 0.5 ? '30' : '00';
    return `${hh}:${mm}`;
  };
  return <SpinnerPicker value={value} onChange={onChange} values={timeValues} display={display} compact={compact} accent={accent} />;
}

function HoursWheelPicker({ value, onChange, values, compact, accent }: { value: number; onChange: (v: number) => void; values: number[]; compact?: boolean; accent?: string }) {
  return <SpinnerPicker value={value} onChange={onChange} values={values} display={compact ? undefined : v => trNow('hoursAbbr', { n: v })} compact={compact} accent={accent} />;
}

// ─── InlineBookingChat — צ'אט מוטבע במסך המתנה / אישור ─────────────────────
function InlineBookingChat({ open, onToggle, otherUid, chatId, messages, text, onChangeText, onSend, scrollRef, clientUid, who, accentColor, bgColor, borderColor, onSendImage, onStartRecording, onStopRecording, isRecording, recordingClock, load, onAgain, gone, side }: {
  open: boolean;
  onToggle: () => void;
  otherUid: string;
  chatId: string;
  messages: any[];
  /** Whether they were loaded at all, and the way to ask again (lib/useChatMessages). */
  load: ListLoad;
  onAgain: () => void;
  /** The provider's account was deleted: nobody to write to. */
  gone?: boolean;
  /** Her account, once it was read (lib/useChatMessages). */
  side: ChatSide | null;
  text: string;
  onChangeText: (v: string) => void;
  onSend: () => void;
  scrollRef: React.RefObject<ScrollView | null>;
  clientUid: string;
  /** The other side, as a screen reader names it (lib/chatAria). */
  who: string;
  accentColor: string;
  bgColor: string;
  borderColor: string;
  onSendImage?: () => void;
  onStartRecording?: () => void;
  onStopRecording?: () => void;
  isRecording?: boolean;
  recordingClock?: string;
}) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t, lang, isRTL } = useLanguage();
  const unreadCount = messages.filter(m => m.fromUid !== clientUid).length;
  const stick = useStickToEnd(scrollRef, `${chatId}:${messages.length}`);
  // A recording is played and a photo opened here too, as in every other chat (24.12.2026).
  const { playingId, play } = useVoicePlayer(open ? chatId : '');
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const block = useChatBlock(otherUid);
  // "Typing…" over the box, and this side's own told to them, while the chat is
  // unfolded (30.12.2026). Asked here and not by the booking's window, which lives
  // on with no chat on screen. For an account the management blocked it is not up.
  const keys = useTyping(open ? chatId : '', otherUid, {
    open: !gone && block === 'none' && !isDemoId(otherUid),
    begun: messages.some(m => !m.pending),
    // Not loaded yet, or not at all: what comes later was here before it opened.
    theirs: load !== 'ready' && !messages.length ? null : messages.filter(m => m.fromUid === otherUid),
  });
  const sendText = () => { if (text.trim()) keys.sent(); onSend(); };

  return (
    <View style={{ width: '100%', borderRadius: 18, borderWidth: 1.5, borderColor, overflow: 'hidden', marginBottom: 4 }}>
      {/* Header — toggle */}
      <TouchableOpacity
        style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', backgroundColor: bgColor, paddingHorizontal: 14, paddingVertical: 10 }}
        onPress={onToggle}
        activeOpacity={0.8}
      >
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
          <T style={{ fontSize: 14, fontWeight: '800', color: accentColor }}>{t.questionForCleaner}</T>
          {messages.some(m => m.type !== 'bit_payment') && (
            <View style={{ backgroundColor: accentColor, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 }}>
              <T style={{ fontSize: 11, color: '#fff', fontWeight: '800' }}>{messages.filter(m => m.type !== 'bit_payment').length}</T>
            </View>
          )}
        </View>
      </TouchableOpacity>

      {/* Chat body */}
      {open && (
        <View style={{ backgroundColor: '#FFFFFF' }}>
          {/* Messages */}
          <ScrollView
            ref={scrollRef}
            style={{ maxHeight: 220 }}
            contentContainerStyle={{ padding: 12, gap: 6 }}
            showsVerticalScrollIndicator={false}
            {...stick}
          >
            {!messages.some(m => m.type !== 'bit_payment') ? (
              load === 'failed' ? <ListNotLoaded onAgain={onAgain} /> : (
              <View style={{ alignItems: 'center', paddingVertical: 16 }}>
                {load === 'wait' ? <ActivityIndicator color={accentColor} /> : (
                <T style={{ fontSize: 13, color: TEXT.grey, textAlign: 'center' }}>
                  {trNow('firstMsgPrompt')}
                </T>
                )}
              </View>
              )
            ) : (
              messages.map((m, i) => {
                const isMe = m.fromUid === clientUid;
                if (m.type === 'bit_payment') return null;
                // תמונה
                if (m.type === 'image') {
                  const uri = chatImageUri(m);
                  return (
                    <View key={m.id} style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                      <TouchableOpacity onPress={() => uri && setViewerUri(uri)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={chatLine(m, isMe, who)}>
                        <Image source={{ uri }} style={{ width: 150, height: 112, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB' }} contentFit="cover" />
                      </TouchableOpacity>
                      <PhotoNote at={m.createdAt} />
                      <ChatTime at={m.createdAt} />
                      <ChatWaiting pending={isMe && m.pending} createdAt={m.createdAt} />
                    </View>
                  );
                }
                if (m.type === 'audio') {
                  const isPlaying = playingId === m.id;
                  return (
                    <View key={m.id} style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                      <TouchableOpacity
                        style={{ maxWidth: '78%', flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: isMe ? accentColor : '#F3F4F6', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 }}
                        onPress={() => play(m, m.id)}
                        accessibilityRole="button" accessibilityLabel={chatLine(m, isMe, who, isPlaying ? trNow('voicePlaying') : undefined)}
                      >
                        <ChatPlayIcon playing={isPlaying} />
                        <T style={{ fontSize: 13, color: isMe ? '#fff' : '#1F2937', lineHeight: 18 }}>{trNow(isPlaying ? 'voicePlaying' : 'voiceMessageLabel')}</T>
                      </TouchableOpacity>
                      <ChatTime at={m.createdAt} />
                      <ChatWaiting pending={isMe && m.pending} createdAt={m.createdAt} />
                    </View>
                  );
                }
                return (
                  <View key={m.id} style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                    <View style={{
                      maxWidth: '78%',
                      backgroundColor: isMe ? accentColor : '#F3F4F6',
                      borderRadius: 14,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                    }}>
                      {isMe ? (
                        <ChatText text={m.text} style={{ fontSize: 13, color: '#fff', lineHeight: 18 }} accessibilityLabel={chatLine(m, true, who)} />
                      ) : (
                        <IncomingText chatId={chatId} messageId={m.id} text={m.text} recent={i >= messages.length - TRANSLATE_LAST} style={{ fontSize: 13, color: '#1F2937', lineHeight: 18 }} spoken={(shown) => chatLine(m, false, who, shown)} />
                      )}
                      <ChatTime at={m.createdAt} style={isMe && CHAT_TIME_ON_COLOR} />
                    </View>
                    <ChatWaiting pending={isMe && m.pending} createdAt={m.createdAt} />
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Input row */}
          {gone ? <ChatGone /> : block !== 'none' ? <ChatBlockedLine otherUid={otherUid} mine={block === 'mine'} /> : <View>
            {/* "Typing…" (lib/typing). Its line is always there, half of it on the empty end
                of the messages, so nothing moves when the word comes and goes. With no name:
                it stands in the booking's details above. */}
            <T accessibilityLiveRegion="polite" accessibilityElementsHidden={!keys.shown} numberOfLines={1} maxFontSizeMultiplier={1.2}
              style={{ height: 22, marginTop: -10, paddingHorizontal: 14, backgroundColor: '#FFFFFF', fontSize: 13, lineHeight: 18, fontWeight: '700', color: TEXT.grey, textAlign: 'right' }}>{keys.shown ? typingWord(lang) : ''}</T>
            {/* How long it has been recording, as in every other chat; it stops by
                itself at 30 seconds. In the flow: this box cuts off what is above it. */}
            {isRecording && (
              <View style={{ flexDirection: 'row', justifyContent: 'center', paddingTop: 8 }}>
                <T style={{ color: '#fff', fontWeight: '800', fontSize: 13, backgroundColor: '#DC2626', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' }}>{t.recordingAudio} {recordingClock}</T>
              </View>
            )}
            <ChatNote mine={isAdminEmail(auth.currentUser?.email) ? null : 'client'} side={side} otherUid={otherUid} wrote={messages.some(m => m.fromUid === otherUid) || (load === 'ready' ? false : null)} />
            <View style={{ flexDirection: 'row', gap: 6, padding: 10, borderTopWidth: 1, borderColor: '#F3F4F6', alignItems: 'center' }}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={(t as any).sendBtn}
                style={[CHAT_BTN, { backgroundColor: accentColor, opacity: text.trim() ? 1 : 0.5 }]}
                onPress={sendText}
              >
                <ChatIcon name="send" color="#fff" />
              </TouchableOpacity>
              {/* תמונה והקלטה (לחיצה ארוכה) — בתוך שורת הכתיבה */}
              <ChatField
                fieldStyle={{ backgroundColor: '#F9FAFB', borderRadius: CHAT_FIELD_RADIUS, borderWidth: 1, borderColor: '#E5E7EB' }}
                inputStyle={{ color: '#1F2937' }}
                placeholder={t.chatInputPh}
                value={text}
                onChangeText={(x) => { onChangeText(x); keys.typed(x); }}
                placeholderTextColor={TEXT.grey}
                textAlign={isRtlNow() ? 'right' : 'left'}
                onSubmitEditing={sendText}
                returnKeyType="send"
                onPhoto={onSendImage}
                onRecordStart={onStartRecording}
                onRecordEnd={onStopRecording}
                recording={isRecording}
              />
            </View>
          </View>}
        </View>
      )}
      {/* Inside the booking's own window (lib/ChatPhotoViewer). */}
      <ChatPhotoViewer uri={viewerUri} onClose={() => setViewerUri(null)} />
    </View>
  );
}

// ─── Address management helpers ──────────────────────────────────────────────
// Saved addresses now live on the Firestore user document, shared with the
// profile screen and readable by the web. See lib/savedAddresses.ts.

// ─────────────────────────────────────────────────────────────────────────────
/** The services a booking was for: the list, or on an older one the joined line. */
const bookedTypes = (b: any): string[] => (Array.isArray(b?.serviceTypes) && b.serviceTypes.length
  ? b.serviceTypes : String(b?.serviceType || '').split(' + ').filter(Boolean));
const NO_ROWS: OrderAddress[] = [];
const NO_ADDRESS: AddressParts = { street: '', city: '', floor: '', apt: '', isPrivate: false };
/**
 * A saved address as the booking form's fields. One kept as a single line is read into them, as on the website: the floor and the flat it says stood under it as two empty fields that must be filled (31.12.2026).
 * A town alone is no street, and no home yet that could be a house: its own field, as on the website.
 */
const fieldsOf = (a: OrderAddress): AddressParts => {
  if (!a.city) { const p = rowParts(a, CITY_COORDS); return p.street ? p : { ...p, isPrivate: false }; }
  const line = a.street || a.address || '';
  const town = a.city === line && townNamed(line) ? line : '';
  // One typed as a line keeps the floor and the flat in its street, with the town in its own field.
  return addressTidy({ street: town ? '' : line, city: a.city, floor: a.floor || '', apt: a.apt || '', isPrivate: !town && a.isPrivate });
};

function BookingModal({ cleaner: listed, visible, onClose, onBookingCreated, prebookData, presetSlot, addresses, linkTo = '' }: any) {
  const { t, lang, isRTL }  = useLanguage();
  // Her own document, read as the form opens and again after a refusal (1.1.2027): her
  // taken hours, and she herself. The list it was opened from may be an hour old, and the
  // form showed a price, services and hours that are no longer hers. Kept with the cleaner
  // they belong to, so a late answer for the previous one is never read as this one's.
  const [slotsOf, setSlotsOf] = useState<{ key: string; slots: unknown[]; her: any } | null>(null);
  const [herRead, setHerRead] = useState(0);
  const cleanerKey = listed ? (listed.uid || listed.id || '') : '';
  const cleaner: any = (slotsOf && slotsOf.key === cleanerKey && slotsOf.her) || listed;
  const C = useAppColors();
  const s = createS(C);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bookingScrollRef = useRef<ScrollView>(null);
  const addrFieldYRef = useRef(0);
  const bookingKeys = useFieldOnTop(bookingScrollRef, !!visible);
  // The waiting and the confirmed window: the chat's line is the last thing in them, and
  // on Android the keyboard stood on it (31.12.2026). They end above the keyboard, and the
  // buttons under them make room while he writes. On the iPhone the buttons stay, under the
  // keyboard: the scroll has measured its room by them, and with them gone it is too short.
  const sentScroll = useRef<ScrollView>(null);
  const noSentButtons = bookingKeys.up && Platform.OS !== 'ios';
  // The photo isn't on the cleaner document any more — see lib/useAvatar.
  const avatarUri = useAvatar(cleaner?.uid || cleaner?.id, cleaner);
  const [lastPay,        setLastPay]        = useState<string | null>(null);
  const [saidPay,        setPayment]        = useState<string | undefined>(undefined);
  const [saving,         setSaving]         = useState(false);
  const bookingLock = useRef(false);   // מנעול סינכרוני נגד לחיצה כפולה מהירה (הזמנה כפולה)
  // ── שדות כתובת מובנים ───────────────────────────────────────────────────
  // A new booking opens on the address he ordered to last, else his primary one; a repeat
  // on that booking's, with what it did not have filled in from the same door among the
  // saved ones (lib/rebookList repeatPlace). Only what is said in this form is kept here:
  // it was written into the fields once, so an answer that came late went over what he had
  // typed, and the second booking of one visit to the app opened on no address (30.12.2026).
  const { rows: addrRows, reread: rereadAddresses }: OrderAddresses = addresses;
  const savedAddresses = addrRows ?? NO_ROWS;
  // A repeat with no fields of its own that is one of the saved ones, whole: its fields are known.
  const opensOnRow = !prebookData ? savedAddresses[0] : prebookData.addrStreet || !prebookData.address ? undefined
    : savedAddresses.find(a => a.address === prebookData.address && !addressGap(fieldsOf(a), CITY_COORDS));
  const opensNow: AddressParts = opensOnRow ? fieldsOf(opensOnRow)
    : prebookData ? repeatPlace(prebookData, savedAddresses, CITY_COORDS)
    : NO_ADDRESS;
  // Once he has seen it whole it stays, for as long as the form is open.
  const { at: opens, row: opensRow } = useShown((visible && auth.currentUser?.uid) || '', { at: opensNow, row: opensOnRow?.id ?? '' }, !addressGap(opensNow, CITY_COORDS));
  const [typedAddr, setTypedAddr] = useState<AddressParts | undefined>(undefined);
  const { street: addrStreet, city: addrCity, floor: addrFloor, apt: addrApt, isPrivate: addrPrivate } = typedAddr ?? opens;
  // Whose the floor and the flat in the fields are: of the address it opened on, of the saved one chosen since, or of the one he filled them in for.
  const [pickedAddr, setPickedAddr] = useState<DoorOwner | undefined>(undefined);
  const changeAddr = (p: Partial<AddressParts>) => {
    setTypedAddr(was => ({ ...(was ?? opens), ...p }));
    setPickedAddr(was => doorOwner({ ...(typedAddr ?? opens), ...p }, was ?? opens));
  };
  const typeAddr = (p: { street: string; city: string }) => setTypedAddr(was => addressTyped(was ?? opens, p, pickedAddr ?? opens));
  const [pickedAddrId, setSelectedAddrId] = useState<string | undefined>(undefined);
  const selectedAddrId = pickedAddrId ?? opensRow;
  // What is typed in the one-line address field; null while it shows a saved or
  // found address, which it then joins from the parts (lib/addressLine).
  const [addrLine, setAddrLine] = useState<string | null>(null);
  // The address it opened on, or the saved one chosen, has parts missing (24.12.2026): its
  // fields opened, and this says why.
  const opensShort = !!(opens.street || opens.city) && !!addressGap(opens, CITY_COORDS);
  const [saidShort,      setAddrShort]      = useState<boolean | undefined>(undefined);
  const addrShort = saidShort ?? opensShort;
  const [saidEdit,       setAddrEditMode]   = useState<boolean | undefined>(undefined); // false = הצג סיכום כתובת ראשית; true = עריכה/בחירה
  const addrEditMode = saidEdit ?? (!!typedAddr || opensShort || !(opens.street || opens.city));
  // The line is left: the floor and the flat written in it go to their own fields. They
  // stood empty under it, and what was filled in there was sent a second time (31.12.2026).
  const settleAddr = () => {
    // A town that is not on the list is another town once it is left (addressLeft).
    const now = typedAddr ?? opens, { at, of } = addressLeft(now, pickedAddr ?? opens);
    if (typedAddr) setPickedAddr(of);
    if (at !== now) { setAddrLine(null); setTypedAddr(at); }
    return at;
  };
  const resetAddress = () => {
    setTypedAddr(undefined); setPickedAddr(undefined); setSelectedAddrId(undefined); setAddrLine(null); setAddrShort(undefined); setAddrEditMode(undefined);
  };

  // Asked when it is filled in, not only at "book": the fields open there and then,
  // with the note (as on the website).
  const fillFromSaved = (a: OrderAddress) => {
    const p = fieldsOf(a);
    setAddrShort(!!addressGap(p, CITY_COORDS));
    setSelectedAddrId(a.id);
    setAddrLine(null);
    setTypedAddr(p); setPickedAddr(p);
  };

  // On the way to pay of the booking being repeated, else the last one chosen — each
  // only if this provider takes it, else the first of hers, as on the website
  // (24.12.2026). The last one opened with nobody's button lit, and "book" was refused.
  // One he chose and she takes no longer stays unlit, and is asked for; one he did not
  // choose is the first of hers (1.1.2027).
  useEffect(() => {
    if (!visible) return;
    let on = true;
    SecureStore.getItemAsync('last_payment_method').catch(() => null).then((last) => { if (on) setLastPay(last); });
    return () => { on = false; };
  }, [visible, cleanerKey]);
  const takes: string[] = Array.isArray(cleaner?.payment) ? cleaner.payment : [];
  const payment = saidPay ?? [prebookData?.payment, lastPay].find((w) => !!w && takes.includes(w)) ?? takes[0] ?? 'cash';
  const [bookingDate,   setBookingDate]   = useState<Date>(() => israelNow());
  const [showDatePicker,setShowDatePicker]= useState(false);
  const [startHour,     setStartHour]     = useState(9);
  // The hour he chose himself, or came with: kept on another day too, while she is free at it.
  const [saidHour,      setSaidHour]      = useState<number | null>(null);
  const [recurring,     setRecurring]     = useState<'once' | 'weekly' | 'monthly'>('once');
  // Something is chosen from the start (9.12.2026): nothing was, and "choose a service" came
  // up only after the whole form was filled and sent. The kinds he sent last, those she
  // offers; on none of them, a regular cleaning when she offers it, else her first
  // (30.12.2026). "Book again" brings last time's instead — only what this provider still
  // offers, so the form never prices a service she has dropped — as on the website.
  const lastKinds = useOrderServices(visible);
  const offered: string[] = Array.isArray(cleaner?.types) ? cleaner.types : [];
  const [pickedTypes,   setServiceTypes]  = useState<string[] | undefined>(undefined);
  const serviceTypes = pickedTypes?.filter(tp => offered.includes(tp)) ?? (prebookData
    ? repeatServices(bookedTypes(prebookData), lastKinds, SERVICE_KEYS, offered) : formServices(undefined, lastKinds, offered));
  const toggleServiceType = (tp: string) => setServiceTypes(serviceTypes.includes(tp) ? serviceTypes.filter(x => x !== tp) : [...serviceTypes, tp]);
  // "כמה חדרים בבית?" (21.12.2026): asked while a regular cleaning is among the
  // services chosen; optional. "Book again" brings last time's back; that one had none,
  // then the rooms the client pressed last. As in the post form, only what was said in
  // this form is kept (23.12.2026).
  const homeRooms = useHomeRooms(visible);
  const remembered = roomsOf(prebookData?.rooms) ?? homeRooms;
  const [pickedRooms, setPickedRooms] = useState<Rooms | null | undefined>(undefined);
  const [saidHours, setPickedHours] = useState<number | undefined>(undefined);
  // And as many hours as last time (the website: repeatOf.hours), when the picker offers
  // that number (whole hours, 1–12). As first agreed: time a provider asked for on the day
  // (an extension) was for that visit only, as the next recurring visit is too.
  const wasHours = Number(prebookData?.origHours ?? prebookData?.hours);
  const pickedHours = saidHours ?? (Number.isInteger(wasHours) && wasHours >= 1 && wasHours <= 12 ? wasHours : undefined);
  // Opened from an opening of hers: at most that long.
  const [slotLen, setSlotLen] = useState<number | null>(null);
  const showRooms = serviceTypes.length > 0 && roomsApply(serviceTypes);
  const rooms = formRooms(pickedRooms, remembered);
  const openLen = formHours(undefined, showRooms ? remembered : null, serviceTypes);
  const hours = pickedHours ?? (slotLen === null ? openLen : Math.max(1, Math.min(openLen, slotLen)));
  // Booked last time and no longer offered: named under the services, as on the website (24.12.2026).
  const goneSince = prebookData && Array.isArray(cleaner?.types) ? bookedTypes(prebookData).filter(tp => !cleaner.types.includes(serviceNow(tp))) : [];
  const [showSuccess,   setShowSuccess]   = useState(false);
  const [bookedDetails, setBookedDetails] = useState<{ name: string; hours: number; total: number; cleanerUid: string; startTime: string; dateStr: string; address: string; perVisit: boolean } | null>(null);
  const [showWaiting,   setShowWaiting]   = useState(false);
  // From the press until the server has the booking (24.12.2026): 'sending',
  // then 'slow' with no answer in 15 seconds. The screen said "sent" before
  // anything left the phone. '' = it is there.
  const [sending,       setSending]       = useState<'' | 'sending' | 'slow'>('');
  // Which press the answer belongs to: one that arrives after the window was
  // closed must not set screens on whatever is booked next.
  const sendRun   = useRef(0);
  // The booking on its way: 'going', then 'slow' with no answer in 15 seconds.
  const unsentRef = useRef<'' | 'going' | 'slow'>('');

  // ── Inline chat (waiting / success screens) ──────────────────────────────
  const [inlineChatOpen,    setInlineChatOpen]    = useState(false);
  const inlineChatId = bookedDetails ? [auth.currentUser?.uid || '', bookedDetails.cleanerUid].sort().join('_') : '';
  const [inlineChatText,    setInlineChatText]    = useState('');
  const inlineChatScroll    = useRef<ScrollView>(null);
  // On screen with the waiting and the confirmed one, once the booking went out.
  const inlineChatOn = (showWaiting || showSuccess) && !sending && bookedDetails?.cleanerUid ? inlineChatId : '';
  const inlineChat = useChatMessages(inlineChatOn, bookedDetails?.name || trNow('providerWord'), () => {
    // פתח ורענן תמיד כשמגיעה הודעה חדשה (מכל צד)
    setInlineChatOpen(true);
    setTimeout(() => inlineChatScroll.current?.scrollToEnd({ animated: true }), 80);
  });
  const inlineChatMsgs = inlineChat.shownId === inlineChatId ? inlineChat.messages : NO_MESSAGES;
  // No "new message" popup about the chat on screen, and no push (lib/chatPresence)
  // — as in every other chat.
  useEffect(() => {
    if (!inlineChatOn) return;
    setActiveChat(inlineChatOn);
    return () => setActiveChat(null);
  }, [inlineChatOn]);

  // ── חישוב שעה מינימלית (היום בלבד) ──────────────────────────────────────
  const isToday = bookingDate.toDateString() === israelNow().toDateString();
  const calcMinHour = () => {
    if (!isToday) return 7;
    const now = israelNow();
    // עגל למעלה ל-30 הדקות הבאות + חצי שעה מרווח
    const mins = now.getHours() * 60 + now.getMinutes();
    const nextSlotMins = Math.ceil((mins + 30) / 30) * 30; // slot הבא עם 30 דקות קדימה
    return Math.max(7, nextSlotMins / 60);
  };
  // The next free slot runs past the end of the working day once it is late
  // enough — and nothing used to stop it. After 23:00 calcMinHour returns 24
  // or 24.5, the effect below forced startHour to it despite the picker's
  // maxHour of 20, and the booking was saved as "24:30". That is not a time:
  // new Date(..., 24, 30) is 00:30 the NEXT day, so the calendar entry landed
  // a day late and looked like it had never been created at all.
  const rawMinHour = calcMinHour();
  const todayIsFull = isToday && rawMinHour > MAX_BOOKING_HOUR;
  const minHour = todayIsFull ? 7 : Math.min(rawMinHour, MAX_BOOKING_HOUR);

  // ── השעון לפי שעות העבודה של נותן השירות ──────────────────────────────
  // השעון הציע 07:00–20:00 ו-09:00 לכולם, בלי קשר לשעות שנותן השירות קבע:
  // מי שמתחיל בעשר קיבל קודם 09:00, ומי שמסיים בשתיים קיבל שעות עד 20:00 —
  // וכל אחת מהן נדחתה רק בלחיצה על "הזמן". עכשיו השעון נפתח בשעה הפנויה
  // הראשונה ביום העבודה שלו, ונגמר בשעה האחרונה שהעבודה עוד מסתיימת בה
  // (lib/cleanerTraits bookableStarts). השעות התפוסות נקראות מהמסמך שלו
  // (busySlots, pendingSlots) — אותו מקור של הבדיקה בזמן ההזמנה (lib/orderFacts).
  const cleanerSlots = slotsOf && slotsOf.key === cleanerKey ? slotsOf.slots : null;
  // Read afresh on every opening (closing clears them): a booking made since
  // the last time this cleaner was opened has to be seen.
  useEffect(() => {
    if (!cleanerKey || !visible) return;
    let alive = true;
    getDoc(doc(db, 'users', cleanerKey))
      .then(snap => {
        const d: any = snap.data() || {};
        if (alive) setSlotsOf({
          key: cleanerKey,
          slots: [
            ...(Array.isArray(d.busySlots) ? d.busySlots : []),
            ...(Array.isArray(d.pendingSlots) ? d.pendingSlots : []),
          ],
          her: factsNow(snap.data()) ? { ...listed, ...toCleaner(snap) } : null,
        });
      })
      // A clock without the busy hours still opens at her working hours;
      // the check when booking fails closed on its own. Read again and failed: as it was.
      .catch(err => {
        logError('home:cleanerSlots', err);
        if (alive) setSlotsOf(was => (was?.key === cleanerKey ? was : { key: cleanerKey, slots: [], her: null }));
      });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanerKey, visible, herRead]);

  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // The client's own bookings that day and the day either side
  // (clientHeldAround), read when the day is picked, so a clash with one of
  // them is said beside the clock — it used to come up only after "book", as
  // "חפיפה בהזמנות". The day alone missed one the evening before that runs
  // past midnight, which the check at "book" refuses (21.12.2026). The check
  // when booking still runs on its own; a read that fails here just says nothing.
  const pickedDay = ymd(bookingDate);
  const [myDay, setMyDay] = useState<{ day: string; held: HeldRequest[] } | null>(null);
  // Read once more when "book" found his day otherwise: his job on the board was taken
  // meanwhile, and the line under the hour still offered to call it off (31.12.2026).
  const [dayRead, setDayRead] = useState(0);
  useEffect(() => {
    const uid = auth.currentUser?.uid || '';
    if (!visible || !uid) return;
    let alive = true;
    clientHeldAround(uid, pickedDay)
      .then(held => { if (alive) setMyDay({ day: pickedDay, held }); })
      .catch(() => { if (alive) setMyDay({ day: pickedDay, held: [] }); });
    return () => { alive = false; };
  }, [visible, pickedDay, dayRead]);
  const dayOpts = (d: Date, isTodayDate: boolean) => ({
    earliest: isTodayDate ? rawMinHour : 0,
    fallback: { min: 7, max: MAX_BOOKING_HOUR, first: 9 },
    busy: busyWindowsOn(cleanerSlots ?? [], ymd(d)),
    cap: MAX_BOOKING_HOUR,
  });
  // Switched off: no order for today, as on a day she does not work, and any other day is open (1.1.2027).
  const offToday = !!cleaner && offOn(cleaner, pickedDay, ymd(israelNow()));
  const windowFor = (d: Date, isTodayDate: boolean) => (isTodayDate && offToday ? null : bookableStarts(
    cleaner?.availability, d.getDay(), hours, cleaner?.availabilitySet === true, dayOpts(d, isTodayDate),
  ));
  const bookWindow = windowFor(bookingDate, isToday);
  // No start fits this length: what a shorter cleaning could still take. Empty
  // on a day that really is full.
  const openStretches = bookWindow?.allBusy
    ? freeStretches(cleaner?.availability, bookingDate.getDay(), cleaner?.availabilitySet === true, dayOpts(bookingDate, isToday))
    : [];
  const clockMin = bookWindow?.min ?? minHour;
  const clockMax = bookWindow?.max ?? MAX_BOOKING_HOUR;

  // Adjusted during render, React's pattern for state that follows other
  // state — an effect would first paint the old hour, then jump.
  //   • On opening, once her busy hours are in: today with nothing left moves
  //     to her next working day that has a free hour — late in the evening
  //     too, which used to jump to "tomorrow" even when tomorrow was her day
  //     off. A day the client picked herself never moves.
  //   • Each new day (or cleaner): the hour he chose, while she is free at it for all of the
  //     cleaning (31.12.2026: another day threw it away); of a repeat, that booking's own
  //     (30.12.2026, lib/orderMemory repeatStart); else the first free hour.
  //   • Her busy hours arrived after the clock was already showing, or the
  //     job's length changed: the hour on the clock stays if it is still free
  //     — the client may have chosen it meanwhile, and on a slow connection it
  //     was silently replaced — and moves only if it now runs into a booked
  //     one, or past her day: to the first free hour when her busy hours came
  //     in, to the nearest free one when the length changed (as the website).
  //   • Otherwise an hour the range no longer holds is pulled back into it.
  const [advancedFor, setAdvancedFor] = useState('');
  // A day that has passed is no day to book: this form lives with the home screen, and in an
  // app left open overnight it opened on yesterday, and "book" was refused (31.12.2026).
  // Today then, or her next free day, as in any opening.
  if (!saving && !bookedDetails && ymd(bookingDate) < ymd(israelNow())) { setBookingDate(israelNow()); setAdvancedFor(''); }
  if (cleanerKey && cleanerSlots !== null && advancedFor !== cleanerKey) {
    setAdvancedFor(cleanerKey);
    if (isToday && (!bookWindow || bookWindow.allBusy)) {
      for (let i = 1; i <= 14; i++) {
        const d = israelNow();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() + i);
        const w = windowFor(d, false);
        if (w && !w.allBusy) { setBookingDate(d); break; }
      }
    }
  }
  const suggestKey = `${cleanerKey}|${ymd(bookingDate)}`;
  const slotsIn = cleanerSlots !== null;
  const [suggestedFor, setSuggestedFor] = useState('');
  const [suggestedWithSlots, setSuggestedWithSlots] = useState(false);
  const [checkedLen, setCheckedLen] = useState(hours);
  if (suggestedFor !== suggestKey) {
    setSuggestedFor(suggestKey);
    setSuggestedWithSlots(slotsIn);
    setCheckedLen(hours);
    const freeThen = (at: unknown) => repeatStart(at, bookWindow, busyWindowsOn(cleanerSlots ?? [], ymd(bookingDate)), hours);
    if (bookWindow) setStartHour(freeThen(saidHour === null ? '' : `${Math.floor(saidHour)}:${saidHour % 1 ? '30' : '00'}`) ?? freeThen(prebookData?.startTime) ?? bookWindow.first);
  } else if (checkedLen !== hours || (slotsIn && !suggestedWithSlots)) {
    const lenChanged = checkedLen !== hours;
    setCheckedLen(hours);
    setSuggestedWithSlots(slotsIn);
    const busyNow = busyWindowsOn(cleanerSlots ?? [], ymd(bookingDate));
    const freeAt = (v: number) => !busyNow.some(b => v * 60 < b.e && (v + hours) * 60 > b.s);
    if (bookWindow && !bookWindow.allBusy && (!freeAt(startHour) || startHour < clockMin || startHour > clockMax)) {
      // A new length moves the hour as little as it can: the nearest free
      // start, the earlier one on a tie. It jumped to her first free hour of
      // the day here, and the website has not since 21.12.2026: 13:00 and then
      // five hours, on a day to 16:00, read 08:00 and not 11:00.
      let to = bookWindow.first;
      if (lenChanged) {
        const c = Math.min(clockMax, Math.max(clockMin, startHour));
        for (let d = 0; d <= clockMax - clockMin + 1e-9; d += 0.5) {
          if (c - d >= clockMin - 1e-9 && freeAt(c - d)) { to = c - d; break; }
          if (d > 0 && c + d <= clockMax + 1e-9 && freeAt(c + d)) { to = c + d; break; }
        }
      }
      setStartHour(to);
    } else {
      const clamped = Math.min(Math.max(startHour, clockMin), clockMax);
      if (clamped !== startHour) setStartHour(clamped);
    }
  } else {
    const clamped = Math.min(Math.max(startHour, clockMin), clockMax);
    if (clamped !== startHour) setStartHour(clamped);
  }
  // Opened from a "התפנה מקום" post (lib/freeSlots): its day and hour, set as
  // if the client had picked them. After the suggestions above, so this wins
  // the render it lands in; and marked as suggested and advanced, so the next
  // renders leave it be — only an hour past her day is pulled back, as ever.
  const presetKey = presetSlot && cleanerKey ? `${cleanerKey}|${presetSlot.date}|${presetSlot.s}` : '';
  const [presetFor, setPresetFor] = useState('');
  if (visible && presetKey && presetFor !== presetKey) {
    setPresetFor(presetKey);
    const [py, pm, pd] = String(presetSlot.date).split('-').map(Number);
    setBookingDate(new Date(py, pm - 1, pd));
    setAdvancedFor(cleanerKey);
    setSuggestedFor(`${cleanerKey}|${presetSlot.date}`);
    setSuggestedWithSlots(slotsIn);
    // As long as the opening, at most what the form would offer anyway: a
    // one-hour gap before her next job opened at two hours, ran into it, and
    // the hour was silently moved (review 21.11.2026).
    const len = Number(presetSlot.e) > Number(presetSlot.s) ? (Number(presetSlot.e) - Number(presetSlot.s)) / 60 : openLen;
    // `exact`: the day, hour and length the client chose on the home screen's
    // "when" card (21.12.2026), and the list showed her free for all of it —
    // so the form opens on exactly that, not on its own default length (two
    // hours cut a three-hour choice down without a word). The stepper takes
    // whole hours, 1–12; the start is kept to the half hour.
    const fit = presetSlot.exact
      ? Math.min(12, Math.max(1, Math.round(len)))
      : Math.max(1, Math.min(openLen, len));
    // An opening only limits the length: what the client pressed last still sets it.
    setPickedHours(presetSlot.exact ? fit : undefined);
    setSlotLen(presetSlot.exact ? null : len);
    setCheckedLen(fit);
    const from = presetSlot.exact ? Math.round(Number(presetSlot.s) / 30) / 2 : Math.floor(Number(presetSlot.s) / 60);
    setStartHour(from); setSaidHour(from);
  }
  // Taken by someone else since the card was drawn: said, rather than the hour
  // quietly moving to another one.
  const presetTaken = !!presetSlot && cleanerSlots !== null
    && busyWindowsOn(cleanerSlots, String(presetSlot.date)).some((b: { s: number; e: number }) => b.s < Number(presetSlot.e ?? presetSlot.s + 60) && Number(presetSlot.s) < b.e);
  // Every way the form closes: the next opening reads her busy hours afresh
  // and suggests from scratch.
  const resetClock = () => { setSlotsOf(null); setSaidHour(null); setSuggestedFor(''); setAdvancedFor(''); setPresetFor(''); setSlotLen(null); };
  const [pendingBookingId, setPendingBookingId] = useState<string | null>(null);
  const [cancellingBooking, setCancellingBooking] = useState(false);
  const unsubBookingRef = useRef<(() => void) | null>(null);

  // What this provider charges for the types chosen: each type at its own price
  // (servicePricing) or the base price, and the dearest of them when several
  // are chosen. A type with no price of its own counts at the base price — left
  // out, adding a cheap type to it lowered the whole booking.
  const effectivePrice = cleaner
    ? (() => {
        return bookingRate(cleaner, serviceTypes) ?? 0;
      })()
    : 0;
  // She has set no price for what was chosen: nothing to book at (lib/providerPrice).
  const noPrice = !!cleaner && effectivePrice <= 0;
  // With no service chosen there is no price either, and that is what is said: "the
  // provider has not set a price" came up about one who has (24.12.2026).
  const noService = serviceTypes.length === 0 && (cleaner?.types?.length ?? 0) > 0;
  // She offers no service: he was told to choose one, and there was none (24.12.2026).
  const noServices = !!cleaner && !(cleaner.types?.length > 0);
  const total   = jobTotal(effectivePrice, hours);
  const LOCALE_MAP: Record<string, string> = { he: 'he-IL', en: 'en-GB', ru: 'ru-RU', ar: 'ar-u-nu-latn', fr: 'fr-FR', hi: 'hi-IN', uk: 'uk-UA' };
  const fmtDate = (d: Date) => d.toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\u200F/g, '');

  const handleBook = async () => {
    if (bookingLock.current || saving) {   // כבר בתהליך — מנע הזמנה כפולה
      // One that has not left the phone yet is still going out: said, not a dead button.
      if (unsentRef.current) Alert.alert('', trNow(unsentRef.current === 'slow' ? 'bookNoNet' : 'bookStillSending'));
      return;
    }
    if (noService) return Alert.alert('', trNow('pickServiceHint'));
    if (noServices || noPrice) return Alert.alert('', trNow(noServices ? 'noServiceCantBook' : 'noPriceCantBook'));
    if (offToday) return Alert.alert('', t.notAvailBtn);
    // A form left open: the lists do not show whoever has a block between the two (lib/chatBlock).
    if (blockWith(cleaner.id) !== 'none') return Alert.alert('', trNow('bookBlockedPair'));
    // אותה בדיקה לכתובת שנערכה ולכתובת שמורה (lib/addressLine addressGap): רחוב,
    // מספר, עיר, ובבניין גם קומה ודירה. שמורה שחסר בה פרט נפתחת לעריכה, עם הסבר.
    // As the line says it, sent with the field still open.
    const { street: addrStreet, city: addrCity, floor: addrFloor, apt: addrApt, isPrivate: addrPrivate } = settleAddr();
    const gap = addressGap({ street: addrStreet, city: addrCity, floor: addrFloor, apt: addrApt, isPrivate: addrPrivate }, CITY_COORDS);
    if (gap) {
      if (!addrEditMode && (addrStreet.trim() || addrCity.trim())) setAddrShort(true);
      setAddrEditMode(true);
      return Alert.alert(t.error, trNow(ADDRESS_GAP_TEXT[gap]));
    }
    const address = buildFullAddress(addrCity, addrStreet, addrFloor, addrApt, addrPrivate);
    // The town the provider sees before she approves (Ofek, 2.12.2026: "at least
    // the city, so she can choose"). Read from the whole address: an older saved
    // address is one line in addrStreet with addrCity empty, and the booking
    // reached her with no place at all. Not the town field on its own: the line
    // splitter puts any last part there, "כניסה ב" included.
    const placeForCleaner = cityFromAddress(address, CITY_COORDS);
    // No town, no booking (Ofek, 12.12.2026): the check above asks for it.

    // ── ולידציה: אמצעי תשלום שנותן השירות מקבל ───────────────────────────
    // הטופס זוכר את אמצעי התשלום מהפעם הקודמת — אולי כזה שנותן השירות הזה לא
    // מציע. אז אף כפתור לא דלק, וההזמנה נשמרה בכל זאת עם אמצעי שאי אפשר לשלם בו.
    {
      const offered: string[] = Array.isArray(cleaner?.payment) ? cleaner.payment : [];
      if (offered.length > 0 && !offered.includes(payment)) {
        return Alert.alert(t.error, (t as any).selectPaymentMethod ?? 'בחר/י אמצעי תשלום');
      }
    }

    // מנקת דמו קיימת רק במכשיר הזה: אין לה חשבון ואין מי שיראה את ההזמנה.
    // הסירוב ש-lib/demoMode מבטיח. באתר הוא בשער, וכאן לא נקרא מעולם.
    if (isDemoCleanerId(cleaner?.id)) {
      return Alert.alert('', (t as any).botBookMsg ?? 'זהו נותן שירות לדוגמה — אי אפשר להזמין אותו.');
    }

    // ── ולידציה: חובה לבחור סוג ניקיון ──────────────────────────────────
    if (serviceTypes.length === 0) {
      return Alert.alert(t.error, (t as any).selectServiceTypeMulti ?? 'יש לבחור סוג ניקיון');
    }

    // ── ולידציה: שעה לא בעבר ─────────────────────────────────────────────
    const selectedDateTime = new Date(bookingDate);
    selectedDateTime.setHours(Math.floor(startHour), startHour % 1 === 0.5 ? 30 : 0, 0, 0);
    if (selectedDateTime <= israelNow()) {
      return Alert.alert(t.error, t.pastTimeError);
    }

    // ── ולידציה: בתוך ימי ושעות העבודה של המנקה ──────────────────────────
    // שום דבר לא בדק את זה: אפשר היה להזמין מנקה ביום שסימנה כחופש, או בשש
    // בבוקר כשהיום שלה מתחיל בתשע. הביקורים של סדרה נופלים על אותו יום בשבוע.
    const offHours = (v: { verdict: string; start?: number; end?: number }) => {
      const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;
      Alert.alert((t as any).notWorkingTitle ?? 'נותן השירות לא עובד/ת בזמן שבחרת', v.verdict === 'day-off'
        ? ((t as any).notWorkingDayMsg ?? 'נותן השירות לא עובד/ת ביום שבחרת. בחר/י יום אחר.')
        : ((t as any).notWorkingHoursMsg ?? 'ביום הזה נותן השירות עובד/ת רק בין {start} ל-{end}. בחר/י שעה ומשך שנכנסים בטווח הזה.')
            .replace('{start}', hhmm(v.start!)).replace('{end}', hhmm(v.end!)));
    };
    {
      const v = workingHoursVerdict(cleaner?.availability, bookingDate.getDay(), startHour, hours, cleaner?.availabilitySet === true);
      if (v.verdict === 'day-off' || v.verdict === 'outside-hours') return offHours(v);
    }

    // תאריך מקומי (לא UTC) — חייב להיות זהה לפורמט שבו ההזמנה נשמרת, אחרת הבדיקה רצה על היום הלא נכון
    const localDateStr = `${bookingDate.getFullYear()}-${String(bookingDate.getMonth()+1).padStart(2,'0')}-${String(bookingDate.getDate()).padStart(2,'0')}`;

    // The urgent requests this booking takes the place of (asked below).
    let insteadOf: string[] = [];
    let insteadOfPost = '';   // …and the job on the board

    // כל הוולידציות הסינכרוניות עברו — נעל מיד (לפני הבדיקות האסינכרוניות)
    // כדי שלחיצה כפולה מהירה לא תיצור שתי הזמנות
    bookingLock.current = true;
    // …and the button says so at once, as on the website: with no reception the checks below
    // take seconds, and it looked as if it had not been pressed (31.12.2026). Every way out
    // of them frees both. Closed meanwhile (handleClose): nothing went out yet, nothing will.
    setSaving(true);
    const asked = sendRun.current;
    const free = () => { bookingLock.current = false; setSaving(false); };

    // ── ולידציה: ללקוח אין כבר ניקיון בשעות האלה ─────────────────────────
    // אותו שומר של "ניקיון בזמן שלך" ושל ניקוי דחוף (lib/clientClash). קודם
    // הייתה כאן בדיקה משלה: היא לא ראתה בקשה דחופה פתוחה — אפשר היה להזמין
    // נותן שירות ישירות על שעות של בקשה דחופה שכבר בחוץ — היא ספרה גם הזמנה
    // שפגה או שאף אחד לא ענה עליה עד שעברה שעתה, וההודעה שלה האשימה את נותן
    // השירות ("כבר תפוס") כשהחפיפה היא של הלקוח עצמו.
    {
      const pad = (n: number) => String(n).padStart(2, '0');
      const myStart = `${pad(selectedDateTime.getHours())}:${pad(selectedDateTime.getMinutes())}`;
      const clash = await clashingRequests(auth.currentUser?.uid || '', localDateStr, myStart, hours);
      if (sendRun.current !== asked) return;
      const post = postOnly(clash);
      if (clash.length && !post && !urgentOnly(clash)) {
        free();
        setDayRead(n => n + 1);
        return Alert.alert('' + t.overlapTitle, clashText(clash));
      }
      // Or his own job on the board, which nobody has taken: the server tells him to choose
      // a provider from the list, and here he was refused because of it (31.12.2026).
      if (post) {
        const yes = await new Promise<boolean>(answer => Alert.alert('', postSwapText(clash, cleaner.name), [
          { text: t.closeBtn, style: 'cancel', onPress: () => answer(false) },
          { text: trNow('postSwapBtn'), onPress: () => answer(true) },
        ], { cancelable: true, onDismiss: () => answer(false) }));
        if (!yes) { free(); return; }
        insteadOfPost = clash[0].id;
      }
      // Only his own urgent request, which nobody has taken: choosing a provider
      // himself is the way out it was told to offer, so this booking takes its
      // place (24.12.2026). It stays out until this one is about to be sent.
      if (clash.length && !post) {
        const yes = await new Promise<boolean>(answer => Alert.alert('', trNow('urgentSwapAsk', { name: cleaner.name }), [
          { text: t.cancel, style: 'cancel', onPress: () => answer(false) },
          { text: t.confirmBtnText, onPress: () => answer(true) },
        ], { cancelable: true, onDismiss: () => answer(false) }));
        if (!yes) { free(); return; }
        insteadOf = clash.map(d => d.id);
      }
      // The question can stand open for as long as he likes: the hour may have come under it (31.12.2026).
      if ((insteadOfPost || insteadOf.length) && selectedDateTime <= israelNow()) {
        free();
        return Alert.alert(t.error, t.pastTimeError);
      }
    }

    // ── ולידציה: נותן השירות כפי שהוא עכשיו ──────────────────────────────
    // המחיר, השירותים, הימים והשעות שלו והשעות התפוסות — הכול מקריאה אחת של
    // המסמך שלו ברגע הלחיצה, מול מה שהטופס הראה (lib/orderFacts, כמו באתר).
    // קודם נקראו רק השעות התפוסות, וטופס שנשאר פתוח הזמין במחיר הישן (1.1.2027).
    // נכשלת סגורה: בלי תשובה לא מזמינים.
    {
      const startStr = `${String(Math.floor(startHour)).padStart(2, '0')}:${startHour % 1 === 0.5 ? '30' : '00'}`;
      try {
        const no = refusedNow(cleaner, await herNow(cleaner.uid || cleaner.id), { services: serviceTypes, payment, bookingDate: localDateStr, startTime: startStr, hours }, ymd(israelNow()));
        if (sendRun.current !== asked) return;
        if (no) {
          free();
          // Read again: the hour shows as taken, and her price, services and hours as they are now.
          setHerRead(n => n + 1);
          if (no.why === 'hours') return offHours(no);
          if (no.why === 'taken') return Alert.alert('' + t.overlapTitle, t.cleanerBusyMsg ?? 'נותן השירות תפוס/ה בשעות אלה — נסה שעה אחרת');
          return Alert.alert('', no.why === 'gone' ? t.cleanerNotFound : no.why === 'off' ? t.notAvailBtn : trNow(no.why === 'noPrice' ? 'noPriceCantBook' : 'stMovedOther'));
        }
      } catch (err) {
        if (sendRun.current !== asked) return;
        free();
        if (!(err instanceof AvailabilityUnknownError)) logError('home:cleanerBusyCheck', err);
        return Alert.alert(t.error, (t as any).availabilityUnknownMsg ?? 'לא הצלחנו לבדוק את זמינות נותן השירות כרגע. בדוק/י את החיבור ונסה/י שוב');
      }
    }

    // ── שמור כתובת ותשלום אחרונים ───────────────────────────────────────
    upsertStructuredAddress({ address, city: addrCity, street: addrStreet, floor: addrFloor, apt: addrApt, isPrivate: addrPrivate }).then(rereadAddresses).catch(() => {});
    SecureStore.setItemAsync('last_payment_method', payment).catch(() => {});

    // ── עבור מיד למסך: "שולח..." עד שההזמנה באמת אצל השרת ───────────────
    const cleanerUid = cleaner.uid || cleaner.id;
    const stH = String(Math.floor(startHour)).padStart(2, '0');
    const stM = startHour % 1 === 0.5 ? '30' : '00';
    const startTimeStr = `${stH}:${stM}`;
    const dateStr = bookingDate.toLocaleDateString(LOCALE_MAP[lang] || 'he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' }).replace(/\u200F/g, '');
    setBookedDetails({ name: cleaner.name, hours, total, cleanerUid, startTime: startTimeStr, dateStr, address, perVisit: isRecurring(recurring) });
    const run = ++sendRun.current;
    let sent = false;
    let unsentId = '';
    unsentRef.current = 'going';
    setSending('sending');
    setShowWaiting(true);

    setSaving(true);
    try {
      await withSlowNotice(SAVE_WAIT_MS, (async () => {
      const clientUid = auth.currentUser?.uid || '';
      let clientName = 'לקוח';
      try {
        const cliSnap = await getDoc(doc(db, 'users', clientUid));
        clientName = firstNameOf(cliSnap.data()?.name) || 'לקוח';
      } catch (_) {}
      const startHH = String(Math.floor(startHour)).padStart(2, '0');
      const startMM = startHour % 1 === 0.5 ? '30' : '00';
      // חשב חלון עסוק — שעון ישראל, כמו העבודה עצמה
      const busyFields = busyFieldsOf({ bookingDate: localDateStr, startTime: `${startHH}:${startMM}`, hours });

      const paymentStatus = awaitingState(payment);
      // The address goes to private/details in the same batch. On the booking,
      // the cleaner's own list query kept returning it after a cancellation, when
      // she may no longer read the booking itself. See lib/bookingDetails.
      const bookingRef = doc(collection(db, 'bookings'));
      const booking = {
        cleanerId: cleaner.id, cleanerName: cleaner.storedName ?? cleaner.name,
        clientUid, clientName, hours, payment, paymentStatus, total,
        addrCity: placeForCleaner, addrPrivate,
        // Client picked this cleaner by name — no advert behind it, so no
        // re-post offer if they later pull out. See lib/bookingOrigin.
        origin: 'direct',
        status: 'pending', createdAt: new Date().toISOString(),
        bookingDate: `${bookingDate.getFullYear()}-${String(bookingDate.getMonth()+1).padStart(2,'0')}-${String(bookingDate.getDate()).padStart(2,'0')}`,
        startTime: `${startHH}:${startMM}`,
        recurring,
        // The visits are booked by the server when the provider approves
        // (lib/recurringSeries); no dates are picked on the form any more.
        recurringDates: [],
        serviceType: serviceTypes.join(' + '),
        serviceTypes: serviceTypes,
        ...roomsField(rooms, serviceTypes),
        pricePerHour: effectivePrice,
        ...busyFields,
      };
      const clientPhone = await ownPhone(clientUid);
      const detailsRef = doc(db, 'bookings', bookingRef.id, 'private', 'details');
      const details = { address, addrStreet, addrFloor, addrApt, phone: clientPhone };
      // Until it is there: closed before that, the client is told at the next opening.
      unsentId = bookingRef.id;
      await keepUnsent({ uid: clientUid, path: 'bookings', id: unsentId, name: String(cleaner.name || ''), date: localDateStr, time: startTimeStr });
      if (insteadOf.length || insteadOfPost) {
        // The request (or his job on the board) off and the booking made, both or neither, as on the website: a
        // booking that was refused left the client with neither (24.12.2026). A
        // transaction does not wait in the phone for a connection as a batch does, so
        // it is tried again until there is an answer, and the form stays shut till then.
        let went = false;
        for (;;) {
          try {
            await sendInPlaceOf((asked) => runTransaction(db, async (tx) => {
              if (went && (await tx.get(bookingRef).catch(goneIfRefused))?.exists()) return;   // saved, and its answer lost
              const reqs = await Promise.all(insteadOf.map(id => tx.get(doc(db, 'urgentRequests', id)).catch(goneIfRefused)));
              if (reqs.some(r => r?.data()?.status === 'taken')) throw new Error('URGENT_TAKEN');
              const post = insteadOfPost ? await tx.get(doc(db, 'bookings', insteadOfPost)).catch(goneIfRefused) : undefined;
              const postOff = !!post && postComesOff(post.data());
              if (!asked && (reqs.some(r => r?.data()?.status !== 'open') || (!!insteadOfPost && !postOff))) throw new OffElsewhereError();
              for (const r of reqs) if (r?.data()?.status === 'open') tx.update(r.ref, { status: 'cancelled' });
              // As he takes it down himself (removeOwnOpenJob).
              if (post && postOff) tx.update(post.ref, { status: 'cancelled', cancelledBy: 'client', cancelledAt: new Date().toISOString() });
              tx.set(bookingRef, booking);
              tx.set(detailsRef, details);
              went = true;
            }), clientUid, { date: localDateStr, startTime: booking.startTime, hours }, [...insteadOf, insteadOfPost]);
            break;
          } catch (err) {
            // Not for an hour that has come meanwhile.
            if (whyNotSaved(err) !== 'offline' || Date.now() >= selectedDateTime.getTime()) throw err;
            await new Promise(r => setTimeout(r, 5000));
          }
        }
        for (const id of insteadOf) void removeUrgentRequest(id);
      } else {
        const bookingBatch = writeBatch(db);
        bookingBatch.set(bookingRef, booking);
        bookingBatch.set(detailsRef, details);
        await bookingBatch.commit();
      }
      void dropUnsent(unsentId);
      void markHasBooked(clientUid);

      // ── שמור bookingId והאזן לשינוי סטטוס ───────────────────────────────
      const here = sendRun.current === run;   // the window is still on this booking
      sent = true;
      // What the next order opens on, in any of the forms (lib/orderMemory).
      rememberOrder({ address, house: addrPrivate, services: serviceTypes });
      unsentRef.current = '';
      bookingLock.current = false;
      if (here) {
        setSending('');
        setPendingBookingId(bookingRef.id);
        setSaving(false);
      }
      // עדכן existingBookings כדי שבדיקת חפיפה תעבוד מיידית
      onBookingCreated?.(cleaner.id, {
        ...busyFields, hours,
        id: bookingRef.id, status: 'pending', cleanerId: cleaner.id, cleanerName: cleaner.name,
        startTime: `${startHH}:${startMM}`,
        bookingDate: `${bookingDate.getFullYear()}-${String(bookingDate.getMonth()+1).padStart(2,'0')}-${String(bookingDate.getDate()).padStart(2,'0')}`,
        serviceType: serviceTypes.join(' + '), total, createdAt: new Date().toISOString(),
        address, addrCity, addrStreet, addrFloor, addrApt, addrPrivate,
      });

      // ── האזן לשינוי סטטוס (אישור מנקה) ──────────────────────────────────
      if (here && unsubBookingRef.current) unsubBookingRef.current();
      if (here) unsubBookingRef.current = onSnapshot(doc(db, 'bookings', bookingRef.id), (snap) => {
        const status = snap.data()?.status;
        if (status === 'confirmed' || status === 'active') {
          if (unsubBookingRef.current) { unsubBookingRef.current(); unsubBookingRef.current = null; }
          // Claim it: this screen is about to say so itself, and the home
          // screen's dialog would otherwise say the same thing on top of it.
          setAnnouncedBooking(bookingRef.id);
          setShowWaiting(false);
          setShowSuccess(true);
        }
        // Closed, and not back to the form: filled and with "confirm" lit it was sent a second
        // time to the provider who had just declined, and what he had to be told waited under it
        // (31.12.2026). The home screen says it, as for any booking.
        if (status === 'cancelled' || status === 'expired') handleClose();
      });
      // busySlots לא נכתב מכאן: חוקי Firestore מתירים למשתמש לכתוב רק למסמך
      // שלו, אז ניסיון של הלקוח לעדכן את מסמך המנקה נדחה תמיד (וה-catch בלע
      // את זה בשקט). המנקה גוזר את busySlots אצלו מההזמנות שלו — ראה
      // lastBusySlotsRef במאזין ההזמנות של המנקה.
      // ההתראה למנקה — דרך שרת ההתראות (lib/notify), שקורא את ההזמנה עצמה.
      void notify({ event: 'new_booking', bookingId: bookingRef.id });
      // ── The day-before local reminder ───────────────────────────────────
      // Only the permission here: it is set once the provider approves, and
      // follows the booking from then on (lib/dayBeforeReminder, app/_layout.tsx sync).
      await askToRemind();
      onBookingCreated?.(cleaner.id);
      })(), () => {
        // No answer in 15 seconds. The booking waits in the phone and goes out
        // with the connection, so the form stays shut: a second press is a
        // second booking.
        if (sent) return;
        unsentRef.current = 'slow';
        if (sendRun.current === run) setSending('slow');
      });
    } catch (err: any) {
      // It is booked; only something after it failed.
      if (sent) { logError('home:afterBooking', err); return; }
      const why = notSavedText(err);
      // No answer to the last: looked for at the next opening (lib/unsentBooking).
      if (unsentId && !why) void dropUnsent(unsentId);
      unsentRef.current = '';
      bookingLock.current = false;
      if (sendRun.current === run) {
        // Back to the form, with everything filled.
        setSending('');
        setSaving(false);
        setShowWaiting(false);
        setBookedDetails(null);
      }
      // His urgent request was taken a moment before: that is the cleaning he has.
      if (err?.message === 'URGENT_TAKEN') { setDayRead(n => n + 1); Alert.alert('', trNow('urgentCancelTakenMsg')); return; }
      if (err instanceof PostStaysError || err instanceof HoursHeldError) setDayRead(n => n + 1);
      // Or his job on the board was: nothing was called off and nothing sent.
      if (err instanceof PostStaysError) { Alert.alert('', trNow(err.text)); return; }
      // Or he has another cleaning at these hours by now, booked elsewhere meanwhile.
      if (err instanceof HoursHeldError) { Alert.alert('' + t.overlapTitle, clashText(err.clash)); return; }
      Alert.alert(why ? '' : t.error, why ? trNow(why) : t.bookingCreateError ?? 'שגיאה ביצירת ההזמנה — נסה שוב');
    }
  };

  const sendInlineChat = async () => {
    const msg = inlineChatText.trim();
    if (!msg || !bookedDetails?.cleanerUid) return;
    const clientUid = auth.currentUser?.uid || '';
    const chatId = [clientUid, bookedDetails.cleanerUid].sort().join('_');
    setInlineChatText('');
    setInlineChatOpen(true);   // פתח את הפאנל כדי שיראה את ההודעה
    setTimeout(() => inlineChatScroll.current?.scrollToEnd({ animated: true }), 150);
    try {
      await sendChatText(chatId, {
        text: msg, from: 'client', fromUid: clientUid,
        createdAt: new Date().toISOString(),
      });
      await setDoc(doc(db, 'chats', chatId), {
        participants: [clientUid, bookedDetails.cleanerUid].sort(),
        lastMessage: msg,
        lastMessageAt: new Date().toISOString(),
        // Who wrote last: the other side's "new message" popup goes by it.
        lastSenderUid: clientUid,
        unreadBy: arrayUnion(bookedDetails.cleanerUid), deletedFor: [],
      }, { merge: true });
      setTimeout(() => inlineChatScroll.current?.scrollToEnd({ animated: true }), 200);
      // דרך שרת ההתראות: הוא בודק שהשולח בשיחה, כותב את הנוסח, ולא שולח למי
      // שכבר נמצא בצ'אט הזה. ראה lib/notify ו-lib/chatPresence.
      void notify({ event: 'message', chatId });
    } catch (err) {
      // לא נשלחה: הטקסט חוזר ונאמר לו, כמו ב-messages.tsx (סקירה 20.12.2026).
      logError('home:write', err);
      setInlineChatText(now => now.trim() ? now : msg);
      Alert.alert('', trNow(notSavedText(err) || 'msgNotSent'));
    }
  };

  // שליחת תמונה בצ'אט המוטמע
  const sendInlineImage = async () => {
    if (!bookedDetails?.cleanerUid) return;
    // Camera or gallery (lib/JobPhotos pickPhotoUri).
    const srcUri = await pickPhotoUri(t);
    if (!srcUri) return;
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
    const clientUid = auth.currentUser?.uid || '';
    const otherUid = bookedDetails.cleanerUid;
    const chatId = [clientUid, otherUid].sort().join('_');
    setInlineChatOpen(true);
    try {
      await addDoc(collection(db, 'chats', chatId, 'messages'), { type: 'image', imageBase64: `data:image/jpeg;base64,${base64Data}`, from: 'client', fromUid: clientUid, createdAt: new Date().toISOString() });
      await setDoc(doc(db, 'chats', chatId), { participants: [clientUid, otherUid].sort(), lastMessage: '📷', lastMessageAt: new Date().toISOString(), lastSenderUid: clientUid, unreadBy: arrayUnion(otherUid), deletedFor: [] }, { merge: true });
      void notify({ event: 'message', chatId });   // an image or a voice note rings like text
      setTimeout(() => inlineChatScroll.current?.scrollToEnd({ animated: true }), 200);
    } catch (err) { logError('home:inlineChat', err); Alert.alert(t.imageSendError, trNow(notSavedText(err) || 'msgNotSent')); }
  };

  // הקלטה קולית בצ'אט המוטמע — press and hold, let go to send (lib/useHoldToRecord).
  // Throws only when the note itself was not saved.
  const sendInlineVoice = async (audioBase64: string) => {
    if (!bookedDetails?.cleanerUid) return;
    const clientUid = auth.currentUser?.uid || '';
    const otherUid = bookedDetails.cleanerUid;
    const chatId = [clientUid, otherUid].sort().join('_');
    setInlineChatOpen(true);
    await addDoc(collection(db, 'chats', chatId, 'messages'), { type: 'audio', audioBase64, from: 'client', fromUid: clientUid, createdAt: new Date().toISOString() });
    // The note is sent; this only moves the thread up both lists (9.12.2026).
    try {
      await setDoc(doc(db, 'chats', chatId), { participants: [clientUid, otherUid].sort(), lastMessage: '🎤', lastMessageAt: new Date().toISOString(), lastSenderUid: clientUid, unreadBy: arrayUnion(otherUid), deletedFor: [] }, { merge: true });
    } catch (err) { logError('home:inlineChat', err); }
    void notify({ event: 'message', chatId });   // an image or a voice note rings like text
    setTimeout(() => inlineChatScroll.current?.scrollToEnd({ animated: true }), 200);
  };
  const inlineBlock = useChatBlock(bookedDetails?.cleanerUid || '');
  const inlineVoice = useHoldToRecord(sendInlineVoice, 'home:inlineChat',
    // The chat is on the waiting and the confirmed screens only.
    visible && inlineChatOpen && bookedDetails && !sending && (showWaiting || showSuccess) && inlineBlock === 'none' ? bookedDetails.cleanerUid : '');

  const handleClose = () => {
    // One still going out keeps going; its answer is no longer this screen's.
    sendRun.current++;
    if (!unsentRef.current) bookingLock.current = false;   // it was still being checked (handleBook)
    setSending(''); setSaving(false); resetAddress();
    setPickedHours(undefined); setPickedRooms(undefined); setPayment(undefined);
    setBookingDate(israelNow()); setStartHour(9); setRecurring('once');
    // Next opening starts over: her first free hour, and the next working day
    // if today is done.
    resetClock();
    setServiceTypes(undefined); setShowSuccess(false); setBookedDetails(null);
    setAnnouncedBooking(null);
    setShowWaiting(false); setPendingBookingId(null);
    // The listener on the booking just left goes with it. Left running, an
    // answer that arrived later set the "confirmed" screen on this hidden
    // form, and it then came up for whatever was booked next. The home
    // screen's own popup announces the answer from here on.
    if (unsubBookingRef.current) { unsubBookingRef.current(); unsubBookingRef.current = null; }
    setInlineChatOpen(false); setInlineChatText('');
    onClose();
  };
  // A push of another chat was tapped: this window goes first (lib/openChat). The
  // booking itself keeps waiting, as when it is closed by hand.
  useEffect(() => {
    if (!visible || !(showWaiting || showSuccess)) return;
    return onCloseChats(() => { handleClose(); return true; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, showWaiting, showSuccess]);

  // ── ביטול הזמנה ממסך המתנה ──────────────────────────────────────────────
  const handleCancelPending = async () => {
    if (!pendingBookingId) return;
    if (unsubBookingRef.current) { unsubBookingRef.current(); unsubBookingRef.current = null; }
    setCancellingBooking(true);
    try {
      // The same cancellation every other screen writes (profile.tsx), and the
      // same push. A bare {status:'cancelled'} told nobody: the notify Worker
      // holds a new booking's hour on her pendingSlots the moment it is made,
      // and only booking_cancelled lets it go — so the hour stayed blocked for
      // every other client, her "התפנה לי מקום" over it stayed hidden, and with
      // no cancelledBy the website never showed her the cancellation (audit
      // 22.11.2026). In a transaction, so an answer that landed a second earlier
      // is seen: a job already under way or over is not this screen's to cancel.
      // Saved and its answer lost, it still counts as cancelled here, and she is
      // told (lib/bookingChange, 24.12.2026).
      await changeBooking(pendingBookingId, (live) => (
        live?.status === 'pending' || live?.status === 'confirmed'
          ? { status: 'cancelled', cancelledBy: 'client', cancelledAt: new Date().toISOString() } : null
      ), () => { void notify({ event: 'booking_cancelled', bookingId: pendingBookingId }); });
      // busySlots לא מנוקה מכאן: הלקוח אינו מורשה לכתוב למסמך המנקה (חוקי
      // Firestore). השרת משחרר את השעה עם booking_cancelled.
    } catch (err) {
      // A transaction needs the server: offline it fails, and the screen must
      // not close as if the booking were cancelled (review 22.11.2026).
      logError('home:write', err);
      setCancellingBooking(false);
      const why = notSavedText(err);
      if (why) Alert.alert('', trNow(why)); else Alert.alert(t.error, t.updateStatusError);
      return;
    }
    setCancellingBooking(false);
    setShowWaiting(false);
    setPendingBookingId(null);
    setBookedDetails(null);
    resetClock();
    // As handleClose: the next booking, with anyone, starts with nothing said
    // rather than with these, written unless he noticed (review 21.12.2026).
    setPickedHours(undefined); setPickedRooms(undefined); setServiceTypes(undefined); setPayment(undefined); resetAddress();
    onClose();
  };
  // The form closed by hand with something changed in it: asked first (lib/leaveAsk,
  // 31.12.2026). One already pressed goes out, asked or not.
  const { by, leave } = useLeaveAsk(visible ? 'open' : '', () => JSON.stringify([
    [...serviceTypes].sort(), rooms, hours, ymd(bookingDate), startHour, recurring, payment, addressTidy(typedAddr ?? opens)]));
  const askClose = () => (saving || bookingLock.current ? handleClose() : leave(handleClose));
  // Another provider's personal link came over this form, and it stood there with the first one's
  // name on it: an order meant for one went to the other. With nothing changed in it, it makes
  // room; else he is asked, once for each link (1.1.2027). What was sent is read to its end.
  const askedForLink = useRef('');
  useEffect(() => {
    if (!visible || !linkTo || askedForLink.current === linkTo || saving || bookingLock.current || showWaiting || showSuccess) return;
    askedForLink.current = linkTo;
    askClose();
  }, [visible, linkTo]); // eslint-disable-line react-hooks/exhaustive-deps
  // Both windows: the line stays in sight, and the confirmed one opens at its top (lib/useLineInSight).
  const sentLine = useLineInSight(sentScroll, !bookedDetails ? '' : showWaiting ? 'wait' : showSuccess ? 'done' : '', bookingKeys.up, inlineChat.load !== 'wait');
  if (!cleaner) return null;

  // ── מסך המתנה לאישור ──
  if (showWaiting && bookedDetails) {
    return (
      <AppWindow visible={visible} onRequestClose={handleClose} color={C.bg}>
          {/* As the form: iPhone by the scroll itself, Android by the padding (see sentScroll). */}
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? undefined : 'padding'}>
          <ScrollView ref={sentScroll} {...sentLine} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16, gap: 12 }}>

            {/* אנימציית המתנה */}
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.blueLight, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.blue }}>
              <ActivityIndicator size="large" color={C.blue} accessibilityLabel={sending ? trNow('urgentSending') : t.pendingSentMsg} />
            </View>

            <T style={{ fontSize: 20, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>
              {sending ? trNow('urgentSending') : t.pendingTitle}
            </T>
            {sending === 'slow' ? (
              <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '700', color: '#B45309', textAlign: 'center', lineHeight: 20 }}>
                {trNow('bookNoNet')}
              </T>
            ) : !sending ? (
              <T style={{ fontSize: 13, color: C.blue, textAlign: 'center', lineHeight: 18 }}>
                {t.pendingSentMsg}
              </T>
            ) : null}

            {/* כרטיס פרטי הזמנה */}
            <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 14, width: '100%', gap: 8, borderWidth: 1, borderColor: C.blueBorder, elevation: 3 }}>
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                <T style={{ color: '#6B7280', fontSize: 13 }}>{t.cleanerLabel}</T>
                <T style={{ fontWeight: '800', color: '#1C1917', fontSize: 13 }}>{bookedDetails.name}</T>
              </View>
              <View style={{ height: 1, backgroundColor: C.blueLight }} />
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                <T style={{ color: '#6B7280', fontSize: 13 }}>{t.dateAndTimeLabel}</T>
                <T style={{ fontWeight: '800', color: '#1C1917', fontSize: 13 }}>{bookedDetails.dateStr} · {bookedDetails.startTime}</T>
              </View>
              <View style={{ height: 1, backgroundColor: C.blueLight }} />
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                <T style={{ color: '#6B7280', fontSize: 13 }}>{(t as any).hoursLabel ?? t.hoursUnit}</T>
                <T style={{ fontWeight: '800', color: '#1C1917', fontSize: 13 }}>{settleWords(lang).hours(bookedDetails.hours)}</T>
              </View>
              <View style={{ height: 1, backgroundColor: C.blueLight }} />
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                <T style={{ color: '#6B7280', fontSize: 13 }}>{t.totalLabel}</T>
                <T style={{ fontWeight: '900', color: C.blue, fontSize: 17 }}>₪{bookedDetails.total}{bookedDetails.perVisit ? ` ${trNow('serPerVisit')}` : ''}</T>
              </View>
              <View style={{ height: 1, backgroundColor: C.blueLight }} />
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                <T style={{ color: '#6B7280', fontSize: 13 }}>{t.addressLabel}</T>
                <T style={{ fontWeight: '700', color: '#1C1917', fontSize: 13, maxWidth: '60%', textAlign: 'right' }}>{addressText(bookedDetails.address, trLang())}</T>
              </View>
            </View>

            {/* ─── צ'אט עם המנקה ─── */}
            {/* Same key on both screens: the waiting screen turning into the
                confirmed one keeps this chat, and a finger on its mic. */}
            {!sending && <InlineBookingChat
              key="inlineChat"
              open={inlineChatOpen}
              onToggle={() => setInlineChatOpen(v => !v)}
              otherUid={bookedDetails?.cleanerUid || ''}
              chatId={inlineChatId}
              messages={inlineChatMsgs}
              load={inlineChat.load}
              onAgain={inlineChat.again}
              gone={inlineChat.gone}
              side={inlineChat.side}
              text={inlineChatText}
              onChangeText={setInlineChatText}
              onSend={sendInlineChat}
              onSendImage={sendInlineImage}
              onStartRecording={inlineVoice.start}
              onStopRecording={inlineVoice.stop}
              isRecording={inlineVoice.recording}
              recordingClock={inlineVoice.clock}
              scrollRef={inlineChatScroll}
              clientUid={auth.currentUser?.uid || ''}
              who={bookedDetails?.name || trNow('providerWord')}
              accentColor={C.blue}
              bgColor={C.blueLight}
              borderColor={C.blueBorder}
            />}
          </ScrollView>

          {/* הכפתורים מחוץ לגלילה, קבועים בתחתית. הקטנת המסך לבד לא הספיקה: הצ'אט
              שמעליהם נפתח מעצמו כשיש בו הודעה (למשל בקשת תשלום ביט), והוסיף עד
              280 נקודות שדחפו אותם מתחת לקצה. כך הם גלויים תמיד. */}
          {!noSentButtons && (
          <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 12, gap: 8 }}>
            {/* כפתור ביטול */}
            <TouchableOpacity
              style={{ ...BTN, backgroundColor: cancellingBooking || sending ? '#F1F5F9' : '#FEE2E2', width: '100%', borderWidth: 1.5, borderColor: cancellingBooking || sending ? '#CBD5E1' : '#FCA5A5' }}
              // Asked first, in the words of his list of bookings (lib/declineAsk): one tap, next to
              // "my bookings", called the cleaning off with no way back (31.12.2026).
              onPress={() => Alert.alert(t.cancelConfirmTitle, t.cancelConfirmMsg, [
                { text: t.cancelKeepBooking, style: 'cancel' },
                { text: t.cancelConfirmBtn, style: 'destructive', onPress: () => { void handleCancelPending(); } },
              ])}
              disabled={cancellingBooking || !!sending}
              accessibilityState={{ disabled: cancellingBooking || !!sending }}
            >
              <T style={{ fontSize: 15, fontWeight: '800', color: cancellingBooking || sending ? TEXT.grey : TEXT.red, textAlign: 'center' }}>
                {cancellingBooking ? t.cancellingText : t.cancelBookingBtn}
              </T>
            </TouchableOpacity>

            {/* כפתור ההזמנות שלי */}
            <TouchableOpacity
              style={{ ...BTN, backgroundColor: '#fff', width: '100%', borderWidth: 1, borderColor: '#D1D5DB' }}
              onPress={() => { handleClose(); pushAfterSheet(router, '/profile?section=active'); }}
            >
              <T style={{ fontSize: 15, fontWeight: '800', color: '#6B7280', textAlign: 'center' }}>{t.viewMyBookings}</T>
            </TouchableOpacity>

            {/* כפתור חזרה למסך הבית */}
            <TouchableOpacity
              style={{ ...BTN, backgroundColor: '#fff', width: '100%', borderWidth: 1, borderColor: '#D1D5DB', flexDirection: 'row', gap: 8 }}
              onPress={handleClose}
            >
              <T style={{ fontSize: 15, fontWeight: '700', color: '#374151', textAlign: 'center' }}>{t.backToHome || 'חזור למסך הבית'}</T>
            </TouchableOpacity>
          </View>
          )}
          </KeyboardAvoidingView>
      </AppWindow>
    );
  }

  // ── מסך הצלחה ──
  if (showSuccess && bookedDetails) {
    return (
      <AppWindow visible={visible} onRequestClose={handleClose} color="#F0FDF4">
          {/* As the form: iPhone by the scroll itself, Android by the padding (see sentScroll). */}
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? undefined : 'padding'}>
          <ScrollView ref={sentScroll} {...sentLine} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16, gap: 12 }}>
            <T style={{ fontSize: 20, fontWeight: '900', color: '#065F46', textAlign: 'center' }}>
              {t.confirmedTitle}
            </T>

            {/* כרטיס פרטים */}
            <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 14, width: '100%', gap: 8, borderWidth: 1, borderColor: '#A7F3D0', elevation: 3 }}>
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                <T style={{ fontSize: 13, color: '#6B7280' }}>{t.cleanerLabel}</T>
                <T style={{ fontSize: 13.5, fontWeight: '800', color: '#065F46' }}>{bookedDetails.name}</T>
              </View>
              <View style={{ height: 1, backgroundColor: '#D1FAE5' }} />
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                <T style={{ fontSize: 13, color: '#6B7280' }}>{t.dateAndTimeLabel}</T>
                <T style={{ fontSize: 13, fontWeight: '800', color: '#065F46' }}>{bookedDetails.dateStr} · {bookedDetails.startTime}</T>
              </View>
              <View style={{ height: 1, backgroundColor: '#D1FAE5' }} />
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                <T style={{ fontSize: 13, color: '#6B7280' }}>{(t as any).hoursLabel ?? t.hoursUnit}</T>
                <T style={{ fontSize: 13.5, fontWeight: '800', color: '#065F46' }}>{settleWords(lang).hours(bookedDetails.hours)}</T>
              </View>
              <View style={{ height: 1, backgroundColor: '#D1FAE5' }} />
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                <T style={{ fontSize: 13, color: '#6B7280' }}>{t.totalLabel}</T>
                <T style={{ fontSize: 17, fontWeight: '900', color: TEXT.green }}>₪{bookedDetails.total}{bookedDetails.perVisit ? ` ${trNow('serPerVisit')}` : ''}</T>
              </View>
            </View>

            {/* מה הלאה */}
            <View style={{ backgroundColor: '#EFF6FF', borderRadius: 14, padding: 12, width: '100%', gap: 5, borderWidth: 1, borderColor: '#BFDBFE' }}>
              <T style={{ fontSize: 13.5, fontWeight: '800', color: '#1D4ED8', marginBottom: 2 }}>{t.whatsNextTitle}</T>
              <T style={{ fontSize: 12.5, color: '#1E40AF', lineHeight: 18 }}>1. {t.nextStep1}</T>
              <T style={{ fontSize: 12.5, color: '#1E40AF', lineHeight: 18 }}>2. {t.nextStep2}</T>
              <T style={{ fontSize: 12.5, color: '#1E40AF', lineHeight: 18 }}>3. {t.nextStep3}</T>
            </View>

            {/* ─── צ'אט עם המנקה ─── */}
            {/* Same key on both screens: the waiting screen turning into the
                confirmed one keeps this chat, and a finger on its mic. */}
            <InlineBookingChat
              key="inlineChat"
              open={inlineChatOpen}
              onToggle={() => setInlineChatOpen(v => !v)}
              otherUid={bookedDetails?.cleanerUid || ''}
              chatId={inlineChatId}
              messages={inlineChatMsgs}
              load={inlineChat.load}
              onAgain={inlineChat.again}
              gone={inlineChat.gone}
              side={inlineChat.side}
              text={inlineChatText}
              onChangeText={setInlineChatText}
              onSend={sendInlineChat}
              onSendImage={sendInlineImage}
              onStartRecording={inlineVoice.start}
              onStopRecording={inlineVoice.stop}
              isRecording={inlineVoice.recording}
              recordingClock={inlineVoice.clock}
              scrollRef={inlineChatScroll}
              clientUid={auth.currentUser?.uid || ''}
              who={bookedDetails?.name || trNow('providerWord')}
              accentColor="#059669"
              bgColor="#F0FDF4"
              borderColor="#A7F3D0"
            />
          </ScrollView>

          {/* הכפתורים מחוץ לגלילה, קבועים בתחתית. הקטנת המסך לבד לא הספיקה: הצ'אט
              שמעליהם נפתח מעצמו כשיש בו הודעה (למשל בקשת תשלום ביט), והוסיף עד
              280 נקודות שדחפו אותם מתחת לקצה. כך הם גלויים תמיד. */}
          {!noSentButtons && (
          <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 12, gap: 8 }}>
            {/* כפתור ההזמנות שלי */}
            <TouchableOpacity
              style={{ ...BTN, backgroundColor: '#2563EB', paddingHorizontal: 32, width: '100%' }}
              onPress={() => { handleClose(); pushAfterSheet(router, '/profile?section=active'); }}
            >
              <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{t.viewMyBookings}</T>
            </TouchableOpacity>

            {/* כפתור חזרה למסך הבית */}
            <TouchableOpacity
              style={{ ...BTN, backgroundColor: '#fff', paddingHorizontal: 32, width: '100%', borderWidth: 1, borderColor: '#D1D5DB', flexDirection: 'row', gap: 8 }}
              onPress={handleClose}
            >
              <T style={{ fontSize: 15, fontWeight: '800', color: '#6B7280', textAlign: 'center' }}>{t.closeBtn}</T>
            </TouchableOpacity>
          </View>
          )}
          </KeyboardAvoidingView>
      </AppWindow>
    );
  }

  // The site's pills and section titles (.pill / .pill-active / .section-label).
  const pill = (on: boolean) => ({
    minHeight: 40, justifyContent: 'center' as const, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
    borderWidth: 1.5, borderColor: on ? C.blue : C.blueBorder, backgroundColor: on ? C.blueLight : C.white,
  });
  const pillText = (on: boolean) => ({ fontSize: 14, fontWeight: (on ? '800' : '600') as '800' | '600', color: on ? C.blue : C.textDark, textAlign: 'center' as const });
  const sectionLabel = { fontSize: 13, fontWeight: '800' as const, color: C.textSub, textAlign: 'right' as const };

  return (
    <AppWindow visible={visible} onRequestClose={askClose} color={C.bluePale}>
        <View style={s.modalHeader}>
          <HeaderButton label={trNow('closeBtn')} onPress={askClose} />
          <T style={s.modalTitle}>{(t as any).bookingCleaningTitle ?? 'הזמנת ניקיון'}</T>
          <View style={{ width: 72 }} />
        </View>
        {/* iPhone: the scroll itself brings the field being written above the keyboard, which the
            padding alone did not (24.12.2026). One of the two, never both: together they leave an empty band. */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? undefined : 'padding'}>
        <ScrollView ref={bookingScrollRef} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
            {/* כמו באתר: מי ובכמה מתחת לכותרת, ואז סוג שירות, תאריך ושעה, מספר שעות,
                כתובת, תדירות, אמצעי תשלום, סיכום, ו"אשר הזמנה" / "ביטול" זה לצד זה. */}
            <T style={{ fontSize: 13, color: C.textSub, textAlign: 'center', marginTop: -2 }}>
              {/* LRM in left-to-right languages: a Hebrew name first made the
                  whole line read right to left — "hr/₪90 · שם". */}
              {isRtlNow() ? '' : '‎'}{cleaner.name}{isRtlNow() ? '' : '‎'} · {noPrice ? '—' : `₪${effectivePrice}${t.perHour}`}
            </T>
            {(noServices || (noPrice && !noService)) && (
              <T style={{ fontSize: 13, lineHeight: 19, color: '#92400E', backgroundColor: '#FEF3C7', borderRadius: 10, padding: 10, textAlign: 'right', overflow: 'hidden' }}>
                {trNow(noServices ? 'noServiceCantBook' : 'noPriceCantBook')}
              </T>
            )}

            {/* סוג שירות — כפתורים, אפשר כמה */}
            {cleaner?.types?.length > 0 && (
              <View style={{ gap: 8 }}>
                <T style={sectionLabel}>{(t as any).serviceTypeLabel ?? 'סוג שירות'}</T>
                <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
                  {cleaner.types.map((tp: string) => {
                    const sel = serviceTypes.includes(tp);
                    return (
                      <TouchableOpacity key={tp} accessibilityRole="checkbox" accessibilityState={{ checked: sel }} onPress={by(() => toggleServiceType(tp))} style={pill(sel)}>
                        {/* With what this provider charges for it — the price above and in the
                            summary follows the type chosen. */}
                        <T style={pillText(sel)}>{stripEmoji(t.types[tp] || tp)}{bookingRate(cleaner, [tp]) === null ? '' : ` · ₪${bookingRate(cleaner, [tp])}`}</T>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                {noService && <T style={{ fontSize: 13, fontWeight: '700', color: '#DC2626', textAlign: 'right' }}>{trNow('pickServiceHint')}</T>}
                {goneSince.length > 0 && (
                  <T style={{ fontSize: 12.5, color: C.textSub, textAlign: 'right' }}>
                    {trNow('rebookServiceChanged', { svc: goneSince.map((tp) => stripEmoji(t.types[tp] || tp)).join(' + ') })}
                  </T>
                )}
              </View>
            )}

            {presetTaken && (
              <T style={{ fontSize: 13, lineHeight: 19, color: FREE_TEAL_TEXT, backgroundColor: FREE_TEAL_BG, borderRadius: 10, padding: 8, textAlign: 'right', overflow: 'hidden' }}>
                {(t as any).freeTakenNote ?? 'המקום הפנוי הזה כבר נתפס. אפשר לבחור שעה אחרת.'}
              </T>
            )}
            {/* תאריך ושעה — שורה אחת */}
            <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
              <View style={{ flex: 1, gap: 6 }}>
                <T style={s.fieldLabel}>{t.dateLabel}</T>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={t.selectDate} onPress={() => setShowDatePicker(true)}
                  style={{ minHeight: 50, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: 12, backgroundColor: C.white, borderRadius: 12, borderWidth: 1.5, borderColor: C.blueBorder }}>
                  <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flexShrink: 1, fontSize: 15, fontWeight: '700', color: C.textDark }}>{fmtDate(bookingDate)}</T>
                </TouchableOpacity>
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <T style={s.fieldLabel}>{t.timeLabel}</T>
                <TimeWheelPicker compact accent={C.blue} value={startHour} onChange={by((h: number) => { setStartHour(h); setSaidHour(h); })} minHour={clockMin} maxHour={clockMax} />
              </View>
            </View>
            <QuietNote day={pickedDay} at={`${Math.floor(startHour)}:00`} her={cleaner} />
            <CalendarPicker
              visible={showDatePicker}
              value={bookingDate}
              onChange={by(setBookingDate)}
              onClose={() => setShowDatePicker(false)}
            />
            {isToday && !offToday && (
              <T style={{ fontSize: 12, color: C.error, textAlign: 'right' }}>
                {((t as any).bookableFromNote ?? 'ניתן להזמין מ-{time} ומעלה').replace('{time}', `${String(Math.floor(clockMin)).padStart(2,'0')}:${clockMin % 1 === 0.5 ? '30' : '00'}`)}
              </T>
            )}
            {/* Said as soon as the day or time is picked, not only after the
                whole form is filled and "book" is pressed. */}
            {bookWindow?.allBusy && (
              <T style={{ fontSize: 12.5, color: '#DC2626', fontWeight: '700', textAlign: 'right', marginTop: 6 }}>
                {openStretches.length
                  ? ((t as any).cleanerNoStretchMsg ?? 'אין ביום הזה זמן פנוי רצוף של {h}. אפשר לקצר את הניקיון או לבחור יום אחר.').replace('{h}', settleWords(lang).hours(hours))
                  : ((t as any).cleanerDayFullMsg ?? 'כל השעות של נותן השירות ביום הזה תפוסות — בחר/י יום אחר.')}
              </T>
            )}
            {(() => {
              const v = offToday ? { verdict: 'day-off' as const, start: undefined, end: undefined } : workingHoursVerdict(cleaner?.availability, bookingDate.getDay(), startHour, hours, cleaner?.availabilitySet === true);
              if (v.verdict !== 'day-off' && v.verdict !== 'outside-hours') return null;
              const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;
              const msg = v.verdict === 'day-off'
                ? ((t as any).notWorkingDayMsg ?? 'נותן השירות לא עובד/ת ביום שבחרת. בחר/י יום אחר.')
                : ((t as any).notWorkingHoursMsg ?? 'ביום הזה נותן השירות עובד/ת רק בין {start} ל-{end}. בחר/י שעה ומשך שנכנסים בטווח הזה.')
                    .replace('{start}', hhmm(v.start!)).replace('{end}', hhmm(v.end!));
              return <T style={{ fontSize: 12.5, color: '#DC2626', fontWeight: '700', textAlign: 'right', marginTop: 6 }}>{msg}</T>;
            })()}
            {/* The hour on the clock runs into a job she already has that day — said
                now, as the working hours are, not only after "book" (refusedNow
                refuses the same thing there). */}
            {!bookWindow?.allBusy && (() => {
              const s0 = startHour * 60;
              const e0 = s0 + hours * 60;
              if (!busyWindowsOn(cleanerSlots ?? [], ymd(bookingDate)).some(b => s0 < b.e && e0 > b.s)) return null;
              return (
                <T style={{ fontSize: 12.5, color: '#DC2626', fontWeight: '700', textAlign: 'right', marginTop: 6 }}>
                  {t.cleanerBusyMsg ?? 'נותן השירות תפוס/ה בשעות אלה — נסה שעה אחרת'}
                </T>
              );
            })()}
            {/* Her taken hours that day, so the client can see what is free
                rather than find out by trying (9.12.2026). On a day with no room
                for this length, the hours that are still open instead. */}
            {(() => {
              const open = openStretches.length > 0;
              // This day's part of each, in order: a job from the night before
              // can run past midnight into it, and one can start late tonight.
              const taken = open ? openStretches : busyWindowsOn(cleanerSlots ?? [], pickedDay)
                .filter(b => b.e > 0 && b.s < 1440)
                .map(b => ({ s: Math.max(0, b.s), e: Math.min(1440, b.e) }))
                .sort((x, y) => x.s - y.s)
                // An older hold that still waits over the same hours: each hour is said once (1.1.2027).
                .reduce<{ s: number; e: number }[]>((all, b) => {
                  const last = all[all.length - 1];
                  if (last && b.s < last.e) last.e = Math.max(last.e, b.e); else all.push(b);
                  return all;
                }, []);
              if (taken.length === 0) return null;
              const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
              return (
                <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <T style={{ fontSize: 12.5, color: C.textSub, fontWeight: '700' }}>{open ? ((t as any).cleanerFreeOnDay ?? 'פנוי ביום הזה:') : ((t as any).cleanerTakenOnDay ?? 'תפוס ביום הזה:')}</T>
                  {taken.map((b, i) => (
                    <View key={i} style={{ backgroundColor: open ? '#DCFCE7' : '#FEE2E2', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                      <T style={{ fontSize: 12.5, color: open ? '#166534' : '#991B1B', fontWeight: '700' }}>{'\u200E'}{hm(b.s)}–{hm(b.e)}</T>
                    </View>
                  ))}
                </View>
              );
            })()}
            {/* The client's own cleaning at these hours — said now, not after "book". */}
            {(() => {
              // With no room that day the hour on the clock is not on offer at all.
              if (!myDay || myDay.day !== pickedDay || bookWindow?.allBusy) return null;
              const pad = (n: number) => String(n).padStart(2, '0');
              const start = `${pad(Math.floor(startHour))}:${startHour % 1 ? '30' : '00'}`;
              const clash = clashesWith({ date: pickedDay, startTime: start, hours }, myDay.held);
              if (!clash.length) return null;
              // His urgent request alone does not stop him, nor one job of his on the board: this booking takes its place.
              const post = postOnly(clash), swap = post || urgentOnly(clash);
              return (
                <T style={{ fontSize: 12.5, color: swap ? '#92400E' : '#DC2626', fontWeight: '700', textAlign: 'right', marginTop: 6 }}>
                  {post ? postSwapText(clash, cleaner?.name ?? '') : swap ? trNow('urgentSwapAsk', { name: cleaner?.name }) : clashText(clash)}
                </T>
              );
            })()}


            {/* כמה חדרים — fills the hours below; optional (21.12.2026). */}
            {showRooms && <RoomsRow value={rooms} accent={C.blue} onPick={by((r: Rooms) => { setPickedRooms(r); setPickedHours(ROOM_HOURS[r]); rememberRooms(r); })} />}

            {/* מספר שעות */}
            <View style={{ gap: 6 }}>
              <T style={s.fieldLabel}>{t.hoursLabel}</T>
              <HoursWheelPicker compact accent={C.blue} value={hours} onChange={by(setPickedHours)} values={[1,2,3,4,5,6,7,8,9,10,11,12]} />
            </View>

            {/* תדירות — one time or the same provider every week or month, right
                after the hours and before the address (21.12.2026). */}
            <View style={{ gap: 8 }}>
              <RecurBox value={recurring} onChange={by(setRecurring)} />
              {/* The visits that will be booked, and how it works (17.12.2026) —
                  in place of a calendar whose dates nothing ever booked. */}
              {recurring !== 'once' && (
                <SeriesPreview
                  date={`${bookingDate.getFullYear()}-${String(bookingDate.getMonth()+1).padStart(2,'0')}-${String(bookingDate.getDate()).padStart(2,'0')}`}
                  startTime={`${String(Math.floor(startHour)).padStart(2, '0')}:${startHour % 1 ? '30' : '00'}`}
                  hours={hours}
                  recurring={recurring}
                />
              )}
            </View>

            {/* כתובת */}
            <T style={s.fieldLabel}>{t.addressLabel}</T>
            {/* In sight all along, as on the website: they showed only after a press on the
                line under them, and who has two homes did not know of it (1.1.2027). */}
            {savedAddresses.length > 0 && (
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
                {savedAddresses.map(a => (
                  <TouchableOpacity key={a.id} accessibilityRole="button" onPress={by(() => { fillFromSaved(a); setAddrEditMode(!!addressGap(fieldsOf(a), CITY_COORDS)); })} style={pill(selectedAddrId === a.id)}>
                    <T numberOfLines={1} style={pillText(selectedAddrId === a.id)}>{addressText(a.address, trLang())}</T>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!addrEditMode && (addrCity || addrStreet) ? (
              /* The address as one field, as on the site; a tap opens its parts. */
              <TouchableOpacity accessibilityRole="button" accessibilityHint={t.changeAddressBtn} onPress={() => setAddrEditMode(true)}
                style={{ minHeight: 50, flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: C.white, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1.5, borderColor: C.blueBorder }}>
                <T style={{ flex: 1, fontSize: 14, fontWeight: '700', color: C.textDark, textAlign: 'right' }}>{addressText(buildFullAddress(addrCity, addrStreet, addrFloor, addrApt, addrPrivate), trLang())}</T>
              </TouchableOpacity>
            ) : (<>
            {addrShort && (
              <T style={{ fontSize: 13, lineHeight: 19, color: '#92400E', backgroundColor: '#FEF3C7', borderRadius: 10, padding: 10, textAlign: 'right', overflow: 'hidden' }}>
                {trNow('addrFillRest')}
              </T>
            )}

            {/* שדות כתובת מובנים */}
            <View style={{ gap: 8 }} onLayout={e => { addrFieldYRef.current = e.nativeEvent.layout.y; }}>
              {/* Street, number and town in one line with suggestions, as the
                  urgent form takes it (lib/addressLine). There were two fields
                  here, town and street; the two forms asked differently for
                  the same thing. Behind the line they are still kept apart. */}
              <AddressAutocomplete
                value={addrLine ?? joinAddressLine(addrStreet, addrCity)}
                onChange={by((v: string, chosen?: boolean) => {
                  setAddrLine(v);
                  // A floor or a flat written in it is of this door, and no longer the one the fields held.
                  const line = splitAddressLine(v, CITY_COORDS);
                  typeAddr(line);
                  // One chosen from the list is whole, and the line is not left by the press.
                  if (chosen) {
                    const owner = pickedAddr ?? opens, { at, of } = addressLeft(addressTyped(typedAddr ?? opens, line, owner), owner);
                    setTypedAddr(at); setPickedAddr(of);
                  }
                  setSelectedAddrId('');
                })}
                onBlur={settleAddr}
                onFocus={() => bookingKeys.show(() => addrFieldYRef.current)}
                placeholder={t.addressPlaceholder}
              />
              {/* סוג דיור */}
              <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                <TouchableOpacity
                  style={{ flex: 1, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: !addrPrivate ? C.blue : C.bluePale, borderRadius: 12, padding: 12, borderWidth: 1.5, borderColor: !addrPrivate ? C.blue : C.blueBorder }}
                  accessibilityRole="button" accessibilityState={{ selected: !addrPrivate }}
                  onPress={by(() => {
                    // A saved line kept whole in the street says "private house" itself: read into its
                    // parts, or the floor and the flat were not asked for, and it went out as a house.
                    const line = addressParts(joinAddressLine(addrStreet, addrCity), CITY_COORDS);
                    if (line.isPrivate) setAddrLine(null);
                    changeAddr({ ...(line.isPrivate ? line : {}), isPrivate: false });
                  })}
                >
                  <T style={{ fontWeight: '700', color: !addrPrivate ? C.white : C.textDark, fontSize: 14, textAlign: 'center' }}>{t.apartmentLabel}</T>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ flex: 1, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: addrPrivate ? C.blue : C.bluePale, borderRadius: 12, padding: 12, borderWidth: 1.5, borderColor: addrPrivate ? C.blue : C.blueBorder }}
                  accessibilityRole="button" accessibilityState={{ selected: addrPrivate }}
                  onPress={by(() => changeAddr({ isPrivate: true }))}
                >
                  <T style={{ fontWeight: '700', color: addrPrivate ? C.white : C.textDark, fontSize: 14, textAlign: 'center' }}>{t.privateHouseLabel}</T>
                </TouchableOpacity>
              </View>
              {/* קומה + דירה (רק אם לא בית פרטי) */}
              {!addrPrivate && (
                <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                  <TextInput
                    style={[s.input, { flex: 1, textAlign: 'right' }]}
                    accessibilityLabel={t.floorLabel}
                    placeholder={t.floorPh}
                    value={addrFloor}
                    onChangeText={by((t: string) => { changeAddr({ floor: t }); setSelectedAddrId(''); })}
                    placeholderTextColor={C.textSub}
                  />
                  <TextInput
                    style={[s.input, { flex: 1, textAlign: 'right' }]}
                    accessibilityLabel={t.aptLabel}
                    placeholder={t.aptNumberPh}
                    value={addrApt}
                    onChangeText={by((t: string) => { changeAddr({ apt: t }); setSelectedAddrId(''); })}
                    placeholderTextColor={C.textSub}
                  />
                </View>
              )}
              {/* תצוגה מקדימה של הכתובת */}
              {(addrCity || addrStreet) && (
                <View style={{ backgroundColor: C.bluePale, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: C.blueBorder }}>
                  <T style={{ fontSize: 12, color: C.textSub, marginBottom: 2 }}>{t.fullAddrLabel}</T>
                  <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark }}>
                    {addressText(buildFullAddress(addrCity, addrStreet, addrFloor, addrApt, addrPrivate), trLang()) || '—'}
                  </T>
                </View>
              )}
            </View>
            </>)}
            <T style={{ fontSize: 12, lineHeight: 17, color: C.textSub, textAlign: 'right' }}>{(t as any).addressPrivateNote}</T>

            {/* אמצעי תשלום */}
            <View style={{ gap: 8 }}>
              <T style={sectionLabel}>{(t as any).paymentMethodSection}</T>
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                {(cleaner.payment || []).map((p: string) => {
                  const PAY_LABEL: Record<string,string> = {
                    cash: t.payCash, bit: t.payBit, paybox: 'PayBox', bank: t.payBank, card: t.payCard
                  };
                  return (
                    <TouchableOpacity key={p} accessibilityRole="button" accessibilityState={{ selected: payment === p }} onPress={by(() => setPayment(p))} style={[pill(payment === p), { flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }]}>
                      
                      <T style={pillText(payment === p)}>{PAY_LABEL[p] || p}</T>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <T style={{ fontSize: 12, color: C.textSub, textAlign: 'center', lineHeight: 17 }}>{t.paymentDirectNote}</T>
            </View>

            {/* סיכום */}
            <View style={{ backgroundColor: C.blueLight, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, gap: 6 }}>
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                <T style={{ fontSize: 14, color: C.textDark }}>{noPrice ? '—' : `₪${effectivePrice}`} × {settleWords(lang).hours(hours)}</T>
                <T style={{ fontSize: 14, color: C.textDark }}>{noPrice ? '—' : `₪${total}`}</T>
              </View>
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: C.blueBorder, paddingTop: 8, marginTop: 2 }}>
                <T style={{ fontSize: 16, fontWeight: '900', color: C.blue }}>{(t as any).totalSummaryLabel ?? 'סה״כ'}</T>
                <T style={{ fontSize: 16, fontWeight: '900', color: C.blue }}>{noPrice ? '—' : `₪${total}${isRecurring(recurring) ? ` ${trNow('serPerVisit')}` : ''}`}</T>
              </View>
              <T style={{ fontSize: 13.5, fontWeight: '700', color: C.textDark, textAlign: 'center', lineHeight: 19, marginTop: 4 }}>{(t as any).priceByBookedHours ?? 'המחיר לפי השעות שהוזמנו — גם אם הניקיון מסתיים מוקדם.'}</T>
            </View>

            {/* אשר הזמנה / ביטול — זה לצד זה */}
            <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
              <TouchableOpacity accessibilityRole="button" style={{ ...BTN, flex: 1, backgroundColor: C.blue, opacity: saving || noPrice || offToday ? 0.7 : 1 }} onPress={handleBook} disabled={saving}>
                <T style={{ fontSize: 15, fontWeight: '800', color: C.white, textAlign: 'center' }}>{saving ? t.savingText : offToday ? t.notAvailBtn : t.confirmBtnText}</T>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={{ ...BTN, flex: 1, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue }} onPress={askClose} disabled={saving}>
                <T style={{ fontSize: 15, fontWeight: '800', color: C.blue, textAlign: 'center' }}>{t.cancel}</T>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
    </AppWindow>
  );
}

// ─── Chat modal (real Firestore) ─────────────────────────────────────────────
function ChatModal({ cleaner, visible, onClose }: any) {
  const { t, lang } = useLanguage();
  const C = useAppColors();
  const s = createS(C);
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  // "Marked as paid", from the Bit card (lib/NoteToast).
  const [note, setNote] = useState('');
  const [kbOpen, setKbOpen] = useState(false);
  useEffect(() => {
    // keyboardWill* קיימים רק באייפון. באנדרואיד הם לא נורים אף פעם, אז kbOpen
    // נשאר false כשהמקלדת פתוחה — ושורת הכתיבה המשיכה לשמור מתחתיה ריווח
    // בגובה פס הניווט: רווח לבן של כ-50 נקודות בינה לבין המקלדת. באנדרואיד
    // Did, כמו בצ'אט של המנקה (app/profile.tsx).
    const sh = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKbOpen(true));
    const hd = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKbOpen(false));
    return () => { sh.remove(); hd.remove(); };
  }, []);
  const scrollRef = useRef<ScrollView>(null);
  const clientUid = auth.currentUser?.uid || '';
  const [viewerUri,    setViewerUri]    = useState<string | null>(null);

  const { width: winW } = useWindowDimensions();

  const chatId = cleaner
    ? [clientUid, cleaner.uid || cleaner.id].sort().join('_')
    : '';
  const who = String(cleaner?.name || trNow('providerWord'));
  const { messages, load, again, gone, side } = useChatMessages(visible ? chatId : '', who,
    () => { setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100); });
  const bits = useBitCards(messages, visible ? chatId : '', setNote);
  const { playingId, play } = useVoicePlayer(visible ? chatId : '');
  const stick = useStickToEnd(scrollRef, `${chatId}:${messages.length}`);
  const partner = cleaner ? String(cleaner.uid || cleaner.id) : '';
  const block = useChatBlock(partner);
  // "Typing…" under the name, and this side's own told to them (30.12.2026). For an
  // account the management blocked this window is not up at all.
  const keys = useTyping(visible ? chatId : '', partner, {
    open: !gone && block === 'none' && !isDemoId(partner),
    begun: messages.some(m => !m.pending),
    // Not loaded yet, or not at all: what comes later was here before it opened.
    theirs: load !== 'ready' && !messages.length ? null : messages.filter(m => m.fromUid === partner),
  });
  // The line belongs to the partner on screen: what was typed to one was still
  // there with the next. Adjusted during render, as the clock of the booking form.
  const [textFor, setTextFor] = useState('');
  if (chatId && textFor !== chatId) { setTextFor(chatId); setText(''); }
  useUnsentText(visible ? chatId : '', load, text, setText);
  // Who is on screen when a send fails: the text goes back only to its own line.
  const chatOnScreen = useRef('');
  useEffect(() => { chatOnScreen.current = visible ? chatId : ''; }, [chatId, visible]);

  useEffect(() => {
    if (!chatId || !visible) return;
    setActiveChat(chatId);   // המשתמש בצ'אט הזה — לא להקפיץ פופ-אפ עליו
    // A push of another chat was tapped: this one goes first (lib/openChat).
    const off = onCloseChats(() => { onClose(); return true; });
    // An open photo goes with its chat: it came up again over the next one.
    return () => { off(); setActiveChat(null); setViewerUri(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, visible]);

  const send = async () => {
    if (!text.trim() || !chatId) return;
    const msg = text.trim();
    setText('');
    const otherUid = cleaner.uid || cleaner.id;
    try {
      await sendChatText(chatId, {
        text: msg, from: 'client', fromUid: clientUid,
        createdAt: new Date().toISOString(),
      });
      // כתיבת metadata + unreadBy למנקה
      try {
        await setDoc(doc(db, 'chats', chatId), {
          participants: [clientUid, otherUid].sort(),
          lastMessage: msg,
          lastMessageAt: new Date().toISOString(),
          lastSenderUid: clientUid,
          // The client's own name is not read yet: the thread may hold it already (threadNames).
          ...threadNames({ [otherUid]: cleaner.storedName ?? cleaner.name }),
          unreadBy: arrayUnion(otherUid), deletedFor: [],
        }, { merge: true });
      } catch (err) { logError('home:write', err); }
      // The client's name, only once it was read.
      try {
        const clientDoc = await getDoc(doc(db, 'users', clientUid));
        const named = threadNames({ [clientUid]: clientDoc.data()?.name });
        if (named.participantNames) await setDoc(doc(db, 'chats', chatId), named, { merge: true });
      } catch (err) { logError('home:write', err); }
      // דרך שרת ההתראות: הוא בודק שהשולח בשיחה, כותב את הנוסח, ולא שולח למי
      // שכבר נמצא בצ'אט הזה. ראה lib/notify ו-lib/chatPresence. גם כשהשם לא נקרא.
      void notify({ event: 'message', chatId });
    } catch (err) {
      // Not sent: the text goes back and the client is told, as in messages.tsx.
      // It vanished without a word (24.12.2026).
      logError('home:write', err);
      if (chatOnScreen.current === chatId) setText(now => now.trim() ? now : msg);
      Alert.alert('', trNow(notSavedText(err) || 'msgNotSent'));
    }
  };
  const sendText = () => { if (text.trim()) keys.sent(); void send(); };

  // Press and hold to record, let go to send (lib/useHoldToRecord). Throws only
  // when the note itself was not saved.
  const sendVoice = async (audioBase64: string) => {
    if (!chatId) return;
    const otherUid = cleaner.uid || cleaner.id;
    await addDoc(collection(db, 'chats', chatId, 'messages'), { type: 'audio', audioBase64, from: 'client', fromUid: clientUid, createdAt: new Date().toISOString() });
    // The note is sent. This only moves the thread up both lists; failing here
    // said "not sent" about a note that was (9.12.2026).
    try {
      await setDoc(doc(db, 'chats', chatId), {
        participants: [clientUid, otherUid].sort(),
        lastMessage: '🎤',
        lastMessageAt: new Date().toISOString(),
        lastSenderUid: clientUid,
        unreadBy: arrayUnion(otherUid), deletedFor: [],
      }, { merge: true });
    } catch (err) { logError('home:chat', err); }
    void notify({ event: 'message', chatId });   // an image or a voice note rings like text
  };
  const voice = useHoldToRecord(sendVoice, 'home:chat', visible && block === 'none' ? chatId : '');

  const sendImage = async () => {
    // Camera or gallery (lib/JobPhotos pickPhotoUri).
    const srcUri = await pickPhotoUri(t);
    if (!srcUri) return;
    // resize + compress so it always fits Firestore's ~700KB base64 limit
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
    const otherUid = cleaner.uid || cleaner.id;
    try {
      await addDoc(collection(db, 'chats', chatId, 'messages'), {
        type: 'image',
        imageBase64: `data:image/jpeg;base64,${base64Data}`,
        from: 'client', fromUid: clientUid,
        createdAt: new Date().toISOString(),
      });
      await setDoc(doc(db, 'chats', chatId), {
        participants: [clientUid, otherUid].sort(),
        lastMessage: '📷',
        lastMessageAt: new Date().toISOString(),
        lastSenderUid: clientUid,
        unreadBy: arrayUnion(otherUid), deletedFor: [],
      }, { merge: true });
      void notify({ event: 'message', chatId });   // an image or a voice note rings like text
    } catch (err) {
      logError('home:chat', err);
      Alert.alert(t.imageSendError, trNow(notSavedText(err) || 'msgNotSent'));
    }
  };

  if (!cleaner) return null;
  return (
    <AppWindow kind="fullScreen" visible={visible} onRequestClose={onClose} color={C.bluePale}>
        {/* White clock and battery on this blue header: home's dark ones were hard to see on it. */}
        <StatusBar barStyle="light-content" />
        {/* safe-area-context insets are 0 inside a Modal — use insets.top directly */}
        <View style={{ backgroundColor: C.blueDark, paddingTop: insets.top }}>
          <View style={s.modalHeader}>
            <HeaderButton label={trNow('closeBtn')} onPress={onClose} />
            <View style={s.chatWho}>
              <T style={[s.modalTitle, { textAlign: 'center' }]}>{t.chatWithPrefix}{cleaner.name}</T>
              <T accessibilityLiveRegion="polite" accessibilityElementsHidden={!keys.shown} numberOfLines={1} maxFontSizeMultiplier={1.2} style={s.chatTyping}>{keys.shown ? typingWord(lang) : ''}</T>
            </View>
            <ChatMore otherUid={String(cleaner.uid || cleaner.id)} name={who} onSaid={setNote} />
          </View>
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={0}>
          <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 8 }} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" {...stick}>
            {/* It opened on a greeting in the provider's name that she never wrote (24.12.2026). */}
            {bits.rows.length === 0 && (load === 'failed'
              ? <ListNotLoaded onAgain={again} />
              : load === 'wait'
                ? <ActivityIndicator color={C.blue} style={{ marginTop: 20 }} />
                : <T style={{ fontSize: 13, color: C.textSub, textAlign: 'center', marginTop: 16 }}>{trNow('firstMsgPrompt')}</T>)}
            {bits.rows.map((m, i) => {
              if (m.type === 'bit_payment') {
                return (
                  <View key={m.id} style={{ alignItems: m.fromUid === clientUid ? 'flex-end' : 'flex-start' }}>
                    <BitCard m={m} job={bits.jobOf(m)} onPay={m.fromUid === clientUid ? bits.pay : undefined} />
                    <ChatTime at={m.createdAt} />
                  </View>
                );
              }
              if (m.type === 'image') {
                const isMe = m.fromUid === clientUid;
                const uri = chatImageUri(m);
                return (
                  <View key={m.id} style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                    <TouchableOpacity onPress={() => uri && setViewerUri(uri)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={chatLine(m, isMe, who)}>
                      <Image
                        source={{ uri }}
                        style={{ width: 200, height: 150, borderRadius: 12, borderWidth: 1, borderColor: C.blueBorder, marginVertical: 2 }}
                        contentFit="cover"
                      />
                    </TouchableOpacity>
                    <PhotoNote at={m.createdAt} />
                    <ChatTime at={m.createdAt} />
                    <ChatWaiting pending={isMe && m.pending} createdAt={m.createdAt} />
                  </View>
                );
              }
              if (m.type === 'audio') {
                const isMe = m.fromUid === clientUid;
                const isPlaying = playingId === m.id;
                return (
                  <View key={m.id} style={{ alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                    <TouchableOpacity
                      style={[s.audioBubble, { maxWidth: windowColumn(winW) * 0.65 }, isMe ? s.audioBubbleClient : s.audioBubbleCleaner]}
                      onPress={() => play(m, m.id)}
                      accessibilityRole="button" accessibilityLabel={chatLine(m, isMe, who, isPlaying ? trNow('voicePlaying') : undefined)}
                    >
                      <ChatPlayIcon playing={isPlaying} />
                      <T style={{ color: isMe ? C.textDark : C.white, fontSize: 13, marginStart: 6 }}>
                        {isPlaying ? trNow('voicePlaying') : trNow('voiceMessageLabel')}
                      </T>
                    </TouchableOpacity>
                    <ChatTime at={m.createdAt} />
                    <ChatWaiting pending={isMe && m.pending} createdAt={m.createdAt} />
                  </View>
                );
              }
              return (
                <View key={m.id} style={{ alignItems: m.fromUid === clientUid ? 'flex-end' : 'flex-start' }}>
                  <View style={[s.bubble, m.fromUid === clientUid ? s.bubbleClient : s.bubbleCleaner]}>
                    {m.fromUid === clientUid
                      ? <ChatText text={m.text} style={{ color: C.textDark, fontSize: 14 }} accessibilityLabel={chatLine(m, true, who)} />
                      : <IncomingText chatId={chatId} messageId={m.id} text={m.text} recent={i >= bits.rows.length - TRANSLATE_LAST} style={{ color: C.white, fontSize: 14 }} spoken={(shown) => chatLine(m, false, who, shown)} />}
                    <ChatTime at={m.createdAt} style={m.fromUid !== clientUid && CHAT_TIME_ON_COLOR} />
                  </View>
                  <ChatWaiting pending={m.fromUid === clientUid && m.pending} createdAt={m.createdAt} />
                </View>
              );
            })}
          </ScrollView>
          {!gone && block === 'none' && <ChatNote mine={isAdminEmail(auth.currentUser?.email) ? null : 'client'} side={side} otherUid={partner} wrote={messages.some(m => m.fromUid === partner) || (load === 'ready' ? false : null)} covered={voice.recording} shrinks />}
          <View style={{ backgroundColor: C.white, paddingBottom: kbOpen ? 6 : insets.bottom }}>
            {gone ? <ChatGone /> : block !== 'none' ? <ChatBlockedLine otherUid={String(cleaner.uid || cleaner.id)} mine={block === 'mine'} onSaid={setNote} /> : <View style={[s.chatRow, { paddingVertical: 8 }]}>
              {voice.recording && (
                <View style={{ position: 'absolute', top: -34, start: 0, end: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ color: '#fff', fontWeight: '800', fontSize: 13, backgroundColor: C.error, paddingHorizontal: 14, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' }}>{t.recordingAudio} {voice.clock}</T>
                </View>
              )}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={(t as any).sendBtn} style={[s.sendBtn, !text.trim() && { opacity: 0.5 }]} onPress={sendText}><ChatIcon name="send" color={C.white} /></TouchableOpacity>
              <ChatField fieldStyle={s.chatField} inputStyle={{ color: C.textDark }} placeholder={t.chatPlaceholder} value={text} onChangeText={(x) => { setText(x); keys.typed(x); }} placeholderTextColor={C.textSub} textAlign={isRtlNow() ? 'right' : 'left'} onSubmitEditing={sendText}
                onPhoto={sendImage} onRecordStart={voice.start} onRecordEnd={voice.stop} recording={voice.recording} />
            </View>}
          </View>
        </KeyboardAvoidingView>
        {bits.sheet}
        <NoteToast text={note} onGone={() => setNote('')} />

        <ChatPhotoViewer uri={viewerUri} onClose={() => setViewerUri(null)} />
    </AppWindow>
  );
}

// ─── Cleaner card ─────────────────────────────────────────────────────────────
/** One empty list for every card, so the memo below is not broken by a new [] each render. */
const NO_TYPES: string[] = [];
const NO_MESSAGES: any[] = [];
function CleanerCardInner({ cleaner, isSel, onSelect, onProfile, onBook, onChat, isPending, onShowOnMap, onEnlarge, onReviews, onBookSlot, askedQuery = '', askedTypes = NO_TYPES, atChosenTime = false, wide = false, onDrawer, onInfoOpen }: any) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t, flipSide, highContrast, textScale, isRTL } = useLanguage();
  const C = useAppColors();
  const s = createS(C);
  // The dot beside the photo: green until her day ends, red after, green again
  // when the next one starts. Worked out on the clock for the whole list in
  // HomeScreen (ALL_CLEANERS), so it moves without reloading.
  //
  // `atChosenTime`: a day and hour are chosen on the home screen's "when" card,
  // and the list holds only who is free then (21.12.2026). The card speaks
  // about that time, not about now: no red dot, no dimming, no "busy until",
  // no opening at another time — and "הזמן" books that time.
  const onShift = atChosenTime || (cleaner.onShift ?? !!cleaner.available);
  const bookable = atChosenTime || !!cleaner.available;
  const town = cityOf(t, cityNameOf(cleaner));
  const isNew = !(Number(cleaner.reviews) > 0);
  const busyNow = !atChosenTime && !!cleaner.busyNow;
  // Fetched per card rather than carried on the cleaner document, so the list
  // query stays light — see lib/useAvatar. FlatList only mounts what's near the
  // viewport, which is what keeps this from becoming N requests.
  // Room this week (lib/freeSlots). With it, the services fold to two and a
  // "+N" until the card is opened, so the card does not grow (Ofek, 21.11.2026).
  const freeList: { id: string; date: string; s: number; e: number }[] = !atChosenTime && Array.isArray(cleaner.freeActive) ? cleaner.freeActive : [];
  const freeFirst = freeList[0] ?? null;
  // Book pressed while she is in the middle of a job: a small note in the card
  // says until when, and offers another time (Ofek, 17.12.2026).
  const [busyNote, setBusyNote] = useState(false);
  useEffect(() => { if (!isSel || !busyNow) setBusyNote(false); }, [isSel, busyNow]);
  const firstName = String(cleaner.name || '').trim().split(/\s+/)[0] || '';
  const foldServices = !!freeFirst && !isSel && Array.isArray(cleaner.types) && cleaner.types.length > 2;
  // Folded, what the search box or the filter asked for comes first — a
  // search for חלונות must not list her with windows out of sight (lib/search).
  const asked: string[] = foldServices ? servicesAsked(cleaner.types, askedQuery, askedTypes, (tp: string) => String(t.types[tp] || '')) : [];
  const shownTypes: string[] = foldServices
    ? [...asked, ...cleaner.types.filter((tp: string) => !asked.includes(tp))].slice(0, 2)
    : (cleaner.types || []);
  // Her own photo or her initials — never a stock face: a uid starting with a
  // digit drew a stranger from pravatar.cc on her card (25.11.2026).
  const photoUri = useAvatar(cleaner.uid || cleaner.id, cleaner) || null;
  // Three in a row: the lower part hangs from the card's own bottom edge.
  const under = (lower: React.ReactElement) => (wide ? <View style={s.cardEdge}>{lower}</View> : lower);
  return (
    <TouchableOpacity
      style={[s.card, wide && { flexGrow: 1 }, isSel && s.cardSel, isSel && wide && { borderBottomStartRadius: 0, borderBottomEndRadius: 0 }, highContrast && { backgroundColor: HC.card, borderColor: HC.border, borderWidth: 2 }]}
      onPress={() => { onShowOnMap?.(cleaner); onSelect(cleaner.id); }}
      onLongPress={() => onProfile(cleaner)}
      activeOpacity={0.85}
      // Closed it is one button that says it all. Open, its own buttons are reached one by
      // one: as one element it hid "book", the chat and the profile from VoiceOver (24.12.2026).
      accessible={!isSel}
      accessibilityRole="button"
      accessibilityLabel={`${cleaner.name}${town ? `, ${town}` : ''}${isNew ? `, ${(t as any).newTag ?? 'חדש'}` : ''}, ${shownPrice(cleaner) !== null ? `₪${shownPrice(cleaner)}${t.perHour}` : trNow('noPriceYet')}${cleaner.rating ? trNow('a11yRatingPart', { r: cleaner.rating.toFixed(1) }) : ''}${trNow(onShift ? 'a11yAvailable' : 'a11yUnavailable')}`}
      accessibilityHint={trNow('a11yCleanerHint')}
      // The card is one element to VoiceOver, which never reaches the star inside it.
      accessibilityActions={onReviews && Number(cleaner.rating) > 0 && Number(cleaner.reviews) > 0
        ? [{ name: 'reviews', label: String((t as any).a11yOpenReviews).replace('{rating}', Number(cleaner.rating).toFixed(1)).replace('{n}', String(cleaner.reviews)) }] : undefined}
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'reviews') onReviews?.(cleaner); }}
    >
      <View style={{ gap: 8 }}>
        {/* top row: price pill (left) · identity (right) · gradient avatar (far right) */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {/* price pill. White is read on all of it: on #3E8DE3 it was 3.4 to 1 (31.12.2026, as on the website). */}
          <LinearGradient colors={['#2A70BC', '#1E6FB8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.pricePill}>
            <T style={s.pricePillNum}>{shownPrice(cleaner) === null ? '—' : `₪${shownPrice(cleaner)}`}</T>
            <T style={s.pricePillSub}>{shownPrice(cleaner) !== null ? t.perHour : trNow('noPriceYet')}</T>
          </LinearGradient>
          {/* identity — right-aligned, fills the middle */}
          <View style={{ flex: 1, alignItems: 'flex-end', gap: 2 }}>
            {/* Wraps, as on the website: "Pièce d’identité présentée" is longer than the name (25.12.2026). */}
            <TouchableOpacity onPress={() => onSelect(cleaner.id)} activeOpacity={0.7} style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', maxWidth: '100%', alignItems: 'center', columnGap: 5 }}
              accessibilityRole="button" accessibilityState={{ expanded: !!isSel }} accessibilityLabel={isSel ? cleaner.name : trNow('a11yExpandCard', { name: cleaner.name })}>
              <T maxFontSizeMultiplier={1.6} style={[s.cardName, { fontSize: 16, color: highContrast ? HC.blue : C.blue }]}>{cleaner.name}</T>
              {cleaner.identityVerified && (
                <T style={{ fontSize: 11, fontWeight: '800', color: C.blue }}>{(t as any).wordVerified ?? trNow('wordVerified')}</T>
              )}
            </TouchableOpacity>
            {/* From the reading start: town, level, free place, star, as on the website (.cc-line). */}
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-start' }}>
              {!!town && <T style={[s.cardCity, { fontSize: 12, color: highContrast ? HC.sub : C.textSub }]}>{town}</T>}
              {/* Her level — earned by rated jobs through the app only, and
                  explained on her profile (lib/retention cleanerLevel). Nothing
                  shows for a cleaner without one. */}
              {(() => {
                const lv = cleanerLevel(cleaner);
                if (!lv) return null;
                return (
                  <T style={{ fontSize: 11, fontWeight: '800', overflow: 'hidden', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1,
                    color: LEVEL_COLORS[lv].fg, backgroundColor: LEVEL_COLORS[lv].bg }}>
                    {levelName(lv, trLang())}
                  </T>
                );
              })()}
              {/* "התפנה מקום" — her soonest opening this week (lib/freeSlots). */}
              {freeFirst && (
                <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 3, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, backgroundColor: FREE_TEAL_BG, borderWidth: 1, borderColor: FREE_TEAL }}>
                  <T style={{ fontSize: 11, fontWeight: '800', color: FREE_TEAL_TEXT }}>
                    {String((t as any).freeTag ?? 'פנוי {when}').replace('{when}', `${freeDayLabel(t, freeFirst.date, false)} ${hhmm(freeFirst.s)}`)}
                  </T>
                </View>
              )}
              {/* Her rating and how many it rests on (9.12.2026) — what a client
                  choosing from a list decides on most, and it was only inside
                  the profile. Only once she has one: a bare "(0)" on a new
                  cleaner was the reason the old count came off this card.
                  Until then "חדש", which opens nothing (30.12.2026): with an
                  empty place, she looked like someone nobody rated well. */}
              {isNew && (
                <T style={{ fontSize: 11, fontWeight: '800', overflow: 'hidden', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, color: '#0C447C', backgroundColor: '#E6F1FB' }}>
                  {(t as any).newTag ?? 'חדש'}
                </T>
              )}
              {Number(cleaner.rating) > 0 && Number(cleaner.reviews) > 0 && (
                // A tap opens the profile on the reviews (Ofek, 23.12.2026).
                <TouchableOpacity
                  onPress={() => onReviews?.(cleaner)} disabled={!onReviews} activeOpacity={0.6}
                  // Down and to its free side, the end of the row: the name above and the tag beside it are
                  // not the star's. A hitSlop's left and right do not turn over with the mirrored root.
                  hitSlop={{ top: 2, bottom: 12, ...(isRTL ? { left: 12, right: 4 } : { left: 4, right: 12 }) }} accessibilityRole="button"
                  accessibilityLabel={String((t as any).a11yOpenReviews).replace('{rating}', Number(cleaner.rating).toFixed(1)).replace('{n}', String(cleaner.reviews))}>
                  <T style={{ fontSize: 12, fontWeight: '800', color: highContrast ? HC.text : C.textDark }}>
                    {'\u200E'}★ {Number(cleaner.rating).toFixed(1)} <T style={{ fontWeight: '600', color: highContrast ? HC.sub : C.textSub, textDecorationLine: 'underline' }}>({cleaner.reviews})</T>
                  </T>
                </TouchableOpacity>
              )}
            </View>
          </View>
          {/* gradient avatar */}
          <TouchableOpacity onPress={() => photoUri && onEnlarge?.(photoUri)} activeOpacity={0.8} accessibilityLabel={trNow('a11yEnlargePhoto', { name: cleaner.name })}>
            <View style={{ position: 'relative' }}>
              <LinearGradient colors={['#5BA8F0', '#1E6FB8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.avatarLg, !bookable && { opacity: 0.75 }]}>
                {photoUri
                  ? <Image source={{ uri: photoUri }} style={{ width: 52, height: 52, borderRadius: 26 }} contentFit="cover" />
                  : <T style={[s.avatarText, { fontSize: 18 }]}>{cleaner.initials}</T>}
              </LinearGradient>
              {/* Green while she is at work right now — available and inside the hours
                  she set for today; red otherwise, and when her day is over. */}
              <View style={[s.onlineDot, !onShift && { backgroundColor: '#EF4444' }]} />
            </View>
          </TouchableOpacity>
        </View>

        {/* שירותים — פילים קומפקטיים אחד ליד השני, פירוט נפתח בלחיצה (בלי ℹ) */}
        {/* שירותים — תגיות קטנות לפי רוחב התוכן, בלי איקונים, נצמדות */}
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 5, justifyContent: 'center' }}>
          {shownTypes.map((tp: string) => (
            <ServiceInfoBtn
              key={tp}
              serviceKey={tp}
              inlinePill
              pillStyle={[s.typePill, { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 9 }]}
              pillTextStyle={{ fontSize: 10, fontWeight: '600', color: C.blue }}
              label={String(t.types[tp] || tp).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim()}
              hideInfo
              onOpenChange={onInfoOpen}
              onPressOverride={!isSel ? () => { onShowOnMap?.(cleaner); onSelect(cleaner.id); } : undefined}
            />
          ))}
          {foldServices && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => { onShowOnMap?.(cleaner); onSelect(cleaner.id); }}
              style={{ paddingVertical: 5, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1, borderColor: C.blueBorder }}
            >
              <T style={{ fontSize: 10, fontWeight: '700', color: C.textSub, textAlign: 'center' }}>
                {String((t as any).freeMore ?? '+{n} שירותים').replace('{n}', String(cleaner.types.length - 2))}
              </T>
            </TouchableOpacity>
          )}
        </View>

        {/* No badges on the card at all now. It carried a bordered strip of
            0% commission, verified and availability, then just the earned
            ones — super-cleaner, top-rated, ID-verified. Even those made the
            card busy for what a client scanning a list actually decides on:
            name, city, price, what the cleaner does. The badges are still on
            the cleaner's profile, where there is room to explain them. */}
      </View>
      {isSel && under(
        <View
          style={[s.cardExpanded, wide && s.cardDrawer, wide && highContrast && { backgroundColor: HC.card, borderColor: HC.border, borderWidth: 2, borderTopWidth: 0, start: -2, end: -2 }]}
          onLayout={wide ? e => onDrawer?.(Math.round(e.nativeEvent.layout.height)) : undefined}
        >
          {wide && <View style={{ height: 1, backgroundColor: highContrast ? HC.border : C.blueBorder, marginBottom: 12 }} />}
          {/* Each opening she has this week, side by side under one label: a
              tap books straight into it (Ofek, 21.11.2026: no icon, no
              "להזמין", small and in a row rather than stacked). */}
          {freeList.length > 0 && (
            <View style={{ marginBottom: 10 }}>
              <T style={{ fontSize: 12, fontWeight: '800', color: FREE_TEAL_TEXT, textAlign: 'right', marginBottom: 5 }}>
                {String((t as any).freeRow ?? 'התפנה מקום: {when}').replace('{when}', '').trim()}
              </T>
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
                {freeList.map(f => (
                  <TouchableOpacity
                    key={f.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${(t as any).freeBook ?? 'להזמין'} ${freeWhen(t, f as any)}`}
                    onPress={() => onBookSlot?.(cleaner, f)}
                    style={{ borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: FREE_TEAL_BG, borderWidth: 1, borderColor: FREE_TEAL }}
                  >
                    <T style={{ fontSize: 12, fontWeight: '800', color: FREE_TEAL_TEXT, textAlign: 'center' }} numberOfLines={1}>{freeWhen(t, f as any)}</T>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
          <View style={{ flexDirection: 'row-reverse', gap: 5, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 10 }}>
            {cleaner.payment.map((p: string) => <View key={p} style={[s.payChip, p === 'paybox' && { flexDirection: 'row-reverse', alignItems: 'center', gap: 3 }]}><T style={s.payChipText}>{p === 'paybox' ? t.payPaybox : `${p === 'bit' ? t.payBit : p === 'cash' ? t.payCash : p === 'bank' ? t.payBank : p === 'card' ? t.payCard : p === 'kochavit' ? ((t as any).payKochavit ?? 'כוכבית') : p}`}</T></View>)}
          </View>
          <View style={{ flexDirection: flipSide ? 'row-reverse' : 'row', gap: 8 }}>
            <TouchableOpacity
              style={s.actionBtn}
              onPress={() => onProfile(cleaner)}
              accessibilityRole="button"
              accessibilityLabel={trNow('a11yProfileOf', { name: cleaner.name })}
            >
              <T style={[s.actionBtnText, { fontSize: 14, color: highContrast ? HC.blue : C.blue }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t.profileBtn}</T>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.actionBtn}
              onPress={() => onChat(cleaner)}
              accessibilityRole="button"
              accessibilityLabel={trNow('a11yChatWith', { name: cleaner.name })}
            >
              <T style={[s.actionBtnText, { fontSize: 14, color: highContrast ? HC.blue : C.blue }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t.chatBtnShort}</T>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.actionBtnPrimary}
              // Switched off: for another day, as outside her hours (1.1.2027; "לא זמין" here was a dead button).
              onPress={() => (busyNow ? setBusyNote(v => !v) : onBook(cleaner))}
              accessibilityRole="button"
              accessibilityLabel={trNow('a11yBook', { name: cleaner.name })}
              accessibilityState={{ expanded: busyNow ? busyNote : undefined }}
            >
              <T style={s.actionBtnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                {t.bookBtnShort}
              </T>
            </TouchableOpacity>
          </View>
          {busyNote && busyNow && (
            <View accessibilityRole="summary" style={{ marginTop: 8, paddingVertical: 6, paddingHorizontal: 9, flexDirection: flipSide ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, backgroundColor: '#F3F7FC', borderWidth: 1, borderColor: '#D6E4F5', borderRadius: 10 }}>
              <T style={{ flex: 1, fontSize: 13, lineHeight: 18 * textScale, color: '#4A6385', textAlign: 'right' }}>
                <T style={{ fontWeight: '800', color: '#1F3F66' }}>
                  {String(cleaner.busyUntil ? ((t as any).busyNoteTitle ?? '{name} תפוס/ה עד {time}.') : ((t as any).busyNoteNow ?? '{name} תפוס/ה כרגע.'))
                    // The name isolated (FSI…PDI): a Latin name first set the whole Hebrew
                    // sentence left-to-right, and it read backwards (review 20.12.2026).
                    .replace('{name}', `\u2068${firstName}\u2069`).replace('{time}', cleaner.busyUntil || '')}
                </T>
                {' '}{freeList.length ? ((t as any).busyNoteFree ?? 'אפשר לבחור מקום שהתפנה למעלה, או מועד אחר.') : ((t as any).busyNoteLater ?? 'אפשר להזמין למועד אחר.')}
              </T>
              <TouchableOpacity accessibilityRole="button" onPress={() => { setBusyNote(false); onBook(cleaner); }}
                style={{ paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: C.blue }}>
                <T style={{ fontSize: 12, fontWeight: '800', color: '#fff', textAlign: 'center' }} numberOfLines={1}>{(t as any).bookLaterBtn ?? 'הזמנה למועד אחר'}</T>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={(t as any).closeBtn ?? 'סגור'} onPress={() => setBusyNote(false)} hitSlop={8} style={{ paddingHorizontal: 2 }}>
                <T style={{ fontSize: 13, color: TEXT.lightBlue, textAlign: 'center' }}>✕</T>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}
const CleanerCard = React.memo(CleanerCardInner);

/** The provider's card that is open, for the row it is in. */
const OpenCard = React.createContext<string | null>(null);
/** A row of three cards: the one with the open card is drawn above the rows after it, which its lower part covers. */
function CardRow({ item, cellKey: _key, index: _at, style, children, ...rest }: any) {
  const open = React.useContext(OpenCard);
  const up = !!open && Array.isArray(item) && item.some((c: any) => c?.id === open);
  return <View {...rest} style={[style, up && { zIndex: 1 }]}>{children}</View>;
}

// ─── Quick Rebook Modal ───────────────────────────────────────────────────────
function QuickRebookModal({ visible, onClose, myBookings, bookingsState, allCleaners, cleanersReady, onBook, onHistory }: {
  visible: boolean;
  onClose: () => void;
  myBookings: any[];
  bookingsState: 'loading' | 'ready' | 'failed';
  allCleaners: any[];
  cleanersReady: boolean;
  onBook: (cleaner: any, prevBooking: any) => void;
  onHistory: () => void;
}) {
  const { t, isRTL } = useLanguage();
  // The app never calls forceRTL, so a plain row and unaligned text run left to
  // right even in Hebrew — the card read mirrored next to the website's. Every
  // row and line here follows the language instead.
  const row = 'row-reverse' as const;
  const align = 'right' as const; // swapped by the mirrored root in en/ru/fr/hi/uk
  const C = useAppColors();
  const s = createS(C);
  const insets = useSafeAreaInsets();

  // מזהים של הזמנות שהוסתרו מקומית (לפני עדכון Firestore)
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());

  const pastBookings = rebookableBookings(myBookings, hiddenIds);
  const now = new Date(useNow());

  // The banner stood on a stored flag, so this screen could open before the lists
  // had arrived. Since 22.12.2026 it shows only once the bookings have loaded and
  // this same list (rebookableBookings) has something in it — but the cleaners
  // can still be on their way. "Not found" is said only once they have loaded, and the
  // street is read here rather than taken from the row: it arrives after the
  // booking (private/details), and the form keeps what it opens with.
  const rebooking = useRef(false);
  const stillOpen = useRef(visible);
  stillOpen.current = visible;
  const handleRebook = async (b: any) => {
    if (rebooking.current) return;
    const cleaner = allCleaners.find((c: any) => c.id === b.cleanerId || c.uid === b.cleanerId);
    if (!cleaner) {
      Alert.alert('', cleanersReady ? t.cleanerNotFound : t.rebookLoadError);
      return;
    }
    rebooking.current = true;
    try {
      const details = await storedDetails(b.id);
      if (!stillOpen.current) return;
      onClose();
      // As text (lib/docShape): a series' next visit carries details its provider copied in.
      onBook(cleaner, { ...b, ...details });
    } catch (err) {
      logError('home:rebook', err);
      Alert.alert('', t.rebookLoadError);
    } finally {
      rebooking.current = false;
    }
  };

  // ✕ מוריד מהרשימה מיד, בלי לשאול, כמו באתר. ההזמנה עצמה נשארת בהיסטוריה.
  const handleDelete = async (b: any) => {
    // הסתר מיידית בממשק
    setHiddenIds(prev => new Set(prev).add(b.id));
    // שמור ב-Firestore
    try {
      await updateDoc(doc(db, 'bookings', b.id), { hiddenFromRebook: true });
    } catch (err) { logError('home:write', err); }
  };

  return (
    <AppWindow visible={visible} onRequestClose={onClose} color={C.bluePale}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.blueDark, padding: 16 }}>
          <HeaderButton label={trNow('closeBtn')} onPress={onClose} />
          <T style={{ fontSize: 17, fontWeight: '900', color: '#fff', flex: 1, marginHorizontal: 8, textAlign: 'center' }} numberOfLines={2}>{t.prevBookingsTitle}</T>
          <View style={{ width: 72 }} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: insets.bottom + 24 }}>
          {pastBookings.length === 0 && bookingsState !== 'ready' ? (
            /* Not arrived yet, or could not be read: neither is "no bookings". */
            <View style={{ alignItems: 'center', paddingVertical: 60, gap: 14 }}>
              {bookingsState === 'loading'
                ? <ActivityIndicator color={C.blue} />
                : <T style={{ fontSize: 14, color: C.textSub, textAlign: 'center', lineHeight: 22 }}>{t.loadBookingsError}</T>}
            </View>
          ) : pastBookings.length === 0 ? (
            <View style={{ alignItems: 'center', paddingVertical: 60, gap: 14 }}>
              <T style={{ fontSize: 18, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>{t.noPrevBookings}</T>
              <T style={{ fontSize: 14, color: C.textSub, textAlign: 'center', lineHeight: 22 }}>{t.noPrevBookingsSub}</T>
              {/* Since 22.12.2026 the banner shows only with something in this list,
                  so a client whose bookings were all cancelled no longer gets here
                  from it. This stays for the last one removed while the window is
                  open: their way back to who worked for them. */}
              <TouchableOpacity accessibilityRole="button" onPress={onHistory} style={{ ...BTN_SM, borderWidth: 1.5, borderColor: C.blue, paddingHorizontal: 18 }}>
                <T style={{ fontSize: 13, fontWeight: '800', color: C.blue, textAlign: 'center' }}>{t.historyTitle}</T>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={{ backgroundColor: '#E8F1FB', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#C7DEF5' }}>
                <T style={{ fontSize: 13, color: '#1E5FA8', textAlign: 'center', lineHeight: 20 }}>
                  {trNow('rebookPickHint')}
                </T>
              </View>
              {pastBookings.map((b: any) => {
                // As the history says it: a request nobody answered in time is not waiting (31.12.2026).
                const unanswered = unansweredPast(b, now);
                return (
                  <View key={b.id} style={{ backgroundColor: C.white, borderRadius: 18, padding: 16, borderWidth: 1.5, borderColor: C.blueBorder, gap: 10, elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6 }}>
                    {/* שורת כותרת + סטטוס + כפתור הסרה מהרשימה */}
                    {/* The pill and the button go to a line of their own when the name has no room beside
                        them: at large text it was broken inside the word (31.12.2026). No flexShrink on
                        it: the only child of a row that both grows and shrinks counts as having no width
                        of its own, and the row never wraps. */}
                    <View style={{ flexDirection: row, flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <T style={{ fontSize: 16, fontWeight: '900', color: C.textDark, flexGrow: 1, maxWidth: '100%', textAlign: align }}>{b.cleanerName || t.cleanerLabel}</T>
                      <View style={{ flexDirection: row, flexWrap: 'wrap', maxWidth: '100%', alignItems: 'center', gap: 8 }}>
                        <StatePill status={saidNoShow(b) ? 'noshow' : unanswered ? 'expired' : b.status} words={saidNoShow(b) ? settleWords(trLang()).didNotHappen : unanswered ? trNow('reqExpired') : hoursOver(b, now) ? settleWords(trLang()).over : statusLabel(b.status, t)} said={unanswered || hoursOver(b, now)} />
                        {/* "Remove from the list", in the ordinary colours: in red it said "delete" about
                            a cleaning still ahead, which stayed booked (24.12.2026). */}
                        <TouchableOpacity
                          accessibilityRole="button"
                          onPress={() => handleDelete(b)}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                          style={{ minHeight: 28, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14, borderWidth: 1, borderColor: C.blueBorder, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <T style={{ fontSize: 12, color: C.textSub, fontWeight: '700', textAlign: 'center' }}>{trNow('removeFromRebook')}</T>
                        </TouchableOpacity>
                      </View>
                    </View>
                    {b.serviceType ? (
                      <T style={{ fontSize: 13, color: C.textSub, textAlign: align }}>
                        {String(b.serviceType).split(' + ').filter(Boolean).map((st: string) => String(t.types[st] || st)).join(' + ')}
                      </T>
                    ) : null}
                    <T style={{ fontSize: 13, color: C.textSub, textAlign: align, writingDirection: isRTL ? 'rtl' : 'ltr' }}>
                      {/* LRM: digits and dots only, so under the mirrored root of an LTR
                          language the line ran backwards — "17:00 · 22/11 📅" (audit 22.11.2026). */}
                      {isRtlNow() ? '' : '\u200E'}{formatJobDate(String(b.bookingDate || b.createdAt?.split('T')[0] || ''))}
                      {b.startTime ? ` ${(t as any).atHour ?? 'בשעה'} ${b.startTime}` : ''}
                      {b.hours ? `   ${settleWords(trLang()).hours(Number(b.hours))}` : ''}
                    </T>
                    {/* הכתובת בתחילת השורה והמחיר בסופה, כמו באתר */}
                    <View style={{ flexDirection: row, alignItems: 'center', gap: 10 }}>
                      <T style={{ flex: 1, fontSize: 13, color: C.textSub, textAlign: align, writingDirection: isRTL ? 'rtl' : 'ltr' }} numberOfLines={1}>{addressText(b.address, trLang())}</T>
                      {/* What the job came to (lib/bookingAmount): never the "₪1" an old close recorded. */}
                      {bookingAmount(b) ? <T style={{ fontSize: 13, color: C.blue, fontWeight: '700' }}>₪{bookingAmount(b)}</T> : null}
                    </View>
                    <TouchableOpacity
                      style={{ ...BTN, backgroundColor: '#1E6FB8', marginTop: 2 }}
                      onPress={() => handleRebook(b)}
                    >
                      <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{t.rebookSameCleaner}</T>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </>
          )}
        </ScrollView>
    </AppWindow>
  );
}

// The town a search names. Working it out normalises every name of every town
// (about 1,650 strings), and the screen asked on each render while a search was
// active — every snapshot, every keystroke elsewhere. The last answer is kept
// for as long as the query, the language and the name rule stay the same.
let lastSearchPlace: { key: string; place: ReturnType<typeof resolvePlace> } | null = null;
function searchPlaceOf(query: string, lang: string, nameOf: (city: string) => string, wide: boolean) {
  const key = `${lang}|${wide ? 1 : 0}|${query}`;
  if (lastSearchPlace?.key !== key) lastSearchPlace = { key, place: resolvePlace(query, CITY_COORDS, nameOf, wide, wide) };
  return lastSearchPlace.place;
}

// ─── Main screen ──────────────────────────────────────────────────────────────
/**
 * Home's windows, one at a time.
 *
 * iOS will not present a Modal while another is still presented or dismissing,
 * and React Native never retries: the window is lost, its state stays set, and
 * whatever waits on that state waits for good. In the simulator (13.12.2026)
 * the help was open when an urgent request came in — neither was left on
 * screen, and "הסבר" did nothing. So:
 *  - the first window that wants to show, in the order given, shows, and stays
 *    until it no longer wants to;
 *  - the next one shows `gap` ms after the last has gone;
 *  - nothing shows while `hold.hard` (home not the screen in front, a gate over
 *    it), nor while `hold.soft` (another sheet of home: booking, chat…) — but
 *    that one only for SOFT_HOLD_MAX_MS: a sheet's state left set with nothing
 *    on screen must not silence every window for the rest of the session;
 *  - each window reports `onShow`; one not shown within WINDOW_RETRY_MS was
 *    refused — it is hidden and asked for again after the gap (React Native
 *    presents again only on a false → true change).
 * A sheet of home that opens by itself, after something else, asks for its turn here
 * too (nextSheet, and more time — lib/JobExtensionUI): never on a timer of its own.
 */
const WINDOW_RETRY_MS = 1500;
/** How long a job that a push was about may be missing from the board before it is said to be gone. */
const ASKED_WAIT_MS = 4000;
const SOFT_HOLD_MAX_MS = 30000;
function useWindowQueue(
  wants: ReadonlyArray<readonly [string, boolean]>,
  hold: { hard: boolean; soft: boolean },
  gap = 500,
): { shown: string | null; up: string | null; onShow: (name: string) => void } {
  const [active, setActive] = useState<string | null>(null);
  const [settled, setSettled] = useState(true);
  const [onScreen, setOnScreen] = useState<string | null>(null);
  const first = wants.find(([, w]) => w)?.[0] ?? null;
  const activeWants = active !== null && wants.some(([n, w]) => n === active && w);
  // The soft hold gives up once a window has waited on it long enough.
  const [softExpired, setSoftExpired] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!hold.soft || first === null) { setSoftExpired(false); return; }
    const t = setTimeout(() => setSoftExpired(true), SOFT_HOLD_MAX_MS);
    return () => clearTimeout(t);
  }, [hold.soft, first]);
  const held = hold.hard || (hold.soft && !softExpired);
  // …and lets go only once it has been off for the gap (a sheet slides away).
  const [free, setFree] = useState(!held);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (held) { setFree(false); return; }
    const t = setTimeout(() => setFree(true), gap);
    return () => clearTimeout(t);
  }, [held, gap]);
  useEffect(() => {
    if (active !== null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (!activeWants) { setActive(null); setOnScreen(null); setSettled(false); }
      return;
    }
    if (!settled) {
      const t = setTimeout(() => setSettled(true), gap);
      return () => clearTimeout(t);
    }
    if (first && free && !held) { setOnScreen(null); setActive(first); }
  }, [active, activeWants, settled, free, held, first, gap]);
  const shown = activeWants ? active : null;
  useEffect(() => {
    if (shown === null || onScreen === shown) return;
    const t = setTimeout(() => { setActive(null); setSettled(false); }, WINDOW_RETRY_MS);
    return () => clearTimeout(t);
  }, [shown, onScreen]);
  const onShow = useCallback((name: string) => setOnScreen(name), []);
  // `up`: the phone says it is really on screen, and not only its turn.
  return { shown, up: shown !== null && onScreen === shown ? shown : null, onShow };
}

/** A provider's document as her card and her profile have it: the list's, and the one a personal link names. */
function toCleaner(d: { id: string; data(): any }) {
  // Every field at the type the screens expect (lib/docShape): a profile with a
  // map for a workAreas list threw here on every client's phone (20.12.2026).
  const data: any = shapeCleaner(d.data());
  const coords = getCoordsForCleaner(data);
  return {
    id: d.id,
    name:       data.name        || trNow('cleanerLabel'),
    // What a booking and a thread keep for her: with no name, the Hebrew word every
    // reader takes for none (lib/docShape), never the label of this screen's language.
    storedName: data.name        || 'נותן שירות',
    initials:   (data.name || trNow('cleanerLabel')).split(' ').map((w: string) => w[0]).join('').slice(0, 2),
    city:       data.city        || '',
    // כמו באתר: השדה region אם קיים, אחרת אזור אמיתי מתוך workAreas.
    // קודם נלקח האיבר הראשון של workAreas ואם הוא היה שם עיר הוא הפך
    // ל"אזור", ואם המערך היה ריק נקבע 'center' — כלומר אותה מנקה קיבלה
    // אזור אחד באפליקציה ו-undefined באתר.
    region:     data.region
                || (data.workAreas || []).find((w: string) => w === 'north' || w === 'center' || w === 'south')
                || 'center',
    workAreas:  data.workAreas   || [],
    types:      data.types       || [],
    price:      data.price       || 0,
    // מה שנותן השירות גובה לכל סוג ניקיון — בלעדיו טופס ההזמנה ופרופיל נותן
    // השירות הציגו את המחיר הכללי לכל סוג, אף שהאתר גבה לפי הסוג.
    servicePricing: data.servicePricing && typeof data.servicePricing === 'object'
      ? Object.fromEntries(Object.entries(data.servicePricing as Record<string, unknown>)
          .map(([k, v]) => [k, Number(v)] as const)
          .filter(([, v]) => Number.isFinite(v) && v > 0))
      : undefined,
    rating:     data.rating      || 0,
    // כל האיותים. האפליקציה כותבת reviewCount, הקוד הישן של האתר כתב
    // reviewsCount, ושניהם כותבים היום את כולם — אבל מנקה שדורגה לפני כן
    // הציגה N באתר ו-0 כאן.
    reviews:    data.reviewCount ?? data.reviewsCount ?? data.reviews ?? 0,
    // Her level, as the notify server wrote it (lib/retention cleanerLevel).
    level:      data.level,
    // Shared with the website through lib/displayOrder, because the two
    // used to compute this differently and showed the same cleaner as
    // available on one and busy on the other.
    available:  isAvailableNow(data),
    // The raw switch and the accepted work, for the dot beside the photo,
    // which is worked out again every minute (isOnShiftNow) — `available`
    // is fixed when the list loads.
    // No switch saved is on: in a job now, `available` was read in its place, as off (1.1.2027).
    availableFlag: data.available !== false,
    busySlots:     Array.isArray(data.busySlots) ? data.busySlots : [],
    // Her "התפנה לי מקום" windows, and her pending hours, which can take one (lib/freeSlots).
    pendingSlots:  Array.isArray(data.pendingSlots) ? data.pendingSlots : [],
    freeSlots:     Array.isArray(data.freeSlots) ? data.freeSlots : [],
    // The ways there are today: "card", from an old sign-up, was shown to clients
    // and chosen for them. None at all is cash, as in the payment itself.
    payment:    payWaysOf(data.payment, null),
    lat:        coords.lat,
    lng:        coords.lng,
    bio:        data.bio         || '',
    portfolio:        data.portfolio         || [],
    // Per-day availability the profile screen writes. The service-details
    // card derives the working days from it — see workDaysFromAvailability.
    availability:     data.availability      || {},
    // She set her days herself: a week with none on means not bookable.
    availabilitySet:  data.availabilitySet === true,
    // …and lets alerts through outside them: whether an order rings her now (lib/urgentNight).
    pushOffHours:     data.pushOffHours === true,
    // The rest of what the service-details card reads. These were simply
    // missing from this mapping, so the mobility, range and languages
    // rows had nothing to render and silently dropped out -- while the
    // web, which does carry them, showed all four. Mirrors the web's
    // useCleaners field for field.
    cleanerAddress:   data.cleanerAddress     || '',
    // Absent means mobile: every cleaner predating the flag travelled to
    // the client, so defaulting to false would mark them all stationary.
    isMobile:         data.isMobile !== false,
    // 0 מול undefined: האתר משאיר undefined כשאין ערך, וכאן 0 נראה כמו
    // "לא נוסעת לשום מקום". אותה משמעות בשני המוצרים עכשיו.
    maxDistance:      Number(data.maxDistance) > 0 ? Number(data.maxDistance) : undefined,
    // דרך normalizeLanguages, כמו באתר: מסמך ישן ששמר 'עברית' במקום קוד
    // הציג שפות באפליקציה ואף אחת באתר.
    languages:        normalizeLanguages(data.languages),
    identityVerified: data.identityVerified === true,
    // Legacy documents only; current ones keep the photo in `userPhotos`
    // and are drawn through useAvatar, which `hasPhoto` lets it skip.
    photoB64:      resolvePhoto(data) || null,
    hasPhoto:      data.hasPhoto,
    bringSupplies: data.bringSupplies !== undefined ? data.bringSupplies : null,
    reviewsList:   [],
    isReal:        true,
    uid:           d.id,
  };
}
/** …and what of it follows the clock: free now, in the middle of a job, in her hours. */
function liveCleaner(c: any, at: Date) {
  const wall = israelNow(at);   // her hours are Israel's
  // Demo cards carry only `available`; a real cleaner's raw switch is `availableFlag`.
  const raw = 'availableFlag' in c ? c.availableFlag : c.available;
  const available = isAvailableNow({ available: raw, busySlots: c.busySlots }, at);
  // busyNow: switched on, but in the middle of a job right now — the button
  // says "busy right now" rather than "unavailable".
  return {
    ...c, available, busyNow: raw !== false && !available,
    busyUntil: raw !== false && !available ? busyUntilNow({ busySlots: c.busySlots }, at) : null,
    onShift: isOnShiftNow(available, c.availability, c.availabilitySet === true, wall),
    // Still on offer: not taken, not over — on the same minute clock (lib/freeSlots).
    // Today's not while she has switched herself off, which is about today alone
    // (lib/orderFacts offOn, 1.1.2027).
    freeActive: activeFreeSlots(c.freeSlots, c.busySlots, c.pendingSlots, wall).filter(f => raw !== false || f.date > todayYmd(wall)),
  };
}
/** The provider of a personal link, read by her id (lib/LinkOpening): as the list would have her now. */
const linkedCleaner = (id: string) => readLinked(id).then(d => d && liveCleaner(toCleaner(d), new Date()));

// ─── The visitor's home (Ofek, 22.12.2026: the app as the website) ──────────
// Someone signed out sees the client home: the map, the "when" card and the
// real providers (lib/publicProviders — public fields only). An account is
// asked for only when they go to order, in this one window. Whoever sees it has
// most likely none yet, so the button is the sign-up itself, as a client; the
// sign-in stood in between (30.12.2026). Signed up already: a line under it.
function GuestAskOverlay({ onSignUp, onLogin, onClose }: { onSignUp: () => void; onLogin: () => void; onClose: () => void }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t } = useLanguage();
  const tw = t as any;
  return (
    <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }]}>
      {/* "לא עכשיו" and a tap beside the box only close it: the screen stays as it was. */}
      <TouchableOpacity
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]}
        activeOpacity={1}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={tw.notNowBtn ?? 'לא עכשיו'}
      />
      <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 380, backgroundColor: '#FFFFFF', borderRadius: 20, paddingTop: 26, paddingHorizontal: 22, paddingBottom: 18, gap: 6 }}>
        <T accessibilityRole="header" style={{ fontSize: 19, fontWeight: '900', color: '#264A6E', lineHeight: 26, textAlign: 'center', marginBottom: 12 }}>
          {tw.guestAskTitle ?? 'כדי להזמין צריך להירשם'}
        </T>
        <TouchableOpacity accessibilityRole="button" onPress={onSignUp} style={{ ...BTN, backgroundColor: '#185FA5', marginBottom: 4 }}>
          <T style={{ color: '#fff', fontSize: 16, fontWeight: '800', textAlign: 'center' }}>{tw.guestSignUpBtn ?? 'הרשמה'}</T>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={onLogin} style={{ padding: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ color: '#185FA5', fontSize: 15, fontWeight: '800', textAlign: 'center' }}>{tw.guestAskHave ?? 'כבר רשומים? כניסה'}</T>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={onClose} style={{ padding: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ color: '#4A6785', fontSize: 15, fontWeight: '700', textAlign: 'center' }}>{tw.notNowBtn ?? 'לא עכשיו'}</T>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// The visitor's list did not come (no network, or the server said no — before
// it takes the app's marker, 403): never "no providers". Try again, or sign in.
function VisitorListFailed({ onRetry, onLogin }: { onRetry: () => void; onLogin: () => void }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t } = useLanguage();
  const tw = t as any;
  return (
    <View accessibilityRole="alert" style={{ margin: 6, padding: 16, borderRadius: 14, backgroundColor: '#FEF2F2', borderWidth: 1.5, borderColor: '#FCA5A5', gap: 12 }}>
      <T style={{ color: '#991B1B', fontWeight: '700', lineHeight: 21, textAlign: 'center' }}>
        {tw.guestListFailed ?? 'לא הצלחנו לטעון את נותני השירות. אפשר לנסות שוב או להיכנס'}
      </T>
      <View style={{ flexDirection: 'row-reverse', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <TouchableOpacity accessibilityRole="button" onPress={onRetry} style={{ ...BTN_SM, backgroundColor: '#185FA5' }}>
          <T style={{ color: '#fff', fontWeight: '800', textAlign: 'center' }}>{tw.tryAgainBtn ?? 'נסה שוב'}</T>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={onLogin} style={{ ...BTN_SM, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#185FA5' }}>
          <T style={{ color: '#185FA5', fontWeight: '800', textAlign: 'center' }}>{tw.guestLoginBtn ?? 'כניסה או הרשמה'}</T>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// The website's floating language button: a globe and the language's own name,
// bottom left in every language (by the tree's own direction, app/_layout: a plain
// `left` turns over on a Hebrew iPhone, 31.12.2026), the globe at the start of
// the reading direction. A pick switches at once, with no "change the language?"
// — before signing in there is nothing to lose (as on the sign-in screen), also
// for the language on screen, which on a first launch is the phone's guess.
function LangFab({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const { t, lang, setLang, isRTL } = useLanguage();
  const C = useAppColors();
  const insets = useSafeAreaInsets();
  const ls = rtlRows(createLangSheetS(C), isRTL, ['langMenuItem']);
  const [open, setOpen] = useState(false);
  // Home's window queue waits for it (otherSheetUp), also when the button leaves with it open.
  useEffect(() => {
    if (!open) return;
    onOpenChange(true);
    return () => onOpenChange(false);
  }, [open, onOpenChange]);
  const cur = LANGS.find(l => l.code === lang) || LANGS[0];
  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t.drawerLanguage}: ${cur.nativeName}`}
        style={{ position: 'absolute', [isRTL ? 'start' : 'end']: 12, bottom: insets.bottom + 12, zIndex: 45, height: 40, paddingHorizontal: 12,
          borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#B5D4F4',
          flexDirection: 'row-reverse', alignItems: 'center', gap: 8,
          shadowColor: '#185FA5', shadowOpacity: 0.25, shadowRadius: 9, shadowOffset: { width: 0, height: 6 }, elevation: 6 }}>
        <MaterialIcons name="language" size={20} color="#185FA5" />
        <T style={{ color: '#185FA5', fontSize: 13, fontWeight: '800' }} maxFontSizeMultiplier={1.2}>{cur.nativeName}</T>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        {/* The backdrop beside the menu and not around it: a button around it was one item to
            VoiceOver, all seven names in it, and no language could be picked (31.12.2026). */}
        <View style={ls.langOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel={trNow('closeBtn')} />
          <View style={ls.langMenu}>
            <T style={ls.langMenuTitle}>{t.drawerLanguage}</T>
            {LANGS.map(l => (
              <TouchableOpacity
                key={l.code}
                style={[ls.langMenuItem, lang === l.code && ls.langMenuItemActive]}
                onPress={() => { setOpen(false); setLang(l.code); }}
                accessibilityRole="radio"
                accessibilityState={{ checked: lang === l.code }}
                accessibilityLabel={l.nativeName}
              >
                <T style={ls.langMenuFlag}>{l.flag}</T>
                <T style={[ls.langMenuName, lang === l.code && ls.langMenuNameActive]}>{l.nativeName}</T>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </>
  );
}

// The sign-in screen's language window (app/login), for LangFab.
function createLangSheetS(c: AppColors) {
  return StyleSheet.create({
    langOverlay:        { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 32 },
    langMenu:           { backgroundColor: c.white, borderRadius: 20, width: '100%', maxWidth: 320, overflow: 'hidden' },
    langMenuTitle:      { fontSize: 15, fontWeight: '900', color: c.textDark, padding: 18, paddingBottom: 12, textAlign: 'center', borderBottomWidth: 1, borderBottomColor: c.blueBorder },
    langMenuItem:       { flexDirection: 'row', alignItems: 'center', padding: 16, paddingHorizontal: 20, gap: 14, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
    langMenuItemActive: { backgroundColor: c.blueLight },
    langMenuFlag:       { fontSize: 26 },
    langMenuName:       { flex: 1, fontSize: 16, fontWeight: '600', color: c.textDark },
    langMenuNameActive: { color: c.blue, fontWeight: '800' },
  });
}

export default function HomeScreen({ visitor = false }: { visitor?: boolean } = {}) {
  const router   = useRouter();
  const navParams = useLocalSearchParams<{ editJobId?: string }>();
  const { t, lang, setLang, flipSide, isRTL, textScale } = useLanguage();
  // As they are now: a change of the phone's display size draws the screen again
  // in the same run, and an iPad is turned and split (lib/wide).
  const { width: winW, height: winH } = useWindowDimensions();
  const cols = cardColumns(winW);
  const C = useAppColors();
  const s = rtlRows(createS(C), isRTL, ['searchSuggItem']);
  const ds = createDS(C);
  const [a11yOpen, setA11yOpen] = useState(false);
  // Blocked by the management: this screen's list, map and forms are not shown (lib/useBlocked).
  const blocked = useBlocked();
  const insets   = useSafeAreaInsets();
  // An iPad's own window has its buttons where a photo has its "close" (lib/ownWindow).
  const windowBar = useWindowBar();
  const { dark: themeDark } = useTheme();
  const mapRef      = useRef<MapView>(null);
  const flatListRef = useRef<FlatList>(null);
  // The list counts rows, and from 1024 a row is three cards (lib/wide): a card asked
  // for by its own place was a row past the end, which throws. A row not drawn yet
  // comes back through onScrollToIndexFailed.
  const scrollToRow = React.useCallback((row: number, viewPosition: number) => {
    try { flatListRef.current?.scrollToIndex({ index: row, animated: true, viewPosition }); } catch { /* past the end: the list has changed meanwhile */ }
  }, []);
  const scrollToCard = React.useCallback((i: number, viewPosition: number) => scrollToRow(Math.floor(i / cols), viewPosition), [scrollToRow, cols]);
  /** How far down a pressed card's lower part reaches, over the row below (three in a row alone). */
  const [drawerH, setDrawerH] = useState(160);
  const handleSelectCleaner = React.useCallback((id: string) => setSelected(prev => prev === id ? null : id), []);
  const [enlargedPhoto, setEnlargedPhoto] = useState<string | null>(null);
  // The "הסבר" window beside the search — the board legend, or for a client
  // what urgent, on-your-schedule and the cleaner cards are.
  const [boardHelpOpen, setBoardHelpOpen] = useState(false);
  const handleShowOnMap = React.useCallback((c: any) => {
    if (mapRef.current && c?.lat && c?.lng) {
      mapRef.current.animateToRegion({ latitude: c.lat, longitude: c.lng, latitudeDelta: 0.04, longitudeDelta: 0.04 }, 500);
    }
  }, []);
  // התמקדות במפה לפי שם עיר (חיפוש/סינון) — מחפש קואורדינטות ב-CITY_COORDS, בתרגום, או אצל מנקה
  // useCallback + effect, not an assignment during render. Writing to a ref
  // while rendering is the case the React Compiler rules exist to catch, and
  // app.json turns the compiler on — a memoised consumer cannot be invalidated
  // by a ref mutation, so callers could hold a stale closure.
  const focusCity = React.useCallback((cityName: string) => {
    const name = String(cityName || '').trim();
    if (name.length < 2 || !mapRef.current) return;
    // By any of a town's names and spellings, or the start of one (lib/search).
    let coords: { lat: number; lng: number } | null = resolvePlace(name, CITY_COORDS, c => String((t as any).cities?.[c] || ''));
    // גיבוי — מנקה שעירו מכילה את מה שהוקלד
    if (!coords) {
      const cl = ALL_CLEANERS.find((c: any) => normText(c.city).includes(normText(name)));
      if (cl?.lat && cl?.lng) coords = { lat: cl.lat, lng: cl.lng };
    }
    if (coords) {
      mapRef.current.animateToRegion({ latitude: coords.lat, longitude: coords.lng, latitudeDelta: 0.18, longitudeDelta: 0.18 }, 650);
    }
  }, [t]);
  const focusCityRef = useRef<(name: string) => void>(() => {});
  useEffect(() => { focusCityRef.current = focusCity; }, [focusCity]);
  const [region,     setRegion]     = useState('all');
  const [search,     setSearch]     = useState('');
  const [searchSugg, setSearchSugg] = useState<SearchHint[]>([]);
  // Picked under the box as a person or a service: it is no town, whatever town is called so.
  const [notPlace, setNotPlace] = useState('');
  const [showSearchSugg, setShowSearchSugg] = useState(false);
  const [selected,   setSelected]   = useState<string | null>(null);
  // The job a cleaner picked on the map; its card is ringed and scrolled to.
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [profile,    setProfile]    = useState<any>(null);
  const [profileReviews, setProfileReviews] = useState(false); // נפתח ישר על חלק הביקורות
  const openProfileReviews = (c: any) => { setProfileReviews(true); setProfile(c); };
  const [booking,    setBooking]    = useState<any>(null);
  const [prebookData, setPrebookData] = useState<any>(null); // הזמנה קודמת לחזרה
  // "התפנה לי מקום" (lib/freeSlots, 21.11.2026): the booking form opened from a
  // post, on its day and hour; the cleaner's window; her own windows and the
  // hours that can take them; and the client's "openings this week" button.
  // `exact`: from the "when" card — that day, hour and length as chosen.
  const [bookingPreset, setBookingPreset] = useState<{ date: string; s: number; e: number; exact?: boolean } | null>(null);
  const [freeSheetOpen, setFreeSheetOpen] = useState(false);
  const [myFreeDoc, setMyFreeDoc] = useState<{ freeSlots?: unknown; busySlots?: unknown; pendingSlots?: unknown; availability?: unknown; availabilitySet?: unknown; pushOffHours?: unknown } | null>(null);
  const [freeOnly, setFreeOnly] = useState(false);
  // Hours a cleaner cancelled on this client, still ahead and not taken since
  // (lib/freeSlots cancelledOnClient) — whoever has room in them comes first.
  const [cancelledWins, setCancelledWins] = useState<CancelledWindow[]>([]);
  const [chatWith,   setChatWith]   = useState<any>(null);
  // Every way into a chat from here. A sample provider has no account: a message
  // to one was saved, and nobody was there to read it (24.12.2026).
  const openChat = (c: any) => {
    if (isDemoId(c?.uid || c?.id)) { Alert.alert('', (t as any).errBotChat); return; }
    setChatWith(c);
  };
  const [drawer,     setDrawer]     = useState(false);
  const [userCoords,    setUserCoords]    = useState<{ lat: number; lng: number } | null>(null);
  // userCoords is the address on the profile, not where the phone is: distances
  // are measured from it, and no "I am here" dot is drawn (24.12.2026).
  const [coordsAreHome, setCoordsAreHome] = useState(false);
  // Every entry has an order of its own (lib/displayOrder, decision 17). Another
  // one begun with the screen up starts the list from its top; whatever window is
  // open stays.
  const coordsNow = useRef<{ lat: number; lng: number } | null | undefined>(undefined);
  const { place: orderAt, found: orderFound, moved: orderMoved } = useEntry(useCallback(() => {
    if (coordsNow.current !== undefined) fixPlace(coordsNow.current);
    flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []));
  useEffect(() => { coordsNow.current = userCoords ?? (visitor ? undefined : null); }, [userCoords, visitor]);
  // דגל רינדור לסמן המיקום — חייב להתחיל true כדי שה-View ייצויר ויופיע באנדרואיד
  const [dotTracks,     setDotTracks]     = useState(true);
  const [tracksMarkers, setTracksMarkers] = useState(true); // ביצועי מפה — מפסיק לעקוב אחרי טעינת הסמנים
  const [mapRegion,     setMapRegion]     = useState<any>(REGION_DEFAULTS.all); // אזור המפה הנוכחי — לרינדור סמנים בתצוגה בלבד
  const [nearbyMode,    setNearbyMode]    = useState(false);
  const [realCleaners,  setRealCleaners]  = useState<any[]>([]);
  // The first list of providers has arrived: until then an empty list on the
  // "when" card is a list still loading, not nobody free (review 21.12.2026).
  const [cleanersLoaded, setCleanersLoaded] = useState(false);
  // And whether that was an answer (lib/listLoad): "nobody on the list" was said while
  // it was being read, and for good once the reading failed (30.12.2026).
  const [cleanersLoad,  setCleanersLoad]  = useState<ListLoad>('wait');
  const [cleanersTries, setCleanersTries] = useState(0);
  // סדר ערבוב קבוע לכל הסשן — מחושב פעם אחת בפתיחת האפליקציה.
  // דרך rotationRank ולא sort(() => Math.random() - 0.5): הקומפרטור ההוא מחזיר
  // תשובה שונה לאותו זוג באותו מעבר, מה שאסור לקומפרטור, והתוצאה שלו אינה
  // התפלגות אחידה.
  // useMemo ולא useRef: הערך נגזר פעם אחת מקבוע ולא משתנה לעולם, ו-ref שנקרא
  // בזמן רנדור הוא בדיוק מה שכללי הקומפיילר תופסים — צרכן ממומו לא מתבטל
  // ע"י שינוי ref, ולכן QuickRebookModal יכול היה להחזיק רשימה ישנה.
  // מאזין הבקשה הדחופה, כדי שאפשר יהיה לנתק אותו גם בעזיבת המסך.
  // שעון מתקתק, לא Date.now() בתוך רנדור. ראה lib/useNow.
  const nowMs = useNow();
  const urgentUnsubRef = useRef<null | (() => void)>(null);
  const urgentExpiryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const urgentSendingNow = useRef(false);   // a request is on its way out right now
  useEffect(() => () => {
    urgentUnsubRef.current?.(); urgentUnsubRef.current = null;
    if (urgentExpiryTimer.current) { clearTimeout(urgentExpiryTimer.current); urgentExpiryTimer.current = null; }
  }, []);

  const staticCleanerOrder = React.useMemo(
    () => [...CLEANERS].sort((a, b) => rotationRank(String(a.id)) - rotationRank(String(b.id))),
    [],
  );

  // Advanced filter
  const [filterVisible,  setFilterVisible]  = useState(false);
  // Counts the towns the table does not list that were found meanwhile (lib/townPoints).
  const [townsIn, setTownsIn] = useState(0);
  // The website's filter (FilterModal): centred titles, round pills, chosen = filled blue.
  const fLabel = { fontSize: 13, fontWeight: '800' as const, color: C.textDark, textAlign: 'center' as const, marginBottom: 8 };
  const fPills = { flexDirection: ('row-reverse') as 'row' | 'row-reverse', flexWrap: 'wrap' as const, justifyContent: 'center' as const, gap: 8 };
  const fPill = (on: boolean) => ({
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5,
    borderColor: on ? C.blue : C.blueBorder, backgroundColor: on ? C.blue : C.white,
  });
  const fPillText = (on: boolean) => ({ fontSize: 13, fontWeight: (on ? '700' : '600') as '700' | '600', color: on ? C.white : C.textDark, textAlign: 'center' as const });
  const [filterMinRating,setFilterMinRating]= useState(0);
  const [filterMaxPrice, setFilterMaxPrice] = useState(999);
  const [filterAvailOnly,setFilterAvailOnly]= useState(false);
  const [filterTypes,    setFilterTypes]    = useState<string[]>([]);
  const [filterCity,     setFilterCity]     = useState('');
  const [filterCitySugg, setFilterCitySugg] = useState<string[]>([]);
  const [showFilterCitySugg, setShowFilterCitySugg] = useState(false);
  // התמקדות במפה כשבוחרים עיר בסינון
  useEffect(() => { if (filterCity.trim()) focusCityRef.current(filterCity.trim()); }, [filterCity]);
  // The towns to offer while one is typed in the filter: by
  // any of a town's names and spellings, each once (lib/search suggestTowns),
  // then a provider's own town the table does not hold. In the screen's language
  // (Ofek, 7.11.2026: it stayed Hebrew after the language changed); both read a
  // translated name too — resolvePlace below.
  const townsTyped = (text: string): string[] => {
    const nq = normText(text);
    if (!nq) return [];
    const unlisted = ALL_CLEANERS.map((c: any) => townShown(c.city)).filter(c => !!c && !CITY_COORDS[c] && normText(c).includes(nq));
    return Array.from(new Set([...suggestTowns(text, CITY_COORDS), ...unlisted])).slice(0, 6).map(c => cityOf(t, c));
  };
  // חישוב הצעות ערים לשדה הסינון
  const computeFilterCitySugg = (text: string) => {
    setFilterCity(text);
    const towns = townsTyped(text);
    setFilterCitySugg(towns);
    setShowFilterCitySugg(towns.length > 0);
  };

  // תפקיד המשתמש
  const [myRole,         setMyRole]         = useState<'client' | 'cleaner' | null>(null);
  // First time on the home screen, per role, it opens once by itself — as on
  // the website. Only once the role is known, and marked when it opens.
  // Not while a gate covers the screen (lib/screenCover): home is mounted under
  // it, and the help opened above "verify your email" and was marked read.
  const screenCovered = useScreenCovered();
  // Where the order of the list is measured from (lib/displayOrder): the first
  // answer, for the whole entry. The first list waits a moment for it, under the
  // loading circle; with no answer by then everyone is in one group.
  const orderFrom = visitor ? orderAt ?? null : orderAt;
  const orderWaits = myRole === 'client' && !visitor && orderFrom === undefined;
  useEffect(() => {
    if (!orderWaits || screenCovered) return;
    const id = setTimeout(() => orderFound(null), PLACE_WAIT_MS);
    return () => clearTimeout(id);
  }, [orderWaits, screenCovered, orderFound]);
  const screenCoveredRef = useRef(screenCovered);
  useEffect(() => { screenCoveredRef.current = screenCovered; }, [screenCovered]);
  // Home stays mounted under the profile and other screens; the help shows only
  // while it is the screen in front.
  const [homeFocused, setHomeFocused] = useState(true);
  useFocusEffect(useCallback(() => {
    setHomeFocused(true);
    return () => setHomeFocused(false);
  }, []));
  // A sheet of home that opens after something else, not under the finger: "order
  // again" from the bookings, an order kept from before the sign-in, a form after the
  // window or list it was asked for in. It opens on its turn in the window queue
  // (31.12.2026). On a timer of its own it met a window of the queue: an iPhone refused
  // the second, it stayed set with nothing on screen, and once the first was closed not
  // one button on home answered until the app was started again. Whatever the sheet opens
  // on is set in `open` too: left from one that never opened, the next opened on it.
  const [nextSheet, setNextSheet] = useState<{ at: number; open: () => void } | null>(null);
  const openInTurn = (open: () => void) => setNextSheet({ at: Date.now(), open });
  // Signed in from the visitor's home to order: what they pressed comes back
  // (lib/guestIntent) — read once, as a client, with the providers loaded and
  // no gate up (a new account waits under "verify your email", lib/screenCover).
  const resumeVisit = useRef(!visitor && hasIntent()); // this visit: no help popping up over the order
  // He came for something else — that order, a job to edit, booking her again, or
  // the one rating a push asked for: the rating window does not come by itself on
  // another job. What waits is left to the banner and the history, as on the website (its cameFor).
  // A tap on Dana's push, already rated, opened Ruth's (review 24.12.2026).
  const cameForElse = useRef(!visitor && hasIntent());
  const resumeRead = useRef(false);
  const [resume, setResume] = useState<GuestIntent | null>(null);
  const homeKnown = useHomeKnown();
  // Filled after the spinner's early return, where bookAtChosen and the list exist (actOnIntent).
  const actOnIntentRef = useRef<(it: GuestIntent) => void>(() => {});
  useEffect(() => {
    if (visitor || resumeRead.current) return;
    const gate = resumeGate({ role: myRole, cleanersLoaded, screenCovered });
    if (gate === 'wait') return;
    resumeRead.current = true;
    if (gate === 'drop') { clearIntent(); return; }
    const it = takeIntent();
    if (!it) return;
    // Read once from outside React (lib/guestIntent), and the day it names put back.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (it.q) { setSearch(it.q); setShowSearchSugg(false); }
    // A length he did not press is his home's now, not what the visitor's card stood on.
    if (it.when?.urgent) { setWhenPick({ urgent: true, ymd: it.when.ymd }); setWhenHour(it.when.h); setWhenLen(it.when.picked ? it.when.n : null); }
    setResume(it);
  }, [visitor, myRole, cleanersLoaded, screenCovered]);
  useEffect(() => {
    if (!resume) return;
    const it = resume;
    // Once his home is read: the hours of an order for a day are counted by its rooms, and
    // before they were here the form opened on two (31.12.2026). On a bad line, without.
    const tm = setTimeout(() => {
      setResume(null);
      // On the render the restored day built (its list and handlers), in its turn.
      openInTurn(() => actOnIntentRef.current(it));
    }, homeKnown || it.kind === 'chat' ? 0 : RESUME_HOME_MS);
    return () => clearTimeout(tm);
  }, [resume, homeKnown]);
  useEffect(() => {
    if (!myRole || screenCovered) return;
    if (resumeVisit.current) return;
    const key = `am-help-seen-${myRole}`;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    AsyncStorage.getItem(key).then((seen) => {
      if (!alive) return;
      if (seen) { setHelpChecked(true); return; }
      timer = setTimeout(() => {
        // Here from a push, to rate a cleaning: the help waits for the next visit.
        if (!alive || rateAskSeen.current) return;
        // Marked read when it actually shows (the Modal's onShow), not here: it
        // may wait behind another window, and a help marked read unseen is lost.
        setBoardHelpOpen(true);
        setHelpChecked(true);
      }, 800);
    }).catch(() => { if (alive) setHelpChecked(true); });
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [myRole, screenCovered]);
  // First sign-in stacked four windows: this help, the calendar offer, a due
  // review and the system permissions. One at a time now (useWindowQueue), and
  // the calendar offer (once, ever) after them.
  const [helpChecked, setHelpChecked] = useState(false);
  const calendarOffered = useRef(false);
  const [cleanerPendingCount, setCleanerPendingCount] = useState(0);
  // "3 bookings…", and "1 booking…" for one — it read "1 bookings". Russian and
  // Ukrainian have a third form, for 2–4.
  const pendingBookingsLine = (n: number) => {
    const tt = t as any;
    if (n === 1 && tt.pendingBookingOne) return tt.pendingBookingOne;
    const few = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
    return `${n} ${few && tt.pendingBookingsFew ? tt.pendingBookingsFew : t.pendingBookingsMsg}`;
  };
  const [cleanerPendingIds, setCleanerPendingIds] = useState<string[]>([]); // מזהי ההזמנות הממתינות לאישור
  const [cleanerBusy, setCleanerBusy] = useState<{ date: string; s: number; e: number }[]>([]); // חלונות תפוסים (הזמנות מאושרות)
  // מזהי הזמנות שהמנקה כבר ראה/סגר — נשמר במכשיר כדי שהבאנר לא יחזור אחרי צפייה/ניווט,
  // ויופיע שוב רק כשמגיעה הזמנה חדשה שטרם נראתה.
  const [seenPendingIds, setSeenPendingIds] = useState<string[]>([]);
  const [myMaxKm, setMyMaxKm] = useState(30);                              // מרחק מקסימלי שהמנקה בחר
  const [myCleanerCoords, setMyCleanerCoords] = useState<{ lat: number; lng: number } | null>(null);
  // Nothing on her profile places her — no saved position, no town the table
  // lists — so no urgent request rings her, and a banner asks her for her
  // address (Ofek, 22.12.2026). False until her profile has been read.
  const [myPlaceUnknown, setMyPlaceUnknown] = useState(false);
  // She has set no price at all, so nobody can book her: a strip as the one
  // above says so (24.12.2026). False until her profile has been read.
  const [myPriceMissing, setMyPriceMissing] = useState(false);
  // What the user document answered while there is no role, and the four seconds
  // it is given (lib/noRole). `roleTry` asks again.
  const [roleAnswer, setRoleAnswer] = useState<{ exists: boolean; fromCache: boolean; banned?: boolean } | null>(null);
  const [roleWaited, setRoleWaited] = useState(false);
  const [roleTry, setRoleTry] = useState(0);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (visitor || myRole !== null) return;
    const id = setTimeout(() => setRoleWaited(true), ROLE_WAIT_MS);
    return () => clearTimeout(id);
  }, [visitor, myRole, roleTry]);
  // מה שהחלון הקופץ של בקשה דחופה צריך לדעת על המנקה עצמה. ref ולא state: המאזין
  // לבקשות מוקם פעם אחת, ו-state בתוכו היה נשאר בערך של רגע ההקמה.
  const myUrgentProfileRef = useRef<ReachProfile & { availability: unknown; availabilitySet: boolean; coords: { lat: number; lng: number } | null }>(
    { availability: undefined, availabilitySet: false, coords: null },
  );
  const myNameRef = useRef('');

  // ── "סיימת את העבודה?" (Ofek, 7.11.2026) ─────────────────────────────────
  // A job she started and never closed: each time she comes into the app, one
  // question with "סיימתי עבודה" — it closes the job (lib/endJob, the agreed
  // amount) and she stays here, on the home screen. "עוד לא" asks again on her
  // next entry; once nothing is left open, it does not come back. Her time is
  // free again when the booked hours end whether she answers or not — that is
  // busySlots, which end on the booked hour, not on this button.
  // null until her bookings first arrive: that first list is the entry.
  const [myActiveJobs, setMyActiveJobs] = useState<any[] | null>(null);
  // Her confirmed, on-the-way and started jobs: the next one opens her board (lib/nextJob).
  const [myCommitted, setMyCommitted] = useState<any[]>([]);
  const activeJobsRef = useRef<any[]>([]);
  activeJobsRef.current = myActiveJobs ?? [];
  const endPromptOpen = useRef(false);
  const endPromptAsked = useRef(false);   // asked on this entry already
  // Started in the last few minutes: not asked about. Home can mount afresh
  // right after "התחל" on the profile (opened from a notification, no screen
  // under it), and that first list would otherwise read as an entry.
  const askable = (rows: any[], skipId?: string) => rows.filter(x =>
    x.id !== skipId && !(x.startedAt && Date.now() - new Date(x.startedAt).getTime() < 15 * 60000)
    // Its start is still ahead — marked started days before, by an older build:
    // "did you finish?" is not the question (23.12.2026).
    && !startsLater(x));
  const promptEndJob = (skipId?: string) => {
    const b = askable(activeJobsRef.current, skipId)[0];
    const uid = auth.currentUser?.uid;
    if (!b || !uid || endPromptOpen.current) return;
    endPromptOpen.current = true;
    endPromptAsked.current = true;
    const tt = t as any;
    const [, mo, d] = String(b.bookingDate || '').split('-');
    const when = `${d && mo ? `${d}/${mo}` : ''}${b.startTime ? ` · ${b.startTime}` : ''}`;
    // The service in the screen's language (it is stored in Hebrew), and in a
    // left-to-right language an LRM at the start and after the client's name:
    // a Hebrew name turned the English line round — "08:00 · 13/11 · דנה for
    // ניקיון רגיל".
    const ltrMark = isRtlNow() ? '' : '‎';
    // Every service of the job, as its card names them (24.12.2026).
    const svcShown = bookedTypes(b)
      .map((k: string) => String(tt.types?.[k] || k).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').trim()).join(' + ');
    const what = ltrMark + String(tt.endPopupJob ?? '{service} אצל {client} · {when}')
      .replace('{service}', svcShown || (tt.cleaningWord ?? 'ניקיון'))
      .replace('{client}', (b.clientName || (tt.clientWord ?? 'לקוח')) + ltrMark)
      .replace('{when}', when);
    const amount = String(tt.endAmountAgreed ?? 'הסכום נשאר כפי שסוכם: ₪{x}.').replace('{x}', String(Number(b.total) || 0));
    Alert.alert(
      tt.endPopupTitle ?? 'סיימת את העבודה?',
      `${what}\n${amount}`,
      [
        { text: tt.endPopupLater ?? 'עוד לא', style: 'cancel', onPress: () => { endPromptOpen.current = false; } },
        {
          text: tt.endPopupDone ?? 'סיימתי עבודה',
          onPress: async () => {
            try {
              const me = myUrgentProfileRef.current;
              const ended = await endJob(b, { uid, name: myNameRef.current, availability: me.availability, availabilitySet: me.availabilitySet });
              // Already closed (by the other phone, or automatically after the
              // booked hours): said so, rather than nothing at all.
              showToast(ended ? (tt.endPopupOk ?? 'העבודה סומנה כגמורה') : (tt.endPopupAlready ?? 'העבודה כבר סומנה כגמורה'));
              endPromptOpen.current = false;
              // Another one still open: asked about now, not on some later
              // change to her bookings (which might be her pressing "התחל").
              promptEndJob(b.id);
            } catch (err) {
              logError('home:endPopup', err);
              Alert.alert('', trNow(notSavedText(err) || 'saveFailedMsg'));
              endPromptOpen.current = false;
            }
          },
        },
      ],
      { cancelable: false },
    );
  };
  // On entry — the first list of her jobs. NOT when a job turns active while
  // she is here: pressing "התחל" must not be answered with "did you finish?".
  useEffect(() => {
    if (myActiveJobs === null || endPromptAsked.current) return;
    endPromptAsked.current = true;
    promptEndJob();
  }, [myActiveJobs]);
  // The listener below is made once; this keeps it calling the current one
  // (the current language among other things).
  const promptEndJobRef = useRef(promptEndJob);
  promptEndJobRef.current = promptEndJob;
  // Back into the app from the background: a new entry.
  useEffect(() => {
    // From the background only: a permission dialog or the notification shade
    // also passes through 'inactive' and back, and that is not a new entry.
    // And not after a short trip out — the camera for a chat photo, a call to
    // the client, Bit: that is the middle of the job, not coming back to the
    // app. Away three minutes or more counts as a new entry.
    let wentAt = 0;
    const sub = AppState.addEventListener('change', state => {
      if (state === 'background') { wentAt = Date.now(); return; }
      if (state !== 'active' || !wentAt) return;
      const away = Date.now() - wentAt;
      wentAt = 0;
      if (away >= 3 * 60000) promptEndJobRef.current();
    });
    return () => sub.remove();
  }, []);
  // למה הטלפון של נותן/ת השירות לא יצלצל, אם לא (lib/pushState): כיבוי בפרופיל
  // מגיע מהמסמך שלה, וההרשאה — מהמערכת, בכל חזרה לאפליקציה.
  const [pushOptedOut, setPushOptedOut] = useState(false);
  const [pushPermitted, setPushPermitted] = useState<boolean | null>(null);
  const [pushUnregistered, setPushUnregistered] = useState(false);   // הרישום כאן נכשל — אין טוקן
  const privTokenChecked = useRef(false);
  const [pushTurningOn, setPushTurningOn] = useState(false);
  // אותם ערכים למאזינים שמוקמים פעם אחת, ונעילה לרישום אחד בכל רגע.
  const pushOptedOutRef = useRef(false);
  const pushPermittedRef = useRef<boolean | null>(null);
  const pushBusy = useRef(false);
  const [newBookingFlash, setNewBookingFlash] = useState(false);
  const [newBookingId, setNewBookingId] = useState('');   // מזהה ההזמנה הממתינה — לניווט ישיר לאישור
  const [newBookingModal, setNewBookingModal] = useState<any>(null);   // פופ הזמנה חדשה מפורט (סוג/תשלום/סכום/צ'אט)
  // A popup left open across days — the app kept in the background — for a
  // booking whose hour has passed: there is nothing left to approve. One from
  // 10.12 was still up on 12.12 (12.12.2026).
  useEffect(() => {
    setNewBookingModal((cur: any) => {
      const start = cur ? startDateOf(cur) : null;
      return start && start.getTime() <= nowMs ? null : cur;
    });
  }, [nowMs]);
  // ── לוח עבודות פתוחות למנקה (הזמנות ללא מנקה + שידורים דחופים) ──────────────
  const [boardBookings, setOpenBookings] = useState<any[]>([]);   // bookings: open==true, pending
  const [boardUrgent,   setOpenUrgent]   = useState<any[]>([]);   // urgentRequests: status==open
  // Whoever has a block between them and this reader is in no list, nor on the map (lib/chatBlock).
  const { hidden: blockedPeople } = useBlocks();
  const openBookings = React.useMemo(() => boardBookings.filter(b => !blockedPeople.has(String(b.clientUid || ''))), [boardBookings, blockedPeople]);
  const openUrgent = React.useMemo(() => boardUrgent.filter(r => !blockedPeople.has(String(r.clientUid || ''))), [boardUrgent, blockedPeople]);
  // Is an empty board empty, or did one of its two lists not load (lib/listLoad)?
  const [boardLoads,   setBoardLoads]   = useState<{ jobs: ListLoad; urgent: ListLoad }>({ jobs: 'wait', urgent: 'wait' });
  const [boardTries,   setBoardTries]   = useState(0);
  const boardLoad: ListLoad = [boardLoads.jobs, boardLoads.urgent].includes('failed') ? 'failed'
    : [boardLoads.jobs, boardLoads.urgent].includes('wait') ? 'wait' : 'ready';
  const [hiddenJobIds, setHiddenJobIds] = useState<Set<string>>(new Set()); // "דחה" מקומי
  // התפקיד שכבר הקמנו עבורו את המאזינים, כדי שכתיבה למסמך המשתמש (busySlots,
  // emailVerified) לא תקים אותם מחדש בכל פעם.
  const roleSetupRef = useRef<'client' | 'cleaner' | null>(null);
  const prevCleanerPendingRef = useRef(-1);
  const cleanerPendingUnsubRef = useRef<(() => void) | null>(null);
  // busySlots האחרון שנכתב — כדי לא לכתוב לפיירסטור בכל snapshot ללא שינוי
  // Both derived slot lists, so an unchanged snapshot doesn't re-write Firestore.
  // `uid`: whose lists these are — another account signing in on the same
  // screen starts again from its own first publish.
  const lastBusySlotsRef = useRef<{
    uid: string;
    busy: { from: string; until: string }[];
    pending: { from: string; until: string }[];
  } | null>(null);
  // The two halves of what she publishes: what her bookings hold, as the
  // listener last worked it out, and the private visits in her work diary
  // (lib/workDiary, 18.11.2026). Published together and only once both have
  // been read — a first write from one half alone would take the other's
  // hours off her document, and the next put them back: two writes fanned out
  // to every client on every open.
  type PubSlot = { date: string; s: number; e: number; from: string; until: string };
  const bookingSlotsRef = useRef<{ uid: string; busy: PubSlot[]; pending: PubSlot[]; windows: { date: string; s: number; e: number }[] } | null>(null);
  const diarySlotsRef = useRef<{ uid: string; slots: PubSlot[] } | null>(null);
  const diaryUnsubRef = useRef<(() => void) | null>(null);
  const syncBusySlots = React.useCallback(() => {
    const own = bookingSlotsRef.current;
    const diary = diarySlotsRef.current;
    if (!own || !diary || own.uid !== diary.uid) return;
    const uid = own.uid;
    const order = (a: PubSlot, b: PubSlot) => (a.date + String(a.s).padStart(4, '0'))
      .localeCompare(b.date + String(b.s).padStart(4, '0'));
    const slots = slotsThatFit([...own.busy, ...diary.slots].sort(order));
    const pendingSlots = own.pending;
    // The board hides jobs that overlap these — a private visit included.
    setCleanerBusy([...own.windows, ...everyDate(diary.slots).map(({ date, s, e }) => ({ date, s, e }))]);
    const sameList = (a: { from: string; until: string; p?: number; every?: number }[], b: { from: string; until: string; p?: number; every?: number }[]) =>
      a.length === b.length && a.every((x, i) => x.from === b[i].from && x.until === b[i].until && (x.p ?? 0) === (b[i].p ?? 0) && (x.every ?? 0) === (b[i].every ?? 0));
    // Always publish on the first snapshot of a session. Falling back to
    // empty lists meant a cleaner with no live bookings compared empty to
    // empty and wrote nothing — so a slot the other side cancelled while
    // her app was closed stayed on her document, and clients were told
    // she was busy for an hour that was free.
    //
    // …but compared with what her document already holds first. Every
    // write to it reaches every client listing cleaners, and this one
    // went out on each app open even when nothing had changed — the
    // biggest share of that traffic in the load test (14.11.2026). One
    // read of her own document instead of a write fanned out to all.
    const prevRef = lastBusySlotsRef.current?.uid === uid ? lastBusySlotsRef.current : null;
    if (prevRef === null || !sameList(prevRef.busy, slots) || !sameList(prevRef.pending, pendingSlots)) {
      lastBusySlotsRef.current = { uid, busy: slots, pending: pendingSlots };
      // הרשימה נכתבת שלמה ולא arrayRemove: התאמת-אובייקט מדויקת של arrayRemove
      // נכשלת בשקט אם משהו בשדות שונה, ואז השעה נשארת תפוסה לנצח.
      // updateDoc ולא setDoc/merge: אחרי מחיקת חשבון הטוקן עוד תקף עד שעה, ו-merge
      // יצר מחדש את users/{uid} עם השעות בלבד (סקירה 2.12.2026, #11). update נכשל כשאין מסמך.
      const publish = () => updateDoc(doc(db, 'users', uid), { busySlots: slots, pendingSlots }).catch(() => {});
      if (prevRef !== null) publish();
      else getDoc(doc(db, 'users', uid))
        .then(cur => {
          // A newer list worked out while this read was out has been
          // written already — this older one must not land after it.
          if (lastBusySlotsRef.current?.busy !== slots) return;
          const d: any = cur.data() || {};
          if (!sameSlotsStored(d.busySlots, slots) || !sameSlotsStored(d.pendingSlots, pendingSlots)) publish();
        })
        .catch(() => { if (lastBusySlotsRef.current?.busy === slots) publish(); });
    }
  }, []);

  // האם יש הזמנה ממתינה שהמנקה עוד לא ראה — רק אז מציגים את הבאנר הכתום
  const hasUnseenPending = cleanerPendingIds.some(id => !seenPendingIds.includes(id));
  // סמן את כל ההזמנות הממתינות הנוכחיות כ"נראו" ושמור במכשיר (הבאנר ייעלם עד הזמנה חדשה)
  const markPendingSeen = React.useCallback(() => {
    const uid = auth.currentUser?.uid;
    setSeenPendingIds(prev => {
      const merged = Array.from(new Set([...prev, ...cleanerPendingIds]));
      if (uid) SecureStore.setItemAsync(`seen_pending_${uid}`, JSON.stringify(merged)).catch(() => {});
      return merged;
    });
  }, [cleanerPendingIds]);

  // Unread messages
  const [unreadCount,    setUnreadCount]    = useState(0);

  // Recurring rebook
  const [myBookings,     setMyBookings]     = useState<any[]>([]);
  const againBookings = React.useMemo(() => (blockedPeople.size ? myBookings.filter(b => !blockedPeople.has(b.cleanerId)) : myBookings), [myBookings, blockedPeople]);
  // Read off the profile, next to the role — see lib/firstBooking.
  const [bookingsState, setBookingsState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [profileHasBooked, setProfileHasBooked] = useState(false);
  const hasBooked = hasBookedACleaner(profileHasBooked, myBookings);
  // The past-bookings band under the "when" card (Ofek, 22.12.2026): only with
  // something in it — the list QuickRebookModal opens on — once the bookings
  // have arrived. The stored flag alone kept it up for a client whose only
  // requests were turned down or cancelled, and it opened on an empty list.
  // And only once one cleaning of his has taken place (Ofek, 2.1.2027).
  const hasRebookable = React.useMemo(
    () => bookingsState !== 'loading' && hadACleaning(againBookings) && rebookableBookings(againBookings, new Set()).length > 0,
    [bookingsState, againBookings],
  );
  // Clients who booked before the flag existed: their bookings say so, so mark
  // them. The past-bookings band no longer reads it (hasRebookable, just above,
  // 22.12.2026), but the flag stays the record of a first booking. The role
  // arrives with the flag, in the same snapshot, so a client here has been read.
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (myRole === 'client' && uid && !profileHasBooked && hasBooked) void markHasBooked(uid);
  }, [myRole, profileHasBooked, hasBooked]);
  const [pendingCleanerIds, setPendingCleanerIds] = useState<Set<string>>(new Set());
  const [rebookAlert,    setRebookAlert]    = useState<any | null>(null);

  // Photo viewer

  // Report
  const [reportOpen,    setReportOpen]    = useState(false);
  const [reportType,    setReportType]    = useState<'bug' | 'cleaner' | 'client'>('bug');
  const [reportTarget,  setReportTarget]  = useState('');
  const [reportDesc,    setReportDesc]    = useState('');
  const [reportSending, setReportSending] = useState(false);

  // Urgent cleaning
  const urgentScrollRef = useRef<ScrollView>(null);
  const [urgentOpen,      setUrgentOpen]      = useState(false);
  const [postJobOpen,     setPostJobOpen]     = useState(false);   // פרסום עבודה פתוחה (לקוח)
  // The job being edited, and the key the form is mounted under. Both are set
  // when a form is opened and left alone when it closes: clearing them on close
  // changed the key under a modal that was still visible, unmounting it in the
  // middle of its closing animation.
  const [editJob, setEditJob] = useState<any>(null);
  const [postJobKey, setPostJobKey] = useState('new');
  // The day, hour and length from the "when" card that the new-job form opens
  // on; none when it is opened any other way (it then lists the jobs waiting).
  const [postPreset, setPostPreset] = useState<WhenPreset | null>(null);
  // A booking of his to go on the board again for another day: the form opens on what it had.
  const [postSameAs, setPostSameAs] = useState<any>(null);
  const openNewPostJob = () => { setEditJob(null); setPostSameAs(null); setPostJobKey('new'); setPostPreset(null); setPostJobOpen(true); };
  const openPostJobAt = (p: WhenPreset) => { setEditJob(null); setPostSameAs(null); setPostJobKey('new'); setPostPreset(p); setPostJobOpen(true); };
  // From the window that said it was called off, once that has slid away (see pushAfterSheet).
  // The form was opened empty, over a cleaning that said all of it (30.12.2026). It opens at
  // once on the booking in hand. Its street is in the private half, and the window has the
  // booking without it: the form says it is on its way, and says so when it did not come
  // (`place`). On a bad line the home screen stood there meanwhile, with nothing on it.
  const openSameJob = (b: any) => {
    if (!b?.id) { openInTurn(openNewPostJob); return; }
    const uid = auth.currentUser?.uid;
    let same = b.address ? b : { ...b, place: 'wait' };
    const now = (next: any) => { const was = same; same = next; setPostSameAs((cur: any) => (cur === was ? next : cur)); };
    if (same.place) {
      within(SAVE_WAIT_MS, storedDetails(b.id)).then(details => now({ ...b, ...details }),
        err => { logError('home:sameJob', err); now({ ...b, place: 'unread' }); });
    }
    openInTurn(() => {
      if (auth.currentUser?.uid !== uid) return;
      setEditJob(null); setPostPreset(null);
      setPostSameAs(same);
      setPostJobKey(`again:${b.id}:${Date.now()}`);
      setPostJobOpen(true);
    });
  };
  const closePostJob = () => setPostJobOpen(false);
  // A cleaner took the job while its edit form was open: the form closes — from
  // here a change is agreed with the cleaner in chat, not by editing the job.
  // cleanerId only: saving the edit itself marks this job cancelled (replacedBy).
  useEffect(() => {
    const id = postJobOpen ? editJob?.id : null;
    if (!id) return;
    let fired = false;
    const unsub = onSnapshot(doc(db, 'bookings', id), snap => {
      if (fired || !snap.data()?.cleanerId) return;
      fired = true;
      unsub();
      closePostJob();
      // Once the form's sheet has slid away: an Alert raised under a closing
      // sheet can be dropped on iOS.
      setTimeout(() => Alert.alert('', (t as any).jobEditTakenMsg ?? 'נותן שירות כבר לקח את העבודה ולכן אי אפשר לערוך אותה. אפשר לדבר איתו בצ\'אט או לבטל את ההזמנה.'), 600);
    }, err => logError('home:editJobWatch', err));
    return unsub;
  }, [postJobOpen, editJob?.id]);
  // The client's own jobs on the board that nobody has taken yet — what "ניקיון
  // בזמן שלך" lists with an ✏️ beside each (set by the bookings listener below).
  const [myOpenJobs, setMyOpenJobs] = useState<any[]>([]);
  // The same on the minute clock. The listener drops a job whose hour has
  // passed only when some booking of his changes, so the blue waiting line on
  // the home screen kept one that nobody can take any more (review 21.12.2026).
  const waitingJobs = React.useMemo(
    () => myOpenJobs.filter((j: any) => (startDateOf({ ...j, startTime: j.startTime || '23:59' })?.getTime() ?? 0) > nowMs),
    [myOpenJobs, nowMs],
  );
  // The client's live jobs whose provider asked for more time and is waiting
  // for an answer (lib/bookingAmount) — the sheet at the bottom of this screen.
  const [extensionAsks, setExtensionAsks] = useState<any[]>([]);
  // ✏️ on a job of the client's own that nobody has taken: its details open in
  // "ניקיון בזמן שלך". Reached from the profile's booking card, from the list
  // inside the form, and from the message right after posting.
  const editJobLoading = useRef(false);
  /**
   * A job of his own on the board as it is by now, and the form it opens
   * (lib/jobNews): to change it; past its hour, the same job as a new one, with only
   * the day to choose (30.12.2026); none when a provider has it, or it is over. No
   * `id`: it is not his, or it is gone.
   */
  const readOwnJob = async (named: string): Promise<{ what: JobNews; id: string; form: any }> => {
    const nothing = { what: 'none' as const, id: '', form: null };
    const uid = auth.currentUser?.uid ?? '';
    try {
      const now = await jobStanding(named, uid, async (x) => {
        const snap = await getDoc(doc(db, 'bookings', x));
        return snap.exists() ? (snap.data() as any) : null;
      }, async (x) => putUpAgain(x, (await getDocs(query(collection(db, 'bookings'), where('clientUid', '==', uid), where('againOf', '==', x))))
        .docs.map((d) => ({ ...shapeJob(d.data() as any), id: d.id })))?.id ?? '');
      if (!now || auth.currentUser?.uid !== uid) return nothing;
      const { id, job: d } = now;
      if (d.clientUid !== uid) return nothing;
      const what = jobNewsOf(d, uid);
      if (what === 'none' || what === 'taken') return { what, id, form: null };
      // The street and the notes live in the private half. Read here, before
      // the form opens, and NOT through fetchBookingDetails, which answers {}
      // on failure: a form opened without them would save the city alone as
      // the address and wipe the notes. Older jobs still carry them on top.
      const det = shapeDetails((await getDoc(doc(db, 'bookings', id, 'private', 'details'))).data());
      return { what, id, form: what === 'again' ? jobAgainForm(id, d, det)
        : { ...d, address: det.address || d.address || '', ...jobNotes(d, det), id } };
    } catch (err) {
      // Refused: it is not his, or it is gone.
      if ((err as { code?: string } | null)?.code === 'permission-denied') return nothing;
      throw err;
    }
  };
  const sayJobTaken = () => Alert.alert('', (t as any).jobEditTakenMsg ?? 'נותן שירות כבר לקח את העבודה ולכן אי אפשר לערוך אותה. אפשר לדבר איתו בצ\'אט או לבטל את ההזמנה.');
  const openEditJob = async (id: string, fromForm = false) => {
    // One at a time: a second tap on ✏️ ran the whole thing twice, and the
    // second run re-keyed the form the first had just opened.
    if (editJobLoading.current) return;
    editJobLoading.current = true;
    try {
      const own = await readOwnJob(id);
      // Pressed for it: a job of his that is no longer open is said to be taken, as ever.
      if (!own.form) { if (own.id) sayJobTaken(); return; }
      // From the list inside the form: the form on screen closes only now,
      // with the job in hand — on a slow connection it used to vanish first
      // and leave nothing on screen while the job loaded.
      if (fromForm) closePostJob();
      // In its turn: once the form has slid away (it mounts under a new key), and any window of home.
      openInTurn(() => {
        setEditJob(own.form);
        // A key of its own each time, so reopening the same job starts from the
        // job again and not from changes that were abandoned.
        setPostJobKey(`${own.what}:${own.id}:${Date.now()}`);
        setPostJobOpen(true);
      });
    } catch (err) {
      logError('home:editJob', err);
      Alert.alert(t.error, (t as any).jobEditLoadError ?? 'לא הצלחנו לטעון את פרטי המודעה — בדוק/י את החיבור ונסה/י שוב.');
    } finally {
      editJobLoading.current = false;
    }
  };
  // הגעה מהפרופיל עם editJobId — "✏️ עריכה" על מודעה של הלקוח שעוד לא נלקחה.
  useEffect(() => {
    const id = navParams?.editJobId;
    if (!id) return;
    router.setParams({ editJobId: undefined });
    // A visitor ('/' since 22.12.2026, e.g. cleantouch:///?editJobId=…) has no
    // job to edit and reads nothing that needs an account (lib/publicProviders).
    if (visitor) return;
    cameForElse.current = true;
    // Everything it sets comes after its reads; nothing changes during the effect itself.
    void Promise.resolve().then(() => openEditJob(id));
  }, [navParams?.editJobId, visitor]);
  // ── The pushes about a job for another date (lib/jobNewsAsk, 30.12.2026) ────
  // Taken when home comes to the front, and at once when it is there already. A
  // provider's: the board, on that job (askedJob, below the board). A client's own:
  // the job is read, and its form waits for its turn among the windows (jobForm).
  // For the other role, or another account's job: used up, and nothing opens.
  const [askedJob, setAskedJob] = useState<{ id: string; at: number } | null>(null);
  const [ownJobAsk, setOwnJobAsk] = useState<{ id: string; at: number } | null>(null);
  const [jobForm, setJobForm] = useState<{ form: any; key: string } | null>(null);
  useFocusEffect(useCallback(() => {
    if (visitor || (myRole !== 'client' && myRole !== 'cleaner')) return;
    const take = () => {
      const ask = takeJobAsk(Date.now());
      if (!ask) return;
      // Here for this: the first run's help and the rating wait for the next visit.
      cameForElse.current = true; rateAskSeen.current = true;
      if (ask.kind === 'own') { if (myRole === 'client') setOwnJobAsk({ id: ask.id, at: Date.now() }); return; }
      if (myRole !== 'cleaner') return;
      const id = `b_${ask.id}`;
      setHiddenJobIds(was => (was.has(id) ? new Set([...was].filter(x => x !== id)) : was));
      setAskedJob({ id, at: Date.now() });
      // The one of the push before it stayed ringed, and read as the job of this one (31.12.2026).
      setSelectedJobId(null);
    };
    take();
    return onJobAsk(take);
  }, [visitor, myRole]));
  useEffect(() => {
    if (!ownJobAsk) return;
    let alive = true;
    readOwnJob(ownJobAsk.id).then(own => {
      if (!alive) return;
      if (own.what === 'taken') sayJobTaken();
      else if (own.form) setJobForm({ form: own.form, key: `${own.what}:${own.id}:${Date.now()}` });
    }).catch(err => {
      logError('home:jobNews', err);
      if (alive) Alert.alert(t.error, (t as any).jobEditLoadError ?? 'לא הצלחנו לטעון את פרטי המודעה — בדוק/י את החיבור ונסה/י שוב.');
    });
    return () => { alive = false; };
    // Once per ask: the words are the ones of the moment it was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownJobAsk]);
  // ── "מתי צריך ניקיון?" — the card at the top of the client's list ──────────
  // (Ofek, 21.12.2026: in place of the two header buttons.) Today or tomorrow
  // is an urgent request (purple, 07:00–22:00); a day picked in the calendar is
  // a job on the board (blue, the post form's 06:00–20:00) — even when it is
  // tomorrow. The choice is screen state only. The list below shows who is free
  // for all of it, and one row sends the request to everybody.
  // Since 22.12.2026 (Ofek) a calendar day no longer turns the card on: it
  // opens the post form on that day at once (lib/whenDatePick), so whenPick
  // holds today or tomorrow only. whenRangeOf still answers for a calendar day
  // — the form's start hour comes from it.
  const [whenPick, setWhenPick] = useState<{ urgent: boolean; ymd: string } | null>(null);
  const [whenHour, setWhenHour] = useState(10);
  // Null until the length is pressed: it starts on the rooms pressed last (23.12.2026).
  const homeRooms = useHomeRooms();
  // …while the kinds he sent last ask for rooms: the forms open on those (30.12.2026).
  const lastKinds = useOrderServices();
  const [whenLenPicked, setWhenLen] = useState<number | null>(null);
  const whenLen = formHours(whenLenPicked, homeRooms, visitor ? [] : formServices(undefined, lastKinds));
  const [whenCalOpen, setWhenCalOpen] = useState(false);
  // The day and hour the urgent sheet opens on, read once by its opening effect.
  const urgentPresetRef = useRef<{ date: 'today' | 'tomorrow'; h: number; n: number | undefined } | null>(null);
  // The visitor's one window that asks for an account (GuestAskOverlay): what
  // they were about to do. A calendar day travels with it; today or tomorrow is
  // read off the card when they go to sign up or in (toAccount).
  const [guestAsk, setGuestAsk] = useState<{ kind: IntentKind; cleanerId?: string; when?: IntentWhen | null } | null>(null);
  const requireAccount = (kind: IntentKind, cleanerId?: string, when?: IntentWhen | null) => setGuestAsk({ kind, cleanerId, when });
  // The day and the hour are Israel's, where the cleaning is, as the server
  // judges "past" and "late" by them (/public/free) — a visitor's always were.
  const whenNow = israelNow(new Date(nowMs));
  const whenTodayYmd = ymdOf(whenNow);
  const whenTomorrowYmd = ymdOf(new Date(whenNow.getFullYear(), whenNow.getMonth(), whenNow.getDate() + 1));
  // Today's first whole hour at least half an hour from now — never before
  // 07:00 (lib/urgentRequest), as the post form's own first hour today.
  const whenFirstToday = Math.ceil(urgentFirstSlot(whenNow, 30) - 1e-9);
  const whenTodayUrgentOpen = whenFirstToday <= URGENT_LAST_START_HOUR;
  const whenTodayBoardOpen = whenFirstToday <= MAX_BOOKING_HOUR;
  const whenRangeOf = (p: { urgent: boolean; ymd: string } | null) => {
    if (!p) return null;
    const isToday = p.ymd === whenTodayYmd;
    if (p.ymd < whenTodayYmd) return null;
    if (p.urgent && !isToday && p.ymd !== whenTomorrowYmd) return null;
    const lo = isToday ? whenFirstToday : p.urgent ? URGENT_FIRST_START_HOUR : BOARD_FIRST_HOUR;
    const hi = p.urgent ? URGENT_LAST_START_HOUR : MAX_BOOKING_HOUR;
    return lo <= hi ? { lo, hi } : null;
  };
  // Stale choices move on during render, not in an effect: a passed day, or a
  // today with no hour left, is cleared; an hour that has passed moves to the
  // first one still open.
  const whenRange = whenRangeOf(whenPick);
  if (whenPick && !whenRange) setWhenPick(null);
  else if (whenRange && (whenHour < whenRange.lo || whenHour > whenRange.hi)) {
    setWhenHour(Math.min(whenRange.hi, Math.max(whenRange.lo, whenHour)));
  }
  const whenOn = !!whenPick && !!whenRange;
  const whenUrgent = !!whenPick?.urgent;
  const whenColor = whenUrgent ? '#7C3AED' : C.blue;
  // Past the last start of a direct booking: only the request to everybody.
  const whenLate = whenOn && whenHour > MAX_BOOKING_HOUR;
  // The purple row of the day just chosen is brought up when it is below the screen (bringUp, 1.1.2027).
  const urgentRowRef = useRef<View>(null), listScrolled = useRef(0), whenDayOn = whenOn ? whenPick.ymd : '';
  useEffect(() => {
    if (!whenDayOn) return;
    const id = setTimeout(() => bringUp(urgentRowRef.current, flatListRef.current?.getNativeScrollRef() as View | null, listScrolled.current, (offset) => flatListRef.current?.scrollToOffset({ offset, animated: true })), 80);
    return () => clearTimeout(id);
  }, [whenDayOn]);
  // The visitor's providers and "who is free then", from the notification
  // server's public routes (lib/publicProviders). Signed in, nothing is read.
  const pub = usePublicProviders(visitor);
  const pubFree = usePublicFree(visitor && whenOn && !whenLate && whenPick ? { ymd: whenPick.ymd, h: whenHour, n: whenLen } : null);
  // "Who is free" is still on its way, or failed: the card says so, and says nothing else.
  const visitorChecking = visitor && whenOn && !whenLate && (pubFree.pending || pubFree.failed);
  // A visitor's list is read straight from the hook (ALL_CLEANERS), never copied
  // into realCleaners: a copy lags a frame, and that frame said "no providers".
  const pubRef = useRef(pub);
  useEffect(() => { pubRef.current = pub; });
  // Back on the visitor's home: an order started before is let go (as on the
  // website), and a list five minutes old is read again.
  useFocusEffect(useCallback(() => {
    if (!visitor) return;
    if (!auth.currentUser) clearIntent();
    pubRef.current.refreshIfStale();
  }, [visitor]));
  // A provider's personal link (lib/personalLink, 1.1.2027): her profile opens in its turn
  // among the windows (below the queue), and who she is is read in it (lib/LinkOpening).
  const [link, linkDone] = useLinkAsk((visitor || myRole !== null) && !screenCovered && !blocked);
  const hhOf = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;
  // "מחר", "היום", or "ביום ה׳ 24/12" — for a sentence.
  const whenDayPhrase = (ymd: string) => {
    const tt = t as any;
    if (ymd === whenTodayYmd) return tt.whenDayToday ?? 'היום';
    if (ymd === whenTomorrowYmd) return tt.whenDayTomorrow ?? 'מחר';
    const d = dateOfYmd(ymd);
    return String(tt.whenDayOn ?? 'ביום {wd}׳ {dm}')
      .replace('{wd}', String(tt.dayNamesShort?.[d.getDay()] ?? ''))
      .replace('{dm}', `${d.getDate()}/${d.getMonth() + 1}`);
  };
  // ✏️ פותח את הטופס על הבקשה שבחוץ, והיא נשארת בחוץ עד שהמתוקנת נשלחת במקומה
  // (replaceUrgentRequest); סגירה בלי שליחה משאירה אותה כמו שהיא (אופק,
  // 24.12.2026). לנותני השירות זו אותה בקשה עם פרטים אחרים, לא קריאה שנייה: מי
  // שכבר קיבל עליה התראה לא מקבל עוד אחת — השינוי פשוט מופיע בבקשה.
  const [urgentEditing, setUrgentEditing] = useState(false);   // הטופס פתוח על הבקשה שבחוץ
  // מה-✏️ ועד שהטופס נסגר, או עד שיש תשובה לשליחה שלא ענו עליה.
  const urgentEdit = useRef<UrgentEdit | null>(null);
  // היום שנבחר, כתאריך: "מחר" שנבחר ב-23:50 נשאר אותו יום גם אחרי חצות, ו"היום"
  // שנלחץ אחרי חצות הוא היום החדש. לפי היום שבו נפתח הטופס זו הייתה בקשה לאתמול,
  // שאף אחד לא רואה (24.12.2026). כמו באתר (components/UrgentModal).
  const [urgentDay, setUrgentDay] = useState('');
  const urgentDate = urgentDay > ymdOf(israelNow()) ? 'tomorrow' : 'today';
  const setUrgentDate = (d: 'today' | 'tomorrow') => {
    const on = israelNow();
    if (d === 'tomorrow') on.setDate(on.getDate() + 1);
    setUrgentDay(ymdOf(on));
  };
  const [urgentHour,      setUrgentHour]      = useState(10);
  // שעת מינימום לדחוף: ל"היום" — מהשעה הנוכחית מעוגלת לחצי שעה הבא; ל"מחר" — 7:00
  // 07:00–22:00 — ראה lib/urgentRequest. לפני 07:00 גם "היום" מתחיל ב-07:00.
  // The hour of the request being edited stands on its own day until it comes: the 30
  // minutes are for a new one (24.12.2026, as on the website).
  const urgentOwnHour = urgentEditing && urgentEdit.current?.at?.day === ymdOf(israelNow()) ? urgentEdit.current.at.hour : NaN;
  const urgentMinHour = urgentDate === 'today'
    ? Math.min(URGENT_LAST_START_HOUR, urgentFirstSlot(israelNow(), 30), urgentOwnHour >= 0 ? urgentOwnHour : 24)
    : URGENT_FIRST_START_HOUR;
  // השעה האחרונה להתחלה היא 22:00, וחצי שעה מראש — אחרי 21:30 אין יותר "היום".
  const urgentTodayIsClosed = urgentTodayClosed(israelNow(), 30);
  // ודא שהשעה שנבחרה אינה בעבר (בפתיחת המודאל / החלפת תאריך)
  useEffect(() => {
    if (urgentOpen && urgentHour < urgentMinHour) setUrgentHour(urgentMinHour);
  }, [urgentOpen, urgentDate]);
  // The kinds he sent last, a regular cleaning on a first order (lib/orderMemory, 30.12.2026).
  // Of the kinds, the address and the price, as of the rooms below, only what was said in this
  // form is kept: undefined is nothing yet, and what is remembered stands, however late it comes.
  const [urgentTypesPicked,    setUrgentServiceTypes]   = useState<string[] | undefined>(undefined);
  const urgentServiceTypes = formServices(urgentTypesPicked, useOrderServices(urgentOpen));
  const toggleUrgentServiceType = (tp: string) => setUrgentServiceTypes(urgentServiceTypes.includes(tp) ? urgentServiceTypes.filter(x => x !== tp) : [...urgentServiceTypes, tp]);
  // "כמה חדרים בבית?" (21.12.2026) — optional; kept with the request as sent, so
  // ✏️ brings it back, and cleared with the other choices for a new one. As in
  // the post form, only what was said in this form is kept (23.12.2026).
  const [urgentRoomsPicked, setUrgentRooms] = useState<Rooms | null | undefined>(undefined);
  const [urgentHoursPicked, setUrgentHours] = useState<number | undefined>(undefined);
  const urgentLastRooms = useHomeRooms(urgentOpen);
  const urgentRooms = formRooms(urgentRoomsPicked, urgentLastRooms);
  const urgentHours = formHours(urgentHoursPicked, urgentLastRooms, urgentServiceTypes);
  // The day and hour of the request that is out, for the waiting line on the
  // home screen (21.12.2026) — read from the request itself by its listener.
  const [urgentWaitSlot, setUrgentWaitSlot] = useState<{ id: string; dateStr: string; startTime: string; createdAt: string; alertedBefore: string[]; rang: number } | null>(null);
  const [urgentServiceDropOpen, setUrgentServiceDropOpen] = useState(false);
  const [urgentTried, setUrgentTried] = useState(false);   // נלחץ "שלח" על טופס חסר
  const urgentAddrYRef = useRef(0);
  const urgentFieldYRef = useRef(0);   // the address field, in its own part of the form
  const urgentKeys = useFieldOnTop(urgentScrollRef, urgentOpen);
  const urgentNotesYRef = useRef(0);
  // His saved addresses, for the three forms: the one he ordered to last, then the primary.
  const orderAddresses = useOrderAddresses(urgentOpen || postJobOpen || !!booking, !visitor && myRole === 'client');
  const urgentSavedAddresses = orderAddresses.rows ?? NO_ROWS;
  const [urgentAddressPicked, setUrgentAddress] = useState<string | undefined>(undefined);
  const urgentOpens = urgentSavedAddresses[0]?.address ?? '';
  // Once he has seen it whole it stays, for as long as the form is open.
  const urgentShown = useShown((urgentOpen && auth.currentUser?.uid) || '', urgentOpens, !postAddressGap(urgentOpens, CITY_COORDS));
  const urgentAddress = urgentAddressPicked ?? urgentShown;
  const [urgentPayment,   setUrgentPayment]   = useState('cash');
  // תמונות לבקשה דחופה (לא חובה) — מצלמה או גלריה, כמו ב"ניקיון בזמן שלך".
  const [urgentPhotos,    setUrgentPhotos]    = useState<string[]>([]);
  const [urgentNotes,     setUrgentNotes]     = useState('');
  const [urgentPhotoBusy, setUrgentPhotoBusy] = useState(false);   // a photo still on its way — hold the send
  // המחיר לשעה שהלקוח ישלם — מסנן מנקים בטווח. What he offered last, ₪80 on a first order.
  const [urgentPricePicked, setUrgentMaxPrice] = useState<number | undefined>(undefined);
  const urgentMaxPrice = formPrice(urgentPricePicked, useOrderPrice(urgentOpen));
  const [urgentSending,   setUrgentSending]   = useState(false);
  const [urgentWaiting,   setUrgentWaiting]   = useState(false);
  const [urgentRequestId, setUrgentRequestId] = useState<string|null>(null);
  const [urgentFoundName, setUrgentFoundName] = useState('');
  // Who took it: the found card opens a chat with them — once taken, a change
  // is agreed there, not by editing the request.
  const [urgentFoundUid, setUrgentFoundUid] = useState('');
  // ✏️ is reading the request. Put back by the listener when it is taken, or over: nothing is left to edit.
  const urgentEditBusy = useRef(false);
  // "עריכה או ביטול" on the waiting request's row in the client's bookings
  // (app/profile.tsx) asked for the urgent window: when, and whether the
  // request has been read again since. Null: nothing is asked.
  //
  // Until 23.12.2026 the row opened a NEW home screen with a route parameter,
  // and that screen opened the window by itself. The review of that day found
  // two faults: the home screen already there stayed mounted underneath with
  // what it knew of the request and all its listeners (on iOS a swipe back
  // returned to it), and the window opened outside the window queue, so on iOS
  // it met the review that opens by itself when home mounts — the request
  // never showed, and its state stayed set. The row now comes BACK to the home
  // screen that is there, which takes the ask when it comes to the front
  // (lib/urgentWait takeUrgentWaitAsk — once), reads the request again, and
  // opens the window on its turn in the queue (useWindowQueue, 'urgentWait').
  // State, not a ref: the queue has to see it.
  // `id`: the request whose row it was; '' is the nearest.
  const [urgentAsk, setUrgentAsk] = useState<{ at: number; id: string; read: boolean } | null>(null);
  useFocusEffect(useCallback(() => {
    const ask = takeUrgentWaitAsk(Date.now());
    // A visitor ('/') has no request out.
    if (ask && !visitor) setUrgentAsk({ ...ask, read: false });
  }, [visitor]));
  // The two pushes about a request nobody has taken (lib/urgentNews, 24.12.2026):
  // near its hour the waiting card opens and says what can still be done; past
  // it, the "when" card says so and offers another hour. As it does when the
  // request ends with this screen in front: the card went with no word.
  const [urgentStill, setUrgentStill] = useState(false);
  const [urgentEnded, setUrgentEnded] = useState(false);
  useFocusEffect(useCallback(() => {
    if (visitor || myRole !== 'client') return;
    const take = () => {
      const news = takeUrgentNews(Date.now());
      if (!news) return;
      cameForElse.current = true;
      if (news === 'wait') { setUrgentStill(true); setUrgentAsk({ at: Date.now(), id: '', read: false }); }
      else { setUrgentEnded(true); flatListRef.current?.scrollToOffset({ offset: 0, animated: true }); }
    };
    take();
    return onUrgentNews(take);
  }, [visitor, myRole]));
  // Not for ever (URGENT_WAIT_ASK_MS): whatever it is waiting for — the read,
  // a window of the queue still up, a gate — the ask is let go, so the window
  // never opens by itself long after the button was pressed.
  useEffect(() => {
    if (!urgentAsk) return;
    const tm = setTimeout(() => setUrgentAsk(null), Math.max(0, urgentAsk.at + URGENT_WAIT_ASK_MS - Date.now()));
    return () => clearTimeout(tm);
  }, [urgentAsk]);
  // מה קרה עם ההתראה של הבקשה שבחוץ: לכמה ביקשנו לצלצל, ולכמה השרת צלצל.
  // מוצג בכרטיס ההמתנה — קודם המסך אמר "נשלחה" ולא אמר דבר על ההתראה, וכשאף
  // טלפון לא צלצל (כי אף אחד לא עובד בשעה הזאת, למשל) זה נראה כמו תקלה.
  const [urgentAlertInfo, setUrgentAlertInfo] = useState<{ id: string; asked: number; sent: number | null; skipped: number; before: number; quiet?: boolean } | null>(null);
  const urgentAlertText = (outcome: NonNullable<ReturnType<typeof urgentAlertOutcome>>, sent: number | null) => {
    const tt = t as any;
    return outcome === 'sent' ? String(tt.urgentAlertSent ?? 'התראה נשלחה לנותני שירות: {n}').replace('{n}', String(sent ?? 0))
      : outcome === 'edited' ? (tt.urgentAlertEdited ?? 'הבקשה עודכנה. מי שכבר קיבל התראה רואה את השינוי, בלי התראה נוספת.')
      : outcome === 'off-hours' ? (tt.urgentAlertOffHours ?? 'לא נשלחה התראה לטלפון, כי נותני השירות באזור תפוסים, מבקשים מחיר גבוה יותר, לא עובדים בשעה שביקשת או כרגע, או לא מציעים את סוג הניקיון שביקשת. הבקשה מופיעה בלוח.')
      : outcome === 'no-device' ? (tt.urgentAlertNoDevice ?? 'לנותני השירות שנמצאו אין התראות פעילות בטלפון. הבקשה מופיעה אצלם בלוח.')
      : outcome === 'quiet-hours' ? quietNoteText('quietNoteJob', tt)
      : (tt.urgentAlertFailed ?? 'לא הצלחנו לשלוח התראה לטלפונים של נותני השירות. הבקשה מופיעה אצלם בלוח.');
  };
  // The card with this line sits inside the sheet that sending closes, so when
  // no phone was rung the client is told outright — a moment later, once the
  // sheet has gone.
  const announceUrgentAlert = (outcome: ReturnType<typeof urgentAlertOutcome>) => {
    if (outcome !== 'off-hours' && outcome !== 'failed' && outcome !== 'no-device' && outcome !== 'quiet-hours') return;
    setTimeout(() => Alert.alert('', urgentAlertText(outcome, 0)), 600);
  };
  const urgentSheetOpen = useRef(false);
  useEffect(() => {
    urgentSheetOpen.current = urgentOpen;
    if (urgentOpen) return;
    urgentEditBusy.current = false;
    if (urgentEdit.current) urgentEdit.current.open = false;
    if (!urgentEdit.current?.press && !urgentEdit.current?.heard && !urgentSendingNow.current) urgentEdit.current = null;
  }, [urgentOpen]);

  // ── הזמנות קודמות — חזרה על הזמנה קודמת ───────────────────────────────────
  const [quickRebookOpen, setQuickRebookOpen] = useState(false);


  // היום, השעה והמשך שטופס חדש מתחיל מהם. גם כשהבקשה שבחוץ בוטלה או פגה
  // והטופס חוזר מתחת לכרטיס ההמתנה: בלי זה הוא נשאר על היום והשעה של הבקשה
  // הישנה — למשל "היום" אחרי השעה האחרונה, שהשליחה דוחה.
  /** Nothing said in the form: it stands on what is remembered. */
  const resetUrgentChoices = () => { setUrgentServiceTypes(undefined); setUrgentMaxPrice(undefined); setUrgentRooms(undefined); setUrgentAddress(undefined); };
  const urgentTimeDefaults = () => {
    // שעה הבאה הזמינה (עגול ל-30 דקות + 30 דקות קדימה)
    const now   = israelNow();
    // חצי שעה קדימה, ולא לפני 07:00 — בפתיחה ב-00:10 זה מילא 01:00 ושלח.
    const nextSlot = Math.min(urgentFirstSlot(now, 30), URGENT_LAST_START_HOUR) * 60;
    // אחרי השעה האחרונה של היום — פותחים ישר על מחר בבוקר, במקום גלגל ריק
    // או שעה שתידחה בשליחה.
    if (urgentTodayClosed(now, 30)) {
      setUrgentDate('tomorrow');
      setUrgentHour(8);
    } else {
      setUrgentDate('today');
      setUrgentHour(nextSlot / 60);
    }
    // Both, or the hours would follow the remembered rooms with none of them lit.
    setUrgentHours(undefined); setUrgentRooms(undefined);
  };

  // The request as it was last read, for "another hour" once nobody took it: the
  // form comes back as it was sent, with only the hour to choose (as on the website).
  const lastUrgentRef = useRef<{ id: string; sent: any; address: string } | null>(null);
  const urgentAgainRef = useRef(false);
  /** The form as a request was sent, but for its day and hour. `edit`: of one that is out. */
  const fillUrgentForm = (sent: any, address: string, edit = false) => {
    setUrgentHours(Number(sent?.hours) > 0 ? Number(sent.hours) : FORM_HOURS);
    if (typeof sent?.serviceType === 'string' && sent.serviceType) setUrgentServiceTypes(sent.serviceType.split(' + ').filter(Boolean));
    // An edit of one with no number of rooms has none; asked for again, the rooms pressed last.
    setUrgentRooms(roomsOf(sent?.rooms) ?? (edit ? null : undefined));
    if (typeof sent?.paymentMethod === 'string' && sent.paymentMethod) setUrgentPayment(sent.paymentMethod);
    if (Number(sent?.maxPrice) > 0) setUrgentMaxPrice(Number(sent.maxPrice));
    // An edit of one whose address is not there stays empty: never another address. Asked for
    // again, it opens on the one he ordered to last.
    setUrgentAddress(address || (edit ? '' : undefined));
    setUrgentPhotos(jobPhotosOf(sent?.photos));
    setUrgentNotes(typeof sent?.publicNotes === 'string' ? sent.publicNotes : '');
  };

  // ── המאזין לבקשה שבחוץ ────────────────────────────────────────────────────
  // אחד, לשני המקרים: אחרי שליחה, ואחרי שהאפליקציה נפתחה מחדש כשבקשה עוד פתוחה.
  // הוא נשמר ב-ref ומנותק גם בעזיבת המסך: מאזין שנשאר חי קרא setState על עץ
  // שכבר אינו מורכב, ואחרי התנתקות השאילתה גם נדחית ע"י החוקים.
  const watchUrgentRequest = (id: string) => {
    urgentUnsubRef.current?.();
    if (urgentExpiryTimer.current) { clearTimeout(urgentExpiryTimer.current); urgentExpiryTimer.current = null; }
    // `unsub`, not whatever the ref holds by then: if another request has been
    // sent in between, the ref points at THAT listener, and this one must not
    // tear it down.
    const stop = () => {
      unsub();
      if (urgentUnsubRef.current !== unsub) return;
      urgentUnsubRef.current = null;
      if (urgentExpiryTimer.current) { clearTimeout(urgentExpiryTimer.current); urgentExpiryTimer.current = null; }
    };
    // Its address is in the private half, which goes with it: read while it is there.
    if (lastUrgentRef.current?.id !== id) {
      const last: NonNullable<typeof lastUrgentRef.current> = { id, sent: null, address: '' };
      lastUrgentRef.current = last;
      getDoc(urgentDetailsRef(id)).then(d => { last.address = String((d.data() as any)?.address ?? ''); }).catch(() => {});
    }
    // When it stops waiting, as last read: one that is gone after it was not called off, its time was up.
    let endsAt: number | null = null;
    const endOf = (d: any): number | null => {
      const ends = [expiryOf(d), slotOf(d)].filter((x): x is number => x !== null);
      return ends.length ? Math.min(...ends) : null;
    };
    const itsTimeCame = () => endsAt !== null && Date.now() >= endsAt;
    /** It is over, and nobody has it. `nobody`: its time came. */
    const over = (nobody: boolean, looked = false) => {
      const edit = urgentEdit.current;
      if (edit && (edit.press || edit.open) && !looked) {
        // A send of his own that no answer came to may be what ended it, or his
        // other phone, with the corrected one in its place: looked for.
        edit.heard = () => over(nobody, true);
        if (!urgentSendingNow.current) void findUrgentSent(edit);
        return;
      }
      // The window makes way for the "when" card, which says it. Not the form ✏️ has up.
      if (nobody) setUrgentEnded(true);
      if (nobody && !edit?.open) setUrgentOpen(false);
      urgentEditBusy.current = false;
      urgentEdit.current = null;
      setUrgentEditing(false);
      setUrgentStill(false);
      setUrgentWaiting(false);
      setUrgentRequestId(null);
      // The form comes back from under the waiting card: start it afresh. The one
      // ✏️ has up stays as he left it, and is a new request from here on.
      if (!edit?.open) { urgentTimeDefaults(); resetUrgentChoices(); }
    };
    const unsub = onSnapshot(
      doc(db, 'urgentRequests', id),
      snap => {
        const d: any = snap.data();
        if (d?.status === 'open' && lastUrgentRef.current?.id === id) lastUrgentRef.current.sent = d;
        // `rang`: whom the server has rung for it by now, the ones an earlier request of his rang left out.
        const rangBefore: string[] = Array.isArray(d?.alertedBefore) ? d.alertedBefore : [];
        if (d?.status === 'open') setUrgentWaitSlot({ id, dateStr: String(d.dateStr || ''), startTime: String(d.startTime || ''), createdAt: String(d.createdAt || ''), alertedBefore: rangBefore, rang: (Array.isArray(d.pushedCleaners) ? d.pushedCleaners : []).filter((u: string) => !rangBefore.includes(u)).length });
        if (d?.status === 'taken') {
          // No Alert here. A cleaner taking the request in this app confirms the
          // booking in the same transaction, so the client got the "booking
          // confirmed" popup and then a second "cleaner found!" popup on top of
          // it. Taken on the website it is confirmed the same way (12.12.2026;
          // pending before that). The confirmed popup is the one announcement; the card
          // shows the name while the sheet is open.
          // החלון סגור (חזרו למסך הראשי אחרי השליחה): ההודעה מגיעה בפוש ובפופאפ
          // האישור, ופתיחה חוזרת מראה טופס חדש — לא כרטיס "נמצא".
          // Read as the lists read it (lib/docShape): the word saved for a provider with no name is no name.
          setUrgentFoundName(urgentSheetOpen.current ? (shapeJob(d).takenByName || t.cleanerLabel || 'נותן שירות') : '');
          setUrgentFoundUid(String(d.takenByUid || d.takenBy || ''));
          setUrgentStill(false);
          setUrgentWaiting(false);
          // Over the form ✏️ has up too: said at once, and nothing is left to edit.
          urgentEditBusy.current = false;
          if (urgentEdit.current) { urgentEdit.current = null; setUrgentPhotos([]); setUrgentNotes(''); }
          setUrgentEditing(false);
          if (!urgentSheetOpen.current) resetUrgentChoices();
          stop();
        } else if (!snap.exists() || d?.status === 'expired' || d?.status === 'cancelled') {
          // Gone — deleted counts too (the website and the profile's sweep
          // delete a lapsed request; the card used to wait on it for ever).
          // 'expired' too: the website writes it when he calls the request off, edits it
          // or books a provider in its place, days before its hour (24.12.2026).
          if (endsAt === null && d) endsAt = endOf(d);
          over(d?.status !== 'cancelled' && itsTimeCame());
          stop();
        } else if (d?.status === 'open' && urgentUnsubRef.current === unsub && !urgentExpiryTimer.current) {
          // Nobody took it and its time is up — its two hours, or the hour it
          // asked for, whichever comes first (isUrgentRequestLive stops showing
          // it at either). It stops waiting then, not whenever something else
          // next happens to touch the document.
          endsAt = endOf(d);
          if (endsAt !== null) {
            urgentExpiryTimer.current = setTimeout(() => {
              urgentExpiryTimer.current = null;
              if (urgentUnsubRef.current !== unsub) return;
              void removeUrgentRequest(id);
            }, Math.max(0, endsAt - Date.now()) + 1000);
          }
        }
      },
      err => {
        logError('home:urgentWatch', err);
        if (urgentUnsubRef.current !== unsub) return;
        urgentUnsubRef.current = null;
        // Deleted while it was being watched: the read rule looks at the
        // document's own fields, so a document that is gone answers "denied",
        // not "does not exist", and the card above waited on it for ever
        // (20.12.2026). Signing out is denied the same way, and needs nothing.
        if ((err as { code?: string })?.code === 'permission-denied' && auth.currentUser) {
          if (urgentExpiryTimer.current) { clearTimeout(urgentExpiryTimer.current); urgentExpiryTimer.current = null; }
          over(itsTimeCame());
        }
      },
    );
    urgentUnsubRef.current = unsub;
  };

  // The client's request that is out, read from the server: of his own still
  // `open`, by the condition of their rows in his bookings (lib/urgentWait,
  // 23.12.2026) — live, and the nearest hour of several, or the one asked for
  // (`id`). Null when none is.
  const readUrgentWait = (uid: string, id = '') =>
    getDocs(query(collection(db, 'urgentRequests'), where('clientUid', '==', uid), where('status', '==', 'open')))
      .then(snap => urgentWaitOf(snap.docs.map(d => ({ ...shapeJob(d.data() as any), id: d.id })), new Date(), id));
  // בקשה שנשלחה לפני שהאפליקציה נסגרה עדיין פתוחה — והמסך שכח אותה: בלי כרטיס
  // המתנה, בלי ✏️ ובלי ביטול, בזמן שהיא ממשיכה לחכות לנותן שירות וחוסמת את
  // השעות שלה לכל בקשה אחרת. כאן היא חוזרת למסך.
  // He may have several (Ofek, 24.12.2026): this screen shows the nearest hour.
  // So it is read again when the urgent window closes, on another of them or with
  // a new one just sent, and when the one shown is over.
  const urgentWasOpen = useRef(false);
  useEffect(() => {
    const closed = urgentWasOpen.current && !urgentOpen;
    urgentWasOpen.current = urgentOpen;
    if (myRole !== 'client' || urgentOpen || (urgentWaiting && !closed)) return;
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    let alive = true;
    readUrgentWait(uid)
      .then(live => {
        // One being sent, or an ✏️ sent with no answer yet: that one comes first.
        if (!alive || !live || urgentSendingNow.current || urgentEdit.current) return;
        if (urgentUnsubRef.current && lastUrgentRef.current?.id === live.id) return;
        setUrgentEnded(false);
        setUrgentRequestId(live.id);
        setUrgentWaiting(true);
        watchUrgentRequest(live.id);
      })
      .catch(err => logError('home:urgentRestore', err));
    return () => { alive = false; };
  }, [myRole, urgentOpen, urgentWaiting]);

  // The bookings' row asked for the urgent window (urgentAsk above): the same
  // read again first, so that what opens is the request as it is now. This
  // screen has been mounted a while, and the read above ran once: a request
  // sent since from the website, or from another phone, is one it has never
  // heard of — while the row that was pressed (a listener of its own) shows it.
  //  - one is out: this screen shows it and listens to it, anew;
  //  - none is (taken or lapsed on the way here): the ask has nothing to open;
  //  - the read failed: the ask stands on what this screen already knows, as a
  //    press on its own waiting line would.
  // Not while one is being sent, nor with the window open (✏️ included):
  // the screen is ahead of the read then, and the ask has nothing to add.
  useEffect(() => {
    if (!urgentAsk || urgentAsk.read || myRole !== 'client') return;
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const at = urgentAsk.at;
    let alive = true;
    // Only the ask this read was made for: `read`, or let go.
    const settle = (stands: boolean) => setUrgentAsk(a => (a?.at !== at ? a : stands ? { ...a, read: true } : null));
    readUrgentWait(uid, urgentAsk.id)
      .then(live => {
        if (!alive) return;
        if (urgentSendingNow.current || urgentSheetOpen.current || !live) { settle(false); return; }
        setUrgentRequestId(live.id);
        setUrgentWaiting(true);
        watchUrgentRequest(live.id);
        settle(true);
      })
      .catch(err => { logError('home:urgentRestore', err); if (alive) settle(true); });
    return () => { alive = false; };
  }, [urgentAsk, myRole]);

  // Every way the sheet closes except sending: back to the main screen, and
  // nothing is said (Ofek, 24.12.2026). A request being edited is out as it was,
  // on its waiting line there.
  const closeUrgentSheet = () => {
    if (!urgentWaiting) setUrgentFoundName('');
    // The request has them; the next form starts without, as after sending.
    if (urgentEdit.current?.open) { setUrgentPhotos([]); setUrgentNotes(''); resetUrgentChoices(); }
    setUrgentEditing(false);
    setUrgentTried(false);
    setUrgentOpen(false);
  };

  // ── טען ברירות מחדל חכמות כשניקוי דחוף נפתח ─────────────────────────────
  useEffect(() => {
    if (!urgentOpen) return;
    // נלקחה בזמן שהחלון היה סגור: ההודעה על כך כבר הגיעה (פוש ופופאפ האישור).
    // מסך "ממתינה" מוצג רק כל עוד אף נותן שירות לא לקח — אחרת טופס חדש.
    if (!urgentWaiting && urgentFoundName) setUrgentFoundName('');
    // בקשה כבר בחוץ: מוצג כרטיס ההמתנה, ו-✏️ ממלא את הטופס ממנה (handleEditUrgent).
    if (urgentWaiting) return;
    const again = urgentAgainRef.current && lastUrgentRef.current?.sent ? lastUrgentRef.current : null;
    urgentAgainRef.current = false;
    // The address is worked out (urgentAddress, above): one left typed in the last opening is let go.
    setUrgentAddress(undefined);
    // אמצעי תשלום אחרון
    SecureStore.getItemAsync('last_payment_method').then(pay => {
      if (pay && !again?.sent.paymentMethod) setUrgentPayment(pay as any);
    }).catch(() => {});
    urgentTimeDefaults();
    if (again) fillUrgentForm(again.sent, again.address);
    // Opened from the "when" card's purple row: its day, hour and length, over
    // the defaults above (21.12.2026). Any other opening starts from those.
    const pre = urgentPresetRef.current;
    urgentPresetRef.current = null;
    if (pre) { setUrgentDate(pre.date); setUrgentHour(pre.h); if (pre.n || !again) setUrgentHours(pre.n); }
  }, [urgentOpen]);


  // ── כפתור חזרה אנדרואיד ──────────────────────────────────────────────────────
  const lastBackPress = useRef(0);
  // Only while home is the screen on top. Registered with useEffect it stayed
  // live under the diary, the profile and support, answered every press with
  // true, and Android back did nothing there — the second press offered to
  // quit the app (audit 22.11.2026).
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (guestAsk) { setGuestAsk(null); return true; }
      // סגור תפריט/מודל פתוח תחילה
      if (showSearchSugg || search.trim()) { setSearch(''); setSearchSugg([]); setShowSearchSugg(false); return true; }
      if (drawer)        { setDrawer(false);       return true; }
      if (profile)       { setProfile(null);        return true; }
      if (booking)       { setBooking(null); setPrebookData(null); setBookingPreset(null); return true; }
      if (chatWith)      { setChatWith(null);        return true; }
      if (filterVisible) { setFilterVisible(false); return true; }
      if (urgentOpen)       { closeUrgentSheet();         return true; }
      if (quickRebookOpen)  { setQuickRebookOpen(false);  return true; }
      if (reportOpen)    { setReportOpen(false);    return true; }
      // The visitor's home has no "press again to leave", as on the website.
      if (visitor) return false;

      // שתי לחיצות לצאת
      const now = Date.now();
      if (now - lastBackPress.current < 2000) {
        Alert.alert(
          t.exitTitle || 'יציאה מהאפליקציה',
          t.exitMsg   || 'האם אתה בטוח שברצונך לצאת?',
          [
            { text: t.cancel || 'ביטול', style: 'cancel' },
            { text: t.exitConfirm       || 'צא', style: 'destructive', onPress: () => BackHandler.exitApp() },
          ]
        );
      } else {
        lastBackPress.current = now;
      }
      return true;
    });
    return () => sub.remove();
  }, [drawer, profile, booking, chatWith, filterVisible, urgentOpen, quickRebookOpen, reportOpen, search, showSearchSugg, guestAsk, visitor]));

  // מה חסר נאמר רק אחרי לחיצה על "שלח", במקום אחד ליד הכפתור: אזהרה אדומה ליד כל
  // שדה הופיעה עוד לפני שנגעו בטופס, והכפתור היה אפור בלי להסביר למה.
  const urgentAddrFull = urgentAddress.trim().length >= 5 && /\d/.test(urgentAddress);
  // The town too: it is all a provider sees of the address before she takes
  // the job (12.12.2026).
  const urgentAddrOk = urgentAddrFull && !!cityFromAddress(urgentAddress, CITY_COORDS);
  const urgentMissing = urgentServiceTypes.length === 0 ? ((t as any).urgentPickServiceError ?? 'יש לבחור סוג שירות')
    : !urgentAddrFull ? (t.addressNoNumber ?? 'יש להזין כתובת מלאה כולל מספר בית')
    : !urgentAddrOk ? (t as any).addressNeedsCity
    : '';
  const pressSendUrgent = () => {
    if (!urgentMissing) { handleSendUrgent(); return; }
    setUrgentTried(true);
    // הרשימה סגורה ובראש הטופס, אז פשוט לא ראו שהיא חסרה.
    if (urgentServiceTypes.length === 0) { setUrgentServiceDropOpen(true); urgentScrollRef.current?.scrollTo({ y: 0, animated: true }); }
    else if (!urgentAddrOk) urgentScrollRef.current?.scrollTo({ y: Math.max(0, urgentAddrYRef.current - 8), animated: true });
  };

  /** The form as it stands, to tell whether anything on it was changed since ✏️ filled it. */
  const urgentForm = () => JSON.stringify([urgentDay, urgentHour, urgentHours, [...urgentServiceTypes].sort(), urgentRooms ?? null,
    urgentPayment, urgentMaxPrice, urgentAddress.trim(), urgentPhotos, urgentNotes.trim()]);
  useEffect(() => {
    if (urgentEditing && urgentEdit.current && !urgentEdit.current.press) urgentEdit.current.form = urgentForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urgentEditing]);
  // The form closed by hand with something changed in it: asked first (lib/leaveAsk,
  // 31.12.2026). Not the screens of one that waits or was taken, nor one on its way.
  const urgentFormUp = urgentOpen && (!urgentWaiting || urgentEditing) && !urgentFoundName;
  const { by: urgentBy, leave: urgentLeave } = useLeaveAsk(urgentFormUp ? 'open' : '', urgentForm);
  const askCloseUrgent = () => (urgentSending ? closeUrgentSheet() : urgentLeave(closeUrgentSheet));

  /** What is remembered of a request. House or flat only where its address says it. */
  const urgentOrder = (address: string, price: unknown, services: string[]): OrderSent =>
    ({ address, house: houseAt(addressParts(address, CITY_COORDS)), price: Number(price), services });

  const handleSendUrgent = async () => {
    const edit = urgentEditing ? urgentEdit.current : null;
    const form = edit ? urgentForm() : '';
    // Nothing was changed: the request that is out is the one he wants.
    if (edit && !edit.press && form === edit.form) { closeUrgentSheet(); return; }
    if (urgentServiceTypes.length === 0)
      return Alert.alert(t.error, (t as any).selectServiceTypeMulti ?? 'בחר/י סוג שירות');
    if (!urgentAddress.trim() || urgentAddress.trim().length < 5)
      return Alert.alert(t.error, t.addressTooShort);
    if (!/\d/.test(urgentAddress))
      return Alert.alert(t.error, t.addressNoNumber);
    if (!cityFromAddress(urgentAddress, CITY_COORDS))
      return Alert.alert(t.error, (t as any).addressNeedsCity);
    if (!urgentPayment)
      return Alert.alert(t.error, (t as any).selectPaymentMethod ?? 'בחר/י אמצעי תשלום');
    // השעה האחרונה לניקיון דחוף היא 22:00 — הגלגל עוצר שם, וגם כאן, כי ערך
    // שנשמר מפתיחה קודמת יכול להגיע לשליחה בלי לעבור בגלגל.
    if (!urgentStartAllowed(urgentHour)) {
      return Alert.alert(t.error, (t as any).urgentTooLate ?? 'ניקיון דחוף אפשר להזמין בין 07:00 ל-22:00. בחר/י שעה אחרת.');
    }
    if (urgentDate === 'today' && urgentTodayIsClosed && urgentHour !== urgentOwnHour) {
      return Alert.alert(t.error, (t as any).urgentTodayClosed ?? 'להיום כבר אי אפשר — השעה האחרונה לניקיון דחוף היא 22:00. אפשר להזמין למחר.');
    }
    // לא ניתן להזמין לשעה שכבר עברה (היום)
    if (urgentDate === 'today') {
      const now = israelNow();
      const nowH = now.getHours() + now.getMinutes() / 60;
      if (urgentHour < nowH) {
        return Alert.alert(t.error, (t as any).urgentPastTime ?? 'לא ניתן להזמין לשעה שכבר עברה. בחר/י שעה מאוחרת יותר');
      }
    }
    // שמור כתובת ותשלום לשימוש עתידי
    upsertAddress(urgentAddress.trim()).then(orderAddresses.reread).catch(() => {});
    SecureStore.setItemAsync('last_payment_method', urgentPayment).catch(() => {});
    setUrgentSending(true);
    urgentSendingNow.current = true;
    // From here on the press before this one is not the one that counts, and the
    // end of the request is not "over" until this one has its answer.
    const before = edit?.press ?? '';
    if (edit && urgentEdit.current) urgentEdit.current.press = 'next';
    // Nothing more is said of a send he has called off, or once the found card is up (watchUrgentRequest).
    const noNews = () => !!edit && (edit.press === 'off' || (edit.open && urgentEdit.current !== edit));
    try {
      const uid = auth.currentUser?.uid;
      if (!uid) { urgentSendingNow.current = false; setUrgentSending(false); return; }
      let clientName = 'לקוח';
      // Where the JOB is, not where the phone is. The request was placed at the
      // phone's GPS fix — or at a fixed point in Tel Aviv when location was off
      // — and the address the client typed was ignored: ordering from the
      // office for a home in another town alerted the cleaners around the
      // office, and none near the home. The town in the address decides, as on
      // the website; one the table does not list is looked up by name
      // (lib/townLookup). The phone's own position only when that finds
      // nothing. (It used to win over the town when within 15 km of it — a
      // neighbouring town, for the range check.)
      const jobCity = cityFromAddress(urgentAddress, CITY_COORDS);
      // The app names itself to the two services, for the town and the street
      // alike: both refuse the name Android's client gives (lib/townLookup).
      const asApp = { 'User-Agent': 'A&M CleanApp/1.0' };
      // The town first: the table's point, or by its name — enough for a range
      // in kilometres.
      const jobTown = !jobCity ? null : CITY_COORDS[jobCity] || await lookUpTown(jobCity, asApp);
      // Then the street in it (Ofek, 22.12.2026: "למדוד מהכתובת המלאה"). The town's
      // one point is kilometres from the street inside a large town, and a
      // provider in Jaffa with a 5 km range never rang for a job in "תל אביב".
      // Not found, or not in time: the town's point, as before.
      const jobStreet = jobTown ? await lookUpStreet(urgentAddress, jobCity, jobTown, asApp) : null;
      let jobAt: { lat: number; lng: number } | null = jobStreet ?? jobTown ?? (coordsAreHome ? null : userCoords);
      // Rounded as every public position, once: the point the request stores is
      // the one each provider's range is measured from — here, on the website,
      // in her own app's window and on the server alike.
      if (jobAt) jobAt = { lat: publicCoord(jobAt.lat), lng: publicCoord(jobAt.lng) };
      if (!edit) setUrgentFoundName('');   // a new request: the last one's "found" card is over
      try {
        const snap = await getDoc(doc(db, 'users', uid));
        clientName = firstNameOf(snap.data()?.name) || 'לקוח';
      } catch (_) {}

      // היום שנבחר; יום שכבר עבר, בטופס שנשאר פתוח, הוא היום של עכשיו.
      const todayStr = ymdOf(israelNow());
      const dateStr = urgentDay > todayStr ? urgentDay : todayStr;

      const hh = String(Math.floor(urgentHour)).padStart(2,'0');
      const mm = urgentHour % 1 === 0.5 ? '30' : '00';
      // A slot that has begun is never written, whatever the form showed: nobody would
      // see the request (24.12.2026). As on the website (lib/urgentActions).
      if ((slotOf({ dateStr, startTime: `${hh}:${mm}` }) ?? 0) <= Date.now()) {
        if (!noNews()) Alert.alert(t.error, (t as any).urgentPastTime);
        return;
      }

      // מניעת בקשה דחופה כפולה — כולל עבודה שכבר פורסמה לאותו תאריך+שעה
      const clash = await clashingRequests(uid, dateStr, `${hh}:${mm}`, urgentHours, edit ? [edit.id, edit.newId] : []);
      if (clash.length) {
        urgentSendingNow.current = false; setUrgentSending(false);
        if (!noNews()) Alert.alert('', clashText(clash));
        return;
      }

      // הבקשה נשארת בלוח עד שעת הניקיון שהלקוח ביקש — ביום ובלילה
      // (lib/urgentRequest urgentExpiresAt).
      const expiresAt = urgentExpiresAt(new Date(), dateStr, `${hh}:${mm}`);

      // The broadcast carries the city and a position rounded to about a
      // kilometre; the street, floor, flat and phone go in its private half in
      // the same write. An open request is readable by every signed-in account
      // — that is what a broadcast is — and it carried the full address and
      // this phone's exact GPS fix. See lib/bookingDetails urgentDetailsRef.
      const details = { address: urgentAddress.trim(), phone: await ownPhone(uid) };
      const request = {
        clientUid: uid, clientName,
        // The city alone, as the website writes it: the booking a claim makes
        // copies it, and without it every urgent booking had no city at all.
        addrCity: cityFromAddress(urgentAddress, CITY_COORDS),
        // No position at all (no known town, no GPS): none is written, rather
        // than a made-up one that puts the job in the wrong place on every board.
        ...(jobAt ? { lat: jobAt.lat, lng: jobAt.lng } : {}),
        date: dateStr > todayStr ? 'tomorrow' : 'today', dateStr,
        startTime: `${hh}:${mm}`,
        hours: urgentHours,
        ...roomsField(urgentRooms, urgentServiceTypes),
        serviceType: urgentServiceTypes.join(' + '),
        paymentMethod: urgentPayment,
        maxPrice: urgentMaxPrice,
        pricePerHour: urgentMaxPrice,
        total: jobTotal(urgentMaxPrice, urgentHours),
        // On the broadcast itself, like a board job's photos: the cleaner decides
        // from them before taking it. Compressed in lib/JobPhotos.
        photos: urgentPhotos,
        // The client's notes, on the broadcast like the photos — the form says so.
        ...(urgentNotes.trim() ? { publicNotes: urgentNotes.trim() } : {}),
        status: 'open',
        createdAt: new Date().toISOString(),
        expiresAt,
        notifiedCleaners: [],
      };
      const order = urgentOrder(details.address, urgentMaxPrice, urgentServiceTypes);
      if (edit) {
        let told: Promise<void> | undefined;
        const now = await replaceUrgentRequest(edit, form, request, details, (id, r) => { told = urgentReplaced(edit, id, r); });
        if (now && edit.was) rememberOrder(changedInEdit(order, edit.was));   // only what the correction changed
        if (!now) { if (!noNews()) closeUrgentSheet(); }   // called off: what is open by now is another form
        else if (edit.press === request.createdAt) await (told ?? urgentReplaced(edit, now.id, now.r));   // or called off meanwhile
      } else {
        const reqRef = doc(collection(db, 'urgentRequests'));
        const reqBatch = writeBatch(db);
        reqBatch.set(urgentDetailsRef(reqRef.id), details);
        reqBatch.set(reqRef, request);
        // Said when it waits for a connection; the form stays shut till the answer.
        await keepUnsent({ uid, path: 'urgentRequests', id: reqRef.id, name: '', date: dateStr, time: `${hh}:${mm}` });
        await withSlowNotice(SAVE_WAIT_MS, reqBatch.commit(), () => Alert.alert('', trNow('bookNoNet')))
          .finally(() => dropUnsent(reqRef.id));
        rememberOrder(order);   // what the next order opens on, in any of the forms (lib/orderMemory)
        await urgentIsOut(reqRef.id, request);
      }
    } catch (err: any) {
      // הבקשה לא נשלחה: בלי זה הספינר נעצר בשקט והטופס נשאר כאילו כלום.
      const taken = err?.message === 'URGENT_TAKEN';
      if (!taken) logError('home:urgentSend', err);
      const why = notSavedText(err);
      if (!noNews()) Alert.alert(taken || why ? '' : t.error, taken
        ? ((t as any).urgentEditTakenMsg ?? 'נותן שירות כבר לקח את הבקשה ולכן אי אפשר לערוך אותה.')
        : why ? trNow(why) : (t as any).errUrgentSendFailed ?? 'שגיאה בשליחת הבקשה');
    } finally {
      urgentSendingNow.current = false;
      setUrgentSending(false);
      if (edit?.press === 'next') edit.press = before;   // it did not get as far as the save
      // The one it was to replace was heard to be over meanwhile, and no answer came: is the new one there?
      if (edit?.heard && urgentEdit.current === edit) void findUrgentSent(edit);
    }
  };

  /** The corrected request is out: from the answer to its press, or found when the connection was back. Once for each. */
  const urgentReplaced = async (edit: UrgentEdit, id: string, r: any) => {
    if (edit.known === r.createdAt || auth.currentUser?.uid !== r.clientUid) return;
    edit.known = r.createdAt;
    if (urgentEdit.current === edit) urgentEdit.current = null;
    if (id !== edit.id) void removeUrgentRequest(edit.id);
    await urgentIsOut(id, r);
  };

  /** The request being edited is over: is the corrected one in its place, from a send of his that no answer came to, or from his other phone? */
  const findUrgentSent = async (edit: UrgentEdit) => {
    const read = (id: string) => getDocFromServer(doc(db, 'urgentRequests', id)).then(s => {
      const r: any = s.data();
      return r?.status === 'open' || r?.status === 'taken' ? { id, r } : null;
    }, goneIfRefused);
    // Or, corrected twice, the one of the press before (replaceUrgentRequest).
    const there = await read(edit.newId).then(x => x ?? read(edit.id))
      .then(x => x ?? urgentInPlaceOf(auth.currentUser?.uid ?? '', edit.id)).catch(() => undefined);
    // Another press has it in hand, or it was called off.
    if (urgentEdit.current !== edit || urgentSendingNow.current || edit.press === 'off') return;
    if (there === undefined) { setTimeout(() => { if (urgentEdit.current === edit) void findUrgentSent(edit); }, SAVE_WAIT_MS); return; }
    if (there?.r.status === 'open' && there.r.createdAt in edit.presses) { void urgentReplaced(edit, there.id, there.r); return; }
    if (there?.r.status === 'open') {
      // From his other phone: the one the form corrects from here on, and the one that waits when it is closed.
      Object.assign(edit, { id: there.id, press: '', heard: undefined });
      if (!edit.open) urgentEdit.current = null;
      setUrgentStill(false);
      setUrgentRequestId(there.id);
    }
    if (there) { watchUrgentRequest(there.id); return; }
    edit.press = '';
    edit.heard?.();
  };

  /** The request is out: whoever it is for is alerted, and it waits on the home screen. */
  const urgentIsOut = async (id: string, r: any) => {
    try {
      // The end of the one it was edited from is no news here.
      urgentUnsubRef.current?.(); urgentUnsubRef.current = null;
      setUrgentRequestId(id);
      setUrgentStill(false); setUrgentEnded(false);
      const editCtx = r.editOf ? urgentEditContext(id, r) : null;
      const jobAt = typeof r.lat === 'number' && typeof r.lng === 'number' ? { lat: r.lat, lng: r.lng } : null;

      // ניקיון דחוף זמין בכל שעה (הוסרה הגבלת השעה)
      try {
        const nowHour = new Date().getHours();
        if (nowHour >= 24) { // לעולם לא — ההגבלה בוטלה
          await updateDoc(doc(db,'urgentRequests', id), { status: 'expired' });
          Alert.alert(t.urgentAfterHoursTitle, '');
          urgentSendingNow.current = false; setUrgentSending(false);
          return;
        } else {
        const cleanersSnap = await getDocs(query(collection(db,'users'), where('role','==','cleaner')));
        const notified: string[] = [];
        const ring: string[] = []; // מתוך notified — מי שגם עובד/ת בשעות האלה
        // Of those alerted before this edit: whom it still suits. With none, "whoever was
        // alerted sees the change" is no answer (31.12.2026: changed to a kind they do not offer).
        let still = 0;
        // בטווח שהגדיר/ה, בתקציב ולא בעבודה באותה שעה — והטלפון מצלצל רק בשעות
        // שהוא/היא עובד/ת, ועל סוג ניקיון שהוא/היא מציע/ה (lib/urgentReach, אותו קובץ
        // באתר). השעות לפי ישראל.
        const slot = { dateStr: r.dateStr, startTime: r.startTime, hours: r.hours, maxPrice: r.maxPrice, services: r.serviceType };
        const nowIL = israelNow();
        for (const cd of cleanersSnap.docs) {
          // A block between the two (lib/chatBlock): it is not on her board.
          if (blockWith(cd.id) !== 'none') continue;
          const cData = cd.data();
          const at = getCoordsForCleaner(cData);
          // One whom nothing places — no saved position, no listed town — would be
          // measured from the middle of her region, a guess: no distance can be
          // said of her, and she is not rung (Ofek, 22.12.2026). Her home screen
          // asks her for her address; the server holds the same line.
          const km = jobAt && hasKnownPlace(cData) ? getDistanceKm(jobAt.lat, jobAt.lng, at.lat, at.lng) : null;
          const reach = urgentReach(cData, km, slot, nowIL);
          if (reach === 'no') continue;
          notified.push(cd.id);
          if (reach === 'ring') ring.push(cd.id);
          if (editCtx?.alerted.includes(cd.id) && offersKinds(cData, slot.services)) still++;
        }

        // בעריכה: רק מי שעוד לא קיבל התראה על הבקשה הזאת (lib/urgentRequest).
        const plan = urgentPushPlan(ring, editCtx, 500);
        // בשעות השקטות מצלצל רק מי שהגדיר/ה שעות כאלה (lib/quietHours ringsNow, בתוך
        // urgentReach). כשאין למי — הבקשה בלוח, וזה מה שנאמר (lib/urgentNight, 2.1.2027).
        const hush = quietNoteKey(slot, nowIL) !== null;
        const quiet = hush && plan.push.length === 0;
        const reqDoc = doc(db,'urgentRequests', id);
        // מי שכבר קיבל התראה בגרסאות הקודמות נרשם מיד; מי שמקבל עכשיו — רק
        // אחרי שהשרת אישר שצלצל למישהו. פוש שנכשל לא "התריע" לאף אחד, ועריכה
        // אחריו היא ההתראה הראשונה שלהם, לא חזרה.
        // בנפרד מהפוש: זה רישום בלבד. כשהוא ישב באותו try, עדכון שנדחה היה
        // מדלג גם על הפוש — הבקשה נשלחה, המסך עבר ל"ממתין", ואף טלפון לא צלצל.
        try {
          await updateDoc(reqDoc, { notifiedCleaners: notified, pushedCleaners: urgentAlertedAfter(plan, editCtx, 0) });
        } catch (err) { logError('home:urgentNotified', err); }
        const alertedBefore = still;
        setUrgentAlertInfo({ id, asked: plan.push.length, sent: null, skipped: 0, before: alertedBefore, quiet });
        if (notified.length > 0) announceUrgentAlert(urgentAlertOutcome(plan.push.length, null, alertedBefore, 0, quiet));
        // הפוש עצמו — דרך שרת ההתראות, רק למי שעובד/ת ביום ובשעות האלה.
        // השרת קורא את הבקשה, בודק שהיא פתוחה ובחלון 07–22, ושהנמענים מנקים,
        // ומחזיק באותן שעות לפי שעון ישראל: כשלא צלצל לאיש בגללן הוא עונה quiet.
        // הוא מקבל עד 500 נמענים בבקשה (MAX_URGENT_RECIPIENTS ב-worker/notify.js).
        // לא ממתינים לו: הלקוח לא מחכה שטלפונים יצלצלו.
        if (plan.push.length) {
          void notify({ event: 'urgent', requestId: id, recipients: plan.push })
            .then(r => {
              // By the server's clock it is the quiet hours, or whoever was asked for is off by now.
              const q = !!r.quiet || (!!r.offHours && hush);
              // The server left everyone out as off duty right now: no phone to ring.
              const asked = r.offHours ? 0 : r.asked ?? plan.push.length;
              // The nearest are all at work, and the others are asked within a quarter of an hour
              // (the server's 'asking', 30.12.2026): nobody was rung yet, and nothing is wrong.
              const asking = r.note === 'asking';
              const sent = asking ? null : r.sent;
              setUrgentAlertInfo(cur => (cur && cur.id === id ? { ...cur, asked, sent, skipped: r.skipped, quiet: q } : cur));
              announceUrgentAlert(urgentAlertOutcome(asked, sent, alertedBefore, r.skipped, q));
              return !asking && r.sent > 0 ? updateDoc(reqDoc, { pushedCleaners: urgentAlertedAfter(plan, editCtx, r.sent, r.reached) }) : undefined;
            })
            .catch(err => logError('home:urgentPushed', err));
        }

        // אף מנקה לא מתאים כרגע (אזור, מחיר, תפוס): הבקשה נשארת בלוח בכל זאת,
        // עד שעת הניקיון (urgentExpiresAt) — מי שיתפנה או יצטרף יוכל לקחת אותה
        // (אופק, 7.11.2026). קודם היא בוטלה כאן. בלי שורת התראה בכרטיס: לא נשאל איש.
        if (notified.length === 0) {
          setUrgentAlertInfo(null);
          setTimeout(() => Alert.alert('', (t as any).urgentNoneMatched ?? 'כרגע אין נותן שירות פנוי שמתאים לבקשה (אזור, מחיר או שעות). הבקשה פורסמה בלוח ותישאר שם עד שעת הניקיון — מי שיתפנה או יצטרף יוכל לקחת אותה.'), 600);
        }
        } // סוף else (אחרי 20:00 לא שולחים)
      } catch (err) {
        logError('home:write', err);
        // The request is out, but who to ring was never worked out: say that
        // no alert went, instead of a waiting card that implies one did.
        setUrgentAlertInfo(cur => (cur && cur.id === id ? cur : { id, asked: 1, sent: 0, skipped: 0, before: 0 }));
        announceUrgentAlert('failed');
      }

      setUrgentEditing(false);
      setUrgentWaiting(true);
      // The card's choice is done with: the waiting line takes its place.
      setWhenPick(null); setWhenLen(null);
      setUrgentPhotos([]);   // already on the request; the next one starts without them
      setUrgentNotes('');
      resetUrgentChoices();
      setUrgentOpen(false); // סגור מודל מיד — חזור למסך הראשי
      showToast((t as any).requestSentToast ?? 'הבקשה נשלחה');
      // המאזין נשמר ב-ref ומנותק גם בעזיבת המסך, לא רק כשהבקשה נסגרת.
      // קודם הוא נוצר כאן ושוחרר רק על taken/expired/cancelled — לקוח שפרסם
      // בקשה ויצא לפני שמנקה ענתה השאיר מאזין חי, שקרא setState על עץ שכבר
      // אינו מורכב ופתח Alert מעל מסך אחר. אחרי התנתקות השאילתה גם נדחית
      // ע"י החוקים, ובלי onError הדחייה הזאת בלתי נראית.
      watchUrgentRequest(id);
    } catch (err) { logError('home:urgentIsOut', err); }
  };

  // Another one, for other hours (Ofek, 24.12.2026: as many as he wants). The one
  // that is out stays as it is, on its row in his bookings; this screen lets go
  // of it, and shows the nearest again when the window closes.
  const anotherUrgent = () => {
    if (urgentEditBusy.current) return;
    urgentUnsubRef.current?.(); urgentUnsubRef.current = null;
    if (urgentExpiryTimer.current) { clearTimeout(urgentExpiryTimer.current); urgentExpiryTimer.current = null; }
    urgentEdit.current = null;
    setUrgentStill(false);
    setUrgentWaiting(false);
    setUrgentRequestId(null);
    // The empty form, as it opens with no request out.
    urgentTimeDefaults(); resetUrgentChoices(); setUrgentServiceDropOpen(false);
    setUrgentPhotos([]); setUrgentNotes('');
  };

  // ✏️ עריכה: הבקשה נשלחה ואף נותן שירות עוד לא לקח אותה — הטופס נפתח עם מה
  // שנשלח, לתקן ולשלוח מחדש. כאן רק קוראים; הבקשה ממשיכה לחכות (urgentEditing).
  const handleEditUrgent = async () => {
    if (!urgentRequestId || urgentEditBusy.current) return;
    const id = urgentRequestId;
    urgentEditBusy.current = true;
    try {
      // As the listener last read it. The address is in the request's private half:
      // the form holds it only if it is the form that sent it. With no answer
      // nothing opens: a form on another address would be sent to that one.
      const last = lastUrgentRef.current?.id === id ? lastUrgentRef.current : null;
      const [sent, address] = await within(SAVE_WAIT_MS, Promise.all([
        last?.sent ?? getDoc(doc(db, 'urgentRequests', id)).then(d => d.data()),
        last?.address || getDoc(urgentDetailsRef(id)).then(d => String((d.data() as any)?.address ?? '')),
      ]));
      if (!urgentEditBusy.current) return;   // taken, over, or the window closed meanwhile
      // One sent before, that no answer came to, is still the same edit; so is one whose request is over, while that is looked into.
      if (!urgentEdit.current?.press && !urgentEdit.current?.heard) urgentEdit.current = { id, newId: newUrgentId(), form: '', presses: {}, press: '', known: '', open: true };
      urgentEdit.current.open = true;
      const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const tomorrow = israelNow();
      tomorrow.setDate(tomorrow.getDate() + 1);
      if (sent?.dateStr === ymd(israelNow())) setUrgentDate('today');
      else if (sent?.dateStr === ymd(tomorrow)) setUrgentDate('tomorrow');
      const hm = /^(\d{1,2}):(\d{2})$/.exec(String(sent?.startTime ?? ''));
      if (hm) setUrgentHour(Number(hm[1]) + (hm[2] === '30' ? 0.5 : 0));
      urgentEdit.current.at = { day: String(sent?.dateStr ?? ''), hour: hourOfTime(sent?.startTime) };
      urgentEdit.current.rung = urgentEditContext(id, sent).alerted.length > 0;
      urgentEdit.current.was = urgentOrder(address, sent?.maxPrice, String(sent?.serviceType ?? '').split(' + ').filter(Boolean));
      fillUrgentForm(sent, address, true);
      setUrgentFoundName('');
      setUrgentTried(false);
      setUrgentEditing(true);
    } catch (err) {
      logError('home:editUrgent', err);
      const why = notSavedText(err);
      Alert.alert('', why ? trNow(why) : ((t as any).errGeneric ?? 'שגיאה — נסה שוב'));
    } finally {
      urgentEditBusy.current = false;
    }
  };

  const handleCancelUrgent = async () => {
    if (!urgentRequestId) return;
    // An ✏️ sent with no answer: called off too, whatever became of it.
    const sent = urgentEdit.current?.press ? { ...urgentEdit.current } : null;
    if (sent) urgentEdit.current!.press = 'off';
    try {
      for (const id of new Set([urgentRequestId, ...(sent ? [sent.id, sent.newId] : [])])) await cancelOwnUrgentRequest(id);
    } catch (err: any) {
      // Not known to be off: what became of that ✏️ still counts.
      if (sent && urgentEdit.current?.press === 'off') {
        urgentEdit.current.press = sent.press;
        if (urgentEdit.current.heard) void findUrgentSent(urgentEdit.current);
      }
      if (err?.message === 'URGENT_TAKEN') {
        Alert.alert('', (t as any).urgentCancelTakenMsg ?? 'נותן שירות כבר לקח את הבקשה. אפשר לבטל את ההזמנה מהפרופיל.');
        return;
      }
      // בלי רשת הבקשה עדיין בחוץ — לא להעמיד פנים שבוטלה.
      logError('home:urgentCancel', err);
      const why = notSavedText(err);
      Alert.alert(why ? '' : t.error, why ? trNow(why) : (t as any).errGeneric ?? 'שגיאה — נסה שוב');
      return;
    }
    urgentEdit.current = null;
    setUrgentWaiting(false);
    setUrgentRequestId(null);
    setUrgentFoundName('');
    urgentTimeDefaults(); resetUrgentChoices();
    setUrgentOpen(false);   // בוטלה — חזרה למסך הראשי, כמו באתר
  };

  // ── פופאפ אישור הזמנה ──────────────────────────────────────────────────────
  const [confirmedPopup,       setConfirmedPopup]       = useState<any>(null);
  const seenConfirmedRef = useRef<Set<string>>(new Set());

  // ── פופאפ ביטול ע"י המנקה (ללקוח) + פרסום מחדש ────────────────────────────
  const [cancelledPopup, setCancelledPopup] = useState<any>(null);
  // Bookings cancelled while another cancellation is on screen wait here, and
  // each gets its window in turn. `cur ?? next` dropped them until the next
  // launch (16.12.2026).
  const cancelledQueueRef = useRef<any[]>([]);
  // Two approvals close together — a regular cleaning and another booking, say:
  // the second waits its turn instead of being dropped while the first is up
  // (17.12.2026: "approved" for 23/12 never shown behind the one for 22/12).
  const confirmedQueueRef = useRef<any[]>([]);
  // Still worth telling when its turn comes? Kept current by the bookings
  // listener: one reposted or booked again meanwhile (another device) is not.
  const cancelledStillNewsRef = useRef<(b: any) => boolean>(() => true);
  const raiseCancelled = useCallback((b: any) => {
    if (!b?.id) return;
    // Visits of a regular cleaning she called off together (series_cancel):
    // one window for all of them (17.12.2026).
    if (b.seriesCancel) {
      const gid = `series:${b.seriesCancel}`;
      const add = (g: any) => (g.seriesGroup.some((v: any) => v.id === b.id) ? g : { ...g, seriesGroup: [...g.seriesGroup, b] });
      const queued = () => cancelledQueueRef.current.findIndex(x => x.id === gid);
      if (queued() >= 0) { cancelledQueueRef.current[queued()] = add(cancelledQueueRef.current[queued()]); return; }
      setCancelledPopup((cur: any) => {
        if (cur && cur.id === gid) return add(cur);
        // Looked for again here, not only above: the visits of one call-off
        // arrive in one go, and the updater that queued the first runs only
        // after the second was raised — which then found no group and was lost
        // (17.12.2026: "26/12" told, "2/1" never).
        const qi = queued();
        if (qi >= 0) { cancelledQueueRef.current[qi] = add(cancelledQueueRef.current[qi]); return cur; }
        const fresh = { id: gid, seriesGroup: [b], cleanerName: b.cleanerName, seriesId: b.seriesId };
        if (!cur) return fresh;
        cancelledQueueRef.current.push(fresh);
        return cur;
      });
      return;
    }
    setCancelledPopup((cur: any) => {
      if (!cur || cur.id === b.id) return cur ?? b;
      if (!cancelledQueueRef.current.some(x => x.id === b.id)) cancelledQueueRef.current.push(b);
      return cur;
    });
  }, []);
  useEffect(() => {
    if (cancelledPopup || !cancelledQueueRef.current.length) return;
    // A beat between two windows, so the first is gone before the next opens.
    const tm = setTimeout(() => {
      let next = cancelledQueueRef.current.shift();
      while (next && !cancelledStillNewsRef.current(next)) next = cancelledQueueRef.current.shift();
      if (!next) return;
      setCancelledPopup((cur: any) => {
        if (!cur) return next;
        // Another one got in first: this one waits its turn again, not lost.
        if (cur.id !== next.id && !cancelledQueueRef.current.some(x => x.id === next.id)) cancelledQueueRef.current.unshift(next);
        return cur;
      });
    }, 500);
    return () => clearTimeout(tm);
  }, [cancelledPopup]);
  // Board jobs the server put back after their provider gave them up (Ofek,
  // 16.12.2026), by the cancelled job's id: the new one's id, and whether it is
  // still waiting on the board for someone to take it.
  const [boardBack, setBoardBack] = useState<Record<string, { id: string; open: boolean }>>({});
  // Seen once dismissed, not once shown. Marking it when it appeared lost it for
  // good if the app closed over it or a second cancellation replaced it — and
  // this popup is the app's only repost button.
  // One or several at once: several calls in the same moment each read the list
  // before the others wrote it, and the ids they added were lost.
  const markCancelledSeen = (id?: string | string[]) => {
    const me = auth.currentUser?.uid;
    const add = (Array.isArray(id) ? id : [id]).filter((x): x is string => !!x);
    if (!me || !add.length) return;
    const key = `seen_cancelled_${me}`;
    SecureStore.getItemAsync(key)
      .then(raw => {
        let ids: string[] = [];
        try { ids = raw ? JSON.parse(raw) : []; } catch { ids = []; }
        const fresh = add.filter(x => !ids.includes(x));
        return fresh.length ? SecureStore.setItemAsync(key, JSON.stringify([...ids, ...fresh].slice(-200))) : undefined;
      })
      .catch(() => {});
  };
  // By id: an action that finishes after the client already moved on (OK
  // pressed while it ran) must not close the next window in line.
  const dropCancelled = (id?: string) => setCancelledPopup((cur: any) => (cur && id && cur.id !== id ? cur : null));
  // The server hears that it was read, and does not ring about it in the morning
  // (2.1.2027): once the window was open before him (below), and as it is closed —
  // by whichever button, "find me another provider" too.
  const readCancelled = (ids: any[]) => {
    markCancelledSeen(ids);
    const report = cancelReadReport(ids);
    if (report) void notify(report);
  };
  const closeCancelledPopup = () => {
    const id = cancelledPopup?.id;
    readCancelled(Array.isArray(cancelledPopup?.seriesGroup) ? cancelledPopup.seriesGroup.map((v: any) => v.id) : [id]);
    dropCancelled(id);
  };
  // The address of a direct or urgent booking is in private/details, and the
  // popup is fed a raw snapshot.
  useEffect(() => {
    const id = cancelledPopup?.id;
    if (!id || cancelledPopup?.address || cancelledPopup?.seriesGroup) return;
    let live = true;
    fetchBookingDetails(id)
      .then(d => { if (live && d?.address) setCancelledPopup((cur: any) => (cur && cur.id === id ? { ...cur, ...d } : cur)); })
      .catch(() => {});
    return () => { live = false; };
  }, [cancelledPopup]);
  // An urgent booking's request goes back out by itself when the cleaner walks
  // away (lib/urgentRelease) — a second write, a moment after the cancellation
  // that raised this popup. It is watched while the popup is up, so the popup
  // says "posted again" once that is so, and not before (lib/urgentRequest
  // urgentBackOut). The waiting card comes back with it: the request was out
  // again with nothing on this screen to show, cancel or ✏️ it by, while it
  // held its hours against any new request the client tried to send.
  const [cancelledRequest, setCancelledRequest] = useState<{ key: string; out: boolean | null } | null>(null);
  const cancelledReqId: string = cancelledPopup && bookingOrigin(cancelledPopup) === 'urgent'
    ? String(cancelledPopup.urgentRequestId || '') : '';
  // By booking as well as request: a request taken again and cancelled again
  // raises a second popup, and what was read for the first is not its answer.
  const cancelledKey = cancelledReqId ? `${cancelledPopup?.id ?? ''}|${cancelledReqId}` : '';
  useEffect(() => {
    if (!cancelledKey || !cancelledReqId) return;
    const unsub = onSnapshot(
      doc(db, 'urgentRequests', cancelledReqId),
      snap => {
        const out = urgentBackOut(snap.exists() ? (snap.data() as any) : null);
        setCancelledRequest({ key: cancelledKey, out });
        // Not over a request already on screen, one being sent, or an ✏️ sent
        // with no answer yet.
        if (out === true && !urgentUnsubRef.current && !urgentSendingNow.current && !urgentEdit.current) {
          setUrgentFoundName('');   // the cleaner it named has just walked away
          setUrgentRequestId(cancelledReqId);
          setUrgentWaiting(true);
          watchUrgentRequest(cancelledReqId);
        }
      },
      err => {
        // Refused: the request is gone (the rules read a document that is not
        // there as a refusal). Nothing is out, then.
        logError('home:cancelledRequest', err);
        setCancelledRequest({ key: cancelledKey, out: false });
      },
    );
    return () => unsub();
    // watchUrgentRequest reads only refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cancelledKey, cancelledReqId]);
  const cancelledOut = cancelledRequest && cancelledRequest.key === cancelledKey ? cancelledRequest.out : undefined;
  const cancelledKind = cancelledNotice(cancelledPopup, cancelledOut, !!(cancelledPopup && boardBack[cancelledPopup.id]));
  // Back out by itself (a board job the server put back, or an urgent request
  // out again): said in a box of its own, not in this grey line (Ofek, 16.12.2026).
  const cancelledBack = cancelledKind === 'reposted';
  const cancelledBackEntry = cancelledPopup ? boardBack[cancelledPopup.id] : undefined;
  // A regular cleaning taken off the board and ended before its first visit: it is
  // back there whole, so there is nothing to post a visit at a time (24.12.2026).
  const seriesBack = Array.isArray(cancelledPopup?.seriesGroup) && cancelledPopup.seriesGroup.some((v: any) => !!boardBack[v.id]);
  const cancelledUrgentOut = cancelledBack && !!cancelledReqId && cancelledOut === true;
  // In the quiet hours the note of the form is said of it too (lib/urgentNight).
  const cancelledNight = cancelledUrgentOut
    ? quietNoteKey({ dateStr: String(cancelledPopup.bookingDate ?? ''), startTime: cancelledPopup.startTime }, israelNow(new Date(nowMs))) : null;
  const canCancelPosting = cancelledBack && (!!cancelledBackEntry?.open || cancelledUrgentOut);
  // The management called it off, not the provider (24.12.2026): said so.
  const cancelledByAdmin = cancelledPopup?.cancelledBy === 'admin'
    || (Array.isArray(cancelledPopup?.seriesGroup) && cancelledPopup.seriesGroup.some((v: any) => v.cancelledBy === 'admin'));
  const cancelledAdminTitle = trNow('cancelledByMgmt', { name: cancelledPopup?.cleanerName ? ` — ${cancelledPopup.cleanerName}` : '' });
  // …and with nothing to post again (an urgent booking whose request is over),
  // the way to book somebody else is the form for another time. As on the website.
  const bookOther = !blocked && cancelledByAdmin && !!cancelledPopup && !cancelledPopup.seriesGroup && !cancelledBack && !canRepost(cancelledPopup);
  const cancelledSub = (() => {
    const tt = t as any;
    const notice = cancelledKind;
    if (blocked) return '';
    if (cancelledByAdmin) return notice === 'repost' || notice === 'replace' ? trNow('replaceExplain') : '';
    if (notice === 'repost') return tt.bookingCancelledPopupSub ?? 'נותן השירות ביטל את ההזמנה. אפשר לפרסם אותה מחדש ונותני שירות אחרים באזור יוכלו לקחת אותה.';
    // A direct booking: it can go on the board too, at the client's press, and
    // the sentence says what shows there (lib/bookingOrigin canRepost).
    if (notice === 'replace') return declinedByCleaner(cancelledPopup)
      ? (tt.bookingRejectedPopupReplace ?? 'נותן השירות דחה את ההזמנה. אפשר לפרסם אותה לנותני שירות אחרים באזור לאותה שעה. מהכתובת רואים בלוח רק את העיר — את הכתובת המלאה יקבל רק מי שייקח את העבודה.')
      : (tt.bookingCancelledPopupReplace ?? 'נותן השירות ביטל את ההזמנה. אפשר לפרסם אותה לנותני שירות אחרים באזור לאותה שעה. מהכתובת רואים בלוח רק את העיר — את הכתובת המלאה יקבל רק מי שייקח את העבודה.');
    // Turned down before it was ever approved: "declined", not "cancelled"
    // (lib/bookingActions declinedByCleaner). A board job is never here — a
    // pending one goes back to the board instead of ending.
    if (declinedByCleaner(cancelledPopup)) {
      if (notice === 'reposted') return tt.bookingRejectedPopupBase ?? 'נותן השירות דחה את ההזמנה.';
      if (notice === 'plain') return tt.bookingRejectedPopupPlain ?? 'נותן השירות דחה את ההזמנה. אפשר להזמין נותן שירות אחר.';
      return tt.bookingRejectedPopupBase ?? 'נותן השירות דחה את ההזמנה.';
    }
    if (notice === 'reposted') return tt.bookingCancelledPopupBase ?? 'נותן השירות ביטל את ההזמנה.';
    if (notice === 'plain') return tt.bookingCancelledPopupPlain ?? 'נותן השירות ביטל את ההזמנה. אפשר להזמין נותן שירות אחר.';
    return tt.bookingCancelledPopupBase ?? 'נותן השירות ביטל את ההזמנה.';
  })();
  const [reposting, setReposting] = useState(false);
  const seenCancelledRef = useRef<Set<string>>(new Set());
  // The job the server put back, taken down at the client's word — while no
  // provider has taken it, and in a transaction, as their own posted jobs are.
  const [removingBack, setRemovingBack] = useState(false);
  // "Cancel posting" (Ofek, 16.12.2026): the copy the server put back on the
  // board, or the urgent request that went back out — while nobody has taken
  // it. The calendar needs nothing here: the cancelled booking's event went
  // when it was cancelled (_layout), and the new one never had one.
  const removeBoardBack = async () => {
    const back = cancelledPopup ? boardBack[cancelledPopup.id] : undefined;
    if (removingBack || !(back?.open || cancelledUrgentOut)) return;
    setRemovingBack(true);
    try {
      if (back?.open) {
        await removeOwnOpenJob(back.id);
      } else {
        const reqId = String(cancelledReqId);
        await cancelOwnUrgentRequest(reqId);
        if (urgentRequestId === reqId) { setUrgentWaiting(false); setUrgentRequestId(null); setUrgentFoundName(''); }
      }
      // Done is done: back to the home screen, no "cancelled — OK" on top
      // (Ofek, 16.12.2026).
      closeCancelledPopup();
    } catch (err: any) {
      if (err?.message === 'JOB_TAKEN') {
        Alert.alert('', (t as any).jobEditTakenMsg ?? 'נותן שירות כבר לקח את העבודה. אפשר לבטל אותה מהפרופיל.');
      } else if (err?.message === 'URGENT_TAKEN') {
        Alert.alert('', (t as any).urgentCancelTakenMsg ?? 'נותן שירות כבר לקח את הבקשה. אפשר לבטל את ההזמנה מהפרופיל.');
      } else {
        logError('home:removeBoardBack', err);
        const why = notSavedText(err);
        Alert.alert(why ? '' : t.error, why ? trNow(why) : (t as any).errGeneric ?? 'שגיאה — נסה שוב');
      }
    } finally {
      setRemovingBack(false);
    }
  };

  // Visits of a regular cleaning she called off together: each still ahead goes
  // up on the board as a job of its own, with one answer for all (17.12.2026).
  const repostSeriesGroup = async (g: any) => {
    if (reposting || !Array.isArray(g?.seriesGroup)) return;
    setReposting(true);
    const uid = auth.currentUser?.uid || '';
    let posted = 0;
    let failed = 0;
    try {
      // By date: the first visit is the one the server puts back, with all of them in it.
      for (const v0 of [...g.seriesGroup].sort((a: any, b: any) => String(a.bookingDate).localeCompare(String(b.bookingDate)))) {
        const when = startDateOf(v0);
        if (!when || when.getTime() <= Date.now()) continue;
        if ((await clashingRequests(uid, String(v0.bookingDate), String(v0.startTime), Number(v0.hours) || 2, [repostCopyId(String(v0.id))])).length) continue;
        try {
          const v = v0.address ? v0 : { ...v0, ...(await readBookingDetails(v0.id)) };
          // Put back by the server already: nothing to post. By the press before this one: posted.
          if (await writeRepost(v, uid) !== 'server') posted++;
          // Back whole, a moment ago: none of its visits is posted beside it.
          else if (v0.seriesCancelAll === true) break;
        } catch (err) {
          failed++;
          logError('home:repostSeries', err);
          // No connection: the window stays, and the next press goes on from here.
          const why = notSavedText(err);
          if (why) { Alert.alert('', trNow(why)); return; }
        }
      }
      // None of them went up: the window stays, to press again (the website's as well).
      if (failed && !posted) { Alert.alert(t.error, (t as any).repostErrMsg ?? 'הפרסום מחדש נכשל — נסה/י שוב'); return; }
      readCancelled(g.seriesGroup.map((v: any) => v.id));
      dropCancelled(g.id);
      if (posted) Alert.alert('', (t as any).replaceOkMsg ?? 'ההזמנה פורסמה — נותני שירות באזור שלך יראו אותה');
    } finally {
      setReposting(false);
    }
  };

  /**
   * פרסום מחדש של הזמנה שבוטלה — נפתחת כעבודה פתוחה שכל מנקה מתאים יכול לקחת,
   * עם אותם פרטים בדיוק. עדיף על "בחר מנקה אחר" כי הלקוח כבר נשאר בלי מנקה
   * ורוצה שמישהו ייקח את זה, לא לחפש מחדש.
   */
  const repostCancelledBooking = async (b: any) => {
    // הנעילה לפני כל await: הבדיקה ישבה אחרי קריאת הפרטים, והקשה כפולה מהירה
    // עברה את שתיהן ופרסמה את העבודה פעמיים.
    if (reposting) return;
    setReposting(true);
    try {
      // The same writing as from the booking's own card in the profile (lib/repostJob).
      const got = await repostJob(b);
      // Put back by the server a moment before: the window says "posted again" by itself.
      if (got === 'server') return;
      if (got !== 'posted' && got !== 'passed') { Alert.alert('', clashText(got)); return; }
      readCancelled([b?.id]);
      dropCancelled(b?.id);
      // אם השעה כבר עברה אין טעם לפרסם — הלקוח יבחר מועד חדש בעצמו, ב"ניקיון בזמן שלך".
      if (got === 'passed') { void openSameJob(b); return; }
      // "Again" only of a job that was on the board before (lib/bookingOrigin).
      Alert.alert('', bookingOrigin(b) === 'direct'
        ? ((t as any).replaceOkMsg ?? 'ההזמנה פורסמה — נותני שירות באזור שלך יראו אותה')
        : ((t as any).repostOkMsg ?? 'ההזמנה פורסמה מחדש — נותני שירות באזור שלך יראו אותה'));
    } catch (err) {
      logError('home:repost', err);
      const why = notSavedText(err);
      Alert.alert(why ? '' : t.error, why ? trNow(why) : (t as any).repostErrMsg ?? 'הפרסום מחדש נכשל — נסה/י שוב');
    } finally {
      setReposting(false);
    }
  };

  // ── The client's own cleanings: the banner, paying and rating (Ofek, 23.12.2026) ──
  // blockedUntilReview, the admin's: over the whole screen until a job is rated.
  const [isBlocked,            setIsBlocked]            = useState(false);
  // The job the rating window is about (lib/RateWindow), and how it came: by
  // itself once each entry, or asked for — the push, the banner, the block.
  const [pendingReviewBooking, setPendingReviewBooking] = useState<any>(null);
  const [showMandatoryReview,  setShowMandatoryReview]  = useState(false);
  const [rateAsked,            setRateAsked]            = useState(false);
  // A push asked for the rating of this booking (lib/rateAsk): read again first.
  const [rateAskId, setRateAskId] = useState('');
  // The same at once, not on the next render: the window that opens by itself
  // looks here, and so does the first visit's help.
  const rateAskWaits = useRef(false);
  const rateAskSeen  = useRef(false);
  // The job being paid (lib/PaySheet).
  const [payFor, setPayFor] = useState<any>(null);
  // His bookings as they are now, for the banner. Null until they have arrived.
  const [clientDocs, setClientDocs] = useState<any[] | null>(null);
  // One reading of the clock for everything the banner works out.
  const minute = React.useMemo(() => new Date(nowMs), [nowMs]);

  // "Book her again?" once a job is rated 4–5 stars and nothing is booked with
  // her yet (lib/retention shouldOfferRebook). Ofek, 18.11.2026: after a good
  // first cleaning the two used to carry on privately, and nothing here asked.
  const [rebookOffer, setRebookOffer] = useState<any>(null);
  const rebookOfferBusy = useRef(false);
  // Which offer is on screen, read again after the wait below: "not now"
  // pressed while the details loaded must not open the form after all.
  const rebookOfferIdRef = useRef('');
  useEffect(() => { rebookOfferIdRef.current = rebookOffer?.id || ''; }, [rebookOffer]);
  // The client's bookings as the live listener last saw them. myBookings is
  // read once at sign-in and the listener only refreshes rows already in it,
  // so a next weekly visit written since (lib/endJob) or a booking made on the
  // website was missing — and the offer asked to book what was booked already.
  const clientDocsRef = useRef<any[]>([]);
  // The same road as "book again" from the past-bookings list (QuickRebookModal
  // handleRebook): her card from the list, the street from the private half.
  // `wanted`: still asked for once her details were read.
  const bookAgain = async (b: any, wanted: () => boolean) => {
    if (!b || rebookOfferBusy.current) return;
    const cleaner = realCleaners.find((c: any) => c.id === b.cleanerId || c.uid === b.cleanerId);
    if (!cleaner) {
      setRebookOffer(null);
      Alert.alert('', realCleaners.length > 0 ? t.cleanerNotFound : t.rebookLoadError);
      return;
    }
    if (blockWith(b.cleanerId) !== 'none') { setRebookOffer(null); Alert.alert('', trNow('bookBlockedPair')); return; }
    rebookOfferBusy.current = true;
    try {
      const details = await storedDetails(b.id);
      if (!wanted()) return;
      setRebookOffer(null);
      // Opened while this window was still closing, iOS refused the booking
      // sheet and every "book" button stayed dead (review, 13.12.2026). In its
      // turn: beside a cancellation's window the whole screen did (31.12.2026).
      openInTurn(() => {
        // As text (lib/docShape): a series' next visit carries details its provider copied in.
        // Only now, with her form: set before it, and let go with the drawer opened meanwhile,
        // it filled the form of the next provider he pressed (31.12.2026).
        setPrebookData({ ...b, ...details }); setBookingPreset(null); setBooking(cleaner);
      });
    } catch (err) {
      logError('home:rebookOffer', err);
      Alert.alert('', t.rebookLoadError);
    } finally {
      rebookOfferBusy.current = false;
    }
  };
  const acceptRebookOffer = () => { const b = rebookOffer; void bookAgain(b, () => rebookOfferIdRef.current === b?.id); };
  // "Yes" to the same question over the bookings (app/profile.tsx, lib/rebookAsk):
  // taken when this screen comes to the front, and opened once the providers are
  // here and no gate is up. The website's is /home?rebook=<id>.
  const [rebookAskId, setRebookAskId] = useState('');
  useFocusEffect(useCallback(() => {
    if (visitor || myRole !== 'client') return;
    const id = takeRebookAsk(Date.now());
    if (!id) return;
    cameForElse.current = true;
    setRebookAskId(id);
  }, [visitor, myRole]));
  useEffect(() => {
    if (!rebookAskId || !cleanersLoaded || screenCovered) return;
    const uid = auth.currentUser?.uid ?? '';
    let alive = true;
    getDoc(doc(db, 'bookings', rebookAskId)).then(snap => {
      if (!alive) return;
      setRebookAskId('');
      const b: any = snap.exists() ? { ...shapeJob(snap.data()), id: snap.id } : null;
      if (b && uid && b.clientUid === uid && auth.currentUser?.uid === uid) void bookAgain(b, () => true);
    }).catch(err => {
      if (!alive) return;
      setRebookAskId('');
      logError('home:rebookAsk', err);
      Alert.alert('', t.rebookLoadError);
    });
    return () => { alive = false; };
    // Once per ask, with the providers of that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rebookAskId, cleanersLoaded, screenCovered]);

  // ── Toast ──────────────────────────────────────────────────────────────────
  const [toastMsg,     setToastMsg]     = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [toastType,    setToastType]    = useState<'success' | 'error' | 'info'>('success');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastMsg(msg); setToastType(type); setToastVisible(true);
    toastTimer.current = setTimeout(() => setToastVisible(false), 2800);
  };
  // "The time to approve has passed, and the job went back to the board": once,
  // and by the screen that is in front — the profile says its own.
  const [heldNote, setHeldNote] = useState(false);
  useEffect(() => {
    if (!heldNote) return;
    const id = setTimeout(() => { setHeldNote(false); if (homeFocused) showToast(trNow('heldReleased'), 'info'); }, 0);
    return () => clearTimeout(id);
  }, [heldNote, homeFocused]);

  const handleSendReport = async () => {
    if (!reportDesc.trim()) return;
    setReportSending(true);
    try {
      const report = await sendOrSay(addDoc(collection(db, 'reports'), {
        type: reportType,
        target: reportTarget.trim(),
        description: reportDesc.trim(),
        reportedBy: auth.currentUser?.uid || '',
        createdAt: new Date().toISOString(),
      }));
      // The admins' phones ring; the report is saved either way (24.12.2026).
      void notify({ event: 'report_filed', reportId: report.id });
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


  // מנקים אמיתיים ראשונים, ואחריהם 200 בוטים מפוזרים בכל הערים.
  // "זמין עכשיו" ו"בתוך שעות העבודה" מחושבים כאן מחדש בכל דקה (nowMs), לכל
  // הרשימה — כמו ה-live memo באתר. onSnapshot נורה רק כשמסמך משתנה, לא כשהזמן
  // עובר: עבודה שהסתיימה ב-12:00 השאירה את הכרטיס מעומעם ובלי כפתור הזמנה עד
  // שמשהו אחר רענן את הרשימה. כך הנקודה, העמעום, הכפתור, הסינון והמיון רואים
  // את אותה תשובה.
  const demoOn = demoCleanersEnabled();
  const ALL_CLEANERS = React.useMemo(() => {
    // The visitor's list as the server gave it: its green dot is the server's
    // (worked out again here from an empty week, every dot would be on), and no
    // demo cards — their ratings are invented.
    if (visitor) return pub.cleaners;
    const at = new Date(nowMs);
    return [
      ...realCleaners.filter(r => !blockedPeople.has(r.id) && !CLEANERS.some(c => c.id === r.id)),
      ...getBots(),
    ].map(c => liveCleaner(c, at));
    // demoOn: the demo list switches on/off with the flag, as it did before.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realCleaners, nowMs, demoOn, visitor, pub.cleaners, blockedPeople]);

  // ── Search autocomplete ────────────────────────────────────────────────────
  const handleSearchChange = (text: string) => {
    setSearch(text);
    setNotPlace('');
    if (text.length < 1) { setSearchSugg([]); setShowSearchSugg(false); return; }
    // One function for both products (lib/search searchHints, decision 7): towns,
    // providers, services. The providers in the shuffled order of the entry
    // (lib/displayOrder), so nobody is always the first of three; on a provider's
    // own board, nobody. Her list holds only herself, so she is offered every service.
    const shuffled = myRole === 'cleaner' ? [] : [...ALL_CLEANERS].sort((a: any, b: any) => rotationRank(String(a.id)) - rotationRank(String(b.id)));
    const combined = searchHints(text, {
      known: CITY_COORDS,
      unlisted: ALL_CLEANERS.map((c: any) => townShown(c.city)).filter((c: string) => !!c && !CITY_COORDS[c]),
      names: shuffled.map((c: any) => String(c.name || '')),
      services: myRole === 'cleaner' ? ALL_SERVICE_TYPES.map(x => x.key) : ALL_CLEANERS.flatMap((c: any) => (Array.isArray(c.types) ? c.types.map(String) : [])),
      townName: (c) => cityOf(t, c),
      serviceName: (x) => String((t.types as any)?.[x] || ''),
    });
    setSearchSugg(combined);
    setShowSearchSugg(combined.length > 0);
  };

  // ── פילטר ראשי ──────────────────────────────────────────────────────────────
  let filtered = [...ALL_CLEANERS];

  // 1. חיפוש חופשי — שם / עיר / סוג שירות (עדיפות ראשונה)
  //
  // עיר חופשה רק לפי הטקסט בשדה העיר של המנקה, ולכן עם כל המנקים האמיתיים
  // רשומים בחריש, חיפוש חדרה — עשרה ק"מ משם — החזיר רשימה ריקה. עכשיו חיפוש
  // שהוא שם של עיר מחזיר גם את מי שנוסע/ת אליה בטווח שהגדיר/ה. אותו כלל כמו
  // באתר, מקובץ משותף: lib/search.
  //
  // העיר מזוהה ב-resolvePlace: עם מקף או בלי, קרית/קריית, בשפה שנבחרה, ותחילת
  // שם ("חדר" → חדרה). קודם רק מפתח עברי מדויק נחשב עיר, אז "Hadera" או
  // "תל-אביב" חזרו ריקים. חלקי נחשב עיר רק אם הטקסט אינו גם שם של מנקה.
  const searchQ = search.trim();
  const cityNameOf = (c: string) => String((t.cities as any)?.[c] || '');
  const distKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => getDistanceKm(a.lat, a.lng, b.lat, b.lng);
  // A region's centre is a guess, not a place (isRegionGuess, lib/jobUtils): a
  // provider in a town the table does not list was "placed" there, 36 km from
  // Netanya, and hidden. One with no place is not hidden.
  // לחיפוש: גם שם העיר והשירותים בשפה שנבחרה, וה-types של האפליקציה כ-services.
  // The town on its own, so that it is read by any of its names (lib/search textMatches).
  const asSearchable = (c: any) => ({
    name: c.name,
    city: c.city,
    workAreas: [...(Array.isArray(c.workAreas) ? c.workAreas : []), cityOf(t, c.city)].filter(Boolean),
    services: (Array.isArray(c.types) ? c.types : []).flatMap((tp: string) => [tp, t.types[tp]].filter(Boolean)),
    lat: isRegionGuess(c) ? undefined : c.lat,
    lng: isRegionGuess(c) ? undefined : c.lng,
    maxDistance: c.maxDistance,
  });
  const nameHit = !!searchQ && ALL_CLEANERS.some(c => String(c.name || '').toLowerCase().includes(searchQ.toLowerCase()));
  // A town the table does not list, once it was asked for (below, by townsAsked).
  const searchPlace = searchQ === notPlace ? null : searchPlaceOf(searchQ, lang, cityNameOf, !nameHit) ?? (nameHit ? null : townPoint(searchQ));
  // מי מהנשארים אומר/ת את הטקסט בעצמו/ה — הם ראשונים במיון.
  const searchTextHit = new Set<any>();
  if (searchQ) {
    const kept = searchCleaners(filtered, searchQ, searchPlace, asSearchable, distKm);
    kept.forEach(k => { if (k.textHit) searchTextHit.add(k.item); });
    filtered = kept.map(k => k.item);
  }

  // 2. אזור (טאב) — מתעלמים ממנו כשמחפשים/מסננים לפי עיר (אחרת העיר "נעלמת" מהאזור)
  if (region !== 'all' && !search.trim() && !filterCity.trim()) {
    filtered = filtered.filter(c => {
      if (c.isReal) return true; // מנקים אמיתיים תמיד מוצגים, בכל לשונית אזור
      const cr = String(c.region || '');
      const ca = Array.isArray(c.workAreas) ? c.workAreas : [];
      return cr === region || ca.includes(region);
    });
  }

  // 3. עיר ממודאל (עצמאי מהאזור) — אותו כלל כמו החיפוש: מי שגר/ה שם או
  // נוסע/ת לשם. בטקסט בלבד, סינון לחדרה עם כל המנקים בחריש החזיר ריק.
  const filterQ = filterCity.trim();
  const filterPlace = filterQ ? resolvePlace(filterQ, CITY_COORDS, cityNameOf, true) ?? townPoint(filterQ) : null;
  if (filterQ) filtered = searchCleaners(filtered, filterQ, filterPlace, asSearchable, distKm).map(k => k.item);

  // 5. מחיר מקסימלי
  if (filterMaxPrice < 999) {
    // המחיר הכללי, בלי קשר לסוג שנבחר (אופק, 5.11.2026) — המחיר לפי סוג הוא
    // להזמנה עצמה, בטופס שנפתח מהכרטיס.
    // One with no price at all is within none (lib/providerPrice): she came first, at ₪0.
    filtered = filtered.filter(c => withinMaxPrice(c, filterMaxPrice));
  }

  // 6. דירוג מינימלי
  if (filterMinRating > 0) {
    filtered = filtered.filter(c => Number(c.rating || 0) >= filterMinRating);
  }

  // 7. זמינים בלבד — "free right now", which says nothing about the day and
  // hour chosen on the "when" card: step 10 decides that (21.12.2026).
  if (filterAvailOnly && !whenOn) {
    filtered = filtered.filter(c => !!c.available);
  }

  // 8. סוגי שירות
  if (filterTypes.length > 0) {
    filtered = filtered.filter(c =>
      filterTypes.some(ft => (Array.isArray(c.types) ? c.types : []).includes(ft))
    );
  }

  // 9. התפנה מקום השבוע — only who put up room this week (lib/freeSlots). Not
  // with a day chosen: an opening at another time does not matter then.
  if (freeOnly && !whenOn) {
    filtered = filtered.filter((c: any) => (c.freeActive?.length ?? 0) > 0);
  }

  // 10. A day and hour chosen on the "when" card (21.12.2026): only who is free
  // for all of it. For today, her own switch on (the stored flag — not "available right
  // now", which is about this minute; lib/orderFacts offOn); that weekday and those hours inside her
  // working day, or no hours set at all (those come after); nothing booked or
  // waiting for her then; and the client inside the distance she travels, when
  // both places are known — a region guess is no place, as in the search. No
  // falling back to the whole country when nobody fits: the card says so. Past
  // the last hour of a direct booking there is no list, only the request.
  // Free then: her switch when it is today, her hours and nothing booked or waiting
  // (signed in); the server's answer (a visitor — by hours and switch alone, as on the
  // website). Also asked by the resume after signing in (actOnIntent).
  const whenDay = whenPick ? dateOfYmd(whenPick.ymd) : null;
  const whenS0 = whenHour * 60;
  const whenFreeVerdict = (c: any, len = whenLen): 'ok' | 'unset' | null => {
    if (!whenPick || !whenDay) return null;
    if (visitor) {
      const fr = pubFree.value;
      if (!fr || !fr.free.has(String(c.id))) return null;
      return fr.noHours.has(String(c.id)) ? 'unset' : 'ok';
    }
    if (offOn(c, whenPick.ymd, whenTodayYmd)) return null;
    const v = workingHoursVerdict(c.availability, whenDay.getDay(), whenHour, len, c.availabilitySet === true).verdict;
    if (v !== 'ok' && v !== 'unset') return null;
    // No hours of her own: the booking form offers 07:00 to 20:00 then.
    if (v === 'unset' && whenHour < 7) return null;
    const held = [
      ...(Array.isArray(c.busySlots) ? c.busySlots : []),
      ...(Array.isArray(c.pendingSlots) ? c.pendingSlots : []),
    ];
    if (busyWindowsOn(held, whenPick.ymd).some(b => whenS0 < b.e && whenS0 + len * 60 > b.s)) return null;
    return v;
  };
  // Her reach is measured from the phone only when no place is searched or
  // filtered: a search for another town (or a provider by name) is that town
  // — the list below skips its distance cut then too (review, 21.12.2026).
  const withinReachNow = (c: any): boolean => {
    if (userCoords && !search.trim() && !filterCity.trim() && typeof c.lat === 'number' && typeof c.lng === 'number' && !isRegionGuess(c)) {
      const reach = Number(c.maxDistance) > 0 ? Number(c.maxDistance) : NEARBY_KM;
      if (getDistanceKm(userCoords.lat, userCoords.lng, c.lat, c.lng) > reach) return false;
    }
    return true;
  };
  const whenNoHours = new Set<any>();
  if (whenOn && whenPick) {
    filtered = whenLate ? [] : filtered.filter((c: any) => {
      const v = whenFreeVerdict(c);
      if (!v || !withinReachNow(c)) return false;
      if (v === 'unset') whenNoHours.add(c);
      return true;
    });
  }

  // המפה והרשימה מציגות את כל המנקים (בכל הארץ), הקרובים ראשונים, כמו באתר. הרשימה
  // נחתכה ל-30 ק"מ, ומי שגר/ה רחוק יותר לא נראה/תה בה בכלל (24.12.2026).
  const mapFiltered = filtered;

  // ── סדר התצוגה ─────────────────────────────────────────────────────────────
  // Everyone changes place at every entry: lib/displayOrder (decision 17). Here and
  // not in the listener, because where the client is, is known only here. Her
  // switch, and whether she reaches him, as first known in this entry: the list is
  // built again at every drawing, and nothing moves under a finger.
  {
    // A cleaner cancelled on him and she has room in those very hours, near
    // him (Ofek, 21.11.2026): she comes first. Not with a day chosen: her room
    // is at another time (21.12.2026). From his own home, whatever he searched;
    // nor one placed only by the middle of her region: that is no place (24.12.2026).
    const nearHim = (c: any) => !userCoords || typeof c.lat !== 'number' || typeof c.lng !== 'number'
      || (!isRegionGuess(c) && getDistanceKm(userCoords.lat, userCoords.lng, c.lat, c.lng) <= NEARBY_KM);
    const rescues = new Set(myRole === 'client' && cancelledWins.length && !whenOn
      ? filtered.filter(c => nearHim(c) && freeMeetsCancelled(c.freeActive, cancelledWins, String(c.id)))
      : []);
    // All of them, and not only whom the filters left: one hidden now was still here.
    const held = new Map(ALL_CLEANERS.map((c: any) => [c.id, holdOff(String(c.id), ('availableFlag' in c ? c.availableFlag : c.available) === false)]));
    // A place that was searched or filtered keeps only those who reach it.
    const anywhere = !orderFrom || !!searchPlace || !!filterQ;
    // Another day is chosen: her switch says nothing of it (lib/orderFacts offOn).
    const otherDay = whenOn && whenPick?.ymd !== whenTodayYmd;
    const key = new Map(filtered.map((c: any) => [c, {
      id: String(c.id), ...held.get(c.id), ...(otherDay ? { off: false } : {}), rescue: rescues.has(c), textHit: searchTextHit.has(c), noHours: whenNoHours.has(c),
      reaches: anywhere || holdReach(String(c.id), orderFrom, () => servesPlace(asSearchable(c), orderFrom, distKm)),
    }]));
    filtered = [...filtered].sort((x, y) => compareCleaners(key.get(x)!, key.get(y)!));
  }

  // A town was typed that the table does not list, and the list came out empty:
  // where it is, is asked for after a pause, once (lib/townPoints, 24.12.2026).
  // Until it is found, or when it is not, the empty list and its reasons stay.
  const townsAsked = myRole !== 'cleaner' && !whenLate && filtered.length === 0 && ALL_CLEANERS.length > 0
    ? [searchPlace || nameHit || searchQ === notPlace ? '' : searchQ, filterPlace ? '' : filterQ].filter(Boolean).join('\n') : '';
  useEffect(() => {
    if (!townsAsked) return;
    let on = true;
    const id = setTimeout(() => {
      for (const town of townsAsked.split('\n')) {
        void findTownPoint(town, MAP_HEADERS).then(at => {
          if (!at || !on) return;
          setTownsIn(n => n + 1);
          mapRef.current?.animateToRegion({ latitude: at.lat, longitude: at.lng, latitudeDelta: 0.18, longitudeDelta: 0.18 }, 650);
        });
      }
    }, 700);
    return () => { on = false; clearTimeout(id); };
  }, [townsAsked]);

  // Count active filters for badge
  const activeFilterCount = (filterMinRating > 0 ? 1 : 0) + (filterMaxPrice < 999 ? 1 : 0) + (filterAvailOnly ? 1 : 0) + filterTypes.length + (region !== 'all' ? 1 : 0) + (filterCity.trim() ? 1 : 0) + (freeOnly ? 1 : 0);

  // Providers of one town stand on one point, and only the top pin could be
  // tapped: fanned out around it (spreadStacked), on the map alone, for everybody
  // and not a visitor only (24.12.2026). The list keeps where they are.
  const pins: any[] = spreadStacked(myRole === 'cleaner' ? [] : mapFiltered, (c: any) => (typeof c.lat === 'number' && typeof c.lng === 'number' ? { lat: c.lat, lng: c.lng } : null))
    .map(p => (p.item.lat === p.lat && p.item.lng === p.lng ? p.item : { ...p.item, lat: p.lat, lng: p.lng }));
  const pinsRef = useRef<any[]>([]);
  useEffect(() => { pinsRef.current = pins; });

  useEffect(() => {
    if (!mapRef.current || !selected) return;
    // To the pin itself; one that is not on the map now, to where she is.
    const c = pinsRef.current.find((x: any) => x.id === selected)
      ?? (visitor ? pub.cleaners : [...CLEANERS, ...realCleaners]).find((x: any) => x.id === selected);
    if (c) mapRef.current.animateToRegion({ latitude: c.lat, longitude: c.lng, latitudeDelta: 0.05, longitudeDelta: 0.05 }, 600);
  }, [selected, realCleaners, visitor, pub.cleaners]);

  // A visitor's place is unknown (no location is asked on the way in), so the
  // map opens on the providers, once, as on the website — not on the whole
  // country, which on a phone's short map reaches Cairo. Never once the visitor
  // put the map somewhere (lib/publicData visitorMapStep); a pan or a pinch
  // counts too (onRegionChangeComplete below).
  const [mapReady, setMapReady] = useState(false);
  const visitorMapFitted = useRef(false);
  useEffect(() => {
    const step = visitorMapStep({
      visitor, fitted: visitorMapFitted.current, ready: mapReady && !!mapRef.current,
      moved: nearbyMode || !!search.trim() || !!filterCity.trim() || !!selected,
      pins: pub.cleaners,
    });
    if (step.latch) visitorMapFitted.current = true;
    if (step.region) mapRef.current?.animateToRegion(step.region, 0);
  }, [visitor, mapReady, pub.cleaners, nearbyMode, search, filterCity, selected]);

  // גלול לכרטיס הנבחר ברשימה
  useEffect(() => {
    if (!selected || !flatListRef.current) return;
    const idx = filtered.findIndex(x => x.id === selected);
    if (idx >= 0) {
      setTimeout(() => {
        scrollToCard(idx, 0);
      }, 100);
    }
  }, [selected]);

  useEffect(() => {
    // The town the list below is filtered by, for both roles (lib/jobUtils mapGoesTo).
    const at = mapGoesTo(search, searchPlace, nameHit || searchQ === notPlace, filtered, c => cityOf(t, c));
    if (at) mapRef.current?.animateToRegion({ latitude: at.lat, longitude: at.lng, latitudeDelta: 0.3, longitudeDelta: 0.3 }, 600);
  }, [search]);

  // Request location once on mount — auto-enable nearby mode
  // Silent when there is no fix: the map simply starts without "near me", and
  // the button below asks again when the user wants it.
  // Once no gate covers the screen: the system prompt opened above "verify
  // your email" (lib/screenCover).
  const locationAsked = useRef(false);
  const phoneFound = useRef(false);   // the phone's own position is in: the profile's no longer replaces it
  useEffect(() => {
    if (visitor) return;
    if (screenCovered || locationAsked.current) return;
    locationAsked.current = true;
    // No permission, or no fix: a client's distances are measured from the
    // address on the profile, as on the website — a provider at the other end of
    // the country was offered as free, with no distance beside her. Nothing on
    // the profile places it: no distance, as before; never a guess.
    const fromProfile = async () => {
      const uid = auth.currentUser?.uid;
      const me = uid ? await fetchOwnProfile(uid) : null;
      if (!me || me.role === 'cleaner') return;
      const ask = homeAsk(me, CITY_COORDS);
      const at = ask && await ownPlace({ ...ask, headers: { 'User-Agent': 'A&M CleanApp/1.0' } });
      if (!phoneFound.current) orderFound(at ?? null);
      if (!at || auth.currentUser?.uid !== uid || phoneFound.current) return;
      setCoordsAreHome(true);
      setUserCoords(at);
      setNearbyMode(true);
    };
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        const coords = status === 'granted' ? await devicePosition() : null;
        if (!coords) { await fromProfile(); return; }
        phoneFound.current = true;
        orderFound(coords);
        setCoordsAreHome(false);
        setUserCoords(coords);
        setNearbyMode(true);
        // אפשר לסמן להצטלם פעם אחת, ואז לכבות tracking לחיסכון בביצועים
        setDotTracks(true);
        setTimeout(() => setDotTracks(false), 2500);
      } catch (err) { logError('home:initialLocation', err); }
    })();
  }, [screenCovered, visitor]);

  // חזרה למיקום המשתמש (כפתור צף על המפה)
  const handleRecenter = async () => {
    // A visitor is told one thing whatever went wrong, and where to go instead (the website's).
    const guestBlocked = () => Alert.alert('', (t as any).locationBlockedGuest ?? 'לא הצלחנו לאתר את המיקום. אפשר לחפש עיר בשורת החיפוש');
    try {
      // The home address is not where the phone is: that is asked for here.
      let coords = coordsAreHome ? null : userCoords;
      if (!coords) {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') { if (visitor) guestBlocked(); else Alert.alert(t.error, t.locationPermDenied); return; }
        coords = await devicePosition();
        if (!coords) { if (visitor) guestBlocked(); else alertNoPosition(t); return; }
        phoneFound.current = true;
        setCoordsAreHome(false);
        setUserCoords(coords);
      }
      orderMoved(coords);
      setNearbyMode(true);
      mapRef.current?.animateToRegion(
        { latitude: coords.lat, longitude: coords.lng, latitudeDelta: 0.5, longitudeDelta: 0.58 },
        600,
      );
    } catch (_) { if (visitor) guestBlocked(); else Alert.alert(t.error, t.locationError); }
  };
  // The phone may look for its place for a quarter of a minute: the button says so (31.12.2026).
  const [finding, setFinding] = useState(false);
  const pressRecenter = () => { setFinding(true); void handleRecenter().then(() => setFinding(false)); };

  // ביצועי מפה — אפשר מעקב סמנים לזמן קצר אחרי שינוי, ואז כבה (גלילה חלקה)
  useEffect(() => {
    setTracksMarkers(true);
    const id = setTimeout(() => setTracksMarkers(false), 1500);
    return () => clearTimeout(id);
  }, [region, nearbyMode, search, realCleaners.length, filterMinRating, filterMaxPrice, filterAvailOnly, filterTypes.length]);

  // Android navigation bar: dark buttons, to stay legible over the light UI.
  //
  // SDK 56 replaced setButtonStyleAsync/setBackgroundColorAsync with a single
  // synchronous setStyle. Note the inverted naming — 'light' means a LIGHT bar
  // with DARK content, which is what setButtonStyleAsync('dark') used to do.
  //
  // The bar's background colour (#F4F8FD) can no longer be set at all: Android
  // 15 draws the navigation bar edge-to-edge over the app, so the colour behind
  // it now comes from the screen itself rather than from this API.
  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setStyle('light');
    }
  }, []);

  // Load user data + my bookings from Firestore
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    // מנוי חי ולא קריאה חד-פעמית.
    //
    // הקריאה החד-פעמית רצה ברגע שמסך הבית עולה, ומסך הבית עולה ברגע שנוצר
    // חשבון ההזדהות — עוד לפני שההרשמה הספיקה לכתוב את מסמך הפרופיל. המסמך לא
    // נמצא, והקוד הסיק "לקוח". מנקה שזה עתה נרשמה קיבלה את המסך של לקוח, וזה
    // לא תוקן לעולם כי אף אחד לא קרא שוב.
    //
    // מסמך שעדיין לא קיים אינו "לקוח" — הוא תשובה שטרם הגיעה. עכשיו מחכים לו,
    // והתפקיד נקבע כשהוא באמת נכתב.
    const unsubUserDoc = onSnapshot(doc(db, 'users', uid), snap => {
      if (!roleSetupRef.current) {
        const answer = { exists: snap.exists(), fromCache: snap.metadata.fromCache };
        if (answer.exists || answer.fromCache) setRoleAnswer(answer);
        // None: closed by the management, or never finished (lib/noRole).
        else void getDocFromServer(doc(db, 'bans', uid)).then(b => b.exists(), () => false).then(banned => { if (!roleSetupRef.current) setRoleAnswer({ ...answer, banned }); });
      }
      if (snap.exists()) {
        const raw = snap.data();
        // Email, phone, addresses and bank details still on the readable-by-all
        // document move to the private half. Once per session; see
        // lib/privateProfile. As stored: what moves is what is there.
        void migrateProfile(uid, raw);
        // Everything this screen reads of it, as your own profile is read
        // everywhere else (lib/docShape shapeOwnProfile, 23.12.2026): the
        // public half, as any other profile. Its owner writes it, and a map for
        // the name or a word where the busy hours' list belongs was read here
        // as stored, on the one screen every session opens.
        const data = shapeOwnProfile(raw, {}) as Record<string, any>;
        // קישור האימות נפתח בתוכנת דואר, שבה שום קוד שלנו לא רץ — הפרופיל לומד
        // שהכתובת תקינה רק כשהאפליקציה נפתחת שוב.
        //
        // ה-reload הוא העיקר כאן: emailVerified נקרא מהאסימון השמור במכשיר,
        // והסשן משוחזר עם האסימון שנוצר *לפני* הלחיצה על הקישור. בלעדיו התנאי
        // לא מתקיים לעולם, הדגל נשאר false, והמנקה נשארת מוסתרת מכל לקוח גם
        // אחרי שאימתה ופתחה מחדש את האפליקציה.
        if (data?.emailVerified === false) {
          (async () => {
            try {
              await auth.currentUser?.reload();
              if (auth.currentUser?.emailVerified) {
                // The token too: the rules accept emailVerified: true only from a
                // token that says so, and reload() leaves the old one in use.
                await auth.currentUser?.getIdToken(true);
                await updateDoc(doc(db, 'users', uid), { emailVerified: true });
              }
            } catch (err) { logError('home:flagVerified', err); }
          })();
        }
        if (data?.blockedUntilReview) setIsBlocked(true);
        const role = resolveRole({ exists: snap.exists(), data });
        if (!role) return;                       // ראה lib/resolveRole
        setMyRole(role);
        setProfileHasBooked(data.hasBooked === true);
        setMyFreeDoc({ freeSlots: data.freeSlots, busySlots: data.busySlots, pendingSlots: data.pendingSlots, availability: data.availability, availabilitySet: data.availabilitySet, pushOffHours: data.pushOffHours });

        // אלה נקראים בכל עדכון ולא רק בהקמה: עריכת המרחק או הכתובת בפרופיל
        // צריכה להשתקף בלוח העבודות מיד, בלי לצאת ולהיכנס למסך.
        // לשני התפקידים: גם לקוח שההתראות אצלו כבויות לא שומע על אישור, ביטול
        // או הודעה — והבאנר היה רק לנותני שירות.
        pushOptedOutRef.current = data.pushOptOut === true;
        setPushOptedOut(data.pushOptOut === true);
        if (data.pushToken) setPushUnregistered(false);   // יש טוקן — הטלפון רשום
        // מאז שלב D הטוקן רק בעותק הפרטי — בודקים שם, פעם אחת.
        else if (!privTokenChecked.current) {
          privTokenChecked.current = true;
          getDoc(pushTokenRef(uid)).then(p => { if (p.data()?.token) setPushUnregistered(false); }).catch(() => {});
        }
        if (role === 'cleaner') {
          myNameRef.current = data.name || '';
          setMyMaxKm(Number(data.maxDistance) > 0 ? Number(data.maxDistance) : 30);
          let coords: { lat: number; lng: number } | null = null;
          try { coords = getCoordsForCleaner(data); setMyCleanerCoords(coords); } catch (_) {}
          // The middle of her region is a guess, not her place: whoever sends an
          // urgent request measures no distance to it and does not ring her
          // (handleSendUrgent, the website and the server alike), so her own
          // window has no place to measure from either, and the banner asks her
          // for her address (Ofek, 22.12.2026). `data` is the public document —
          // what a sender reads of her: a town named only in her private address
          // places her for nobody.
          const placed = !!coords && hasKnownPlace(data);
          setMyPlaceUnknown(!placed);
          const myPrice = shownPrice(data);
          setMyPriceMissing(myPrice === null);
          myUrgentProfileRef.current = {
            availability: data.availability,
            availabilitySet: data.availabilitySet === true,
            pushOffHours: data.pushOffHours === true,
            coords: placed ? coords : null,
            maxDistance: data.maxDistance,
            price: myPrice ?? 0,
            types: data.types, services: data.services,
            busySlots: data.busySlots,
            blocked: data.blocked === true,
          };
        }

        if (roleSetupRef.current === role) return;   // המאזינים כבר הוקמו לתפקיד הזה
        roleSetupRef.current = role;
        if (role === 'cleaner') {
          // האזן בזמן אמת להזמנות ממתינות עבור מנקה
          if (cleanerPendingUnsubRef.current) cleanerPendingUnsubRef.current();
          // טען את מזהי ההזמנות שכבר נראו/נסגרו (נשמרו במכשיר) כדי שהבאנר לא יחזור אחרי צפייה
          SecureStore.getItemAsync(`seen_pending_${uid}`)
            .then(raw => { try { setSeenPendingIds(raw ? JSON.parse(raw) : []); } catch (_) {} })
            .catch(() => {});
          // כל ההזמנות של המנקה — מהן גוזרים גם ממתינות לאישור (לבאנר) וגם חלונות
          // תפוסים (הזמנות מאושרות) כדי להסתיר מהלוח עבודות שחופפות לשעות שכבר נתפסו.
          // Her work diary (lib/workDiary): its private visits ahead are busy
          // hours too. A refusal — rules not yet deployed, or offline — counts
          // as an empty diary, so her bookings still publish as before.
          if (diaryUnsubRef.current) diaryUnsubRef.current();
          diaryUnsubRef.current = onSnapshot(collection(db, 'users', uid, 'diary'), dsnap => {
            const entries = dsnap.docs.map(d => ({ ...(d.data() as any), id: d.id })) as DiaryEntry[];
            diarySlotsRef.current = { uid, slots: diaryBusySlots(entries, todayYmd()) };
            syncBusySlots();
          }, err => {
            logError('home:diary', err);
            if (diarySlotsRef.current?.uid !== uid) diarySlotsRef.current = { uid, slots: [] };
            syncBusySlots();
          });
          const pendingQ = query(collection(db, 'bookings'), where('cleanerId', '==', uid));
          // The history is the server's first answer (lib/listAnswer): with no
          // reception the phone's own empty copy came first, and every booking
          // waiting for her was announced as new once the connection was back.
          let heard = false;
          // Board jobs she took and has not approved: one the server put back is said, once (lib/heldReleased).
          let held: HeldJob[] = [];
          cleanerPendingUnsubRef.current = onSnapshot(pendingQ, { includeMetadataChanges: true }, snap => {
            const kind = listAnswer(heard, snap);
            if (kind === 'same' || (kind === 'cache' && snap.empty)) return;
            const fromServer = kind !== 'cache';
            if (fromServer) heard = true;
            const all = snap.docs.map(d => ({ ...(shapeJob(d.data()) as any), id: d.id }));
            const released = kind === 'news' ? heldGone(held, all) : [];
            held = heldJobs(all);
            released.forEach(id => {
              getDoc(doc(db, 'bookings', id)).then(b => { if (b.exists() && isBackOnBoard(b.data())) setHeldNote(true); }).catch(() => {});
            });
            // ── עבודות שנתפסו ולא אושרו וזמנן עבר ─────────────────────────
            // אף סוויפ קיים לא נוגע בהן: כולם מסננים ['confirmed','active','onway'].
            // עד עכשיו זה לא היה חסר, כי תפיסה מהלוח קפצה ישר ל-confirmed. מרגע
            // שהיא נשארת ממתינה, עבודה כזו יורדת מהלוח, אף מנקה אחרת לא רואה
            // אותה, ואיש לא סוגר אותה לעולם.
            // And the client is told, as on any release or cancellation — only
            // their own screen said so before (audit 22.11.2026).
            if (fromServer) all.filter(b => pendingSlotMissed(b, uid))
              .forEach(b => {
                const write = rejectionUpdate(b);
                if ((write as any).open === true) handedBack.add(b.id);
                // Only news still worth hearing: a cancellation of a slot that
                // began within the day. A board job back "on the board" after its
                // hour, or word weeks late, only misleads (review 22.11.2026).
                const start = startDateOf(b);
                const recent = !!start && Date.now() - start.getTime() < 24 * 3600000;
                updateDoc(doc(db, 'bookings', b.id), write)
                  .then(() => { if (recent && (write as any).open !== true) void notify({ event: 'booking_cancelled', bookingId: b.id }); })
                  .catch(err => logError('home:missedClaim', err));
              });
            // בקשה שנשלחה אליה ישירות, או הביקור הבא של עבודה חוזרת, שלא נענתה
            // ומועדה עבר — פגה בשקט. שום סוויפ לא סגר אותה: היא הוצעה לאישור
            // ימים אחרי המועד, ונספרה אצל הלקוח כהזמנה חיה בשעה הזו.
            if (fromServer) all.filter(b => pendingSlotExpired(b, uid))
              .forEach(b => updateDoc(doc(db, 'bookings', b.id), expiryUpdate())
                .catch(err => logError('home:expirePending', err)));

            const pendingDocs = all.filter(b => b.status === 'pending');
            const count = pendingDocs.length;
            // Started and not closed — the "סיימת את העבודה?" popup above.
            setMyActiveJobs(all.filter(b => b.status === 'active'));
            setMyCommitted(all.filter(b => ['confirmed', 'onway', 'active'].includes(String(b.status))));
            setCleanerPendingIds([...pendingDocs].sort((a, b) => `${a.bookingDate} ${a.startTime}`.localeCompare(`${b.bookingDate} ${b.startTime}`)).map(b => b.id));
            // חלונות תפוסים. לא "אושרו" אלא "תופסים את הזמן": עבודה שהמנקה
            // תפסה מהלוח היא ממתינה עד שתאשר, אבל היא כבר ירדה מהלוח ואיש אחר
            // לא יכול לקחת אותה — ולכן היא תופסת את השעה בדיוק כמו מאושרת.
            // בלי זה הלוח המשיך להציע לה עבודות חופפות. ראה lib/bookingActions.
            const live = all.filter(b => occupiesCleanerTime(b));
            const busy = live
              // With the hours she has asked that job's client to add (23.12.2026):
              // taking a job inside them is refused (profile.tsx approveBooking), so
              // the board does not offer her one. As the website's board. On this screen
              // only — what is published (toSlots below) is the agreed hours.
              .map(b => { const w = bookingBusyWindow(b); return w && windowWithAskedHours(w, b); })
              .filter((w): w is { date: string; s: number; e: number } => !!w);

            // ── שחרור/תפיסה של זמינות המנקה ────────────────────────────────
            // שני מערכים נגזרים כאן מההזמנות החיות ונכתבים על מסמך המנקה עצמו —
            // הדרך היחידה שחוקי Firestore מתירים (משתמש כותב רק לעצמו). כך ביטול
            // מכל צד משחרר את השעה אוטומטית: ההזמנה יוצאת מהרשימה החיה והחלון
            // נעלם מהנגזרת.
            //
            //   busySlots    — עבודה מאושרת. מזין את חיווי "פנוי/תפוס" שרואים אחרים.
            //   pendingSlots — בקשות שממתינות לתשובת המנקה. חייבות לחסום הזמנה
            //                  כפולה של אותה שעה, אבל אסור שיציגו מנקה כתפוס לנצח
            //                  רק כי הוא איטי בתגובה.
            //
            // אלה גם המקור היחיד לזמינות שלקוח יכול לקרוא, מרגע שההזמנות קריאות
            // רק לשני הצדדים שלהן — ראה herNow בראש הקובץ.
            //
            // busySlotOf: השעות נשמרות גם כתאריך+דקות (חסר אזור זמן) וגם
            // כרגעי ISO, לגרסה אחת. הרגעים נבנים מהשעון המקומי של הכותב
            // ומושווים מול השעון המקומי של הקורא, ולכן מנקה בישראל ולקוח
            // בבריטניה מקבלים חלונות שלא חופפים — והבדיקה מדווחת שהמנקה פנויה.
            const toSlots = (rows: any[]) => rows
              .map(b => busySlotOf(b))
              .filter((s): s is NonNullable<typeof s> => !!s)
              .sort((a, b) => (a.date + String(a.s).padStart(4, '0'))
                .localeCompare(b.date + String(b.s).padStart(4, '0')));
            // With her private diary visits, published together — syncBusySlots.
            if (fromServer) {
              // The first few requests of each client (heldRequests): dozens of one
              // account closed her calendar to everyone else.
              bookingSlotsRef.current = { uid, busy: toSlots(live), pending: toSlots(heldRequests(pendingDocs)), windows: busy };
              syncBusySlots();
            }
            // The popup goes once its booking is no longer waiting. Home stays
            // mounted under the approval screen: she rejected the booking there,
            // and its "new booking" popup was still here when she came back
            // (12.12.2026).
            setNewBookingModal((cur: any) => (cur && !pendingDocs.some(b => b.id === cur.id) ? null : cur));
            if (kind === 'news' && prevCleanerPendingRef.current >= 0 && count > prevCleanerPendingRef.current) {
              setNewBookingFlash(true);
              setTimeout(() => setNewBookingFlash(false), 6000);
              // פופ-אפ באפליקציה: הזמנה חדשה (ללא תלות בהתראות פוש)
              // Only what a client sent her. A claim she made on the website, or the
              // next visit of a recurring job her own "finish" created, is not news.
              const newest = [...pendingDocs]
                .filter(b => bookingOrigin(b) === 'direct' && b.source !== 'auto_recurring')
                .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
              if (newest) {
                setNewBookingId(newest.id);
                setNewBookingModal(newest);   // פופ מפורט (במקום Alert בסיסי)
                // הכתובת ב-private/details.
                if (!newest.address) {
                  fetchBookingDetails(newest.id)
                    .then(d => setNewBookingModal((cur: any) => (cur && cur.id === newest.id ? { ...cur, ...d } : cur)))
                    .catch(() => {});
                }
              }
            }
            if (fromServer) prevCleanerPendingRef.current = count;
            setCleanerPendingCount(count);
          }, () => {});
        }
      }
      // אין ענף else: מסמך שאינו קיים עדיין אינו לקוח. משאירים את התפקיד ריק
      // וממתינים לכתיבה — המנוי הזה יורה שוב ברגע שהיא מגיעה.
    }, err => logError('home:userDoc', err));

    // Load client bookings for recurring rebook detection
    // ללא orderBy כדי להימנע מ-composite index — המיון נעשה ב-JS
    getDocs(query(collection(db, 'bookings'), where('clientUid', '==', uid)))
      .then(async snap => {
        const bks = snap.docs.map(d => ({ ...shapeJob(d.data()), id: d.id }));
        bks.sort((a: any, b: any) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
        setMyBookings(bks);
        // A waiting job with no town — on the board or with a provider — gets
        // it from its own address here too, so a client who never opens the profile heals hers (12.12.2026).
        bks.forEach((b: any) => { void healJobTown(b); });
        // Offline this does not fail: it answers empty from the cache, and runs
        // only once, so "ready" would say "no bookings" for the rest of the visit.
        setBookingsState(snap.metadata.fromCache ? 'failed' : 'ready');
        // הכתובות יושבות ב-private/details, ו"הזמן שוב" ממלא מהן את הטופס.
        // By id, onto what is held by then: the live listener below may have
        // brought newer figures in the meantime, and replacing the list lost them.
        // Patched onto the list as held: a booking added in between (one just
        // made here, onBookingCreated) stays, and so do newer figures.
        withBookingDetails(bks as any).then((full: any[]) => setMyBookings(prev => {
          const det = new Map(full.map((fb: any) => [fb.id, detailsOf(fb)]));
          return prev.map((p: any) => (det.has(p.id) ? { ...p, ...det.get(p.id) } : p));
        })).catch(() => {});
        // סמן מנקים עם הזמנה ממתינה/מאושרת
        const pendingIds = new Set<string>(
          bks.filter((b: any) => ['pending','confirmed'].includes(b.status)).map((b: any) => b.cleanerId)
        );
        setPendingCleanerIds(pendingIds);
        // Show rebook card for any past done booking (most recent)
        const lastDone = bks.find((b: any) => closedAsDone(b));
        if (lastDone) setRebookAlert(lastDone);
      }).catch(err => {
        logError('home:myBookings', err);
        setBookingsState(st => (st === 'ready' ? st : 'failed'));
      });
    return () => {
      unsubUserDoc();
      if (cleanerPendingUnsubRef.current) cleanerPendingUnsubRef.current();
      if (diaryUnsubRef.current) diaryUnsubRef.current();
    };
  }, [roleTry]);

  // ── עבודה שנותן השירות שכח לסגור ────────────────────────────────────────────
  // The client's phone closes it (lib/jobBanner closesByItself): three hours after
  // its end on Israel's clock, whatever state it was left in (24.12.2026: one she
  // forgot to start was still closed at the end itself), and never a regular
  // cleaning, whose next visit only her own "סיום" books. This phone used to mark
  // it done the minute its hours were up: a provider who started at 10:40 on a
  // 10:00–12:00 job lost the "finished" button at 12:05 — and with it the bill
  // worked out from when the work really started.
  //
  // Rating does not wait for this: it opens with the end of the job itself.
  const closeTried = useRef(new Map<string, number>());
  useEffect(() => {
    if (myRole !== 'client' || !clientDocs) return;
    const now = new Date();
    clientDocs.filter(b => closesByItself(b, now)).forEach(b => {
      // Refused (this phone's clock runs ahead), the write is undone here, and the
      // undoing is a snapshot of its own: tried again on it, it never stopped.
      if (now.getTime() - (closeTried.current.get(b.id) ?? 0) < 10 * 60000) return;
      closeTried.current.set(b.id, now.getTime());
      updateDoc(doc(db, 'bookings', b.id), {
        // A job already rated is not one that waits for a rating.
        status: 'done', reviewRequired: !(Number(b.cleanerRating) > 0),
        reviewDeadline: b.reviewDeadline || new Date(now.getTime() + 7 * 86400000).toISOString(),
        autoClosed: true,
      }).catch(err => logError('home:autoClose', err));
    });
  }, [myRole, clientDocs]);

  // ── לוח עבודות פתוחות למנקה: הזמנות ללא מנקה + שידורים דחופים פתוחים ────────
  useEffect(() => {
    if (myRole !== 'cleaner') { setOpenBookings([]); setOpenUrgent([]); return; }
    const uid = auth.currentUser?.uid;
    setBoardLoads({ jobs: 'wait', urgent: 'wait' });
    const watchB = listWatch(jobs => setBoardLoads(l => ({ ...l, jobs })));
    const watchU = listWatch(urgent => setBoardLoads(l => ({ ...l, urgent })));
    const unsubB = onSnapshot(
      query(collection(db, 'bookings'), where('open', '==', true), where('status', '==', 'pending')),
      { includeMetadataChanges: true },
      snap => { watchB.heard(snap); setOpenBookings(
        // The document's own id last, here and below: its client writes it, and a
        // stored `id` stood in for it — she took another job, or none (23.12.2026,
        // test/docIds.test.mjs).
        snap.docs.map(d => ({ ...shapeJob(d.data() as any), id: d.id }))
          // A job whose hour has passed is dropped in the board below, against
          // the clock — not here, where it was judged once per snapshot.
          .filter(b => !b.cleanerId && b.clientUid !== uid)
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      ); },
      err => { logError('home:boardJobs', err); watchB.lost(); },
    );
    const unsubU = onSnapshot(
      query(collection(db, 'urgentRequests'), where('status', '==', 'open')),
      { includeMetadataChanges: true },
      snap => {
        watchU.heard(snap);
        setOpenUrgent(
          snap.docs.map(d => ({ ...shapeJob(d.data() as any), id: d.id }))
            .filter(r => r.clientUid !== uid && !releasedByMe(r, uid))
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        );
      },
      err => { logError('home:boardUrgent', err); watchU.lost(); },
    );
    return () => { watchB.stop(); watchU.stop(); unsubB(); unsubU(); };
  }, [myRole, boardTries]);

  // עבודות מאוחדות ללוח (מסתירים "נדחו" מקומית)
  // עבודות דמה (בוטים) — רק במצב דמו, לבדיקות. נוצרות בערים אמיתיות.
  //
  // Demo mode only (9.12.2026). With it off, six invented jobs used to sit
  // inside the cleaner's radius "so a quiet board still shows the shape of
  // the thing". They looked exactly like real work — a client's name, a total,
  // a distance — and a cleaner found out only when "קח את העבודה" said it was
  // a demo. Her time is real; a quiet board says so instead (noJobsTitle).
  // With demo mode on the board fills out across the whole country for testing,
  // and every card says "דוגמה".
  const botJobs = React.useMemo(() => {
    if (!demoCleanersEnabled()) return [] as any[];
    // Without coordinates there is no distance to sort by. The demo set is for
    // testing, and a declined location prompt is exactly when an empty board
    // is least useful, so those cards simply carry no distance.
    const COUNT = 100;

    // De-duplicated by coordinate: the table carries deliberate aliases
    // (ת"א and תל אביב, נוף הגליל and נצרת עילית) that would otherwise put
    // two jobs on the same pin under different names.
    const seen = new Set<string>();
    const all = Object.entries(CITY_COORDS)
      .filter(([, c]) => {
        const k = `${c.lat},${c.lng}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .map(([city, c]) => ({
        city, c,
        d: myCleanerCoords ? getDistanceKm(myCleanerCoords.lat, myCleanerCoords.lng, c.lat, c.lng) : null,
      }));

    // Every town, nearest first when there is a position to measure from,
    // so the board opens on what is reachable and the rest scrolls.
    const pool = myCleanerCoords ? [...all].sort((a, b) => (a.d ?? 0) - (b.d ?? 0)) : all;
    if (pool.length === 0) return [] as any[];

    // Cycle when there are fewer towns than jobs.
    const near = Array.from({ length: COUNT }, (_, i) => pool[i % pool.length]);
    const svcOptions = Object.keys(SERVICE_DESCRIPTIONS);
    const names = ['דנה', 'יוסי', 'מרים', 'אבי', 'נועה', 'רון', 'שירה', 'עידן',
      'תמר', 'אלון', 'הילה', 'ניר', 'מאיה', 'גיל', 'רותם', 'עומר'];
    const ymd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return near.map((x, i) => {
      const svc = svcOptions[i % svcOptions.length];
      const hours = 2 + (i % 3);
      const price = 150 + (i % 3) * 50;
      // כל שלישית היא "דחופה" — כדי שהמנקה יראה גם שידורים דחופים (מסגרת סגולה) בלוח
      const isUrgent = i % 3 === 0;
      if (isUrgent) {
        // דחוף = בשעות הקרובות. אם השעה מתגלגלת מעבר לערב — מקדימים למחר בבוקר.
        const slot = new Date(Date.now() + (2 + (i % 3)) * 3600000);
        if (slot.getHours() >= 22 || slot.getHours() < 7) { slot.setDate(slot.getDate() + 1); slot.setHours(8 + (i % 3), 0, 0, 0); }
        const dateStr = ymd(slot);
        const startTime = `${String(slot.getHours()).padStart(2, '0')}:00`;
        return {
          _bot: true, _kind: 'urgent' as const, _id: `bot_u_${i}`,
          serviceTypes: [svc], serviceType: svc,
          // שדות דחוף (dateStr) + שדות הזמנה (bookingDate) — הכרטיס קורא את שניהם
          dateStr, bookingDate: dateStr, startTime, hours,
          isPrivateHouse: i % 2 === 0, addrCity: x.city, address: x.city,
          pricePerHour: price, maxPrice: price, total: price * hours,
          clientName: names[i % names.length], clientUid: `bot_${i}`,
          lat: x.c.lat, lng: x.c.lng, _distKm: x.d,
          status: 'open', expiresAt: new Date(Date.now() + 3600000).toISOString(),
          createdAt: new Date(Date.now() - i * 60000).toISOString(),
        };
      }
      const day = new Date(); day.setDate(day.getDate() + 1 + (i % 5)); day.setHours(9 + (i % 6), 0, 0, 0);
      const dateStr = ymd(day);
      return {
        _bot: true, _kind: 'booking' as const, _id: `bot_${i}`,
        serviceTypes: [svc], serviceType: svc,
        bookingDate: dateStr, startTime: `${9 + (i % 6)}:00`, hours,
        isPrivateHouse: i % 2 === 0, addrCity: x.city, address: x.city,
        pricePerHour: price, total: price * hours,
        clientName: names[i % names.length], clientUid: `bot_${i}`,
        lat: x.c.lat, lng: x.c.lng, _distKm: x.d,
        createdAt: new Date(Date.now() - i * 60000).toISOString(),
      };
    });
  // demoCleanersEnabled() is a cached module flag, so this picks up a change
  // the next time the screen mounts — the same as the demo cleaners list.
  }, [myCleanerCoords]);

  // The day, off the minute clock: "today" on the board moves at midnight
  // without waiting for something else on the board to change.
  const boardDay = todayYmd(israelNow(new Date(nowMs)));
  // A town the table does not list is asked for, once (lib/useTownsFound); anew
  // whenever one was found, so that the list and the pins are too.
  const boardJobs = React.useMemo(() => [...openUrgent, ...openBookings], [openUrgent, openBookings]);
  const townsFound = useTownsFound(boardJobs);
  const placeOf = React.useMemo(() => { void townsIn; void townsFound; return (j: any) => jobPoint(j, getJobCoords); }, [townsIn, townsFound]);
  const { jobBoard, emptyBoard } = React.useMemo(() => {
    const withDist = (j: any) => {
      // עבודה מלפני addrCity לא מציינת שום מקום במסמך הציבורי — רק קואורדינטות.
      // העיר הקרובה משמשת במקומה, כדי שאפשר יהיה לחפש אותה ושהכרטיס יגיד איפה
      // היא. ראה lib/jobSearch.
      const _city = j.addrCity || j.address ? null : nearestCity(getJobCoords(j), CITY_COORDS);
      if (typeof j._distKm === 'number') return { ...j, _city };
      if (!myCleanerCoords) return { ...j, _distKm: null, _city };
      const c = placeOf(j);   // null when the location can't be resolved
      if (!c) return { ...j, _distKm: null, _city };
      return { ...j, _distKm: getDistanceKm(myCleanerCoords.lat, myCleanerCoords.lng, c.lat, c.lng), _city };
    };
    // הגבלת המרחק מופעלת יחד עם החיפוש, למטה — לא לפניו. עבודה שהמנקה מחפשת
    // לפי עיר או לפי שם הלקוח חייבת להיות נגישה גם מחוץ לטווח.
    // Live and not yet started, judged against the clock every minute. Judged
    // once per snapshot, an app left open in the background kept an urgent
    // request from 10.12 at 16:00 on the board two days later — nothing had
    // changed in Firestore to re-judge it (12.12.2026). Nor a job whose hour has
    // passed: claiming it is cancelled at once by the sweep, and the cleaner
    // sees the approval bar vanish with no reason given.
    const at = new Date(nowMs);
    const real = [
      ...openUrgent.filter(r => isUrgentRequestLive(r, at))
        .map(r => ({ ...r, _kind: 'urgent' as const, _id: `u_${r.id}` })),
      ...openBookings.filter(b => isBoardJobOfferable(b, at))
        .map(b => ({ ...b, _kind: 'booking' as const, _id: `b_${b.id}` })),
    ].map(withDist);

    const jobs = [...real, ...botJobs]
      .filter(j => !hiddenJobIds.has(j._id))
      // הסתר עבודות שחופפות לשעות שהמנקה כבר תפס (הזמנות מאושרות) — להראות רק פנויות.
      // עבודות דמה (בוט) תמיד מוצגות; עבודות ללא תאריך/שעה ברורים לא מסוננות.
      .filter(j => {
        if (j._bot) return true;
        const w = bookingBusyWindow(j);
        if (!w) return true;
        return !cleanerBusy.some(b => windowsOverlap(b, w));
      });
    // שם הלקוח, עיר או סוג שירות, בעברית ובשפה שנבחרה — ומרחק הנסיעה, שחיפוש
    // לפי עיר או לפי אדם עובר מעבר לו. משותף עם הלוח באתר ונבדק: lib/jobSearch.
    const searched = filterBoard(jobs, search, myMaxKm, {
      cityName: (c) => String((t.cities as any)?.[c] || ''),
      serviceName: (k) => String((t.types as any)?.[k] || ''),
    });

    // The one she was rung about is there whatever is typed in the search, and
    // though she has moved since (30.12.2026).
    if (askedJob && !searched.some((j: any) => j._id === askedJob.id)) searched.push(...jobs.filter(j => j._id === askedJob.id));

    // רצועת מרחק ואז רוטציה — ראה lib/displayOrder. מיון לפי מרחק מדויק ואז
    // לפי זמן השאיר את אותן עבודות בראש הלוח של כל מנקה כל היום, ועבודה שלא
    // נתפסה שקעה עוד ועוד עם כל פרסום חדש.
    // ועבודה אמיתית תמיד מעל כרטיסי הדמה, בלי קשר למרחק — ראה compareJobs.
    // דחוף ואז של היום — לפני השאר (compareJobs).
    const order = (j: any) => ({
      id: String(j._id), distKm: j._distKm, demo: !!j._bot,
      urgent: j._kind === 'urgent', today: (j.bookingDate || j.dateStr) === boardDay,
    });
    searched.sort((a, b) => compareJobs(
      order(a),
      order(b),
    ));
    return { jobBoard: searched, emptyBoard: emptyBoardReason(jobs, search) };
  }, [openUrgent, openBookings, botJobs, hiddenJobIds, myCleanerCoords, myMaxKm, cleanerBusy, search, t, boardDay, nowMs, placeOf, askedJob]);

  // Her next job, on the minute clock: one that ends drops off by itself.
  const upNext = React.useMemo(
    () => (myRole === 'cleaner' ? nextJob(myCommitted, nowMs) : null),
    [myRole, myCommitted, nowMs],
  );

  // A pick outlives nothing: once that job leaves the board (taken, hidden,
  // out of range, or a demo list regenerated) nothing is ringed.
  const pickedJobId = selectedJobId && jobBoard.some((x: any) => x._id === selectedJobId) ? selectedJobId : null;
  // The board goes through a ref, so this callback never changes — with
  // jobBoard as a dependency every board update handed each pin a new onPick
  // and the React.memo around the marker bought nothing.
  const jobBoardRef = useRef<any[]>([]);
  // In an effect, not during render: writing a ref while rendering is the case
  // the React Compiler rules exist to catch.
  useEffect(() => { jobBoardRef.current = jobBoard; }, [jobBoard]);
  // לחיצה בכל מקום בכרטיס, חוץ מהכפתורים והתמונות: הכרטיס מסומן והמפה זזה אל
  // הסיכה שלו — אותה נקודה שבה היא מצוירת, כולל הפיזור של כמה עבודות באותה
  // עיר. קודם רק שורות הפרטים הגיבו, והמפה נעצרה על מרכז העיר ולא על הסיכה.
  const focusJob = React.useCallback((j: any) => {
    setSelectedJobId(j._id);
    try {
      const p = spreadStacked(jobBoardRef.current, placeOf).find(x => x.item._id === j._id);
      const c = p ? { lat: p.lat, lng: p.lng } : placeOf(j);
      if (c) mapRef.current?.animateToRegion({ latitude: c.lat, longitude: c.lng, latitudeDelta: 0.05, longitudeDelta: 0.05 }, 600);
    } catch (_) {}
  }, [placeOf]);
  const pickJob = React.useCallback((id: string) => {
    setSelectedJobId(id);
    const idx = jobBoardRef.current.findIndex((x: any) => x._id === id);
    if (idx >= 0) setTimeout(() => scrollToCard(idx, 0.15), 60);
  }, [scrollToCard]);
  // The job a push was about, once the board has it: marked, on the map and in the
  // list. Not there — taken, called off, its hour passed: said, and only after the
  // server has had time to answer. Up, and not on her own board: she has work at that
  // hour by now, and the board said nothing (31.12.2026).
  const askedDone = useRef(0);
  const askedHere = !!askedJob && jobBoard.some((j: any) => j._id === askedJob.id);
  const askedAway = !!askedJob && boardLoad === 'ready' && !askedHere;
  const askedUp = !!askedJob && openBookings.some(b => `b_${b.id}` === askedJob.id && isBoardJobOfferable(b, new Date(nowMs)));
  useEffect(() => {
    if (!askedJob || askedDone.current === askedJob.at || (!askedHere && !askedAway)) return;
    const tm = setTimeout(() => {
      askedDone.current = askedJob.at;
      if (!askedHere) { showToast(trNow(askedUp ? 'alreadyBookedThenMsg' : 'openJobGone')); return; }
      const j = jobBoardRef.current.find((x: any) => x._id === askedJob.id);
      if (j) { focusJob(j); pickJob(j._id); }
    }, askedHere ? SHEET_EXIT_MS : ASKED_WAIT_MS);
    return () => clearTimeout(tm);
    // showToast is new every render, and runs once per push.
  }, [askedJob, askedHere, askedAway, askedUp, focusJob, pickJob]);

  // ── תפיסת עבודה מהלוח ──────────────────────────────────────────────────────
  // צ'אט מנקה↔לקוח דרך מסך ההודעות הכללי (ניטרלי לתפקיד, ללא בוט תגובה אוטומטית)
  const openClientChat = (clientUid: string, clientName?: string) => {
    if (!clientUid) return;
    if (String(clientUid).startsWith('bot_')) {
      Alert.alert('', (t as any).botJobMsg ?? 'זו עבודת דמה להדגמה — עבודות אמיתיות יופיעו כאן מלקוחות באזור שלך.');
      return;
    }
    const me = auth.currentUser?.uid || '';
    router.push({ pathname: '/messages', params: {
      openChatId: [me, clientUid].sort().join('_'),
      openOtherUid: clientUid,
      // No word in place of a name: it stands over the chat until the real one is read.
      openOtherName: clientName || '',
    } });
  };
  const claimingRef = useRef(false);
  /**
   * "קח את העבודה": the approval sheet in the profile, for an urgent request and for a
   * job off the board alike (Ofek, 24.12.2026). Nothing is taken until she says yes there.
   */
  const claimJob = (job: any) => {
    if (claimingRef.current) return;
    if (job._bot) {
      Alert.alert('', (t as any).botJobMsg ?? 'זו עבודת דמה להדגמה — עבודות אמיתיות יופיעו כאן מלקוחות באזור שלך.');
      return;
    }
    // Two presses in a row open one sheet, not two.
    claimingRef.current = true;
    setTimeout(() => { claimingRef.current = false; }, 1000);
    router.push({ pathname: '/profile', params: job._kind === 'urgent' ? { tab: 'urgent', acceptReqId: job.id } : { takeJobId: job.id } });
  };

  // ── מי שהטלפון שלו/ה לא יצלצל — נותן/ת שירות או לקוח/ה ──────────────────────
  // כיבוי בפרופיל מגיע עם המסמך (למעלה); ההרשאה במערכת נבדקת כאן, ושוב בכל
  // חזרה לאפליקציה — משם חוזרים אחרי ששינו אותה בהגדרות הטלפון, וגם אחרי
  // שענו לשאלת ההרשאה הראשונה.
  useEffect(() => {
    if (!myRole) return;
    let live = true;
    const check = () => {
      pushPermission().then(ok => {
        if (!live) return;
        const was = pushPermittedRef.current;
        pushPermittedRef.current = ok;
        setPushPermitted(ok);
        // ההרשאה חזרה (אושרה בהגדרות הטלפון, או בשאלה של המערכת): רושמים את
        // הטלפון עכשיו. בלי זה האזהרה נעלמה והטלפון נשאר בלי טוקן — הרישום
        // השקט ב-_layout רץ לכל היותר פעם בעשר דקות. לא למי שכיבה בעצמו/ה:
        // הרישום מוחק את הכיבוי, וזו החלטה שלו/ה.
        const uid = auth.currentUser?.uid;
        if (was === false && ok === true && uid && !pushOptedOutRef.current && !pushBusy.current) {
          pushBusy.current = true;
          turnPushOn(uid)
            .then(res => { if (live) setPushUnregistered(res !== 'on'); })
            .catch(err => { logError('home:pushReturn', err); if (live) setPushUnregistered(true); })
            .then(() => { pushBusy.current = false; });
        }
      }).catch(() => {});
    };
    check();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') check(); });
    return () => { live = false; sub.remove(); };
  }, [myRole]);

  const handleTurnPushOn = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid || pushBusy.current) return;
    const tt = t as any;
    pushBusy.current = true;
    setPushTurningOn(true);
    let res: Awaited<ReturnType<typeof turnPushOn>> | 'error' = 'error';
    try { res = await turnPushOn(uid); } catch (err) { logError('home:pushOn', err); }
    pushBusy.current = false;
    setPushTurningOn(false);
    if (res === 'on') {
      pushOptedOutRef.current = false;
      pushPermittedRef.current = true;
      setPushOptedOut(false);
      setPushPermitted(true);
      setPushUnregistered(false);
    } else if (res === 'denied') {
      pushPermittedRef.current = false;
      setPushPermitted(false);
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
      // ההרשאה קיימת (אחרת התשובה הייתה 'denied'), ורק הרישום נכשל: האזהרה
      // נשארת, כדי שיהיה על מה להקיש שוב.
      if (res === 'no-token') { pushPermittedRef.current = true; setPushPermitted(true); }
      setPushUnregistered(true);
      Alert.alert(t.error, tt.pushNoTokenMsg ?? 'לא ניתן לקבל טוקן להתראות.');
    }
  };

  // ── פופאפ ניקוי דחוף למנקה — גם במסך הראשי ────────────────────────────────
  const [urgentPopupReq, setUrgentPopupReq] = useState<any>(null);
  // One window at a time, in this order (useWindowQueue above). The urgent
  // request first — it is gone in minutes. The review steps aside for news:
  // shown under it, a cancellation surfaced the moment the review closed and
  // read as the review's own result (Ofek, 7.11.2026); the stars and comment
  // are kept here meanwhile. "Book again" after the review it follows.
  const [extensionWaits, setExtensionWaits] = useState(false);
  // Every window of home that is not the queue's own. The calendar of the "when" card, a
  // photo made large and a visitor's ask were missing (31.12.2026): a form whose turn came
  // under one of them was refused by the iPhone, stayed set, and home no longer answered.
  // Two keep their own state and tell of it: a service's details, opened from a card
  // (lib/ServiceInfoBtn), and the visitor's languages (LangFab).
  const [partWindowUp, setPartWindowUp] = useState(false);
  const otherSheetUp = !!booking || !!profile || !!chatWith || a11yOpen || filterVisible || drawer
    || freeSheetOpen || quickRebookOpen || urgentOpen || reportOpen || postJobOpen || whenCalOpen || !!enlargedPhoto || !!guestAsk || partWindowUp;
  // The booking form said "confirmed" itself (lib/confirmPresence). Its listener
  // and this screen's hear the same change in no set order: when this one ran
  // first, the dialog waited behind the form and said it again once the form
  // closed (16.12.2026). Asked again on every render, so closing the form drops it.
  useEffect(() => {
    if (confirmedPopup && wasAnnounced(confirmedPopup.id)) setConfirmedPopup(null);
  }, [confirmedPopup, booking]);
  useEffect(() => {
    if (confirmedPopup || !confirmedQueueRef.current.length) return;
    // A beat between two windows, as for cancellations.
    const tm = setTimeout(() => {
      let next = confirmedQueueRef.current.shift();
      while (next && wasAnnounced(next.id)) next = confirmedQueueRef.current.shift();
      if (!next) return;
      setConfirmedPopup((cur: any) => {
        if (!cur) return next;
        if (cur.id !== next.id && !confirmedQueueRef.current.some(x => x.id === next.id)) confirmedQueueRef.current.unshift(next);
        return cur;
      });
    }, 500);
    return () => clearTimeout(tm);
  }, [confirmedPopup]);
  // Blocked: a window that ends in what is refused (taking, approving, rating, booking) does not wait for its turn.
  useEffect(() => {
    if (!blocked) return;
    setUrgentPopupReq(null); setNewBookingModal(null); setRebookOffer(null);
    setPendingReviewBooking(null); setShowMandatoryReview(false); setRateAsked(false); setIsBlocked(false);
  }, [blocked, urgentPopupReq, newBookingModal, rebookOffer, showMandatoryReview, rateAsked, isBlocked]);
  const { shown: shownWindow, up: windowUp, onShow: windowShown } = useWindowQueue([
    // The bookings' row asked for the urgent window (urgentAsk, 23.12.2026).
    // First: the client pressed a button for it, and whatever opens by itself
    // — the review, "book again", the help — waits behind it. It wants from
    // the moment it is asked, not from when the request has been read: its
    // turn is held while the read is on its way, so none of those gets in
    // between. It has no Modal of its own — its turn is what opens the urgent
    // window (the effect below).
    ['urgentWait', !!urgentAsk],
    // Pressed for too: the job a push was about, read and ready (30.12.2026). As
    // above, its turn is what opens the form.
    ['jobForm', !!jobForm],
    // Pressed for as well: the rating a push or the banner asked for, and paying.
    ['review', !!rateAsked && !!pendingReviewBooking],
    ['pay', !!payFor],
    ['urgent', !!urgentPopupReq && !screenCovered],
    ['newBooking', !!newBookingModal],
    ['confirmed', !!confirmedPopup && !wasAnnounced(confirmedPopup.id)],
    ['cancelled', !!cancelledPopup],
    // A sheet asked for and not open yet (nextSheet). After the news: the form he is to
    // fill opens once a cancellation has been read, and is not covered by one.
    ['sheet', !!nextSheet],
    ['help', boardHelpOpen && homeFocused && !screenCovered],
    ['review', showMandatoryReview && !confirmedPopup && !cancelledPopup],
    ['rebook', !!rebookOffer && !booking],
    // More time, asked by the provider (lib/JobExtensionUI).
    ['extension', extensionWaits],
  ], { hard: !homeFocused || screenCovered, soft: otherSheetUp });
  // The window of a cancellation, open before him with the app in front: read, whether he
  // closes it or not (2.1.2027). Anew when it says more: the job went out again.
  const cancelledUp = windowUp === 'cancelled' && cancelledPopup
    ? (Array.isArray(cancelledPopup.seriesGroup) ? cancelledPopup.seriesGroup.map((v: any) => v.id) : [cancelledPopup.id]).join(',') : '';
  const cancelledSaysBack = cancelledBack || seriesBack;
  useEffect(() => {
    if (!cancelledUp) return;
    return whenInFront(() => {
      const report = cancelReadReport(cancelledUp.split(','));
      if (report) void notify(report);
    }, CANCEL_SEEN_MS);
  }, [cancelledUp, cancelledSaysBack]);
  // The ask's turn in the queue: no window of the queue is up or sliding away,
  // home is the screen in front with no gate over it, and no other sheet of
  // home was up when the turn began. Only now may the urgent window open —
  // iOS refuses a Modal presented while another is up, and the state left set
  // is what kept the request off the screen (review 23.12.2026). Below the
  // queue, which it reads.
  //  - Still being read again: the turn is kept, and this runs again.
  //  - Read, and a request is out: the window opens on it, once the profile
  //    has slid away (SHEET_EXIT_MS from the press, when home was mounted new
  //    and the queue had no hold to wait out).
  //  - Nothing out, another sheet opened meanwhile (the window itself, by a
  //    press on the waiting line, included), home no longer in front, or the
  //    ask too old: it is let go and nothing opens.
  // Either way the ask is used up here, once, and its turn ends with it; the
  // window, open, holds the queue's others as any sheet of home does.
  useEffect(() => {
    if (shownWindow !== 'urgentWait' || !urgentAsk) return;
    // Nothing of its own to come on screen: the turn is what it waited for
    // (a window that does not report is hidden and asked for again).
    windowShown('urgentWait');
    if (!urgentAsk.read) return;
    const opens = urgentWaiting && !!urgentRequestId && !otherSheetUp && homeFocused && !screenCovered;
    const at = urgentAsk.at;
    const tm = setTimeout(() => {
      setUrgentAsk(null);
      if (opens && urgentWaitAskStands(at, Date.now())) setUrgentOpen(true);
    }, opens ? Math.max(0, at + SHEET_EXIT_MS - Date.now()) : 0);
    return () => clearTimeout(tm);
  }, [shownWindow, urgentAsk, urgentWaiting, urgentRequestId, otherSheetUp, homeFocused, screenCovered, windowShown]);

  // …and the turn of a job's form. Another sheet still up when the queue stops
  // waiting for it: that one is kept, and this is let go.
  useEffect(() => {
    if (shownWindow !== 'jobForm' || !jobForm) return;
    windowShown('jobForm');
    const opens = !otherSheetUp && homeFocused && !screenCovered && !blocked;
    const tm = setTimeout(() => {
      setJobForm(null);
      if (!opens) return;
      setPostPreset(null);
      setEditJob(jobForm.form);
      setPostJobKey(jobForm.key);
      setPostJobOpen(true);
    }, 0);
    return () => clearTimeout(tm);
  }, [shownWindow, jobForm, otherSheetUp, homeFocused, screenCovered, blocked, windowShown]);

  // …and the turn of any other sheet that was asked for, as the two above: once what it
  // was asked from has slid away, and not over a sheet he opened himself meanwhile. Nor long
  // after: back on this screen ten minutes later, a booking form opened by itself (31.12.2026).
  useEffect(() => {
    if (shownWindow !== 'sheet' || !nextSheet) return;
    windowShown('sheet');
    const opens = !otherSheetUp && homeFocused && !screenCovered;
    const tm = setTimeout(() => {
      setNextSheet(null);
      if (opens && Date.now() - nextSheet.at < SHEET_ASK_MS) nextSheet.open();
    }, opens ? Math.max(0, nextSheet.at + SHEET_EXIT_MS - Date.now()) : 0);
    return () => clearTimeout(tm);
  }, [shownWindow, nextSheet, otherSheetUp, homeFocused, screenCovered, windowShown]);

  // …and a personal link's: what holds nothing typed makes room, a form is kept, and her
  // profile opens once it is closed. An order kept from before the sign-in goes first (a beat,
  // for the one that is only now being read). Nothing more opens where she is the one on the
  // screen already, or the one that order is for (1.1.2027).
  useEffect(() => {
    if (!link) return;
    cameForElse.current = true; rateAskSeen.current = true; // here for this: the first run's help and the rating wait for the next visit
    const tm = setTimeout(() => {
      if ([resume?.cleanerId, profile?.id, booking?.id].includes(link.id)) { linkDone(); return; }
      if (resume || nextSheet || (resumeVisit.current && !resumeRead.current)) return;
      if (otherSheetUp) {
        setProfile(null); setDrawer(false); setFilterVisible(false); setA11yOpen(false); setFreeSheetOpen(false);
        setQuickRebookOpen(false); setWhenCalOpen(false); setEnlargedPhoto(null); setGuestAsk(null);
        return;
      }
      linkDone();
      openInTurn(() => { setProfileReviews(false); setProfile({ id: link.id, opening: true }); });
    }, 60);
    return () => clearTimeout(tm);
  }, [link, linkDone, resume, nextSheet, otherSheetUp, profile, booking, cleanersLoaded]);

  // ── The rating window (lib/RateWindow, 23.12.2026) ────────────────────────
  const closeRating = () => { setPendingReviewBooking(null); setShowMandatoryReview(false); setRateAsked(false); };
  const openRating = (b: any) => { setPendingReviewBooking(b); setRateAsked(true); setShowMandatoryReview(false); };
  // "Rate this cleaning", from a push: taken when home comes to the front, and at
  // once when it is there already (it gets no focus then). Not by the visitor's
  // home, nor before the role is known: the ask waits for the client's own home.
  useFocusEffect(useCallback(() => {
    if (visitor || myRole !== 'client') return;
    const take = () => {
      const id = takeRateAsk(Date.now());
      if (!id) return;
      rateAskWaits.current = true; rateAskSeen.current = true;
      cameForElse.current = true;
      setRateAskId(id);
    };
    take();
    return onRateAsk(take);
  }, [visitor, myRole]));
  // The booking is read fresh: one rated on another device says so, and one that
  // is gone, cancelled, not over yet or another account's opens nothing.
  const ratingAnother = shownWindow === 'review' && !!pendingReviewBooking && pendingReviewBooking.id !== rateAskId;
  useEffect(() => {
    // Another job is being rated right now: what is typed there is kept, and this one is next.
    if (!rateAskId || ratingAnother) return;
    // …while one that only waits its turn, unseen, makes way: it is not the one he asked for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (pendingReviewBooking && pendingReviewBooking.id !== rateAskId) closeRating();
    const uid = auth.currentUser?.uid ?? '';
    let alive = true;
    const settle = () => { rateAskWaits.current = false; setRateAskId(''); };
    getDoc(doc(db, 'bookings', rateAskId)).then(snap => {
      if (!alive) return;
      const b: any = snap.exists() ? { ...shapeJob(snap.data()), id: snap.id } : null;
      const outcome = auth.currentUser?.uid === uid ? rateAskOutcome(b, uid, new Date()) : 'none';
      if (outcome === 'open') {
        // Whatever holds nothing typed makes room. A form is kept, and the window
        // opens when it closes (the queue's hold).
        setProfile(null); setDrawer(false); setFilterVisible(false); setA11yOpen(false);
        setFreeSheetOpen(false); setQuickRebookOpen(false);
        openRating(b);
      } else if (outcome === 'rated') showToast(settleWords(lang).rateAlready);
      settle();
    }).catch(err => {
      if (!alive) return;
      settle();
      // Refused: it is not his, or it is gone.
      if (err?.code === 'permission-denied') return;
      logError('home:rateAsk', err);
      Alert.alert('', t.rebookLoadError);
    });
    return () => { alive = false; };
    // Once per ask: the words are the ones of the moment it was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rateAskId, ratingAnother]);
  // Asked for: the window does not come by itself as well on this entry.
  useEffect(() => {
    if (rateAsked && pendingReviewBooking) takeRatingAsk(auth.currentUser?.uid ?? '', [...(clientDocs ?? []), pendingReviewBooking], new Date());
  }, [rateAsked, pendingReviewBooking, clientDocs]);
  // By itself: once each time he comes in, on the latest cleaning that is over and
  // not rated — or when one ends while he is here, on the minute clock.
  useEffect(() => {
    if (visitor || myRole !== 'client' || !clientDocs) return;
    if (pendingReviewBooking || rateAskWaits.current || rateAskId) return;
    const uid = auth.currentUser?.uid ?? '';
    if (cameForElse.current) {
      cameForElse.current = false;
      takeRatingAsk(uid, clientDocs, minute);
      return;
    }
    // Not over what he is typing: the next minute asks again (as on the website).
    if (Keyboard.isVisible()) return;
    const b = takeRatingAsk(uid, clientDocs, minute);
    if (!b) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPendingReviewBooking(b); setShowMandatoryReview(true);
  }, [visitor, myRole, clientDocs, minute, pendingReviewBooking, rateAskId]);
  const onRated = (stars: number) => {
    const rated = pendingReviewBooking;
    closeRating();
    showToast(settleWords(lang).rateSent);
    if (!rated) return;
    // The admin's block ends with the last of them.
    setIsBlocked(was => was && !!jobToRate(rated.id));
    // Done by now whatever its status says: a job the provider never closed is
    // rated once its hours are over, and rating it is the end of it.
    if (blockWith(rated.cleanerId) === 'none' && shouldOfferRebook({ ...rated, status: 'done' }, stars, [...clientDocsRef.current, ...myBookings])) setRebookOffer(rated);
  };
  // The job the block's button rates: as the window that opens by itself, whatever
  // was put off; with none there, the latest that can be — a block may be older
  // than the banner's own days.
  const jobToRate = (but = ''): any => {
    const jobs = (clientDocs ?? []).filter(b => b.id !== but);
    const now = new Date();
    return ratePopupJob(jobs, new Set(), now)
      ?? jobs.filter(b => canRateNow(b, now)).sort((a, b) => String(b.bookingDate).localeCompare(String(a.bookingDate)))[0] ?? null;
  };
  const rateToUnblock = () => {
    // Not arrived yet, or could not be read: neither is "nothing to rate".
    if (!clientDocs) { Alert.alert('', t.loadBookingsError); return; }
    const b = jobToRate();
    if (b) openRating(b);
    // Nothing left to rate: nothing he can do about it here, so it lets go, as "later" does.
    else setIsBlocked(false);
  };
  // The conversation with her, once the sheet has slid away (pushAfterSheet).
  const chatFromPay = (b: any) => {
    setPayFor(null);
    const me = auth.currentUser?.uid || '';
    setTimeout(() => router.push({ pathname: '/messages', params: {
      openChatId: [me, b.cleanerId].sort().join('_'),
      openOtherUid: b.cleanerId,
      openOtherName: b.cleanerName || '',
    } }), SHEET_EXIT_MS);
  };
  // The calendar offer, once the help has been seen or closed and nothing else
  // is on screen — no review, popup, new booking, urgent request or block.
  // First sign-in stacked four windows (see helpChecked above).
  useEffect(() => {
    if (calendarOffered.current || !helpChecked || boardHelpOpen || showMandatoryReview || screenCovered
      || isBlocked || confirmedPopup || cancelledPopup || newBookingModal || urgentPopupReq || rebookOffer
      || rateAsked || payFor) return;
    const timer = setTimeout(() => {
      calendarOffered.current = true;
      void primeCalendarPermission();
    }, 1200);
    return () => clearTimeout(timer);
  }, [helpChecked, boardHelpOpen, showMandatoryReview, screenCovered, isBlocked, confirmedPopup, cancelledPopup, newBookingModal, urgentPopupReq, rebookOffer, rateAsked, payFor]);
  const shownUrgentRef = useRef<Set<string>>(new Set()); // בקשות שכבר הוצגו — לא להקפיץ שוב
  const urgentInitedRef = useRef(false);
  // The open requests as of the latest snapshot. The check before the window
  // awaits a bookings read; a request taken or withdrawn meanwhile opened a
  // window for a job that was gone (seen in the simulator, 13.12.2026).
  const liveUrgentIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (myRole !== 'cleaner') return;
    const q = query(collection(db, 'urgentRequests'), where('status', '==', 'open'));
    const unsub = onSnapshot(q, { includeMetadataChanges: true }, async snap => {
      // What was open before is what the server first answers with, not the phone's
      // empty copy: with no reception, every open request came as a new one.
      const kind = listAnswer(urgentInitedRef.current, snap);
      if (kind === 'same' || kind === 'cache') return;
      const now = new Date();
      const reqs = snap.docs.map(d => ({ ...shapeJob(d.data()), id: d.id } as any)).filter((r: any) => isUrgentRequestLive(r, now) && !releasedByMe(r, auth.currentUser?.uid) && blockWith(String(r.clientUid || '')) === 'none');
      // A request someone took, or the client withdrew, leaves this set: a popup
      // still waiting for it (e.g. behind a gate) goes with it.
      liveUrgentIdsRef.current = new Set(reqs.map((r: any) => r.id));
      setUrgentPopupReq((cur: any) => (cur && !liveUrgentIdsRef.current.has(cur.id) ? null : cur));
      // טעינה ראשונית — מסמנים את כל הקיימות כ"הוצגו" בלי להקפיץ (מונע הקפצת backlog)
      if (!urgentInitedRef.current) {
        reqs.forEach((r: any) => shownUrgentRef.current.add(r.id));
        urgentInitedRef.current = true;
        return;
      }
      // רק בקשות חדשות ממש (שעוד לא הוצגו). כולן מסומנות מיד — לא להקפיץ פעמיים —
      // ונבדקות מהחדשה לישנה: קודם נבדקה רק החדשה ביותר, וכשהיא סוננה (רחוקה,
      // מחוץ לשעות) האחרות לא הוצגו ולא סומנו, וקפצו רק בעדכון אקראי מאוחר יותר.
      const fresh = reqs
        .filter((r: any) => !shownUrgentRef.current.has(r.id))
        .sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      if (fresh.length === 0) return;
      fresh.forEach((r: any) => shownUrgentRef.current.add(r.id));
      // Under a gate (lib/screenCover) no window: it would wait there for hours
      // and open on a request that may be gone, at any hour. It is on her board.
      if (screenCoveredRef.current) return;
      const uid = auth.currentUser?.uid;
      const me = myUrgentProfileRef.current;
      // אותם סינונים שהפוש עובר, כדי שמנקה שלא עובדת ביום הזה, או רחוקה, או
      // יקרה מהתקרה, לא תקבל חלון מסך-מלא על עבודה שלא נשלחה אליה בפוש.
      const forMe = (r: any) => {
        // בקשה שהלקוח ערך היא אותה בקשה עם פרטים אחרים: מי שכבר קיבל/ה עליה
        // התראה רואה את השינוי בלוח, בלי חלון מסך-מלא נוסף.
        if (uid && Array.isArray(r.alertedBefore) && r.alertedBefore.includes(uid)) return false;
        const start = hourOfTime(r.startTime);
        if (Number.isFinite(start) && !urgentStartAllowed(start)) return false;
        // Range, price, the kinds of cleaning she offers, hours, and the hours she is at
        // work or blocked in her diary — the push's own test (lib/urgentReach). At night and
        // on Shabbat too: no push, and so no window either, but in hours she set herself.
        const at = getJobCoords(r);
        const km = at && me.coords ? getDistanceKm(me.coords.lat, me.coords.lng, at.lat, at.lng) : null;
        return urgentReach(me, km, { dateStr: String(r.dateStr ?? ''), startTime: String(r.startTime ?? ''), hours: Number(r.hours) || 2, maxPrice: Number(r.maxPrice || 0), services: r.serviceType }, israelNow()) === 'ring';
      };
      for (const req of fresh.filter(forMe)) {
        // An earlier one's bookings read may have let this one go meanwhile.
        if (!liveUrgentIdsRef.current.has(req.id) || screenCoveredRef.current) continue;
        if (!uid || !req.dateStr || !req.startTime) { setUrgentPopupReq(req); return; }
        let skip = false;
        try {
          const wants = bookingBusyWindow({ bookingDate: req.dateStr, startTime: req.startTime, hours: Number(req.hours) || 1 });
          // The day either side too: a job last night can run into this morning.
          const mine = await myBookingsAround(uid, req.dateStr);
          mine.forEach(d => {
            const b: any = d.data();
            if (b.urgentRequestId === req.id) { skip = true; return; } // כבר תפסתי את הבקשה הזו
            // "תפוס" כמו בלוח ובפוש (occupiesCleanerTime): הזמנה ישירה שעוד לא
            // נענתה, או שפגה, לא מחזיקה את השעה. קודם כל הזמנה שלא בוטלה או
            // הסתיימה הסתירה את החלון, והבקשה הופיעה בלוח בלי שום התראה.
            if (!occupiesCleanerTime(b) || !b.startTime) return;
            const held = bookingBusyWindow({ bookingDate: b.bookingDate, startTime: b.startTime, hours: Number(b.hours) || 1 });
            // With the hours she has asked to add to it, as on the board (23.12.2026).
            if (wants && held && windowsOverlap(wants, windowWithAskedHours(held, b))) skip = true; // תפוס בשעה חופפת
          });
        } catch (_) { skip = false; }
        // Still open, and still no gate, after the read above.
        if (!liveUrgentIdsRef.current.has(req.id) || screenCoveredRef.current) continue;
        if (!skip) { setUrgentPopupReq(req); return; }
      }
    }, () => {});
    return () => unsub();
  }, [myRole]);

  // ── מאזין לאישור הזמנה ע"י מנקה → פופאפ ללקוח ─────────────────────────────
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    // No orderBy here on purpose. Pairing where('clientUid') with
    // orderBy('createdAt') needs a composite index, the project has none, and
    // Firestore answers such a query with FAILED_PRECONDITION rather than data.
    // The error callback below swallowed it, so this listener silently never
    // fired: no calendar entry for the client, no permission prompt, no removal
    // on cancellation, and no confirmed/cancelled popup either.
    //
    // The order never mattered — every document is handled independently — so
    // dropping it is the fix, not adding an index to maintain.
    // A cancellation that happened while the app was closed never got its
    // popup: the first snapshot marks everything already there as seen. The
    // client came back to a cancelled job with no word about it and no way to
    // repost it, because this popup is the app's only repost button. Now it is
    // shown once per device, newest first, while the slot is still ahead.
    const SEEN_CANCELLED_KEY = `seen_cancelled_${uid}`;
    const readSeenCancelled = async (): Promise<string[]> => {
      try { const raw = await SecureStore.getItemAsync(SEEN_CANCELLED_KEY); return raw ? JSON.parse(raw) : []; }
      catch { return []; }
    };
    const announceMissedCancellation = (rows: any[]) => {
      readSeenCancelled().then(seen => {
        const now = Date.now();
        const next = rows
          .filter(b => !seen.includes(b.id))
          .filter(b => {
            return (startDateOf(b)?.getTime() ?? 0) > now;
          })
          .sort((a, b) => String(b.cancelledAt || '').localeCompare(String(a.cancelledAt || '')));
        // Every one still ahead, newest first — not only the newest.
        next.forEach(raiseCancelled);
      }).catch(() => {});
    };
    // Called off by somebody else: the provider, or the management (24.12.2026 —
    // the server cancels the cleanings ahead of an account that was blocked, and
    // the client found out on the day). As the website's useBookingStatusNotify.
    const calledOff = (b: any) => b?.cancelledBy === 'cleaner' || b?.cancelledBy === 'admin';
    const q = query(collection(db, 'bookings'), where('clientUid', '==', uid));
    // The history is the server's first answer (lib/listAnswer, 24.12.2026): with
    // no reception the phone's own empty copy came first, and every old approval
    // and cancellation was announced once the connection was back.
    let heard = false;
    // Which bookings a cleaner was holding, so a hand-back can be told apart.
    const unsub = onSnapshot(q, { includeMetadataChanges: true }, snap => {
      const kind = listAnswer(heard, snap);
      if (kind === 'same' || (kind === 'cache' && snap.empty)) return;
      if (kind !== 'cache') heard = true;
      const initialLoad = kind === 'first';
      // Every field at its type, and the word stored for "no name" read as none
      // (lib/docShape): read raw here, the windows below said "נותן שירות" to a
      // reader of any language (24.12.2026). The document's own id last: a stored
      // `id` must not stand in for it (23.12.2026, test/docIds.test.mjs).
      const rows: any[] = snap.docs.map(d => ({ ...(shapeJob(d.data()) as any), id: d.id }));
      clientDocsRef.current = rows;
      setCancelledWins(cancelledOnClient(rows));
      // For the banner. Offline Firestore answers an empty list from its cache
      // instead of failing: that is not "no bookings".
      if (!(snap.empty && snap.metadata.fromCache)) setClientDocs(rows);
      const missed: any[] = [];
      // Left unannounced because the slot was booked again: seen, for good — or
      // it would pop on a later open once the new booking went (review finding).
      const quietlySeen: string[] = [];
      // The client's jobs still waiting on the board, soonest first — the list
      // "ניקיון בזמן שלך" shows with an ✏️ beside each.
      setMyOpenJobs(rows
        .filter((b: any) => b.open === true && !b.cleanerId && b.status === 'pending'
          && (startDateOf({ ...b, startTime: b.startTime || '23:59' })?.getTime() ?? 0) > Date.now())
        .sort((a: any, b: any) => `${a.bookingDate} ${a.startTime}`.localeCompare(`${b.bookingDate} ${b.startTime}`)));
      // A provider asking for more time — answered from the sheet below, on
      // whatever snapshot it arrives, the first one included.
      setExtensionAsks(rows.filter((b: any) => !!pendingExtension(b)));
      // And keep the client's own list current. It is read once at sign-in, so
      // a change made since — more time approved (4 h, ₪360), a status moved by
      // the provider — went on showing the old figures until the app restarted.
      // Fields from the snapshot over what is held, which keeps the private
      // address details merged in at load.
      const fresh = new Map(rows.map(b => [b.id, b]));
      setMyBookings(prev => {
        let changed = false;
        const next = prev.map(b => {
          const f = fresh.get(b.id);
          if (!f) return b;
          changed = true;
          // The document as it is now — a field the server removed (a request
          // answered, a start undone) goes — plus the private details held.
          return { ...detailsOf(b), ...f, id: b.id };
        });
        return changed ? next : prev;
      });
      // Bookings the client already reposted, from here or the website, need no
      // offer to repost them.
      // Not one the server put back by itself while it is still out: the client
      // has not seen that, and is told it in the popup ("posted again", with a
      // way to take it down). Once that copy is cancelled — the client took it
      // down, edited it, or it went out again — the old booking is settled, and
      // another device must not offer to post it again (review, 16.12.2026).
      const reposted = new Set(rows
        .filter(x => !(x?.autoReposted && x?.status !== 'cancelled')).map(x => x?.repostedFrom).filter(Boolean));
      const back: Record<string, { id: string; open: boolean }> = {};
      rows.forEach(v => {
        if (!v.autoReposted || !v.repostedFrom || v.status === 'cancelled') return;
        back[String(v.repostedFrom)] = { id: v.id, open: v.open === true && !v.cleanerId && v.status === 'pending' };
      });
      setBoardBack(prev => (JSON.stringify(prev) === JSON.stringify(back) ? prev : back));
      // A slot the client has booked again since — the same date and hour, still
      // live — is not news: "נדחתה" about it, after the new booking was approved,
      // read as if the new one had been turned down (Ofek, 7.11.2026: it surfaced
      // the moment a review closed, and looked like the review had done it).
      const LIVE = ['pending', 'confirmed', 'onway', 'active', 'done'];
      // Not the job the server put back for that same booking (autoReposted):
      // it sits at the same hour, and read as "booked again" it silenced the
      // very notice that tells the client so (16.12.2026).
      const liveDocs = rows.filter(x => LIVE.includes(String(x.status)) && x.bookingDate);
      const slotRebooked = (x: any, id: string) => liveDocs.some(y => y.id !== id
        && y.bookingDate === (x?.bookingDate || '') && (y.startTime || '') === (x?.startTime || '')
        && !(y.autoReposted && y.repostedFrom === id));
      const statusNow = new Map(rows.map(x => [x.id, x.status]));
      const visitNews = (b: any) => statusNow.get(b.id) === 'cancelled'
        && !reposted.has(b.id) && !slotRebooked(b, b.id);
      // Visits of a regular cleaning called off together: news while any is.
      cancelledStillNewsRef.current = (b: any) => (Array.isArray(b?.seriesGroup) ? b.seriesGroup.some(visitNews) : visitNews(b));
      snap.docs.forEach(d => {
        const data: any = shapeJob(d.data());
        // Calendar sync is NOT done here any more — it lives in _layout.tsx, so
        // it runs on every screen instead of only while this one is mounted.
        // This listener is now purely about the popups below.
        //
        // טעינה ראשונה — מסמנים את המצב הקיים כ"נראה" בלי להקפיץ פופאפים,
        // אחרת כל אישור/ביטול ישן היה קופץ מחדש בכל פתיחת מסך.
        // A booking already past its confirmation was confirmed before this
        // screen opened. Without this, a cleaner pressing "on my way" and then
        // undoing it brought the booking back to `confirmed`, and the client
        // was told "🎉 confirmed" about a booking approved hours earlier.
        if (data.status === 'onway' || data.status === 'active' || data.status === 'done') seenConfirmedRef.current.add(d.id);
        // The phone's own copy, before the server answered: drawn, and nothing said of it.
        if (kind === 'cache') return;
        if (initialLoad) {
          if (data.status === 'confirmed') seenConfirmedRef.current.add(d.id);
          if (data.status === 'cancelled') {
            seenCancelledRef.current.add(d.id);
            if (calledOff(data) && !reposted.has(d.id)) {
              if (slotRebooked(data, d.id)) quietlySeen.push(d.id); else missed.push({ ...data, id: d.id });
            }
          }
          return;
        }
        // עבודה שנלקחה מהלוח ולא אושרה וחזרה ללוח — בלי חלון (אופק, 12.12.2026).
        // הלקוח לא שמע שנלקחה, וכמה נותני שירות שלוקחים ומחזירים הקפיצו לו
        // "נותן השירות לא יוכל להגיע" על כל אחד. הוא שומע כשמאשרים.
        // זיהוי מעבר חדש ל-confirmed
        if (data.status === 'confirmed' && !seenConfirmedRef.current.has(d.id)) {
          seenConfirmedRef.current.add(d.id);
          // Already on screen in the booking flow — marking it seen without
          // opening the dialog is what keeps it to one confirmation.
          // A visit the server booked for an approved regular cleaning: the
          // client heard once, when the series was approved — not again each
          // time a visit is added at its end.
          if (!data.seriesIndex && !wasAnnounced(d.id)) {
            const item = { ...data, id: d.id };
            setConfirmedPopup((cur: any) => {
              if (!cur || cur.id === item.id) return cur ?? item;
              if (!confirmedQueueRef.current.some(x => x.id === item.id)) confirmedQueueRef.current.push(item);
              return cur;
            });
          }
        }
        // Approved and called off a moment later: "approved!" still waiting its
        // turn would tell the opposite of what is so (16.12.2026).
        if (data.status === 'cancelled') {
          confirmedQueueRef.current = confirmedQueueRef.current.filter(x => x.id !== d.id);
          setConfirmedPopup((cur: any) => (cur && cur.id === d.id ? null : cur));
        }
        // ביטול ביוזמת המנקה — הלקוח נשאר בלי מנקה, אז מציגים לו את מלוא פרטי
        // ההזמנה שבוטלה ומציעים לפרסם אותה מחדש.
        if (data.status === 'cancelled' && calledOff(data)
            && !seenCancelledRef.current.has(d.id) && !reposted.has(d.id)) {
          seenCancelledRef.current.add(d.id);
          if (slotRebooked(data, d.id)) quietlySeen.push(d.id);
          else raiseCancelled({ ...data, id: d.id });
        }
      });
      if (quietlySeen.length) markCancelledSeen(quietlySeen);
      if (initialLoad && missed.length) announceMissedCancellation(missed);
    }, err => {
      // Was `() => {}`. That empty handler is what let a missing index hide:
      // the listener failed on every snapshot and looked exactly like a client
      // who simply had no bookings.
      logError('home:clientBookings', err);
    });
    return () => unsub();
    // `t` is read only for the hand-back alert's wording. Listing it would tear the
    // bookings listener down and rebuild it on every language change, replaying
    // the first-snapshot logic for nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load real cleaners from Firestore — בזמן אמת (מנקה חדש מופיע מיד)
  //
  // נותן שירות רואה כאן את לוח העבודות, לא את הרשימה: בלי התנאי הזה כל פתיחה
  // שלו קראה את כל נותני השירות, וכל שינוי אצל אחד מהם נשלח לכולם (20.12.2026).
  // הוא מאזין למסמך שלו בלבד — ממנו נקבע המיקום שלו למטה. ממתינים לתפקיד; עד
  // שהוא ידוע המסך ממילא לא מצייר כלום.
  useEffect(() => {
    const myId = auth.currentUser?.uid;
    if (myRole === null || (myRole === 'cleaner' && !myId)) return;
    // The role stays in the query for her too: the rules allow a listing only of providers.
    const all = query(collection(db, 'users'), where('role', '==', 'cleaner'));
    const watch = listWatch(setCleanersLoad);
    let drawn = false;
    const unsub = onSnapshot(myRole === 'cleaner' ? query(all, where(documentId(), '==', myId)) : all, { includeMetadataChanges: true }, snap => {
      watch.heard(snap);
      // Only where the answer came from has changed: the list is the one on screen.
      if (drawn && !snap.docChanges().length) return;
      drawn = true;
      // false מופיע רק על חשבון שנרשם תחת דרישת אימות המייל ועדיין לא אימת — הוא
      // אינו יכול להתחבר, ולכן הצגתו הייתה מציעה ללקוחות מנקה שלעולם לא יענה.
      // לכל מסמך ישן אין את השדה הזה, והוא ממשיך להופיע.
      // וגם לא מי שהמנהל חסם (blocked) — היא הופיעה ואפשר היה להזמין אותה (סקירה 20.12.2026).
      const list = snap.docs.filter(d => d.data().emailVerified !== false && d.data().blocked !== true).map(toCleaner);
      // סדר בסיס יציב בלבד. סדר התצוגה בפועל נקבע בסוף צינור הסינון דרך
      // compareCleaners (lib/displayOrder).
      list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
      setRealCleaners(list);
      setCleanersLoaded(true);

      // One-time precise geocoding: cleaners with an address but no saved lat/lng
      // get their full address geocoded so the pin sits on the real street
      // address (not the city centre). Update the displayed coords locally, and
      // persist back to Firestore only for the current user's own doc (rules).
      const myUid = auth.currentUser?.uid;
      snap.docs.forEach(async d => {
        const data: any = shapeCleaner(d.data());
        const hasCoords = typeof data.lat === 'number' && typeof data.lng === 'number' && !isNaN(data.lat) && !isNaN(data.lng);
        const addr = data.cleanerAddress || data.address;
        if (hasCoords || !addr || _geocodedCleaners.has(d.id)) return;
        _geocodedCleaners.add(d.id);
        try {
          // Only an answer in her own town (lib/phonePlace): the phone gives the first
          // hit there is, and a "הרצל 5" of חריש stood in Ness Ziona, and was saved
          // there. No town known, or an answer elsewhere: she stays on her town.
          const r = await phonePlace(String(addr), cityFromAddress(String(addr), CITY_COORDS) || String(data.city || ''));
          if (r) {
            setRealCleaners(prev => prev.map(c => c.id === d.id ? { ...c, lat: r.lat, lng: r.lng } : c));
            if (myUid && d.id === myUid) {
              // Rounded, like every other write of a cleaner's public position.
              // See lib/privateProfile.
              await updateDoc(doc(db, 'users', d.id), { lat: publicCoord(r.lat), lng: publicCoord(r.lng) });
            }
          }
        } catch (err) { logError('home:write', err); }
      });
    }, err => { logError('home:cleaners', err); watch.lost(); });
    return () => { watch.stop(); unsub(); };
  }, [myRole, cleanersTries]);

  // Zoom to user location whenever nearbyMode turns on (or coords arrive while mode is on)
  // ── מאזין הודעות לא נקראות ────────────────────────────────────────────────
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const q = query(collection(db, 'chats'), where('participants', 'array-contains', uid));
    const unsub = onSnapshot(q, snap => {
      // שיחה שהמשתמש הסתיר לא נספרת — אי אפשר לפתוח אותה כדי לסמן כנקראה.
      // Through shapeChat: a thread any account can plant, with a map for
      // unreadBy, threw here at every launch (security review, 21.12.2026).
      const count = snap.docs.filter(d => {
        const x = shapeChat(d.data());
        return x.unreadBy.includes(uid) && !x.deletedFor.includes(uid);
      }).length;
      setUnreadCount(count);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (nearbyMode && userCoords && mapRef.current) {
      // תצוגה רחבה יותר סביב מיקום המשתמש (~45 ק"מ)
      mapRef.current.animateToRegion(
        { latitude: userCoords.lat, longitude: userCoords.lng, latitudeDelta: 0.5, longitudeDelta: 0.58 },
        700,
      );
    }
    // Again once the map is there: a place found before it was drawn moved nothing on
    // an iPhone, and the home stayed on a map from Cairo to Damascus (25.12.2026).
  }, [nearbyMode, userCoords, mapReady]);

  // A provider whose phone gives no place: the map on the place of her profile, which her
  // kilometres are measured from. It stayed from Cairo to Damascus, with every job on one
  // dot (31.12.2026). Once; not over the phone's own place, nor over a map she has moved.
  const ownPlaceShown = useRef(false);
  // Blocked, the strip stands in place of the map: let in again, the map is a new one. It was
  // taken for the old one, ready and placed, and stayed from Cairo to Damascus (1.1.2027).
  useEffect(() => { if (blocked) { setMapReady(false); ownPlaceShown.current = false; visitorMapFitted.current = false; } }, [blocked]);
  useEffect(() => {
    if (blocked || ownPlaceShown.current || !mapReady || !myCleanerCoords || myPlaceUnknown || userCoords || visitorMapFitted.current) return;
    ownPlaceShown.current = true;
    mapRef.current?.animateToRegion(
      { latitude: myCleanerCoords.lat, longitude: myCleanerCoords.lng, latitudeDelta: 0.5, longitudeDelta: 0.58 },
      700,
    );
  }, [mapReady, myCleanerCoords, myPlaceUnknown, userCoords]);

  const handleNearby = () => {
    if (!userCoords) {
      // Location not ready yet — try to fetch again
      Alert.alert(t.error, t.locationDenied);
      return;
    }
    const next = !nearbyMode;
    setNearbyMode(next);
    if (next) {
      setRegion('all');
      setSearch('');
    }
  };

  const handleRegion = (key: string) => {
    setRegion(key);
    setSelected(null);
    setNearbyMode(false);
    if (key === 'all') setSearch('');
    mapRef.current?.animateToRegion(REGION_DEFAULTS[key], 600);
  };

  const leaveAccount = async () => {
    // The address stays for the sign-in form (app/login, 24.12.2026).
    await SecureStore.deleteItemAsync('remember_pass').catch(() => {});
    await signOutOfDevice();
    toFront(router);
  };
  const handleLogout = () => {
    Alert.alert(t.logoutConfirm, t.logoutMsg, [
      { text: t.cancel, style: 'cancel' },
      { text: t.logoutConfirm, style: 'destructive', onPress: leaveAccount },
    ]);
  };

  // התפקיד עוד לא ידוע — לא מציגים כלום.
  //
  // resolveRole מבדיל בין null ל-'client' בדיוק כדי לא לנחש, ומי שקורא לו כאן
  // מכבד את זה. אבל הרנדר נכתב כולו כ-`myRole !== 'cleaner'`, כלומר null נפל
  // לצד הלקוח: מנקה שפתחה את האפליקציה קיבלה את מסך הלקוח — רשימת המנקים,
  // כותרת ההזמנה, מצב ריק של לקוח — עד שהמסמך הגיע, ואם הוא לא הגיע (פתיחה
  // בלי רשת) גם אחרי. משם היא יכלה להיכנס לזרימת הזמנה של לקוח.
  // A visitor has no role at all (app/index): the visitor's home, not the spinner.
  // After four seconds, what happened and a way on, as on the website
  // (ProtectedRoute): it turned with no end (24.12.2026, lib/noRole). The role
  // is still never guessed, and when it does come the screen goes on by itself.
  if (myRole === null && !visitor) {
    const why = noRoleState(roleWaited, roleAnswer);
    const outline = { ...BTN, alignSelf: 'stretch' as const, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue };
    return (
      <SafeAreaViewCtx style={[s.wrap, { alignItems: 'center', justifyContent: 'center' }]} edges={['left', 'right']}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        {why === 'wait' || leaving ? <ActivityIndicator size="large" color="#10B981" /> : (
          <View style={{ width: '100%', maxWidth: 360, paddingHorizontal: 24, gap: 12, alignItems: 'center' }}>
            <T accessibilityLiveRegion="polite" style={{ fontSize: 16, lineHeight: 24, color: C.textDark, textAlign: 'center', marginBottom: 6 }}>
              {trNow(why === 'closed' ? 'loginErrDisabled' : why === 'noProfile' ? 'noProfile' : 'profileMissing')}
              {why === 'noProfile' ? `\n\n${trNow('noProfileFinish')}` : ''}
            </T>
            {why !== 'closed' && (
              <TouchableOpacity accessibilityRole="button" style={{ ...BTN, alignSelf: 'stretch', backgroundColor: C.blue }}
                onPress={() => { setRoleWaited(false); setRoleAnswer(null); setRoleTry(n => n + 1); }}>
                <T style={{ fontSize: 15, fontWeight: '800', color: C.white, textAlign: 'center' }}>{t.tryAgainBtn}</T>
              </TouchableOpacity>
            )}
            {(why === 'noProfile' || why === 'closed') && (
              <TouchableOpacity accessibilityRole="button" style={outline} onPress={() => router.push('/support')}>
                <T style={{ fontSize: 15, fontWeight: '800', color: C.blue, textAlign: 'center' }}>{t.drawerSupport}</T>
              </TouchableOpacity>
            )}
            <TouchableOpacity accessibilityRole="button" style={outline}
              onPress={() => { setLeaving(true); void leaveAccount().finally(() => setLeaving(false)); }}>
              <T style={{ fontSize: 15, fontWeight: '800', color: C.blue, textAlign: 'center' }}>{t.drawerLogout}</T>
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaViewCtx>
    );
  }

  // The client's header has the cleaner's layout since 21.12.2026: the logo on
  // the button row, no long buttons (the "when" card below took their place).
  const slimHead = myRole === 'cleaner' || myRole === 'client';
  // The visitor's row has four labels; how large they may be on this screen,
  // in this language (lib/visitorHeader.ts).
  const visHdr = visitor ? visitorHeaderText(lang, columnWidth(winW), textScale, activeFilterCount > 0) : null;
  const visHdrText = visHdr && { alignSelf: 'stretch' as const, fontSize: visHdr.fontSize };
  const visHdrMax = visHdr ? visHdr.maxFontSizeMultiplier : 1.2;
  // Three cards in a row (lib/wide): each as wide as the next, also when the last row has one…
  const inRow = (card: React.ReactElement) => (cols > 1 ? <View style={{ width: cardWidth(winW) }}>{card}</View> : card);
  // …and under the last rows, room for the open card's lower part: nothing stands below them to be covered.
  const openRow = cols > 1 && selected && myRole !== 'cleaner' ? Math.floor(filtered.findIndex((c: any) => c.id === selected) / cols) : -1;
  const drawerRoom = openRow >= 0 && openRow >= Math.ceil(filtered.length / cols) - 2 ? drawerH + CARD_GAP : 0;
  const tw = t as any;
  // "הזמן" while a day is chosen: the booking form on that day, hour and length.
  // `shown`: how long the card said she is free for.
  const bookAtChosen = (cl: any, shown: number = whenLen) => {
    if (!whenPick) { setBooking(cl); return; }
    setPrebookData(null);
    // No length was picked on the card: the hours of the kinds her form opens on, when she is
    // free for all of them. By his last order, windows, a regular cleaning of four rooms was
    // booked for two hours (30.12.2026).
    const own = datePickStart({ lo: whenHour, hi: whenHour }, formHours(undefined, homeRooms, formServices(undefined, lastKinds, Array.isArray(cl?.types) ? cl.types : []))).n;
    const n = whenLenPicked ?? (whenFreeVerdict(cl, own) ? own : shown);
    setBookingPreset({ date: whenPick.ymd, s: whenHour * 60, e: (whenHour + n) * 60, exact: true });
    setBooking(cl);
  };
  const onBookCard = whenOn ? bookAtChosen : setBooking;
  // The visitor's ask → sign up or in: what they were about to do is kept
  // (lib/guestIntent) and done once they are in (actOnIntent, signed in).
  // "לא עכשיו" only closes the ask: scroll, filters, search, day and an open
  // profile all stay.
  const toAccount = (path: '/register' | '/login') => {
    if (!guestAsk) return;
    saveIntent({
      kind: guestAsk.kind, cleanerId: guestAsk.cleanerId,
      // A calendar day travels with the ask; today / tomorrow is read off the card.
      when: guestAsk.when !== undefined ? guestAsk.when
        : whenOn && whenPick ? { urgent: whenPick.urgent, ymd: whenPick.ymd, h: whenHour, n: whenLen, ...(whenLenPicked ? { picked: true } : {}) } : null,
      q: search.trim() || undefined,
    });
    setGuestAsk(null);
    setProfile(null);                 // an RN Modal stays over a pushed screen
    pushAfterSheet(router, path);     // once the sheet has gone (SHEET_EXIT_MS)
  };
  const guestAskWindow = <GuestAskOverlay onSignUp={() => toAccount('/register')} onLogin={() => toAccount('/login')} onClose={() => setGuestAsk(null)} />;
  const visitorBook = (cl: any) => requireAccount('book', String(cl.id));
  const visitorChat = (cl: any) => requireAccount('chat', String(cl.id));
  // Signed in from the visitor's home: what they pressed, on this render's list
  // (the resume effects above wait for the restored day to be drawn).
  const actOnIntent = (it: GuestIntent) => {
    const find = (id: string) => ALL_CLEANERS.find((c: any) => c.id === id || c.uid === id) ?? null;
    const inList = (id: string) => filtered.find((x: any) => x.id === id) ?? null;
    // The visitor's list could not know his home: free for as long as he was shown her, and not
    // for the hours of all his rooms, she is still his to book, for that long (30.12.2026).
    const shown = it.when?.n ?? whenLen;
    // Where it leads (lib/guestIntent, tested); here it is only carried out.
    const step = resumeAction(it, {
      bookable: whenOn && !!whenPick && !whenLate,
      urgentCard: whenOn && !!whenPick?.urgent,
      inList: (id) => !!inList(id),
      freeThen: (id) => { const c = find(id); return !!c && !!(whenFreeVerdict(c) || whenFreeVerdict(c, shown)); },
      boardRange: (ymd) => whenRangeOf({ urgent: false, ymd }),
    });
    switch (step.act) {
      case 'bookAt': {
        const c = inList(step.cleanerId) ?? find(step.cleanerId);
        if (c) bookAtChosen(c, whenFreeVerdict(c) ? whenLen : shown);
        return;
      }
      case 'taken':
        showToast((t as any).guestResumeTaken ?? 'נותן השירות שבחרתם כבר לא פנוי בזמן הזה. הנה מי שפנוי', 'info');
        return;
      case 'book':
      case 'chat': {
        const c = find(step.cleanerId);
        if (!c) { Alert.alert('', t.cleanerNotFound); return; }
        if (step.act === 'chat') { openChat(c); return; }
        setPrebookData(null); setBookingPreset(null); setBooking(c);
        return;
      }
      case 'post':
        openPostJobAt({ ymd: step.ymd, h: step.h, seq: Date.now() });
        return;
      case 'postNew':
        openNewPostJob();
        return;
      case 'urgent':
        if (step.preset && whenPick) {
          urgentPresetRef.current = { date: whenPick.ymd === whenTodayYmd ? 'today' : 'tomorrow', h: whenHour, n: whenLenPicked ?? undefined };
        }
        setUrgentOpen(true);
        return;
    }
  };
  actOnIntentRef.current = actOnIntent;
  const profileAtChosen = whenOn && !!profile && filtered.some((c: any) => c.id === profile.id);
  // The card is a filled blue card with white chips (Ofek, 22.12.2026: "לא
  // מספיק בולטת"). Fixed colours, not C.*: the high-contrast palette turns its
  // text and borders black, unreadable on the blue. The same at rest and with a
  // day chosen — only the chosen chip changes.
  const whenChipStyle = (on: boolean, off: boolean) => ({
    flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 4,
    backgroundColor: on ? '#7C3AED' : off ? 'rgba(255,255,255,0.55)' : '#FFFFFF',
    shadowColor: '#042C53', shadowOpacity: off ? 0 : 0.18, shadowRadius: 3, shadowOffset: { width: 0, height: 2 }, elevation: off ? 0 : 2,
  });
  // `rest`: the chip's own colour while not chosen — purple for today and
  // tomorrow (an urgent request), blue for another date (the board).
  const whenChipText = (on: boolean, off: boolean, rest: string) => ({ fontSize: 16, fontWeight: '800' as const, color: on ? '#fff' : off ? TEXT.grey : rest, textAlign: 'center' as const, alignSelf: 'stretch' as const });
  const whenIsTodayChip = whenOn && whenUrgent && whenPick?.ymd === whenTodayYmd;
  const whenIsTomorrowChip = whenOn && whenUrgent && whenPick?.ymd === whenTomorrowYmd;
  const whenHourValues = whenRange ? Array.from({ length: whenRange.hi - whenRange.lo + 1 }, (_, i) => whenRange.lo + i) : [whenHour];
  // At night, by the hour chosen: rings at 08:00, or nobody (lib/urgentNight).
  const whenNight = whenUrgent && whenPick ? nightRowKey({ dateStr: whenPick.ymd, startTime: hhOf(whenHour) }, israelNow(new Date(nowMs))) : null;
  // The request that is out, as its waiting line names it (its own day and hour).
  const urgentWaitShown = urgentWaiting && !!urgentRequestId;
  // The same words as its row in the client's bookings (lib/urgentWait, 23.12.2026).
  const urgentWaitName = urgentWaitTitle(urgentWaitShown && urgentWaitSlot?.id === urgentRequestId ? urgentWaitSlot : null, whenNow, tw);
  // Why the client's list is empty, from his own search and filters: under the
  // empty list, and under the "when" card's "nobody free", where a filter's
  // doing read as nobody free near him (review 21.12.2026). With a day chosen
  // "available only" and "an opening this week" are not applied (steps 7 and
  // 9), so they are no reason then.
  const emptyReasons = (): string[] => {
    const reasons: string[] = [];
    if (search.trim())       reasons.push(trNow('nrSearch', { q: search.trim() }));
    if (filterCity.trim())   reasons.push(trNow('nrCity', { city: filterCity.trim() }));
    if (filterMaxPrice < 999) reasons.push(trNow('nrPrice', { price: filterMaxPrice }));
    if (filterMinRating > 0)  reasons.push(trNow('nrRating', { r: filterMinRating }));
    if (filterAvailOnly && !whenOn) reasons.push(trNow('nrAvail'));
    if (filterTypes.length > 0) reasons.push(trNow('nrTypes'));
    if (freeOnly && !whenOn)  reasons.push((t as any).freeNoneNearby ?? 'אין כרגע נותני שירות שהתפנה להם מקום באזור שלך.');
    return reasons;
  };
  const emptyReasonsBox = (reasons: string[]) => (
    <View style={{ backgroundColor: C.bluePale, borderRadius: 12, padding: 12, gap: 4, borderWidth: 1, borderColor: C.blueBorder, alignSelf: 'stretch' }}>
      <T style={{ fontSize: 13, fontWeight: '800', color: C.textDark, textAlign: 'center', marginBottom: 2 }}>{trNow('nrReasons')}</T>
      {reasons.map((r, i) => <T key={i} style={{ fontSize: 12, color: C.textDark, textAlign: 'right' }}>{r}</T>)}
    </View>
  );
  const whenReasons = whenOn && !whenLate && filtered.length === 0 ? emptyReasons() : [];
  const whenCard = myRole !== 'client' && !visitor ? null : (
    <View style={{ gap: 10, marginBottom: 4 }}>
      {/* The shadow on an outer view of the same blue: on Android elevation
          casts nothing without a background, and on iOS overflow:hidden would
          clip it. */}
      <View style={{ borderRadius: 16, backgroundColor: '#185FA5', shadowColor: '#185FA5', shadowOpacity: 0.38, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}>
      <LinearGradient colors={['#2E7CC4', '#185FA5']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, gap: 10 }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          {/* The title has the whole row, not a box of exactly its own width:
              on one Samsung (22.12.2026) the letters came out wider than they
              were measured, and "ניקיון?" went to a second line nobody saw
              (lib/PlainText.tsx). */}
          <View style={{ flex: 1, flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <MaterialIcons name="calendar-month" size={21} color="#fff" />
            </View>
            <T style={{ flex: 1, fontSize: 18, fontWeight: '900', color: '#fff', textAlign: 'right' }}>{tw.whenTitle ?? 'מתי צריך ניקיון?'}</T>
          </View>
          {whenOn && (
            // An X, not the words (Ofek, 22.12.2026); a screen reader still says them.
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={tw.whenClear ?? 'ביטול הבחירה'} onPress={() => setWhenPick(null)} hitSlop={{ top: 12, bottom: 10, left: 14, right: 14 }}>
              <MaterialIcons name="close" size={22} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
        <View style={{ flexDirection: 'row-reverse', gap: 6 }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ selected: whenIsTodayChip, disabled: !whenTodayUrgentOpen }}
            accessibilityHint={!whenTodayUrgentOpen ? tw.urgentTodayClosed : undefined}
            disabled={!whenTodayUrgentOpen}
            onPress={() => setWhenPick({ urgent: true, ymd: whenTodayYmd })}
            style={whenChipStyle(whenIsTodayChip, !whenTodayUrgentOpen)}>
            {/* To 0.7: the largest "Aujourd'hui" needs 0.72 on a narrow phone, and was cut (1.1.2027). */}
            <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={whenChipText(whenIsTodayChip, !whenTodayUrgentOpen, '#7C3AED')}>{t.urgentToday}</T>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ selected: whenIsTomorrowChip }}
            onPress={() => setWhenPick({ urgent: true, ymd: whenTomorrowYmd })}
            style={whenChipStyle(whenIsTomorrowChip, false)}>
            <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={whenChipText(whenIsTomorrowChip, false, '#7C3AED')}>{t.urgentTomorrow}</T>
          </TouchableOpacity>
          {/* Never chosen itself since 22.12.2026: its day opens the post form. */}
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setWhenCalOpen(true)}
            style={[whenChipStyle(false, false), { flex: 1.25 }]}>
            <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={whenChipText(false, false, '#185FA5')}>{tw.whenOtherDate ?? 'תאריך אחר'}</T>
          </TouchableOpacity>
        </View>
        {/* The first of the two ways: whatever day he picks goes to everybody
            (Ofek, 30.12.2026). The other one is said over the list. */}
        <View style={{ gap: 3 }}>
          {/* On a dark strip, so that it is not lost in the blue (Ofek, 1.1.2027). */}
          <View style={{ backgroundColor: '#0B2F57', borderRadius: 9, paddingVertical: 6, paddingHorizontal: 10, marginHorizontal: -8 }}>
            {/* One line where it nearly is one: its last word stood alone on a second (1.1.2027). */}
            <T {...(['he', 'ar'].includes(lang) && textScale * PixelRatio.getFontScale() <= 1.1 ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 } : {})} style={{ fontSize: 14, fontWeight: '700', color: '#fff', textAlign: 'right' }}>{tw.whenToAll ?? 'בוחרים יום והבקשה נשלחת לכל נותני השירות באזור שלך'}</T>
          </View>
          {/* A visitor's alone (30.12.2026): what it costs, before he asks. */}
          {visitor && <T style={{ fontSize: 12.5, fontWeight: '600', color: '#fff', textAlign: 'right' }}>{tw.freeLine ?? 'בלי עמלה, בלי מנוי'}</T>}
        </View>
        {whenOn && (
          <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <T style={{ fontSize: 12.5, fontWeight: '700', color: '#fff', textAlign: 'right' }} numberOfLines={1}>{tw.whenStartLbl ?? 'שעת התחלה'}</T>
              <SpinnerPicker compact accent={whenColor} value={whenHour} onChange={setWhenHour} values={whenHourValues} display={v => hhOf(v)} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T style={{ fontSize: 12.5, fontWeight: '700', color: '#fff', textAlign: 'right' }} numberOfLines={1}>{tw.whenLenLbl ?? 'כמה שעות'}</T>
              <SpinnerPicker compact accent={whenColor} value={whenLen} onChange={setWhenLen} values={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]} />
            </View>
          </View>
        )}
      </LinearGradient>
      </View>

      {/* What the header buttons used to lead back to: the urgent request that
          is out, and the jobs on the board nobody has taken yet. */}
      {urgentWaitShown && (
        <TouchableOpacity activeOpacity={0.85} accessibilityRole="button" onPress={() => setUrgentOpen(true)}
          style={{ borderRadius: 14, borderWidth: 1.5, borderColor: '#7C3AED', backgroundColor: '#F5F3FF', paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 14, fontWeight: '900', color: '#5B21B6', textAlign: 'right' }}>{urgentWaitName}</T>
            <T style={{ fontSize: 12, fontWeight: '600', color: '#6D28D9', textAlign: 'right', marginTop: 1 }}>{tw.whenUrgentWaitSub ?? 'הבקשה ממתינה לאישור נותן שירות'}</T>
          </View>
          <View style={{ ...BTN_SM, backgroundColor: '#7C3AED', paddingHorizontal: 12 }}>
            <T style={{ fontSize: 13, fontWeight: '800', color: '#fff', textAlign: 'center' }} numberOfLines={1}>{tw.whenUrgentWaitBtn ?? 'עריכה או ביטול'}</T>
          </View>
        </TouchableOpacity>
      )}
      {/* Its hour came and nobody took it: said once, with the way to another hour. */}
      {urgentEnded && !urgentWaitShown && (
        <View accessibilityLiveRegion="polite" style={{ borderRadius: 14, borderWidth: 1.5, borderColor: '#7C3AED', backgroundColor: '#F5F3FF', paddingVertical: 10, paddingHorizontal: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 8 }}>
            <T style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '800', color: '#5B21B6', textAlign: 'right' }}>{trNow('urgentNobody')}</T>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t.closeBtn} onPress={() => setUrgentEnded(false)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <MaterialIcons name="close" size={20} color="#6D28D9" />
            </TouchableOpacity>
          </View>
          <TouchableOpacity accessibilityRole="button" style={{ ...BTN_SM, alignSelf: 'stretch', backgroundColor: '#7C3AED', paddingHorizontal: 12 }}
            onPress={() => {
              setUrgentEnded(false);
              // The form this leads to opens as the request was sent (urgentAgainRef).
              urgentAgainRef.current = true;
              const n = Number(lastUrgentRef.current?.sent?.hours);
              if (n >= 1 && n <= 12) setWhenLen(n);
              setWhenPick({ urgent: true, ymd: whenTodayUrgentOpen ? whenTodayYmd : whenTomorrowYmd });
            }}>
            <T style={{ fontSize: 13, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{trNow('urgentPickHour')}</T>
          </TouchableOpacity>
        </View>
      )}
      {waitingJobs.length > 0 && (
        <TouchableOpacity activeOpacity={0.85} accessibilityRole="button" onPress={openNewPostJob}
          style={{ borderRadius: 14, borderWidth: 1.5, borderColor: C.blue, backgroundColor: C.blueLight, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <T style={{ flex: 1, fontSize: 14, fontWeight: '900', color: C.blueDark, textAlign: 'right' }}>
            {waitingJobs.length === 1
              ? (tw.whenJobsWaitOne ?? 'עבודה שפרסמת ממתינה לנותן שירות')
              : String(tw.whenJobsWaitMany ?? '{n} עבודות שפרסמת ממתינות').replace('{n}', String(waitingJobs.length))}
          </T>
          <View style={{ ...BTN_SM, backgroundColor: C.blue, paddingHorizontal: 12 }}>
            <T style={{ fontSize: 13, fontWeight: '800', color: '#fff', textAlign: 'center' }} numberOfLines={1}>{tw.whenJobsWaitBtn ?? 'צפייה ועריכה'}</T>
          </View>
        </TouchableOpacity>
      )}

      {whenOn && whenPick && whenLate && (
        <T style={{ fontSize: 14, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>
          {urgentWaitShown ? trNow('whenNobodySubWait') : String(tw.whenLateOnly ?? 'אחרי {last} אפשר רק לשלוח בקשה דחופה לכולם').replace('{last}', hhOf(MAX_BOOKING_HOUR))}
        </T>
      )}
      {/* A visitor's "who is free then" comes from the server (lib/publicProviders):
          while it is on its way the card says so, and when it did not come it
          says that — never "nobody is free". */}
      {visitor && whenOn && whenPick && !whenLate && pubFree.pending && !pubFree.failed && (
        <T accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>{tw.whenLoading ?? 'בודקים מי פנוי…'}</T>
      )}
      {visitor && whenOn && whenPick && !whenLate && pubFree.failed && (
        <T style={{ fontSize: 14, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>
          {tw.whenCheckFailed ?? 'לא הצלחנו לבדוק מי פנוי כרגע'}{' '}
          <T onPress={pubFree.retry} accessibilityRole="button" style={{ color: C.blue, textDecorationLine: 'underline' }}>{tw.tryAgainBtn ?? 'נסה שוב'}</T>
        </T>
      )}
      {/* Not before the providers have loaded: an empty list then is no answer.
          When his own search or filters hide them, he is told so below. */}
      {whenOn && whenPick && !whenLate && !visitorChecking && filtered.length === 0 && ((visitor ? pub.loaded : cleanersLoad === 'ready') || ALL_CLEANERS.length > 0) && (
        <View style={{ alignItems: 'center', gap: 2, paddingVertical: 4 }}>
          <T style={{ fontSize: 15, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>
            {String(tw.whenNobody ?? 'אין כרגע מי שפנוי באזור שלך {day} ב-{at}').replace('{day}', whenDayPhrase(whenPick.ymd)).replace('{at}', hhOf(whenHour))}
          </T>
          {/* The purple row is not here while a request of his waits: not offered in words either (31.12.2026). */}
          <T style={{ fontSize: 13, color: C.textSub, textAlign: 'center' }}>{urgentWaitShown ? trNow('whenNobodySubWait') : tw.whenNobodySub ?? 'אפשר לשנות שעה, או לשלוח בקשה לכולם ומי שיתפנה ייקח'}</T>
          {whenReasons.length > 0 && <View style={{ alignSelf: 'stretch', marginTop: 6 }}>{emptyReasonsBox(whenReasons)}</View>}
        </View>
      )}
      {/* One request to everybody — the urgent sheet, already on this day,
          hour and length. While an urgent request is out, its waiting line
          above stands in for the purple row: one at a time. The blue row of a
          calendar day went with 22.12.2026: that day opens the post form at
          once (the calendar below). */}
      {whenOn && whenPick && whenUrgent && !urgentWaitShown && (
        <TouchableOpacity ref={urgentRowRef} activeOpacity={0.85} accessibilityRole="button"
          onPress={() => {
            if (visitor) { requireAccount('urgent'); return; }
            urgentPresetRef.current = { date: whenPick.ymd === whenTodayYmd ? 'today' : 'tomorrow', h: whenHour, n: whenLenPicked ?? undefined };
            setUrgentOpen(true);
          }}
          style={{ borderRadius: 16, overflow: 'hidden', elevation: 4, shadowColor: whenColor, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}>
          <LinearGradient colors={['#8B5CF6', '#7C3AED']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingVertical: 11, paddingHorizontal: 12 }}>
            <T style={{ color: '#fff', fontSize: 15, fontWeight: '900', textAlign: 'center' }}>
              {tw.whenUrgentRow ?? 'ניקיון דחוף: בקשה אחת לכולם'}
            </T>
            <T style={{ color: 'rgba(255,255,255,0.92)', fontSize: 12, marginTop: 1, textAlign: 'center' }}>
              {whenNight ? String(tw[whenNight] ?? 'בלילה מצלצלים רק למי שעובד אז. לשאר מ-{to}')
                    .replace('{from}', hhOf(URGENT_PUSH_LAST_HOUR)).replace('{to}', hhOf(URGENT_PUSH_FIRST_HOUR))
                : (tw.whenUrgentRowSub ?? 'הראשון שמאשר מתאם איתך בצ\'אט')}
            </T>
          </LinearGradient>
        </TouchableOpacity>
      )}
      {whenOn && whenPick && !whenLate && !visitorChecking && filtered.length > 0 && (
        <T style={{ fontSize: 14, fontWeight: '800', color: C.textDark, textAlign: 'right' }}>
          {String(tw.whenListLine ?? 'או לבחור מהרשימה מי שפנוי {day} בין {from} ל-{to}')
            .replace('{day}', whenDayPhrase(whenPick.ymd)).replace('{from}', hhOf(whenHour)).replace('{to}', hhOf((whenHour + whenLen) % 24))}
        </T>
      )}

      {/* Past bookings, while no day is chosen — only with one to book again
          (hasRebookable, 22.12.2026; it stood on the stored flag before). White
          since 22.12.2026, so the blue card above leads. Its name alone, and low
          (Ofek, 24.12.2026). See lib/rebookList. */}
      {!whenOn && myRole === 'client' && hasRebookable ? (
        <TouchableOpacity
          onPress={() => setQuickRebookOpen(true)}
          accessibilityRole="button"
          style={{ borderRadius: 16, borderWidth: 1.5, borderColor: C.blueBorder, backgroundColor: '#FFFFFF', minHeight: 40, paddingVertical: 8, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center',
            elevation: 2, shadowColor: '#185FA5', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } }}
          activeOpacity={0.85}
        >
          <T style={{ alignSelf: 'stretch', color: C.blue, fontSize: 15, fontWeight: '900', textAlign: 'center' }}>{t.prevBookingsShort}</T>
        </TouchableOpacity>
      ) : null}
      {!whenOn && filtered.length > 0 && (
        <View style={{ marginTop: 6, marginBottom: 3, marginHorizontal: 4 }}>
          <T style={{ fontSize: 16.5, fontWeight: '800', color: '#0B2545', textAlign: 'center' }}>{tw.whenPickSelf ?? 'רוצים לבחור מנקה בעצמכם?'}</T>
          <T style={{ fontSize: 13.5, fontWeight: '600', color: '#0B2545', textAlign: 'center' }}>{tw.whenPickHow ?? 'כולם כאן למטה, ניתן להיעזר במפה ובסינון'}</T>
        </View>
      )}

      {/* "תאריך אחר": no past day, and not today once no board hour is left.
          A day picked opens "ניקיון בזמן שלך" on it at once (Ofek, 22.12.2026),
          10:00 (moved into the day's hours, today too, as on the website; lib/
          whenDatePick), for as long as the form works out — the card itself stays at
          rest, and a today or tomorrow chosen on it is let go. Once the
          calendar has faded: a sheet presented while another modal is still
          leaving is dropped on iOS (see SHEET_EXIT_MS). */}
      <CalendarPicker
        key={whenCalOpen ? 'when-open' : 'when-shut'}
        visible={whenCalOpen}
        value={dateOfYmd(whenTodayBoardOpen ? whenTodayYmd : whenTomorrowYmd)}
        minDate={dateOfYmd(whenTodayBoardOpen ? whenTodayYmd : whenTomorrowYmd)}
        onChange={d => {
          const ymd = ymdOf(d);
          const range = whenRangeOf({ urgent: false, ymd });
          setWhenPick(null);
          openInTurn(() => {
            // A visitor: the ask, with the day and the start the post form would open on.
            if (visitor) { requireAccount('post', undefined, range ? { urgent: false, ymd, ...datePickStart(range) } : null); return; }
            if (range) openPostJobAt({ ymd, h: datePickStart(range).h, seq: Date.now() });
            else openNewPostJob();
          });
        }}
        onClose={() => setWhenCalOpen(false)}
      />
    </View>
  );

  return (
    <SafeAreaViewCtx style={s.wrap} edges={['left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={{ backgroundColor: '#FFFFFF', flexShrink: 0, paddingTop: topInset(insets) }}>
        {/* The client's header carried four buttons, with no room for the logo
            beside them, so it had its own row here. The cleaner's header has
            one button and room to spare, so there the logo sits on the button
            row itself (between that button and the menu) and saves a band of
            height above the job list. Since 21.12.2026 the client's two long
            buttons are gone (the "when" card at the top of the list does their
            work), and the client's header takes the cleaner's layout too. */}
        {!slimHead && (
          <View style={{ alignItems: 'center', paddingTop: 6 }}>
            <Image
              source={require('../assets/images/logo-trimmed.png')}
              style={{ width: 96, height: 34 }}
              contentFit="contain"
              accessibilityLabel="A&M Clean"
            />
          </View>
        )}
        <View style={s.header}>
          {/* Every header button the same shape (Ofek, 30.11.2026): one style
              (s.hdrBtn), each the height of the tallest. "ניקיון בזמן שלך" and
              "ניקיון דחוף" were taller, wider, bolder and shadowed.
              Widths (Ofek, 9.12.2026: both labels on one line): on a client's
              row each button starts at its own label's width and the room left
              is shared equally — the inner row grows 4 to the menu's 1, so each
              of the five gets the same extra. Five equal widths left 61 points
              a button on a 360-point Android, and "ניקיון בזמן שלך" (80) broke
              in two. Only the two long ones may shrink: on a narrower screen or
              a larger system font they fall back to two lines, never the menu,
              filter or messages.
              A cleaner's row (Ofek, 9.12.2026: the logo in the middle) is three
              parts — her buttons, the logo, the menu — and the two sides grow
              alike from nothing, so the logo sits on the screen's centre. */}
          <View style={[s.headerLogoRow, { gap: slimHead ? 4 : visHdr?.gap ?? 6, alignItems: 'stretch' }, flipSide && { flexDirection: 'row-reverse' }]}>
            {/* כפתורי אמצע (הנגישות עברה לתפריט הצד).
                פעם זו הייתה גלילה אופקית, כדי שהכפתורים לא ידחפו את ההמבורגר
                מהמסך. באייפון השורה הייתה רחבה מהמסך, ו"ניקיון בזמן שלך" נחתך
                בקצה — כפתור חצוי, בלי שום רמז שאפשר לגלול אליו. עכשיו השורה
                תמיד נכנסת: שני הכפתורים הארוכים מתכווצים, והטקסט שלהם יורד
                לשתי שורות כשאין מקום. לא adjustsFontSizeToFit: בגרסת RN הזו
                minimumFontScale לא נאכף, וברוסית או ברוחב 320 הטקסט התכווץ
                ל-6–7 נקודות. שתי שורות קריאות תמיד; הטקסט המוגדל של המערכת
                מוגבל ל-1.2 כדי שגם הן ייכנסו. */}
            <View
              style={[!slimHead
                ? { flexGrow: 4, flexShrink: 1, flexDirection: 'row', gap: visHdr?.gap ?? 6, alignItems: 'stretch', paddingVertical: 2 }
                : { flexGrow: 1, flexShrink: 1, flexBasis: 0, flexDirection: 'row', gap: 4, alignItems: 'stretch', paddingVertical: 2 },
                // The visitor's whole row mirrors with the menu's side.
                visitor && flipSide && { flexDirection: 'row-reverse' }]}
            >
              {/* הודעות — not for a visitor, who has no chats yet */}
              {!visitor && (
              <TouchableOpacity
                onPress={() => router.push('/messages')}
                style={[s.hdrBtn, s.hdrBtnLight, !slimHead ? { flexGrow: 1, flexShrink: 0, minWidth: 44 } : { width: myRole === 'client' ? 44 : 40 }]}
                accessibilityRole="button"
                accessibilityLabel={unreadCount > 0 ? trNow('a11yMessagesUnread', { n: unreadCount }) : trNow('a11yMessages')}
              >
                <T style={s.msgIconText} maxFontSizeMultiplier={1.2}>💬</T>
                {unreadCount > 0 && (
                  <View style={s.msgBadge}>
                    <T style={s.msgBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</T>
                  </View>
                )}
              </TouchableOpacity>
              )}

              {/* "התפנה לי מקום" — she puts up room this week (lib/FreeSlotSheet).
                  Turquoise: the logo's colour, apart from the board's blue and
                  urgent's purple. */}
              {myRole === 'cleaner' && !blocked && (
                <TouchableOpacity
                  onPress={() => setFreeSheetOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={(t as any).freeBtn ?? 'התפנה לי מקום'}
                  // One line (Ofek, 28.11.2026) with the logo in the middle
                  // (9.12.2026). Once before the logo was centred, the button
                  // was held to the centre minus the logo's whole 84-point box,
                  // which on a 360-point Android left it 72: two lines. The
                  // logo now takes only its drawn 36, the button has the other
                  // header buttons' padding (4 a side, not 14), and messages
                  // is 40 wide with a gap of 4, so on a 360-point Android
                  // "התפנה לי מקום" (~83 + 8) fits in the ~100 its half
                  // leaves; on the narrowest iPhone (375), whose Hebrew runs
                  // wider (~94 + 8), in ~107. Two lines remain the fallback
                  // for a narrower screen or a larger system font.
                  style={[s.hdrBtn, { backgroundColor: FREE_TEAL, flexShrink: 1 }]}
                >
                  <T style={s.hdrBtnText} numberOfLines={2} maxFontSizeMultiplier={1.1}>
                    {(t as any).freeBtnShort ?? (t as any).freeBtn ?? 'התפנה לי מקום'}
                  </T>
                </TouchableOpacity>
              )}

              {/* In the slim row it may shrink, so "Фильтр (2)" or "Filtrer (2)"
                  goes to two lines on a 360-point Android rather than run into
                  the logo: each side has about 144 points (review 21.12.2026). */}
              {(myRole === 'client' || visitor) && !blocked && (
                <TouchableOpacity
                  onPress={() => setFilterVisible(true)}
                  style={[s.hdrBtn, activeFilterCount > 0 ? { backgroundColor: C.blue } : s.hdrBtnLight, visitor ? { flexGrow: 1, flexShrink: activeFilterCount > 0 ? 2 : 0, paddingHorizontal: 4 } : slimHead ? { flexShrink: 1, minWidth: 44, paddingHorizontal: 10 } : { flexGrow: 1, flexShrink: 0 }]}
                  accessibilityRole="button"
                  accessibilityLabel={activeFilterCount > 0 ? trNow('a11yFiltersActive', { label: t.filterBtn, n: activeFilterCount }) : t.filterBtn}
                >
                  <T style={[s.hdrBtnText, visHdrText, { color: activeFilterCount > 0 ? '#fff' : C.blueDark }]} numberOfLines={2} maxFontSizeMultiplier={visHdrMax}>
                    {stripEmoji(t.filterBtn)}{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                  </T>
                </TouchableOpacity>
              )}

              {/* The visitor's two, as on the website: "נותן שירות?" (a sample of
                  the providers' screen, app/providers) and "הרשמה", which opens the
                  sign-up form (Ofek, 22.12.2026: this screen is a first visit;
                  signing in is a link on that form, and in the menu). Each is as
                  wide as its label and shares what is left, so "נותן שירות?"
                  stays on one line; only it gives way, to two lines, in a
                  language too long for the row. */}
              {visitor && (
                <TouchableOpacity
                  onPress={() => router.push('/providers' as any)}
                  style={[s.hdrBtn, { backgroundColor: '#EAF3FC', borderWidth: 1.5, borderColor: '#B5D4F4', flexGrow: 1, flexShrink: 1, paddingHorizontal: 4 }]}
                  accessibilityRole="button"
                >
                  <T style={[s.hdrBtnText, visHdrText, { color: '#185FA5', textAlign: 'center' }]} numberOfLines={2} maxFontSizeMultiplier={visHdrMax}>{(t as any).guestProviderBtn ?? 'נותן שירות?'}</T>
                </TouchableOpacity>
              )}
              {visitor && (
                <TouchableOpacity
                  onPress={() => router.push('/register')}
                  style={[s.hdrBtn, { backgroundColor: '#185FA5', flexGrow: 1, flexShrink: 0, paddingHorizontal: 4 }]}
                  accessibilityRole="button"
                >
                  <T style={[s.hdrBtnText, visHdrText, { color: '#fff', textAlign: 'center' }]} numberOfLines={1} maxFontSizeMultiplier={visHdrMax}>{(t as any).guestSignUpBtn ?? 'הרשמה'}</T>
                </TouchableOpacity>
              )}
            </View>

            {/* The logo, between her side and the menu's (the client's too since
                21.12.2026). Its box is the logo's drawn size (36 x 30 — the
                image is 489 x 405), so the sides lose no more than the logo
                itself. pointerEvents none so it never swallows a tap. */}
            {slimHead && (
              <View style={{ width: 36, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
                <Image
                  source={require('../assets/images/logo-trimmed.png')}
                  style={{ width: 36, height: 30 }}
                  contentFit="contain"
                  accessibilityLabel="A&M Clean"
                />
              </View>
            )}

            {/* כפתור תפריט — צד ימין. flexShrink:0 כדי שלעולם לא ייחתך/ייעלם.
                A cleaner's sits at the outer end of a side as wide as hers. */}
            {(() => {
              const menuBtn = (
                <TouchableOpacity
                  onPress={() => setDrawer(true)}
                  style={[s.hdrBtn, s.hdrBtnLight, !slimHead ? { flexGrow: 1, flexShrink: 0, marginVertical: 2 } : { flexShrink: 0, paddingHorizontal: 12, marginVertical: 2 }]}
                  accessibilityRole="button"
                  accessibilityLabel={trNow('a11yOpenMenu')}
                  accessibilityHint={trNow('a11yNavMenu')}
                >
                  <T style={[s.hdrBtnText, visHdrText, { color: C.blueDark }]} numberOfLines={1} maxFontSizeMultiplier={visHdrMax}>{trNow('wordMenu')}</T>
                </TouchableOpacity>
              );
              return slimHead
                ? <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, flexDirection: 'row', justifyContent: flipSide ? 'flex-start' : 'flex-end' }}>{menuBtn}</View>
                : menuBtn;
            })()}
          </View>

          {/* באנר הזמנה חדשה — מופיע רק כשמגיעה הזמנה בזמן שהמנקה מחובר */}
          {myRole === 'cleaner' && newBookingFlash && (
            <TouchableOpacity
              style={{ backgroundColor: TEXT.green, borderRadius: 14, padding: 14, marginBottom: 8, flexDirection: 'row-reverse', alignItems: 'center', gap: 10, elevation: 6, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } }}
              onPress={() => { setNewBookingFlash(false); router.push({ pathname: '/profile', params: { tab: 'bookings', confirmBookingId: newBookingId } }); }}
              activeOpacity={0.88}
            >
              <View style={{ flex: 1 }}>
                <T style={{ color: '#fff', fontSize: 15, fontWeight: '900' }}>{t.newBookingArrived}</T>
                <T style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>{t.tapToViewAndApprove}</T>
              </View>
            </TouchableOpacity>
          )}

          {/* מי שההתראות אצלו/ה כבויות (lib/pushState). בלי זה לא היה שום סימן:
              עבודות דחופות המשיכו לקפוץ כשהאפליקציה פתוחה, והטלפון שתק ברגע
              שנסגרה. הקשה מפעילה מכאן, בלי לחפש את הכפתור בפרופיל. גם ללקוח:
              בלי התראות הוא לא שומע שנותן השירות אישר, ביטל או כתב לו. */}
          {!!myRole && pushSilence(pushOptedOut, pushPermitted, pushUnregistered) && (
            <TouchableOpacity
              style={{ backgroundColor: '#DC2626', borderRadius: 14, padding: 14, marginBottom: 8, flexDirection: 'row-reverse', alignItems: 'center', gap: 10, opacity: pushTurningOn ? 0.7 : 1 }}
              onPress={handleTurnPushOn}
              disabled={pushTurningOn}
              activeOpacity={0.88}
            >
              <View style={{ flex: 1 }}>
                <T style={{ color: '#fff', fontSize: 15, fontWeight: '900' }}>{(t as any).pushOffBannerTitle ?? 'ההתראות אצלך כבויות'}</T>
                <T style={{ color: 'rgba(255,255,255,0.9)', fontSize: 12 }}>
                  {myRole === 'cleaner'
                    ? ((t as any).pushOffBannerSub ?? 'עבודות דחופות והזמנות חדשות לא יצלצלו כשהאפליקציה סגורה. הקש/י כדי להפעיל.')
                    : ((t as any).pushOffBannerSubClient ?? 'לא תקבל/י הודעה כשנותן שירות מאשר, מבטל או כותב לך כשהאפליקציה סגורה. הקש/י כדי להפעיל.')}
                </T>
              </View>
              {pushTurningOn
                ? <ActivityIndicator size="small" color="#fff" />
                : null}
            </TouchableOpacity>
          )}

          {/* באנר הזמנות ממתינות למנקה */}
          {myRole === 'cleaner' && !blocked && cleanerPendingCount > 0 && hasUnseenPending && (
            // Blue, not orange (Ofek, 29.11.2026: the provider's orange cards blue;
            // this banner was missed). Its close is the small button every top bar has.
            <View style={{ backgroundColor: C.blue, borderRadius: 12, padding: 12, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <HeaderButton label={trNow('closeBtn')} tint="rgba(255,255,255,0.12)" onPress={markPendingSeen} />
              <TouchableOpacity style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} onPress={() => {
                // The request itself, and not the top of a list it is far down in (1.1.2027).
                const first = cleanerPendingIds.find((id) => !seenPendingIds.includes(id)) ?? cleanerPendingIds[0] ?? '';
                markPendingSeen();
                router.push({ pathname: '/profile', params: { section: 'active', confirmBookingId: first } });
              }}>
                <View style={{ flex: 1 }}>
                  <T style={{ color: '#fff', fontSize: 14, fontWeight: '900' }}>
                    {pendingBookingsLine(cleanerPendingCount)}
                  </T>
                  <T style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>{t.tapToApprove}</T>
                </View>
                <T style={{ fontSize: 22, backgroundColor: '#DC2626', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2, color: '#fff', fontWeight: '900' }}>
                  {cleanerPendingCount}
                </T>
              </TouchableOpacity>
            </View>
          )}

          {!blocked && <View style={{ zIndex: 999, elevation: 999 }}>
            {/* "הסבר" beside the search, as on the website: for a cleaner the
                board's legend (instead of a box over the jobs), for a client what
                the "when" card and the cleaner cards are. */}
            <View style={{ flexDirection: flipSide ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
            {(!!myRole || visitor) && (
              <TouchableOpacity onPress={() => setBoardHelpOpen(true)} style={[s.hdrBtn, { backgroundColor: C.blue, paddingHorizontal: 16 }]} accessibilityRole="button">
                <T style={s.hdrBtnText} numberOfLines={1} maxFontSizeMultiplier={1.2}>{(t as any).boardHelpBtn ?? 'הסבר'}</T>
              </TouchableOpacity>
            )}
            <View style={[s.searchWrap, { flex: 1 }, flipSide && { flexDirection: 'row-reverse' }]}>
              <TextInput
                style={s.searchInput}
                accessibilityLabel={t.searchPlaceholder}
                placeholder={t.searchPlaceholder}
                value={search}
                onChangeText={handleSearchChange}
                placeholderTextColor={C.textSub}
                textAlign={isRtlNow() ? 'right' : 'left'}
                // "חיפוש" במקלדת סוגר אותה ואת ההצעות. הן כיסו את התוצאות, כך
                // שחיפוש שעבד נראה כאילו לא קרה כלום.
                returnKeyType="search"
                onSubmitEditing={() => { setShowSearchSugg(false); Keyboard.dismiss(); }}
                onBlur={() => setTimeout(() => setShowSearchSugg(false), 180)}
              />
              {search.length > 0 && (
                <TouchableOpacity onPress={() => { setSearch(''); setSearchSugg([]); setShowSearchSugg(false); }}>
                  <T style={{ color: C.textSub, fontSize: 13, fontWeight: '800', textAlign: 'center' }}>{trNow('wordClear')}</T>
                </TouchableOpacity>
              )}
            </View>
            </View>
            {showSearchSugg && searchSugg.length > 0 && (
              <View style={s.searchDropdown}>
                {searchSugg.map((item, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={[s.searchSuggItem, idx < searchSugg.length - 1 && { borderBottomWidth: 1, borderBottomColor: C.grayBorder }]}
                    onPress={() => { setSearch(item.label); setNotPlace(item.kind === 'town' ? '' : item.label); setShowSearchSugg(false); Keyboard.dismiss(); if (item.kind === 'town') focusCityRef.current(item.label); }}
                  >
                    <T style={s.searchSuggText}>{item.label}</T>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>}

        </View>

      </View>

      <View style={[s.body, { paddingBottom: insets.bottom }]}>
        {/* Blocked: this in place of the map, the list and what asks her to fill in her profile. */}
        {blocked ? <BlockedStrip /> : (<>
        {/* Signed in, and may read and reply: not to a visitor, nor to one the management blocked. */}
        {!visitor && !!myRole && <HolidayStrip who={myRole === 'client' ? 'client' : myFreeDoc ?? {}} />}
        {/* A provider nothing places — no saved position, no town the table
            lists — is not rung for an urgent cleaning (Ofek, 22.12.2026). She
            is told so here, and the banner opens her profile, where the
            address is saved. The website's strip above her board is the same.
            Its colours are Ofek's choice of 23.12.2026, from three shown to
            him, in place of a brown block with white text: the light amber
            of the product's notes, a border in the orange of the map's "my
            location" button, and both lines in the dark-blue text colour.
            The same three on the website's strip, and its place and measures
            too: under the search, above the map. */}
        {myRole === 'cleaner' && myPlaceUnknown && (
          <TouchableOpacity
            style={{ backgroundColor: '#FEF3C7', borderWidth: 1.5, borderColor: '#F59E0B', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, marginHorizontal: 10, marginVertical: 8, flexDirection: 'row-reverse', alignItems: 'center' }}
            onPress={() => router.push('/profile')}
            activeOpacity={0.88}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ color: '#042C53', fontSize: 15, fontWeight: '900' }}>{(t as any).placeNeededTitle ?? 'חסרה כתובת בפרופיל'}</T>
              <T style={{ color: '#042C53', fontSize: 13, fontWeight: '600' }}>{(t as any).placeNeededSub ?? 'בלי כתובת לא יגיעו אליך התראות על ניקיונות באזור שלך. הקש/י כדי לעדכן.'}</T>
            </View>
          </TouchableOpacity>
        )}
        {/* The same strip for a provider with no price: clients cannot book her until she sets one. */}
        {myRole === 'cleaner' && myPriceMissing && (
          <TouchableOpacity
            style={{ backgroundColor: '#FEF3C7', borderWidth: 1.5, borderColor: '#F59E0B', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, marginHorizontal: 10, marginVertical: 8, flexDirection: 'row-reverse', alignItems: 'center' }}
            onPress={() => router.push('/profile')}
            activeOpacity={0.88}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ color: '#042C53', fontSize: 15, fontWeight: '900' }}>{trNow('priceNeededTitle')}</T>
              <T style={{ color: '#042C53', fontSize: 13, fontWeight: '600' }}>{trNow('priceNeededSub')}</T>
            </View>
          </TouchableOpacity>
        )}
        <View style={[s.mapWrap, { height: mapHeight(winW, winH, myRole === 'cleaner') }]}>
          <MapView ref={mapRef} style={s.map}
            provider={(Platform.OS === 'ios' && Constants.appOwnership === 'expo') ? undefined : PROVIDER_GOOGLE}
            // Follows the app's theme, not the phone's. See lib/mapStyle.
            customMapStyle={themeDark ? MAP_STYLE_DARK : MAP_STYLE_LIGHT}
            userInterfaceStyle={themeDark ? 'dark' : 'light'}
            initialRegion={REGION_DEFAULTS.all} showsUserLocation={false} showsMyLocationButton={false}
            onRegionChangeComplete={(r: any, d: any) => { setMapRegion(r); if (d?.isGesture) visitorMapFitted.current = true; }}
            onMapReady={() => setMapReady(true)}
            // No +/− buttons, as on the website: Android draws Google's by default; a pinch zooms.
            zoomControlEnabled={false}
            // A tap on the map itself, not on a pin, lets go of the picked job.
            onPress={(e: any) => { if (e?.nativeEvent?.action !== 'marker-press') setSelectedJobId(null); }}>
            {nearbyMode && userCoords && (
              <Circle
                center={{ latitude: userCoords.lat, longitude: userCoords.lng }}
                radius={NEARBY_KM * 1000}
                strokeColor="rgba(24,95,165,0.5)"
                fillColor="rgba(24,95,165,0.08)"
                strokeWidth={2}
              />
            )}
            {/* נקודת "המיקום שלי" — כתומה (מותאמת, במקום הנקודה הכחולה של המערכת). לא על הכתובת שבפרופיל. */}
            {userCoords && !coordsAreHome && (
              <Marker
                coordinate={{ latitude: userCoords.lat, longitude: userCoords.lng }}
                anchor={{ x: 0.5, y: 0.5 }}
                flat
                tracksViewChanges={dotTracks}
                zIndex={999}
              >
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(255,138,0,0.25)', alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#FF8A00', borderWidth: 2, borderColor: '#fff' }} />
                </View>
              </Marker>
            )}
            {/* A cleaner's map shows the jobs on her board, as on the website —
                it showed other cleaners (herself among them), so there was
                nothing on it to tap that related to the list below. */}
            {myRole === 'cleaner' && (() => {
              // Only the pins in (and just around) the current view, as for the
              // client's map: a hundred custom-view markers mounting at once is
              // what the short-redraw pattern above exists to avoid.
              const padLat = (mapRegion?.latitudeDelta  || 4) * 0.6;
              const padLng = (mapRegion?.longitudeDelta || 4) * 0.6;
              const cLat = mapRegion?.latitude  ?? REGION_DEFAULTS.all.latitude;
              const cLng = mapRegion?.longitude ?? REGION_DEFAULTS.all.longitude;
              return spreadStacked(jobBoard, placeOf)
                .filter(p => Math.abs(p.lat - cLat) <= padLat && Math.abs(p.lng - cLng) <= padLng)
                .slice(0, 120);
            })().map(({ item: j, lat, lng }) => (
              <JobMapMarker
                key={`${j._id}-${pickedJobId === j._id}`}
                id={j._id}
                lat={lat}
                lng={lng}
                urgent={j._kind === 'urgent'}
                isSel={pickedJobId === j._id}
                label={jobPinLabel(j)}
                onPick={pickJob}
              />
            ))}
            {myRole !== 'cleaner' && (() => {
              // ביצועים: מרנדרים רק סמנים בתוך התצוגה הנוכחית (עם שוליים), מוגבל ל-120
              const padLat = (mapRegion?.latitudeDelta  || 4) * 0.6;
              const padLng = (mapRegion?.longitudeDelta || 4) * 0.6;
              const cLat = mapRegion?.latitude  ?? REGION_DEFAULTS.all.latitude;
              const cLng = mapRegion?.longitude ?? REGION_DEFAULTS.all.longitude;
              return pins.filter((c: any) =>
                Math.abs(c.lat - cLat) <= padLat && Math.abs(c.lng - cLng) <= padLng
              ).slice(0, 80);
            })().map(c => (
              <CleanerMapMarker
                key={c.id}
                c={c}
                free={whenOn}
                isSel={selected === c.id}
                label={`${c.name || t.cleanerLabel} · ${shownPrice(c) === null ? '—' : `₪${shownPrice(c)}${t.perHour}`}`}
                onPress={() => { setSelected(c.id); const idx = filtered.findIndex((x: any) => x.id === c.id); if (idx >= 0) setTimeout(() => scrollToCard(idx, 0.15), 60); }}
              />
            ))}
          </MapView>
          {/* כפתור חזרה למיקום שלי */}
          <TouchableOpacity
            onPress={pressRecenter}
            disabled={finding}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{ busy: finding }}
            accessibilityLabel={t.myLocationBtn ?? 'המיקום שלי'}
            // An icon again, not the words (Ofek, 9.12.2026); the label above still reads it aloud.
            style={{ position: 'absolute', bottom: 14, start: 14,
              width: 44, height: 44, borderRadius: 22,
              backgroundColor: '#FF8A00', alignItems: 'center', justifyContent: 'center',
              borderWidth: 2, borderColor: '#fff',
              elevation: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4,
            }}
          >
            {finding ? <ActivityIndicator color="#fff" /> : <MaterialIcons name="my-location" size={24} color="#fff" />}
          </TouchableOpacity>
        </View>
        <OpenCard.Provider value={selected}>
        <FlatList
          // React Native changes the number of columns only on a new list.
          key={`list${cols}`}
          numColumns={cols}
          columnWrapperStyle={cols > 1 ? { flexDirection: 'row-reverse', gap: CARD_GAP } : undefined}
          CellRendererComponent={cols > 1 ? CardRow : undefined}
          ref={flatListRef}
          style={s.list} data={myRole === 'cleaner' ? jobBoard : orderWaits ? [] : filtered} keyExtractor={i => i._id || i.id}
          // The ring on the card picked on the map lives outside `data`.
          // The visitor's cards dim while "who is free" is on its way.
          extraData={visitor ? `${pickedJobId}|${pubFree.pending}` : pickedJobId}
          // A visitor's last card clears the language button (LangFab).
          contentContainerStyle={{ padding: LIST_EDGE, gap: cols > 1 ? CARD_GAP : 10, paddingBottom: drawerRoom + (visitor ? Math.max(insets.bottom + TAB_BAR_CONTENT_HEIGHT + 16, insets.bottom + 72) : insets.bottom + TAB_BAR_CONTENT_HEIGHT + 16) }}
          showsVerticalScrollIndicator={false}
          initialNumToRender={6}
          maxToRenderPerBatch={5}
          windowSize={7}
          updateCellsBatchingPeriod={60}
          // Not with three in a row: the open part of a card reaches out of its own row.
          removeClippedSubviews={cols === 1}
          onScroll={(e) => { listScrolled.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={100}
          onScrollToIndexFailed={(info) => {
            // גלילה משוערת ואז ניסיון חוזר (כרטיסים בגובה משתנה)
            flatListRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
            setTimeout(() => scrollToRow(info.index, 0.15), 200); // a row already
          }}
          ListHeaderComponent={myRole === 'cleaner' ? (
            <View style={{ marginBottom: 6 }}>
              {/* Her next job first (lib/nextJob): the one thing on this screen
                  that is already hers. One tap to the booking itself. */}
              {!!upNext && (() => {
                const n: any = upNext;
                const when = dayWord(n, nowMs);
                const dayLabel = when === 'today' ? (t.urgentToday)
                  : when === 'tomorrow' ? (t.urgentTomorrow)
                  : formatJobDate(String(n.bookingDate || '')).replace(/\/\d{4}$/, '');
                const svcKeys: string[] = n.serviceTypes || (n.serviceType ? String(n.serviceType).split(' + ') : []);
                const svcName = svcKeys.map(k => String(t.types[k] || k).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '').trim()).filter(Boolean).join(' + ');
                const place = n.addrCity ? cityShown(n.addrCity, trLang()) : '';
                const statusWord = n.status === 'active' ? ((t as any).activeStatus ?? 'פעיל')
                  : n.status === 'onway' ? ((t as any).onwayStatus ?? 'בדרך') : '';
                return (
                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.85}
                    onPress={() => router.push({ pathname: '/profile', params: { section: 'active' } })}
                    style={s.nextJobCard}
                  >
                    <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <T style={s.nextJobLabel}>{(t as any).nextJobLabel ?? 'העבודה הבאה שלך'}</T>
                      {!!statusWord && <View style={s.nextJobStatus}><T style={s.nextJobStatusText}>{statusWord}</T></View>}
                    </View>
                    {/* The rooms after the hours, as on her other views of a booking (21.12.2026). */}
                    <T style={s.nextJobWhen}>{isRtlNow() ? '' : '\u200E'}{dayLabel} · {n.startTime}{n.hours ? ` · ${settleWords(lang).hours(Number(n.hours))}` : ''}{roomsOf(n.rooms) ? ` · ${roomsWords(lang).tag(roomsOf(n.rooms)!)}` : ''}</T>
                    <T style={s.nextJobWhat} numberOfLines={2}>{[svcName, place, n.clientName].filter(Boolean).join(' · ')}</T>
                    <T style={s.nextJobOpen}>{(t as any).nextJobOpen ?? 'לפרטי ההזמנה ←'}</T>
                  </TouchableOpacity>
                );
              })()}
              <T style={{ fontSize: 18, fontWeight: '900', color: C.textDark, textAlign: 'right' }}>{(t as any).jobBoardTitle ?? 'ניקיונות שמחכים לך'}</T>
              {/* The legend (what purple means, direct bookings) is behind the
                  "הסבר" button beside the search now. */}
            </View>
          ) : whenCard && (
            <>
              {/* The cleaning that was booked, with "pay" and "rate" on it: first in
                  the list, until he has come in once after it. A client's alone, and once his
                  bookings are in. */}
              {myRole === 'client' && !visitor && !!clientDocs && !!auth.currentUser && (
                <JobBanner
                  who={auth.currentUser.uid}
                  bookings={clientDocs}
                  now={minute}
                  lang={lang}
                  front={homeFocused && !screenCovered}
                  busy={!!payFor || showMandatoryReview || rateAsked}
                  onPay={setPayFor}
                  onRate={openRating}
                  onOpen={(_, section) => router.push({ pathname: '/profile', params: { section } })}
                />
              )}
              {whenCard}
            </>
          )}
          // With a day chosen the card above says who is free, or that nobody is.
          // A visitor's list that did not come: try again or sign in — never
          // "no providers" (before the server takes the app's marker, 403).
          ListEmptyComponent={visitor && pub.error && pub.cleaners.length === 0
            ? <VisitorListFailed onRetry={pub.retry} onLogin={() => router.push('/login' as any)} />
            : orderWaits || (visitor && pub.loading && pub.cleaners.length === 0)
              ? <ActivityIndicator style={{ marginTop: 40 }} size="large" color={C.blue} />
              // "Nobody on the list" only on the word of the server, as on the website.
              : !visitor && myRole === 'client' && !ALL_CLEANERS.length && cleanersLoad !== 'ready' ? (
            cleanersLoad === 'wait' ? <ActivityIndicator style={{ marginTop: 40 }} size="large" color={C.blue} />
              : <ListNotLoaded onAgain={() => { setCleanersLoad('wait'); setCleanersTries(n => n + 1); }} style={{ marginTop: 30 }} />
          ) : whenOn ? null : myRole === 'cleaner' && !openBookings.length && !openUrgent.length && boardLoad !== 'ready' ? (
            // "No jobs" only on the word of the server (lib/listLoad).
            boardLoad === 'wait' ? <ActivityIndicator style={{ marginTop: 50 }} size="large" color={C.blue} />
              : <ListNotLoaded onAgain={() => setBoardTries(n => n + 1)} style={{ marginTop: 30 }} />
          ) : myRole === 'cleaner' ? (
            <EmptyBoard
              {...emptyBoard}
              km={myMaxKm}
              onClear={() => { setSearch(''); setSearchSugg([]); setShowSearchSugg(false); }}
              onRange={() => router.push({ pathname: '/profile', params: { edit: 'range' } })}
            />
          ) : emptyReasons().length === 0 ? (
            // With no search and no filter there is nothing to change in them: nobody
            // is on the list, and the card above still reaches everybody (30.12.2026).
            <View style={{ alignItems: 'center', marginTop: 40, paddingHorizontal: 16, gap: 6 }}>
              <T style={{ fontSize: 17, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>{(t as any).emptyListTitle ?? 'אין כרגע נותני שירות ברשימה'}</T>
              {!urgentWaitShown && <T style={{ fontSize: 14, color: C.textSub, textAlign: 'center', lineHeight: 20 }}>{(t as any).emptyListSub ?? 'אפשר לשלוח למעלה בקשה אחת לכולם ומי שמתאים יוכל לענות'}</T>}
            </View>
          ) : (
            <View style={{ alignItems: 'center', marginTop: 40, paddingHorizontal: 16 }}>
              <T style={[s.empty, { marginBottom: 12 }]}>{t.noCleaners}</T>
              {emptyReasonsBox(emptyReasons())}
            </View>
          )}
          renderItem={myRole === 'cleaner'
            ? ({ item: j }: any) => {
                // An urgent request of two services carries them joined: one by one, or they showed in Hebrew (24.12.2026).
                const svcKeys: string[] = j.serviceTypes?.length ? j.serviceTypes : String(j.serviceType || '').split(' + ').filter(Boolean);
                const svc = svcKeys.map(k => String(t.types[k] || k).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '').trim()).filter(Boolean).join(' + ');
                const dateStr = j.bookingDate || j.dateStr || '';
                const timeStr = j.startTime || '';
                const propType = j.isPrivateHouse ? ((t as any).privateHouseLabel ?? 'בית פרטי') : ((t as any).aptBuildingLabel ?? 'דירה');
                const rawArea = j.addrCity || j.city || j.address || j._city || '';
                // העיר בלבד, באותה קריאה שממנה נמדד המרחק (lib/cityFromAddress).
                const area = cityFromAddress(rawArea, CITY_COORDS);
                const price = j.total ?? j.maxPrice ?? j.pricePerHour ?? null;
                // What the hour is worth, beside the total: two jobs for ₪300
                // are not the same job at two hours and at five.
                const perHour = Number(j.pricePerHour || j.maxPrice) > 0
                  ? Math.round(Number(j.pricePerHour || j.maxPrice))
                  : (Number(j.total) > 0 && Number(j.hours) > 0 ? Math.round(Number(j.total) / Number(j.hours)) : null);
                const isUrgent = j._kind === 'urgent';
                const isPicked = pickedJobId === j._id;
                return inRow(
                  // accessible={false}: as one element for VoiceOver it would hide
                  // the buttons inside it.
                  <TouchableOpacity activeOpacity={0.85} accessible={false} onPress={() => focusJob(j)} style={[
                    s.jobCard,
                    cols > 1 && { flexGrow: 1 },
                    isUrgent && { borderColor: '#7C3AED', borderWidth: 3, backgroundColor: '#EDE9FE', shadowColor: '#7C3AED', shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 },
                    // Picked on the map: ringed in the pin's colour and a little larger.
                    isPicked && { borderColor: JOB_SELECTED, borderWidth: 3, transform: [{ scale: 1.03 }], shadowColor: JOB_SELECTED, shadowOpacity: 0.45, shadowRadius: 10, elevation: 8, marginVertical: 4 },
                  ]}>
                    {/* The website's compact card (Ofek's pick): only the service
                        and the total are bold, the urgent badge rides beside the
                        title, the facts are light-blue tags in two short lines —
                        date, hours, property; then place and client — and the
                        buttons are low. The lavender urgent card stays here. */}
                    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                        <T style={s.jobTitle}>{svc || ((t as any).defaultServiceName ?? 'ניקיון')}</T>
                        {isUrgent && (
                          <View style={s.jobUrgentBadge}>
                            <T style={s.jobUrgentBadgeText}>{(t as any).urgentBadge ?? 'דחוף'}</T>
                          </View>
                        )}
                        {/* Demo mode only, and never mistaken for real work. */}
                        {!!j._bot && (
                          <View style={s.jobDemoBadge}>
                            <T style={s.jobDemoBadgeText}>{(t as any).demoJobBadge ?? 'דוגמה'}</T>
                          </View>
                        )}
                      </View>
                      {price != null && (
                        <View style={{ alignItems: 'flex-start' }}>
                          <T style={[s.jobPrice, isUrgent && { color: '#6D28D9' }]}>{(t as any).totalShort ?? 'סה"כ'} ₪{price}</T>
                          {perHour != null && perHour !== price && (
                            <T style={s.jobPerHour}>₪{perHour} {t.perHourShort}</T>
                          )}
                        </View>
                      )}
                    </View>
                    <View style={{ marginTop: 7, gap: 5 }}>
                      <View style={s.jobFactRow}>
                        {!!dateStr && <View style={s.jobFact}><T style={s.jobFactText}>{'\u200E'}{formatJobDate(dateStr).replace(/\/\d{4}$/, '')}{timeStr ? ` · ${timeStr}` : ''}</T></View>}
                        {!!j.hours && <View style={s.jobFact}><T style={s.jobFactText}>{settleWords(lang).hours(Number(j.hours))}</T></View>}
                        {/* How many rooms, when the client said (21.12.2026). */}
                        {!!roomsOf(j.rooms) && <View style={s.jobFact}><T style={s.jobFactText}>{roomsWords(lang).tag(roomsOf(j.rooms)!)}</T></View>}
                        {/* A regular cleaning: taking it means every visit (17.12.2026). */}
                        {!isUrgent && isRecurring(j.recurring) && (
                          <View style={[s.jobFact, { borderWidth: 1, borderColor: C.blue }]}>
                            <T style={[s.jobFactText, { color: C.blue, fontWeight: '800' }]}>{j.recurring === 'weekly' ? t.recurWeekly : t.recurMonthly}</T>
                          </View>
                        )}
                        {/* Not for an urgent request: its form never asks. */}
                        {!isUrgent && <View style={s.jobFact}><T style={s.jobFactText}>{propType}</T></View>}
                      </View>
                      {(!!area || typeof j._distKm === 'number' || !!j.clientName) && (
                        <View style={s.jobFactRow}>
                          {(!!area || typeof j._distKm === 'number') && (
                            <View style={s.jobFact}>
                              {/* The town in the screen's language; in a left-to-right
                                  one an LRM after it, or a Hebrew name left the
                                  distance reading "km 3". */}
                              <T style={s.jobFactText}>{[area ? cityShown(area, trLang()) + (isRtlNow() ? '' : '‎') : '', typeof j._distKm === 'number' ? `${j._distKm < 1 ? '\u2066<1\u2069' : Math.round(j._distKm)} ${trNow('kmUnit')}` : ''].filter(Boolean).join(' · ')}</T>
                            </View>
                          )}
                          {!!j.clientName && <View style={s.jobFact}><T style={s.jobFactText}>{j.clientName}</T></View>}
                        </View>
                      )}
                      {/* The client's notes, once the card is tapped (an older job may still carry them as `notes`). */}
                      {isPicked && !!(j.publicNotes || j.notes) && <T style={s.jobNote}>{j.publicNotes || j.notes}</T>}
                      {jobPhotosOf(j.photos).length > 0 && (
                        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                          {jobPhotosOf(j.photos).map((uri: string, pi: number) => (
                            <TouchableOpacity key={pi} onPress={() => setEnlargedPhoto(uri)} accessibilityRole="button" accessibilityLabel={`${t.viewPhotos} ${pi + 1}`}>
                              <Image source={{ uri }} style={{ width: 64, height: 64, borderRadius: 8 }} contentFit="cover" />
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </View>
                    {/* Three in a row: at the foot of the card, so a row's buttons stand in one line. */}
                    <View style={[{ flexDirection: 'row-reverse', gap: 6, marginTop: 9 }, cols > 1 && { marginTop: 'auto', paddingTop: 9 }]}>
                      <TouchableOpacity style={[s.jobBtn, s.jobBtnPrimary]} onPress={() => claimJob(j)}>
                        <T style={s.jobBtnPrimaryText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{(t as any).claimJobBtn ?? 'קח את העבודה'}</T>
                      </TouchableOpacity>
                      <TouchableOpacity style={[s.jobBtn, s.jobBtnGhost]} onPress={() => openClientChat(j.clientUid, j.clientName)}>
                        <T style={s.jobBtnGhostText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{(t as any).chatBeforeBtn ?? 'צ\'אט עם הלקוח'}</T>
                      </TouchableOpacity>
                      {/* An X, not the word (Ofek, 9.12.2026); the label still says "Hide". */}
                      <TouchableOpacity style={[s.jobBtn, s.jobBtnDismiss]} onPress={() => setHiddenJobIds(prev => new Set(prev).add(j._id))} accessibilityRole="button" accessibilityLabel={trNow('a11yHide')} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                        <MaterialIcons name="close" size={20} color={C.textSub} />
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                );
              }
            : ({ item: c }) => {
            // A visitor's "הזמן", chat and opening ask for an account first; the
            // profile opens as it is (no reviews to scroll to).
            const card = (
            <CleanerCard
              cleaner={c} isSel={selected === c.id} onSelect={handleSelectCleaner}
              onProfile={(c: any) => { setProfileReviews(false); setProfile(c); }} onReviews={visitor ? (cl: any) => { setProfileReviews(false); setProfile(cl); } : openProfileReviews} onBook={visitor ? visitorBook : onBookCard} onChat={visitor ? visitorChat : openChat}
              atChosenTime={whenOn}
              isPending={pendingCleanerIds.has(c.id)}
              onShowOnMap={handleShowOnMap} onEnlarge={setEnlargedPhoto}
              onBookSlot={visitor ? visitorBook : (cl: any, f: { date: string; s: number; e: number }) => { setPrebookData(null); setBookingPreset({ date: f.date, s: f.s, e: f.e }); setBooking(cl); }}
              askedQuery={searchQ} askedTypes={filterTypes}
              wide={cols > 1} onDrawer={setDrawerH} onInfoOpen={setPartWindowUp}
            />
            );
            // While the visitor's "who is free" is on its way: the last answer, dimmed.
            return inRow(visitor && whenOn && !whenLate && pubFree.pending ? <View style={{ opacity: 0.55, ...(cols > 1 && { flexGrow: 1 }) }}>{card}</View> : card);
          }}
        />
        </OpenCard.Provider>
        </>)}
      </View>
      {/* Not over the "when" card once a day is chosen: at large text it stood on the line under it
          that says nobody is rung at night (31.12.2026). The menu has the language too. */}
      {visitor && !whenOn && <LangFab onOpenChange={setPartWindowUp} />}

      {/* פרסום עבודה פתוחה (לקוח) */}
      {/* Keyed: switching between editing a job and posting a new one starts
          from a clean form, not from the other one's fields. */}
      {!visitor && (
      <PostJobModal
        key={postJobKey}
        visible={postJobOpen && !blocked}
        editJob={editJob}
        openJobs={waitingJobs}
        onEditJob={(id, fromForm) => { void openEditJob(id, fromForm); }}
        onClose={closePostJob}
        startAt={postPreset}
        sameAs={postSameAs}
        addresses={orderAddresses}
        providers={ALL_CLEANERS}
        // "הבקשה נשלחה" לכמה שניות במסך הראשי — בלעדיה הטופס פשוט נעלם. A new
        // job sent clears the "when" card's choice: it is done with.
        onPosted={edited => { if (!edited) { setWhenPick(null); setWhenLen(null); } showToast(edited ? ((t as any).jobEditedOk ?? 'המודעה עודכנה.') : ((t as any).requestSentToast ?? 'הבקשה נשלחה')); }}
      />
      )}

      <CleanerProfile
        cleaner={profile}
        visible={!!profile && !blocked}
        onClose={() => setProfile(null)}
        // A day chosen on the "when" card: the profile's "הזמן" books that time
        // too, and the profile speaks about that time — for a provider the list
        // shows free then, which is where a profile opens from.
        onBook={visitor ? visitorBook : profileAtChosen ? bookAtChosen : setBooking}
        atChosenTime={profileAtChosen}
        onChat={visitor ? visitorChat : openChat}
        initialShowReviews={profileReviews}
        visitor={visitor}
        viewOnly={myRole === 'cleaner'}
        onHere={(her: any) => setProfile((now: any) => (now?.opening && now.id === her.id ? her : now))}
        // The visitor's ask over the profile, inside its Modal (iOS shows no
        // second Modal over a pageSheet); Android back closes the ask first.
        askNode={visitor && guestAsk && profile ? guestAskWindow : null}
        onAskBack={() => setGuestAsk(null)}
      />
      {/* "התפנה לי מקום" — the cleaner's window (lib/FreeSlotSheet). */}
      {myRole === 'cleaner' && (
        <FreeSlotSheet visible={freeSheetOpen} onClose={() => setFreeSheetOpen(false)} uid={auth.currentUser?.uid || ''} mine={myFreeDoc} />
      )}

      {/* A visitor's ask, anywhere but over the profile (that one is inside it). */}
      {visitor && (
        <Modal visible={!!guestAsk && !profile} transparent animationType="fade" onRequestClose={() => setGuestAsk(null)}>
          {guestAskWindow}
        </Modal>
      )}

      {!visitor && (
      <BookingModal
        cleaner={booking}
        visible={!!booking && !blocked}
        onClose={() => { setBooking(null); setPrebookData(null); setBookingPreset(null); }}
        prebookData={prebookData}
        presetSlot={bookingPreset}
        addresses={orderAddresses}
        linkTo={link && booking && link.id !== booking.id ? link.id : ''}
        onBookingCreated={(cleanerId: string, nb?: any) => {
          setPendingCleanerIds(prev => new Set([...prev, cleanerId]));
          if (nb) setMyBookings(prev => [nb, ...prev]);
        }}
      />
      )}
      {!visitor && <ChatModal      cleaner={chatWith} visible={!!chatWith && !blocked} onClose={() => setChatWith(null)} />}
      <AccessibilityModal visible={a11yOpen} onClose={() => setA11yOpen(false)} />

      {/* מציג תמונת מנקה במסך מלא */}
      {/* The board legend — drawn like the service detail (lib/ServiceInfoBtn).
          It waits behind a popup that is already up: the first visit opened it
          800ms after the email gate let go, with an urgent request already on
          screen — it was marked read and never shown (13.12.2026). */}
      <Modal
        visible={shownWindow === 'help'}
        onShow={() => { if (myRole) AsyncStorage.setItem(`am-help-seen-${myRole}`, '1').catch(() => {}); windowShown('help'); }}
        transparent animationType="fade" onRequestClose={() => setBoardHelpOpen(false)}>
        {/* The backdrop sits beside the card, not around it: a ScrollView inside a
            touchable does not scroll on Android, and the text there was capped at a
            fixed 420 — so the last section ended under "Close" with no way to reach
            it. The card now takes the screen's height and scrolls only past that. */}
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20, paddingTop: Math.max(insets.top, 24) + 12, paddingBottom: Math.max(insets.bottom, 24) + 12 }}>
          <TouchableOpacity
            style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.5)' }]}
            activeOpacity={1}
            onPress={() => setBoardHelpOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={t.closeBtn}
          />
          <View style={{ width: '100%', maxWidth: 340, maxHeight: '100%', borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: C.blueBorder, backgroundColor: C.white }}>
              <View style={{ backgroundColor: C.blue, paddingHorizontal: 16, paddingVertical: 12 }}>
                <T style={{ fontSize: 15, fontWeight: '900', color: '#fff', textAlign: 'center' }}>{(t as any).boardHelpBtn ?? 'הסבר'}</T>
              </View>
              {myRole === 'cleaner' ? (
                <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ padding: 16, gap: 10 }} persistentScrollbar>
                  <T style={{ fontSize: 14, fontWeight: '800', color: '#5B21B6', textAlign: 'center', lineHeight: 22 }}>
                    {(t as any).urgentLegend ?? 'הזמנות במסגרת סגולה הן הזמנות דחופות מהיום למחר באזור שלך'}
                  </T>
                  <T style={{ fontSize: 14, fontWeight: '800', color: C.blue, textAlign: 'center', lineHeight: 22 }}>
                    {trNow('boardLegendRegular')}
                  </T>
                  {/* What a board job card says since 21.12.2026: its rooms, and the
                      tag of a regular cleaning — taken once, it books
                      every visit (lib/recurringSeries). Plain text colour: these are
                      not one of the three kinds the coloured lines name. */}
                  <T style={{ fontSize: 14, fontWeight: '800', color: C.textDark, textAlign: 'center', lineHeight: 22 }}>
                    {(t as any).roomsLegend ?? 'על העבודה כתוב כמה חדרים יש בבית, לפי מה שהלקוח בחר.'}
                  </T>
                  <T style={{ fontSize: 14, fontWeight: '800', color: C.textDark, textAlign: 'center', lineHeight: 22 }}>
                    {(t as any).seriesLegend ?? 'עבודה שכתוב עליה "כל שבוע" או "כל חודש" היא ניקיון קבוע: מי שלוקח אותה מקבל את כל הביקורים.'}
                  </T>
                  <T style={{ fontSize: 14, fontWeight: '800', color: '#047857', textAlign: 'center', lineHeight: 22 }}>
                    {(t as any).directBookingNote ?? 'לקוחות יכולים להזמין אותך גם ישירות — תקבל התראה, צ\'אט וחלון אישור'}
                  </T>
                </ScrollView>
              ) : (
                <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ padding: 16, gap: 14 }} persistentScrollbar>
                  {/* Ofek's words (22.12.2026, as the website's window): the urgent
                      request, a job for another date, the list, payment — a
                      coloured head, then the line, all centred. "פנויים השבוע"
                      is back between them for whoever is signed in: the filter
                      has no such row for a visitor. */}
                  {([
                    ['#6D28D9', (t as any).helpUrgentHead ?? 'ניקיון דחוף – להיום או מחר:', (t as any).helpUrgentBody ?? 'הבקשה נשלחת לכל נותני השירות הזמינים באזור והראשון שמאשר מתאם איתכם בצ\'אט.'],
                    [C.blue, (t as any).helpOtherHead ?? 'ניקיון בזמן אחר – לתאריך אחר:', (t as any).helpOtherBody ?? 'מפרסמים את העבודה לכל נותני השירות באזור שלך בלי לבחור מנקה ספציפי מראש ומי שמאשר מתאם איתכם בצ\'אט.'],
                    ['#047857', (t as any).helpListHead ?? 'נותני השירות ברשימה –', `${(t as any).helpListBody ?? 'בכל כרטיס מופיעים מחיר לשעה, עיר, סוגי ניקיון שנותן השירות מציע ונקודה ירוקה לזמינות.'}\n${(t as any).helpListMore ?? 'אפשר לפתוח צ\'אט לתיאום ולהזמין אותו ישירות.'}`],
                    ...(visitor ? [] : [[FREE_TEAL_TEXT, `${(t as any).freeFilterShort ?? 'פנויים השבוע'} –`, `${(t as any).freeFilterExplain ?? 'ב"סינון" מסמנים "פנויים השבוע" ורואים רק נותני שירות באזור שלך שהתפנה להם מקום השבוע. לוחצים על הכרטיס ומזמינים ישר לשעה הפנויה.'}`] as [string, string, string]]),
                    [C.textDark, (t as any).helpPayHead ?? 'תשלום –', (t as any).helpPayBody ?? 'ישירות לנותן השירות באחת הדרכים שמופיעות בכרטיס שלו.'],
                  ] as [string, string, string][]).map(([colour, head, body]) => (
                    <T key={head} style={{ fontSize: 14, color: C.textDark, lineHeight: 22, textAlign: 'center' }}>
                      {'• '}<T style={{ fontWeight: '900', color: colour }}>{head}</T><T>{` ${body}`}</T>
                    </T>
                  ))}
                </ScrollView>
              )}
              <TouchableOpacity style={{ ...BTN, margin: 12, marginTop: 4, backgroundColor: C.blue }} onPress={() => setBoardHelpOpen(false)}>
                <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{t.closeBtn}</T>
              </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={!!enlargedPhoto} transparent animationType="fade" onRequestClose={() => setEnlargedPhoto(null)}>
        <TouchableOpacity style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', alignItems: 'center', justifyContent: 'center' }} activeOpacity={1} onPress={() => setEnlargedPhoto(null)}>
          <HeaderButton label={trNow('closeBtn')} onPress={() => setEnlargedPhoto(null)} style={{ position: 'absolute', top: 50 + windowBar, end: 20, zIndex: 10 }} />
          {enlargedPhoto && (
            <Image source={{ uri: enlargedPhoto }} style={{ width: '90%', height: '70%', borderRadius: 16 }} contentFit="contain" />
          )}
        </TouchableOpacity>
      </Modal>

      {/* ── הזמנות קודמות (חזרה על הזמנה קודמת) ── */}
      {!visitor && (
      <QuickRebookModal
        visible={quickRebookOpen && !blocked}
        onClose={() => setQuickRebookOpen(false)}
        myBookings={againBookings}
        bookingsState={bookingsState}
        allCleaners={[...staticCleanerOrder, ...realCleaners]}
        cleanersReady={realCleaners.length > 0}
        onBook={(cleaner, prevB) => { setQuickRebookOpen(false); openInTurn(() => { setPrebookData(prevB || null); setBookingPreset(null); setBooking(cleaner); }); }}
        onHistory={() => { setQuickRebookOpen(false); setTimeout(() => router.push({ pathname: '/profile', params: { section: 'history' } }), SHEET_EXIT_MS); }}
      />
      )}

      <Toast msg={toastMsg} visible={toastVisible} type={toastType} />
      <DrawerMenu
        visible={drawer}
        onClose={() => setDrawer(false)}
        onProfile={() => router.push('/profile')}
        onActiveBookings={() => router.push({ pathname: '/profile', params: { section: 'active' } })}
        onLogout={handleLogout}
        onMessages={() => router.push('/messages')}
        unread={unreadCount}
        onReport={() => { setDrawer(false); openInTurn(() => setReportOpen(true)); }}
        onSupport={() => router.push('/support')}
        onAccessibility={() => { setDrawer(false); openInTurn(() => setA11yOpen(true)); }}
        onDiary={myRole === 'cleaner' ? () => router.push('/diary' as any) : undefined}
        visitor={visitor}
        onLogin={() => router.push('/login' as any)}
        onRegister={() => router.push('/register')}
        onProviders={() => router.push('/providers' as any)}
      />

      {/* Advanced Filter Modal — the website's filter: a sheet from the bottom with
          ✕, the title and "אפס סינון" on one line, centred section titles, round
          pills (chosen = filled blue), the count and "הצג". */}
      <Modal visible={filterVisible} transparent animationType="slide" onRequestClose={() => setFilterVisible(false)}>
        <ModalBackHandler onBack={() => setFilterVisible(false)} />
        <View style={{ flex: 1, ...sheetHost(winW), backgroundColor: 'rgba(0,0,0,0.4)' }}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t.closeBtn} activeOpacity={1} style={sheetAway(winW)} onPress={() => setFilterVisible(false)} />
          <View style={[{ maxHeight: '92%', backgroundColor: C.white, borderTopStartRadius: 24, borderTopEndRadius: 24, paddingTop: 16, paddingBottom: insets.bottom }, sheetBox(winW)]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 6 }}>
              <HeaderButton label={trNow('closeBtn')} accessibilityLabel={t.closeBtn} onDark={false} onPress={() => setFilterVisible(false)} />
              <T style={{ flex: 1, marginHorizontal: 8, fontSize: 18, fontWeight: '900', color: C.blue, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t.filterTitle}</T>
              {/* The same shape as "סגור" opposite it (30.11.2026); the ↺ was the last icon here. */}
              <HeaderButton label={t.filterReset} onDark={false} onPress={() => { setFilterMinRating(0); setFilterMaxPrice(999); setFilterAvailOnly(false); setFilterTypes([]); setFilterCity(''); setRegion('all'); setFreeOnly(false); showToast(t.filterReset, 'info'); }} />
            </View>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8, gap: 18 }} keyboardShouldPersistTaps="handled">

            {/* "פנויים השבוע" (Ofek, 21.11.2026): here rather than on the main
                screen — only who put up room this week, nearest first. What it
                means is in "הסבר". */}
            {/* Not for a visitor: the public list carries no openings (the website's). */}
            {!visitor && (
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', backgroundColor: FREE_TEAL_BG, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1.5, borderColor: FREE_TEAL }}>
              <T style={{ fontSize: 14, fontWeight: '900', color: FREE_TEAL_TEXT }}>{(t as any).freeFilterShort ?? 'פנויים השבוע'}</T>
              <Switch
                value={freeOnly}
                onValueChange={setFreeOnly}
                trackColor={{ false: C.blueBorder, true: FREE_TEAL }}
                thumbColor={C.white}
                accessibilityLabel={(t as any).freeFilterBtn ?? 'התפנה מקום השבוע'}
              />
            </View>
            )}

            {/* ── חיפוש לפי עיר ───────────────────────────────────────────── */}
            <View style={{ zIndex: 50 }}>
              <T style={fLabel}>{stripEmoji(String(t.searchByCity))}</T>
              <TextInput
                style={[s.input, { marginTop: 8, textAlign: 'right' }]}
                accessibilityLabel={stripEmoji(String(t.searchByCity))}
                placeholder={t.citySearchPh}
                placeholderTextColor={C.textSub}
                value={filterCity}
                onChangeText={computeFilterCitySugg}
                onFocus={() => { if (filterCitySugg.length) setShowFilterCitySugg(true); }}
                onBlur={() => setTimeout(() => setShowFilterCitySugg(false), 180)}
              />
              {showFilterCitySugg && filterCitySugg.length > 0 && (
                /* Under the field, whatever stands above it: at the header's 44 it lay on what is typed (31.12.2026). */
                <View style={[s.searchDropdown, { top: '100%', marginTop: 4 }]}>
                  {filterCitySugg.map((city, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={[s.searchSuggItem, idx < filterCitySugg.length - 1 && { borderBottomWidth: 1, borderBottomColor: C.grayBorder }]}
                      // The keyboard goes too, as in the home's search: it stayed over the button that shows the list (31.12.2026).
                      onPress={() => { setFilterCity(city); setShowFilterCitySugg(false); setFilterCitySugg([]); Keyboard.dismiss(); focusCityRef.current(city); }}
                    >
                      <T style={s.searchSuggText}>{city}</T>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* דירוג מינימלי */}
            <View>
              <T style={fLabel}>{t.filterRatingLabel}</T>
              <View style={fPills}>
                {[0, 3, 4, 4.5, 4.8].map(r => (
                  <TouchableOpacity key={r} accessibilityRole="button" accessibilityState={{ selected: filterMinRating === r }} style={fPill(filterMinRating === r)} onPress={() => setFilterMinRating(r)}>
                    <T style={fPillText(filterMinRating === r)}>{r === 0 ? ((t as any).filterAny ?? t.filterReset) : `${r}+`}</T>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* מחיר מקסימלי לשעה — מספרים בלבד, כמו באתר */}
            <View>
              <T style={fLabel}>{t.filterMaxPriceLabel}: {filterMaxPrice === 999 ? ((t as any).filterAny ?? t.filterReset) : filterMaxPrice}</T>
              <View style={fPills}>
                {[999, 200, 150, 100, 80, 60].map(p => (
                  <TouchableOpacity key={p} accessibilityRole="button" accessibilityState={{ selected: filterMaxPrice === p }} style={fPill(filterMaxPrice === p)} onPress={() => setFilterMaxPrice(p)}>
                    <T style={fPillText(filterMaxPrice === p)}>{p === 999 ? ((t as any).filterAny ?? t.filterReset) : String(p)}</T>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* זמינים עכשיו בלבד */}
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.blueLight, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: C.blueBorder }}>
              <T style={{ fontSize: 14, fontWeight: '700', color: C.textDark }}>{t.filterAvailLabel}</T>
              <Switch
                value={filterAvailOnly}
                onValueChange={setFilterAvailOnly}
                trackColor={{ false: C.blueBorder, true: C.blue }}
                thumbColor={C.white}
              />
            </View>

            {/* סוג שירות */}
            <View>
              <T style={fLabel}>{t.filterTypesLabel}</T>
              <View style={fPills}>
                {Object.keys(TYPE_ICONS).map(tp => {
                  const active = filterTypes.includes(tp);
                  return (
                    <TouchableOpacity key={tp} accessibilityRole="checkbox" accessibilityState={{ checked: active }} style={fPill(active)}
                      onPress={() => setFilterTypes(prev => active ? prev.filter(x => x !== tp) : [...prev, tp])}>
                      <T style={fPillText(active)}>{t.types[tp] || tp}</T>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* ספירת תוצאות חיה, ו"הצג" */}
            <View style={{ backgroundColor: filtered.length > 0 ? '#D1FAE5' : '#FEE2E2', borderRadius: 12, padding: 11, alignItems: 'center' }}>
              <T style={{ fontWeight: '800', fontSize: 14, color: filtered.length > 0 ? '#065F46' : '#991B1B', textAlign: 'center' }}>
                {filtered.length > 0
                  ? `${(t as any).foundCleaners ?? 'נמצאו'} ${filtered.length} ${(t as any).cleanersWord ?? 'נותני שירות'}`
                  : ((t as any).noCleanersInFilter ?? 'אין נותני שירות בסינון הנוכחי')}
              </T>
            </View>
            </ScrollView>
            {/* Under the list and not at its end: on a lying iPad mini the card ended before it, and nothing said there was more (31.12.2026). */}
            <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16 }}>
              <TouchableOpacity accessibilityRole="button" style={{ ...BTN, backgroundColor: C.blue }} onPress={() => setFilterVisible(false)}>
                <T style={{ color: C.white, fontSize: 15, fontWeight: '800', textAlign: 'center' }}>{(t as any).showLabel ?? 'הצג'} {filtered.length}</T>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>


      {/* ── פופאפ ניקוי דחוף (מותאם) ── */}
      <Modal visible={shownWindow === 'urgent'} onShow={() => windowShown('urgent')} transparent animationType="fade" onRequestClose={() => setUrgentPopupReq(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 28 }}>
          <View style={{ backgroundColor: C.white, borderRadius: 20, padding: 20, width: '100%', maxWidth: 360 }}>
            {/* כותרת — ברק אחד בצד שמאל */}
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12 }}>
              <T style={{ fontSize: 18, fontWeight: '900', color: '#7C3AED' }}>{stripEmoji(String((t as any).urgentCardTitle || 'ניקיון דחוף'))}</T>
            </View>
            {urgentPopupReq && (() => {
              const svc = urgentPopupReq.serviceType
                ? String(urgentPopupReq.serviceType).split(' + ').map((st: string) => t.types[st] || st).join(', ')
                : '';
              const pics: string[] = jobPhotosOf(urgentPopupReq.photos);
              return (
                <>
                  <T style={{ fontSize: 15, color: C.textDark, lineHeight: 24, textAlign: 'right', marginBottom: pics.length || urgentPopupReq.publicNotes ? 10 : 18 }}>
                    {formatJobDate(String(urgentPopupReq.dateStr || ''))} {urgentPopupReq.startTime || ''}{svc ? `${'\n'}${svc}` : ''}{'\n'}{(urgentPopupReq.address ? addressText(urgentPopupReq.address, trLang()) : '') || cityOf(t, urgentPopupReq.addrCity)}{'\n'}{roomsOf(urgentPopupReq.rooms) ? `${roomsWords(lang).tag(roomsOf(urgentPopupReq.rooms)!)} · ` : ''}{urgentPopupReq.hours ? `${settleWords(lang).hours(Number(urgentPopupReq.hours))} · ` : ''}₪{urgentPopupReq.total || ''}
                  </T>
                  {/* What the client wrote with the request — it may decide whether she takes it. */}
                  {!!urgentPopupReq.publicNotes && (
                    <T style={{ fontSize: 14, color: C.textDark, textAlign: 'right', backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginBottom: pics.length ? 10 : 18 }}>{urgentPopupReq.publicNotes}</T>
                  )}
                  {/* The client's photos of the job, if any (lib/JobPhotos). Not
                      tappable here: the enlarged view is a Modal of its own and
                      would open behind this one on iOS. The board card enlarges. */}
                  {pics.length > 0 && (
                    <View style={{ flexDirection: 'row-reverse', gap: 6, marginBottom: 16 }}>
                      {pics.map((uri, pi) => (
                        <Image key={pi} source={{ uri }} style={{ width: 64, height: 64, borderRadius: 8 }} contentFit="cover" />
                      ))}
                    </View>
                  )}
                </>
              );
            })()}
            <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
              <TouchableOpacity
                style={{ ...BTN, flex: 1, backgroundColor: C.greenText }}
                onPress={() => { const id = urgentPopupReq?.id; setUrgentPopupReq(null); if (id) router.push({ pathname: '/profile', params: { tab: 'urgent', acceptReqId: id } }); }}
              >
                {/* Half the button in most languages: the word "approve" was cut off (31.12.2026). Hebrew fits one line. */}
                <T style={{ color: '#fff', fontWeight: '800', fontSize: 15, textAlign: 'center' }} numberOfLines={lang === 'he' ? 1 : 3} adjustsFontSizeToFit minimumFontScale={0.7}>{trNow('enterChatApprove')}</T>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ ...BTN, flex: 1, backgroundColor: '#FEE2E2', borderWidth: 1.5, borderColor: '#FCA5A5' }}
                onPress={() => setUrgentPopupReq(null)}
              >
                <T style={{ color: TEXT.red, fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{t.rejectBtn}</T>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── פופ הזמנה חדשה (מפורט — סוג/תשלום/סכום + צ'אט) ── */}
      <Modal visible={shownWindow === 'newBooking'} onShow={() => windowShown('newBooking')} transparent animationType="fade" onRequestClose={() => setNewBookingModal(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 28 }}>
          <View style={{ backgroundColor: C.white, borderRadius: 20, padding: 20, width: '100%', maxWidth: 360 }}>
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12 }}>
              <T style={{ fontSize: 18, fontWeight: '900', color: C.blueDark }}>{t.newBookingTitle || 'הזמנה חדשה'}</T>
            </View>
            {newBookingModal && (() => {
              const b = newBookingModal;
              const svcKeys2: string[] = b.serviceTypes || (b.serviceType ? String(b.serviceType).split(' + ') : []);
              const svc = svcKeys2.map((st: string) => t.types[st] || st).filter(Boolean).join(', ');
              const payKey = payWordKey(b.payment);
              const pay = payKey ? (t as any)[payKey] : b.payment === 'kochavit' ? ((t as any).payKochavit || 'כוכבית') : String(b.payment || '');
              const amount = b.total ?? (b.pricePerHour && b.hours ? jobTotal(b.pricePerHour, b.hours) : null);
              return (
                <View style={{ marginBottom: 18, gap: 5 }}>
                  {!!b.clientName && <T style={{ fontSize: 15, fontWeight: '800', color: C.textDark, textAlign: 'right' }}>{b.clientName}</T>}
                  {!!svc && <T style={{ fontSize: 14, color: C.textDark, textAlign: 'right' }}>{svc}</T>}
                  {(!!b.bookingDate || !!b.startTime) && <T style={{ fontSize: 14, color: C.textDark, textAlign: 'right' }}>{b.bookingDate ? formatJobDate(String(b.bookingDate)) : ''}{b.startTime ? ` · ${b.startTime}` : ''}</T>}
                  {/* Rooms before the hours, when the client said (21.12.2026): "3 חדרים · 3 שעות". */}
                  {!!b.hours && <T style={{ fontSize: 14, color: C.textDark, textAlign: 'right' }}>{roomsOf(b.rooms) ? `${roomsWords(lang).tag(roomsOf(b.rooms)!)} · ` : ''}{settleWords(lang).hours(Number(b.hours))}</T>}
                  {!!(b.address || b.addrCity) && <T style={{ fontSize: 14, color: C.textDark, textAlign: 'right' }}>{(b.address ? addressText(b.address, trLang()) : '') || cityOf(t, b.addrCity)}</T>}
                  {!!pay && <T style={{ fontSize: 14, color: C.textDark, textAlign: 'right' }}>{pay}</T>}
                  {amount != null && <T style={{ fontSize: 15, fontWeight: '900', color: C.blue, textAlign: 'right' }}>₪{amount}</T>}
                </View>
              );
            })()}
            <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
              <TouchableOpacity
                style={{ ...BTN, flex: 1, backgroundColor: C.greenText }}
                onPress={() => { const id = newBookingModal?.id; setNewBookingModal(null); markPendingSeen(); if (id) router.push({ pathname: '/profile', params: { tab: 'bookings', confirmBookingId: id } }); }}
              >
                <T style={{ color: '#fff', fontWeight: '800', fontSize: 15, textAlign: 'center' }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.65}>{`${trNow('enterChatApprove')}`}</T>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ ...BTN, flex: 0.6, backgroundColor: '#EEF4FB', borderWidth: 1.5, borderColor: C.blueBorder }}
                onPress={() => setNewBookingModal(null)}
              >
                <T style={{ color: C.blueDark, fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{t.closeBtn || 'סגור'}</T>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── דירוג ── */}
      {/* Opened by itself it steps aside for confirmation and cancellation news,
          and keeps meanwhile what was picked in it — see the queue. */}
      {pendingReviewBooking && (
        <RateWindow
          key={`rate-${pendingReviewBooking.id}`}
          b={liveJob(pendingReviewBooking, clientDocs)}
          visible={shownWindow === 'review'}
          onShow={() => windowShown('review')}
          onClose={closeRating}
          onAlready={() => { closeRating(); showToast(settleWords(lang).rateAlready); }}
          onLater={() => { closeRating(); setIsBlocked(false); }}
          onDone={onRated}
        />
      )}
      {/* ── תשלום ── */}
      {payFor && (
        <PaySheet
          key={`pay-${payFor.id}`}
          b={liveJob(payFor, clientDocs)}
          visible={shownWindow === 'pay'}
          onShow={() => windowShown('pay')}
          onClose={() => setPayFor(null)}
          onMarked={(msg) => { const id = payFor.id; setPayFor((cur: any) => (cur?.id === id ? null : cur)); showToast(msg); }}
          onChat={chatFromPay}
        />
      )}

      {/* More time: the provider asked, the client answers here (lib/JobExtensionUI). */}
      <ExtensionAskSheet
        bookings={extensionAsks}
        onWaits={setExtensionWaits}
        shown={shownWindow === 'extension'}
        onShow={() => windowShown('extension')}
      />

      {/* ── פופאפ: הזמנה אושרה ── */}
      <Modal visible={shownWindow === 'confirmed'} onShow={() => windowShown('confirmed')} transparent animationType="slide" onRequestClose={() => setConfirmedPopup(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', ...sheetHost(winW) }}>
          <ScrollView style={[NEWS_SHEET(C), sheetBox(winW), newsCorners(winW)]} contentContainerStyle={NEWS_INSIDE} bounces={false}>
            <T style={{ fontSize: 22, fontWeight: '900', color: '#065F46', textAlign: 'center' }}>
              {t.bookingConfirmedPopupTitle || 'ההזמנה אושרה!'}
            </T>
            <T style={{ fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 22 * textScale }}>
              {t.bookingConfirmedPopupSub || 'נותן השירות אישר את הגעתו — ההזמנה מאושרת ומוכנה'}
            </T>
            {/* כרטיס פרטים */}
            {confirmedPopup && (
              <View style={{ backgroundColor: '#F0FDF4', borderRadius: 16, padding: 16, width: '100%', gap: 10, borderWidth: 1, borderColor: '#A7F3D0' }}>
                <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                  <T style={{ fontSize: 13, color: '#6B7280' }}>{t.cleanerLabel || 'נותן שירות'}</T>
                  <T style={{ fontSize: 13, fontWeight: '800', color: '#065F46', flexShrink: 1, textAlign: 'left' }}>{confirmedPopup.cleanerName || t.cleanerLabel}</T>
                </View>
                {confirmedPopup.bookingDate ? (
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                    <T style={{ fontSize: 13, color: '#6B7280' }}>{t.dateLabel || 'תאריך'}</T>
                    <T style={{ fontSize: 13, fontWeight: '700', color: '#065F46' }}>{formatJobDate(String(confirmedPopup.bookingDate))}  {confirmedPopup.startTime || ''}</T>
                  </View>
                ) : null}
                {confirmedPopup.hours ? (
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                    <T style={{ fontSize: 13, color: '#6B7280' }}>{t.hoursLabel || 'שעות'}</T>
                    <T style={{ fontSize: 13, fontWeight: '700', color: '#065F46' }}>{settleWords(lang).hours(Number(confirmedPopup.hours))}</T>
                  </View>
                ) : null}
              </View>
            )}
            {confirmedPopup && isRecurring(confirmedPopup.recurring) && !confirmedPopup.seriesIndex ? (
              <View style={{ backgroundColor: '#EFF6FF', borderRadius: 14, padding: 12, width: '100%', gap: 4, borderWidth: 1, borderColor: '#BFDBFE' }}>
                <T style={{ fontSize: 13.5, fontWeight: '800', color: '#1D4ED8', textAlign: 'center' }}>
                  🔁 {trNow('serTitle')} · {seriesHeadline(String(confirmedPopup.bookingDate || ''), String(confirmedPopup.startTime || ''), Number(confirmedPopup.hours) || 0, confirmedPopup.recurring)}
                </T>
                <T style={{ fontSize: 12.5, color: '#1E40AF', lineHeight: 18 * textScale, textAlign: 'center' }}>{trNow('serConfirmedSub')}</T>
              </View>
            ) : null}
            {/* כפתורים */}
            <TouchableOpacity
              style={{ ...BTN, backgroundColor: '#2563EB', width: '100%' }}
              onPress={() => { setConfirmedPopup(null); pushAfterSheet(router, '/profile?section=active'); }}
            >
              <T style={{ fontSize: 15, fontWeight: '900', color: '#fff', textAlign: 'center' }}>{t.viewMyBookings || 'ההזמנות שלי'}</T>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ paddingVertical: 10, width: '100%', alignItems: 'center' }}
              onPress={() => setConfirmedPopup(null)}
            >
              <T style={{ fontSize: 14, color: TEXT.grey, fontWeight: '600', textAlign: 'center' }}>{t.closeBtn || 'סגור'}</T>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>

      {/* ── פופאפ: המנקה ביטל הזמנה מאושרת ─────────────────────────────────── */}
      <Modal visible={shownWindow === 'cancelled'} onShow={() => windowShown('cancelled')} transparent animationType="slide" onRequestClose={closeCancelledPopup}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', ...sheetHost(winW) }}>
          {/* Visits of a regular cleaning she called off together: one window,
              every date, and one button to find someone else for all of them. */}
          {Array.isArray(cancelledPopup?.seriesGroup) ? (
          <ScrollView style={[NEWS_SHEET(C), sheetBox(winW), newsCorners(winW)]} contentContainerStyle={NEWS_INSIDE} bounces={false}>
            <T style={{ fontSize: 22, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>
              {cancelledByAdmin ? cancelledAdminTitle : trNow('serGoneTitle', { name: cancelledPopup.cleanerName || trNow('providerWord') })}
            </T>
            <View style={{ width: '100%', backgroundColor: C.blueLight, borderWidth: 1.5, borderColor: C.blueBorder, borderRadius: 16, padding: 14, gap: 10 }}>
              <SeriesDateChips
                dates={[...cancelledPopup.seriesGroup].map((v: any) => String(v.bookingDate)).sort()}
                clashes={new Set(cancelledPopup.seriesGroup.map((v: any) => String(v.bookingDate)))}
              />
              <T style={{ fontSize: 14, color: C.textDark, lineHeight: 21 * textScale, textAlign: 'right' }}>{trNow(seriesBack ? 'serBackOnBoard' : cancelledPopup.seriesGroup.some((v: any) => v.seriesCancelAll === true) ? 'serEndedGoneSub' : 'serGoneSub')}</T>
            </View>
            {!blocked && !seriesBack && cancelledPopup.seriesGroup.some((v: any) => (startDateOf(v)?.getTime() ?? 0) > Date.now()) && (
              <TouchableOpacity
                style={{ ...BTN, backgroundColor: reposting ? '#94A3B8' : C.blue, width: '100%' }}
                disabled={reposting}
                onPress={() => repostSeriesGroup(cancelledPopup)}
              >
                <T style={{ fontSize: 15, fontWeight: '900', color: '#fff', textAlign: 'center' }}>{reposting ? '…' : trNow('serReplaceBtn')}</T>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={{ ...BTN, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue, width: '100%' }}
              onPress={closeCancelledPopup}
            >
              <T style={{ fontSize: 15, fontWeight: '900', color: C.blue, textAlign: 'center' }}>{(t as any).okBtn ?? 'אישור'}</T>
            </TouchableOpacity>
          </ScrollView>
          ) : (
          <ScrollView style={[NEWS_SHEET(C), sheetBox(winW), newsCorners(winW)]} contentContainerStyle={NEWS_INSIDE} bounces={false}>
            <T style={{ fontSize: 22, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>
              {cancelledByAdmin ? cancelledAdminTitle : declinedByCleaner(cancelledPopup)
                ? ((t as any).bookingRejectedPopupTitle ?? 'ההזמנה נדחתה')
                : ((t as any).bookingCancelledPopupTitle ?? 'ההזמנה בוטלה')}
            </T>
            {!!cancelledSub && <T style={{ fontSize: 14, color: '#6B7280', textAlign: 'center', lineHeight: 22 * textScale }}>
              {cancelledSub}
            </T>}

            {/* Back out by itself: big and plain, in the app's blue (Ofek, 16.12.2026). */}
            {cancelledBack && (
              <View style={{ width: '100%', flexDirection: 'row-reverse', alignItems: 'center', gap: 12, backgroundColor: C.blueLight, borderWidth: 1.5, borderColor: C.blueBorder, borderRadius: 16, padding: 16 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>
                  <MaterialIcons name="check" size={26} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  {/* An urgent request goes out again, and the providers are rung again
                      (worker/notify.js, 24.12.2026): it is a request, not an ad. */}
                  <T style={{ fontSize: 19, fontWeight: '900', color: C.blue, textAlign: 'right' }}>
                    {cancelledUrgentOut ? trNow('urgentBackOut') : ((t as any).repostedTitle ?? 'המודעה פורסמה מחדש')}
                  </T>
                  {!cancelledUrgentOut && <T style={{ fontSize: 14, fontWeight: '600', color: C.textDark, lineHeight: 21 * textScale, marginTop: 3, textAlign: 'right' }}>
                    {cancelledBackEntry && !cancelledBackEntry.open
                      ? ((t as any).repostedTakenSub ?? 'נותן שירות אחר כבר לקח אותה.')
                      : ((t as any).repostedSub ?? 'נותני שירות אחרים באזור יכולים לקחת אותה עכשיו — אין צורך לעשות דבר.')}
                  </T>}
                  {!!cancelledNight && <T style={{ fontSize: 14, fontWeight: '600', color: C.textDark, lineHeight: 21 * textScale, marginTop: 3, textAlign: 'right' }}>{quietNoteText(cancelledNight, t as any, israelNow(new Date(nowMs)))}</T>}
                </View>
              </View>
            )}

            {/* כל פרטי ההזמנה שבוטלה */}
            {cancelledPopup && (
              <View style={{ backgroundColor: C.grayBg, borderRadius: 16, padding: 16, width: '100%', gap: 10, borderWidth: 1, borderColor: C.blueBorder }}>
                {!!cancelledPopup.cleanerName && (
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                    <T style={{ fontSize: 13, color: C.textSub }}>{t.cleanerLabel || 'נותן שירות'}</T>
                    <T style={{ fontSize: 13, fontWeight: '800', color: C.textDark, flexShrink: 1, textAlign: 'left' }}>{cancelledPopup.cleanerName}</T>
                  </View>
                )}
                {!!cancelledPopup.serviceType && (
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                    <T style={{ fontSize: 13, color: C.textSub }}>{(t as any).serviceTypeLabel ?? t.servicesLabel ?? 'סוג שירות'}</T>
                    <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, flexShrink: 1, textAlign: 'left' }} numberOfLines={2}>
                      {String(cancelledPopup.serviceType).split(' + ').map((k: string) => t.types?.[k] || k).join(', ')}
                    </T>
                  </View>
                )}
                {!!cancelledPopup.bookingDate && (
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                    <T style={{ fontSize: 13, color: C.textSub }}>{t.dateLabel || 'תאריך'}</T>
                    <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark }}>
                      {formatJobDate(cancelledPopup.bookingDate)} {(t as any).atHour ?? 'בשעה'} {cancelledPopup.startTime || ''}
                    </T>
                  </View>
                )}
                {!!cancelledPopup.hours && (
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                    <T style={{ fontSize: 13, color: C.textSub }}>{t.hoursLabel || 'שעות'}</T>
                    <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark }}>{settleWords(lang).hours(Number(cancelledPopup.hours))}</T>
                  </View>
                )}
                {!!cancelledPopup.address && (
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                    <T style={{ fontSize: 13, color: C.textSub }}>{t.addressLabel || 'כתובת'}</T>
                    <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, flexShrink: 1, textAlign: 'left' }} numberOfLines={2}>{addressText(cancelledPopup.address, trLang())}</T>
                  </View>
                )}
                {cancelledPopup.total != null && (
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                    <T style={{ fontSize: 13, color: C.textSub }}>{(t as any).totalShort ?? 'סה"כ'}</T>
                    <T style={{ fontSize: 13, fontWeight: '800', color: C.textDark }}>₪{cancelledPopup.total}</T>
                  </View>
                )}
              </View>
            )}

            {/* A board job goes back up; a direct booking goes up for the first
                time, only at this press, and the sentence above says the board
                shows the town alone. Not an urgent one — its request went back
                out by itself. See lib/bookingOrigin canRepost. */}
            {/* Put back by the server: it is on the board already. Taken down
                only at the client's word, while nobody has taken it. */}
            {/* Back on the board: nothing to do, so "OK" leads; calling the
                posting off is the quiet second choice. */}
            {/* An urgent request that is out again: its waiting card, on its turn after this window. */}
            {cancelledUrgentOut && !blocked && (
              <TouchableOpacity style={{ ...BTN, backgroundColor: C.blue, width: '100%' }}
                onPress={() => { closeCancelledPopup(); setUrgentAsk({ at: Date.now(), id: cancelledReqId, read: false }); }}>
                <T style={{ fontSize: 15, fontWeight: '900', color: '#fff', textAlign: 'center' }}>{trNow('urgentMyRequest')}</T>
              </TouchableOpacity>
            )}
            {cancelledBack && (
              <TouchableOpacity style={{ ...BTN, backgroundColor: cancelledUrgentOut ? C.white : C.blue, borderWidth: cancelledUrgentOut ? 1.5 : 0, borderColor: C.blue, width: '100%' }} onPress={closeCancelledPopup}>
                <T style={{ fontSize: 15, fontWeight: '900', color: cancelledUrgentOut ? C.blue : '#fff', textAlign: 'center' }}>{(t as any).okBtn ?? 'אישור'}</T>
              </TouchableOpacity>
            )}
            {canCancelPosting && (
              <TouchableOpacity
                style={{ ...BTN, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue, width: '100%', opacity: removingBack ? 0.6 : 1 }}
                disabled={removingBack}
                onPress={removeBoardBack}
              >
                <T style={{ fontSize: 15, fontWeight: '900', color: C.blue, textAlign: 'center' }}>
                  {removingBack ? '…' : ((t as any).removeFromBoardBtn ?? 'בטל פרסום')}
                </T>
              </TouchableOpacity>
            )}
            {!blocked && canRepost(cancelledPopup) && !(cancelledPopup && boardBack[cancelledPopup.id]) && (
              <TouchableOpacity
                style={{ ...BTN, backgroundColor: reposting ? '#94A3B8' : '#2563EB', width: '100%' }}
                disabled={reposting}
                onPress={() => cancelledPopup && repostCancelledBooking(cancelledPopup)}
              >
                <T style={{ fontSize: 15, fontWeight: '900', color: '#fff', textAlign: 'center' }}>
                  {reposting ? '…' : bookingOrigin(cancelledPopup) === 'direct'
                    ? `${(t as any).replaceBtn ?? 'מצאו לי נותן שירות אחר לאותה שעה'}`
                    : `${(t as any).repostBtn ?? 'פרסם מחדש וחפש נותן שירות אחר'}`}
                </T>
              </TouchableOpacity>
            )}
            {bookOther && (
              <TouchableOpacity style={{ ...BTN, backgroundColor: C.blue, width: '100%' }}
                onPress={() => { const b = cancelledPopup; closeCancelledPopup(); void openSameJob(b); }}>
                <T style={{ fontSize: 15, fontWeight: '900', color: '#fff', textAlign: 'center' }}>{trNow('bookLaterBtn')}</T>
              </TouchableOpacity>
            )}
            {!cancelledBack && (
              <TouchableOpacity
                style={{ paddingVertical: 10, width: '100%', alignItems: 'center' }}
                onPress={closeCancelledPopup}
              >
                <T style={{ fontSize: 14, color: TEXT.grey, fontWeight: '600', textAlign: 'center' }}>{t.closeBtn || 'סגור'}</T>
              </TouchableOpacity>
            )}
          </ScrollView>
          )}
        </View>
      </Modal>

      {/* ── "להזמין שוב?" אחרי דירוג טוב (lib/retention) ── */}
      <RebookOffer
        b={rebookOffer}
        visible={shownWindow === 'rebook'}
        onShow={() => windowShown('rebook')}
        onYes={acceptRebookOffer}
        onClose={() => setRebookOffer(null)}
      />

      {/* ── חסימה ── */}
      {isBlocked && !showMandatoryReview && !rateAsked && (
        <View style={{ position: 'absolute', top: 0, start: 0, end: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center', alignItems: 'center', padding: 32, zIndex: 999 }}>
          <T style={{ fontSize: 22, fontWeight: '900', color: C.white, textAlign: 'center', marginBottom: 10 }}>
            {t.blockedTitle}
          </T>
          <T style={{ fontSize: 14, color: 'rgba(255,255,255,0.75)', textAlign: 'center', lineHeight: 22, marginBottom: 28 }}>
            {t.blockedMsg}
          </T>
          <TouchableOpacity
            style={{ ...BTN, backgroundColor: C.blue, paddingHorizontal: 40 }}
            onPress={rateToUnblock}
          >
            <T style={{ fontSize: 15, fontWeight: '800', color: C.white, textAlign: 'center' }}>{t.reviewSubmitNow}</T>
          </TouchableOpacity>
        </View>
      )}

      {/* ── מודל ניקוי דחוף ── */}
      {!visitor && (
      <AppWindow visible={urgentOpen} onRequestClose={askCloseUrgent} color={C.bluePale}>
          {/* Header */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#7C3AED', padding: 16 }}>
            {/* ✕ תמיד, גם כשהבקשה ממתינה: הסגירה לא נוגעת בבקשה, היא נשארת בחוץ */}
            <HeaderButton label={trNow('closeBtn')} accessibilityLabel={t.closeBtn} tint="rgba(255,255,255,0.12)" onPress={askCloseUrgent} />
            {/* Whole in Russian too, on a narrow phone with large text: its last word was cut (31.12.2026). */}
            <T style={{ fontSize: 17, fontWeight: '900', color: C.white, flex: 1, marginHorizontal: 8, textAlign: 'center' }} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.7}>{t.urgentTitle}</T>
            <View style={{ width: 72 }} />
          </View>

          <WindowKeys style={{ flex: 1 }} behavior="padding">
          <ScrollView ref={urgentScrollRef} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">

            {/* ── מצב המתנה ── */}
            {urgentWaiting && !urgentEditing && (
              <View style={{ backgroundColor: C.white, borderRadius: 20, padding: 28, alignItems: 'center', gap: 14, borderWidth: 2, borderColor: '#7C3AED' }}>
                <T style={{ fontSize: 18, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>{(t as any).urgentPendingMsg ?? 'הבקשה ממתינה לאישור נותן שירות'}</T>
                {/* Which one: there may be several. */}
                <T style={{ fontSize: 14, fontWeight: '700', color: C.textSub, textAlign: 'center' }}>{urgentWaitName}</T>
                {/* Opened by the push that nobody has taken it yet. */}
                {urgentStill && (
                  <T style={{ fontSize: 14, fontWeight: '700', lineHeight: 21, color: C.textDark, textAlign: 'center' }}>{trNow('urgentStillNobody')}</T>
                )}
                {/* What became of the alert: how many phones rang, or why none did. */}
                {(() => {
                  const said = urgentAlertInfo && urgentAlertInfo.id === urgentRequestId ? urgentAlertInfo : null;
                  // The answer is from the moment of sending. Rung since: the card went on saying
                  // that nobody was, for as long as the app was open (31.12.2026).
                  const rang = urgentWaitSlot?.id === urgentRequestId ? urgentWaitSlot.rang : 0;
                  // Also when nothing is held of the sending: the app was closed since, or it suited nobody.
                  const info = rang > (said?.sent ?? 0) ? { before: 0, skipped: 0, ...said, sent: rang, asked: Math.max(said?.asked ?? 0, rang), quiet: false } : said;
                  const outcome = info ? urgentAlertOutcome(info.asked, info.sent, info.before, info.skipped, info.quiet) : null;
                  // The server is still at it, or others are to be asked: nothing is known yet.
                  if (info && !outcome) return null;
                  // Sent in the quiet hours: by the request itself, so it is said after the app
                  // was closed too, and not once they are over (lib/urgentNight).
                  if (!info || outcome === 'quiet-hours') {
                    const slot = urgentWaitSlot?.id === urgentRequestId ? urgentWaitSlot : null;
                    const night = urgentStill || !slot ? null : quietWaitKey(slot, new Date(nowMs)) ?? (outcome ? quietNoteKey(slot, israelNow(new Date(nowMs))) : null);
                    return night && <T style={{ fontSize: 13, fontWeight: '700', lineHeight: 19, textAlign: 'center', color: '#3730A3' }}>{quietNoteText(night, t as any, israelNow(new Date(nowMs)))}</T>;
                  }
                  const text = urgentAlertText(outcome!, info.sent);
                  const good = outcome === 'sent' || outcome === 'edited';
                  return (
                    <T style={{ fontSize: 13, fontWeight: '700', lineHeight: 19, textAlign: 'center', color: good ? '#065F46' : '#B45309' }}>{text}</T>
                  );
                })()}
                {/* עריכה וביטול זה לצד זה, באותו גודל */}
                <View style={{ flexDirection: 'row-reverse', gap: 8, alignSelf: 'stretch', marginTop: 6 }}>
                  <TouchableOpacity
                    style={pendingBtn('#EDE9FE', '#DDD6FE')}
                    onPress={handleEditUrgent}
                  >
                    <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 14, fontWeight: '800', color: '#6D28D9', textAlign: 'center' }}>{(t as any).urgentEditBtn ?? 'עריכת הבקשה'}</T>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={pendingBtn('#FEE2E2', '#FCA5A5')}
                    onPress={handleCancelUrgent}
                  >
                    <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 14, fontWeight: '800', color: TEXT.red, textAlign: 'center' }}>{t.urgentCancelBtn}</T>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity accessibilityRole="button" onPress={anotherUrgent} hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}>
                  <T style={{ fontSize: 14, fontWeight: '700', color: '#6D28D9', textAlign: 'center' }}>+ {trNow('urgentAnother')}</T>
                </TouchableOpacity>
              </View>
            )}

            {/* ── נמצא מנקה ── */}
            {!urgentWaiting && urgentFoundName !== '' && (
              <View style={{ backgroundColor: '#D1FAE5', borderRadius: 20, padding: 28, alignItems: 'center', gap: 12, borderWidth: 2, borderColor: C.green }}>
                <T style={{ fontSize: 20, fontWeight: '900', color: '#065F46', textAlign: 'center' }}>{t.urgentFoundMsg}</T>
                <T style={{ fontSize: 16, color: '#065F46', fontWeight: '700' }}>{urgentFoundName}</T>
                <T style={{ fontSize: 14, color: '#065F46', textAlign: 'center' }}>{(t as any).urgentChangeInChat ?? 'רוצה לשנות משהו? מעכשיו זה בצ\'אט מול נותן השירות.'}</T>
                {urgentFoundUid !== '' && (
                  <TouchableOpacity
                    style={{ ...BTN, backgroundColor: C.white, paddingHorizontal: 30, borderWidth: 1.5, borderColor: C.green }}
                    onPress={() => { const uid2 = urgentFoundUid, name2 = urgentFoundName === t.cleanerLabel ? '' : urgentFoundName; setUrgentOpen(false); setUrgentFoundName(''); setUrgentFoundUid(''); setUrgentRequestId(null); resetUrgentChoices(); setUrgentServiceDropOpen(false); setUrgentPhotos([]); setUrgentNotes(''); setTimeout(() => openClientChat(uid2, name2), SHEET_EXIT_MS); }}
                  >
                    <T style={{ fontSize: 15, fontWeight: '800', color: '#065F46', textAlign: 'center' }}>{t.chatBtn}</T>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={{ ...BTN, backgroundColor: C.greenText, paddingHorizontal: 36, marginTop: 6 }}
                  onPress={() => { setUrgentOpen(false); setUrgentFoundName(''); setUrgentRequestId(null); resetUrgentChoices(); setUrgentServiceDropOpen(false); setUrgentPhotos([]); setUrgentNotes(''); }}
                >
                  <T style={{ fontSize: 15, fontWeight: '800', color: C.white, textAlign: 'center' }}>{t.closeBtn}</T>
                </TouchableOpacity>
              </View>
            )}

            {/* ── טופס ניקוי דחוף — אותו סידור כמו "ניקיון בזמן שלך", בסגול שלו ── */}
            {(!urgentWaiting || urgentEditing) && urgentFoundName === '' && (
              <>
                {/* סוג שירות — שורה אחת שנפתחת. אפשר לבחור כמה, אז היא נשארת פתוחה */}
                <View style={{ gap: 6 }}>
                  <T style={s.fieldLabel}>{(t as any).serviceTypeLabel ?? 'סוג שירות'}</T>
                  <TouchableOpacity
                    onPress={() => setUrgentServiceDropOpen(v => !v)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: urgentServiceDropOpen }}
                    style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, minHeight: 46, backgroundColor: C.white, borderRadius: 12, borderWidth: 1.5, borderColor: urgentTried && urgentServiceTypes.length === 0 ? '#B45309' : (urgentServiceDropOpen ? '#7C3AED' : C.blueBorder), paddingHorizontal: 12 }}
                  >
                    <T numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: urgentServiceTypes.length ? '700' : '400', color: urgentServiceTypes.length ? C.textDark : C.textSub, textAlign: 'right' }}>
                      {urgentServiceTypes.length
                        ? urgentServiceTypes.map(st => stripEmoji(String(t.types[st] || st))).join(', ')
                        : ((t as any).selectServiceTypeMulti ?? 'בחר סוג שירות (אפשר כמה)')}
                    </T>
                  </TouchableOpacity>
                  {urgentServiceDropOpen && (
                    <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 }}>
                      {[...new Set([...Object.keys(TYPE_ICONS), ...urgentServiceTypes])].map(tp => {
                        const sel = urgentServiceTypes.includes(tp);
                        return (
                          <TouchableOpacity
                            key={tp}
                            onPress={urgentBy(() => toggleUrgentServiceType(tp))}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: sel }}
                            style={{ width: '48.5%', minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, borderRadius: 12, borderWidth: 1.5, borderColor: sel ? '#7C3AED' : C.blueBorder, backgroundColor: sel ? '#7C3AED' : C.white }}
                          >
                            <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 13, fontWeight: '700', color: sel ? '#fff' : C.textDark, textAlign: 'center' }}>{stripEmoji(String(t.types[tp] || tp))}</T>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>

                {/* כמה חדרים — fills the hours on the row below; optional (21.12.2026). */}
                {roomsApply(urgentServiceTypes) && <RoomsRow value={urgentRooms} accent="#7C3AED" onPick={urgentBy((r: Rooms) => { setUrgentRooms(r); setUrgentHours(ROOM_HOURS[r]); rememberRooms(r); })} />}

                {/* תאריך, שעה ומספר שעות — שורה אחת */}
                <View style={{ flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 8 }}>
                  <View style={{ flex: 1.2, gap: 6 }}>
                    <T style={s.fieldLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>{t.dateLabel}</T>
                    <View style={{ flexDirection: 'row-reverse', gap: 4 }}>
                      {([
                        { key: 'today'    as const, label: (t as any).urgentToday ?? 'היום' },
                        { key: 'tomorrow' as const, label: (t as any).urgentTomorrow ?? 'מחר' },
                      ]).map(opt => (
                        <TouchableOpacity
                          key={opt.key}
                          disabled={opt.key === 'today' && urgentTodayIsClosed && !(urgentOwnHour >= 0)}
                          style={{ flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, borderRadius: 12, borderWidth: 1.5, backgroundColor: urgentDate === opt.key ? '#7C3AED' : C.white, borderColor: urgentDate === opt.key ? '#7C3AED' : C.blueBorder, opacity: opt.key === 'today' && urgentTodayIsClosed && !(urgentOwnHour >= 0) ? 0.4 : 1 }}
                          onPress={urgentBy(() => setUrgentDate(opt.key))}
                        >
                          <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 13, fontWeight: '800', color: urgentDate === opt.key ? '#fff' : C.textDark, textAlign: 'center' }}>{opt.label}</T>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <View style={{ flex: 1.1, gap: 6 }}>
                    <T style={s.fieldLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>{t.timeLabel}</T>
                    <TimeWheelPicker compact value={urgentHour} onChange={urgentBy(setUrgentHour)} minHour={urgentMinHour} maxHour={URGENT_LAST_START_HOUR} />
                  </View>
                  <View style={{ flex: 0.9, gap: 6 }}>
                    <T style={s.fieldLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>{t.hoursLabel}</T>
                    <HoursWheelPicker compact value={urgentHours} onChange={urgentBy(setUrgentHours)} values={[1,2,3,4,5,6,7,8,9,10,11,12]} />
                  </View>
                </View>
                {/* Not over the correction of one that somebody was rung for already. */}
                {!(urgentEditing && urgentEdit.current?.rung) && <QuietNote day={urgentDay > ymdOf(israelNow()) ? urgentDay : ymdOf(israelNow())} />}

                {/* המחיר לשעה שהלקוח ישלם — שולח רק למנקים בטווח */}
                <View style={{ gap: 6 }}>
                  <T style={s.fieldLabel}>{(t as any).urgentMaxPriceLabel ?? 'המחיר לשעה שתשלמו'}</T>
                  <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
                    {priceChips(urgentMaxPrice).map(p => (
                      <TouchableOpacity
                        key={p}
                        onPress={urgentBy(() => setUrgentMaxPrice(p))}
                        activeOpacity={0.8}
                        style={{ ...priceChipBox(textScale * PixelRatio.getFontScale()), alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 1.5, backgroundColor: urgentMaxPrice === p ? '#7C3AED' : C.white, borderColor: urgentMaxPrice === p ? '#7C3AED' : C.blueBorder }}
                      >
                        <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 12, fontWeight: '800', color: urgentMaxPrice === p ? '#fff' : C.textDark, textAlign: 'center' }}>₪{p}</T>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <UsualPriceLine providers={ALL_CLEANERS} services={urgentServiceTypes} address={urgentAddress} />
                </View>

                {/* כתובת */}
                <View style={{ gap: 6, zIndex: 999 }} onLayout={e => { urgentAddrYRef.current = e.nativeEvent.layout.y; }}>
                  <T style={s.fieldLabel}>{t.addressLabel}</T>
                  {/* הכתובות השמורות ככפתורים, כמו באתר: זו שבשדה מלאה בסגול של הדחוף */}
                  {urgentSavedAddresses.length > 0 && (
                    <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
                      {urgentSavedAddresses.map(a => {
                        const on = urgentAddress.trim() === a.address.trim();
                        return (
                          <TouchableOpacity key={a.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={urgentBy(() => setUrgentAddress(a.address))}
                            style={{ maxWidth: '100%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1.5, borderColor: on ? '#7C3AED' : C.blueBorder, backgroundColor: on ? '#7C3AED' : C.white }}>
                            <T numberOfLines={1} style={{ fontSize: 14, fontWeight: '800', color: on ? '#fff' : C.textDark }}>{addressText(a.address, trLang())}</T>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                  <AddressAutocomplete value={urgentAddress} onChange={urgentBy(setUrgentAddress)} placeholder={t.addressPlaceholder}
                    onLayout={e => { urgentFieldYRef.current = e.nativeEvent.layout.y; }}
                    onFocus={() => urgentKeys.show(() => urgentAddrYRef.current + urgentFieldYRef.current)}
                    error={urgentTried && !urgentAddrOk}
                  />
                  <T style={{ fontSize: 12, lineHeight: 17, color: C.textSub, textAlign: 'right' }}>{(t as any).addressPrivateNote}</T>
                </View>

                {/* תמונות (לא חובה) */}
                <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
                  <T style={[s.fieldLabel, { flex: 1 }]}>{(t as any).jobPhotosLabel ?? 'תמונות (לא חובה)'}</T>
                  <JobPhotosField photos={urgentPhotos} onChange={urgentBy(setUrgentPhotos)} onBusy={setUrgentPhotoBusy} />
                </View>
                <JobPhotosNote date={urgentDay > ymdOf(israelNow()) ? urgentDay : ymdOf(israelNow())} />

                {/* הערות (לא חובה) — גלויות לכל נותני השירות בכרטיס הדחוף */}
                <View style={{ gap: 6 }} onLayout={e => { urgentNotesYRef.current = e.nativeEvent.layout.y; }}>
                  <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
                    <T style={s.fieldLabel}>{(t as any).notesLabel ?? 'הערות (לא חובה)'}</T>
                    <T style={{ fontSize: 12, fontWeight: '700', color: countWords(urgentNotes) >= JOB_NOTES_MAX_WORDS ? '#B45309' : C.textSub }}>
                      {countWords(urgentNotes)}/{JOB_NOTES_MAX_WORDS} {(t as any).bioWordCount ?? 'מילים'}
                    </T>
                  </View>
                  <TextInput style={{ backgroundColor: C.white, borderRadius: 12, borderWidth: 1.5, borderColor: C.blueBorder, padding: 12, textAlign: 'right', color: C.textDark, height: 56, textAlignVertical: 'top' }} value={urgentNotes} onChangeText={urgentBy((v: string) => setUrgentNotes(limitWords(v, JOB_NOTES_MAX_WORDS)))} accessibilityLabel={(t as any).notesLabel ?? 'הערות (לא חובה)'}
                    // Under the photos and above the payment: to its own place, as the address, and not to the end (24.12.2026).
                    onFocus={() => setTimeout(() => urgentScrollRef.current?.scrollTo({ y: Math.max(0, urgentNotesYRef.current - 8), animated: true }), 300)}
                    multiline placeholder={(t as any).notesPh ?? 'פרטים נוספים לנותן השירות…'} placeholderTextColor={C.textSub} />
                  <T style={{ fontSize: 12, color: '#B45309' }}>{(t as any).notesPublicHint ?? 'ההערות גלויות לכל נותני השירות — בלי קוד כניסה או מספר טלפון.'}</T>
                </View>

                {/* תשלום */}
                <View style={{ gap: 6 }}>
                  <T style={s.fieldLabel}>{(t as any).paymentMethodSection}</T>
                  <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
                    {(['cash','bit','paybox','bank'] as const).map(p => (
                      <TouchableOpacity key={p} accessibilityRole="button" accessibilityState={{ selected: urgentPayment === p }} style={[s.hourBtn, { flex: 1, flexDirection: 'row-reverse', justifyContent: 'center', alignItems: 'center', gap: 4 }, urgentPayment === p && { backgroundColor: '#7C3AED', borderColor: '#7C3AED' }]} onPress={urgentBy(() => setUrgentPayment(p))}>
                        <T
                          style={[{ fontSize: 13, fontWeight: '700', color: C.textDark, textAlign: 'center' }, urgentPayment === p && { color: C.white }]}
                          // One word shrinks; on two lines it was broken in the middle (31.12.2026).
                          numberOfLines={p === 'bank' ? 2 : 1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.75}
                        >
                          {p === 'cash' ? t.payCash : p === 'bit' ? t.payBit : p === 'paybox' ? 'PayBox' : (t.payBank || 'העברה בנקאית')}
                        </T>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <T style={{ fontSize: 12, color: '#5B21B6', fontWeight: '700', textAlign: 'center', marginTop: 2 }}>{t.paymentDirectNote}</T>
                </View>
              </>
            )}
          </ScrollView>

          {/* הכפתור קבוע בתחתית, ומה שחסר נאמר לידו. באייפון SafeAreaView כבר מרחיק
              אותו מהקצה; באנדרואיד הוא View רגיל. */}
          {(!urgentWaiting || urgentEditing) && urgentFoundName === '' && (
            <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: (Platform.OS === 'ios' || urgentKeys.up ? 0 : insets.bottom) + 12, gap: 8, backgroundColor: C.bluePale, borderTopWidth: 1, borderTopColor: C.blueBorder }}>
              {urgentTried && !!urgentMissing && (
                <T style={{ color: '#B45309', fontSize: 13, fontWeight: '800', textAlign: 'center' }}>{urgentMissing}</T>
              )}
              {/* While he writes, the button alone: the rest is the form's, for the field and what is suggested under it. */}
              {!urgentKeys.up && (
              <View style={{ backgroundColor: '#EDE9FE', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' }}>
                <T style={{ fontSize: 13, color: '#5B21B6' }}>{t.estimatedTotal}</T>
                <T style={{ fontSize: 17, fontWeight: '900', color: '#7C3AED' }}>₪{jobTotal(urgentMaxPrice, urgentHours)}</T>
              </View>
              )}
              <TouchableOpacity
                style={{ ...BTN, backgroundColor: (urgentSending || urgentPhotoBusy) ? '#94A3B8' : '#7C3AED', elevation: 4, shadowColor: '#7C3AED', shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } }}
                onPress={pressSendUrgent}
                disabled={urgentSending || urgentPhotoBusy}
              >
                {urgentSending
                  ? <ActivityIndicator color="#fff" />
                  : <T style={{ fontSize: 15, fontWeight: '800', color: C.white, textAlign: 'center' }}>{t.urgentSendBtn}</T>
                }
              </TouchableOpacity>
            </View>
          )}
          </WindowKeys>
      </AppWindow>
      )}

      {/* ── מודל דיווח ── */}
      <AppWindow visible={reportOpen} onRequestClose={() => setReportOpen(false)} color={C.bluePale}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.blueDark, padding: 16 }}>
            <HeaderButton label={trNow('closeBtn')} onPress={() => setReportOpen(false)} />
            <T style={{ fontSize: 16, fontWeight: '800', color: C.white, flex: 1, marginHorizontal: 8, textAlign: 'center' }} numberOfLines={2}>{t.reportTitle}</T>
            <View style={{ width: 72 }} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: insets.bottom + 16 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
            <View style={{ gap: 8 }}>
              {([
                { key: 'bug',     label: t.reportTypeBug },
                { key: 'cleaner', label: t.reportTypeCleaner },
                { key: 'client',  label: t.reportTypeClient },
              ] as const).map(opt => (
                <TouchableOpacity
                  key={opt.key}
                  accessibilityRole="button" accessibilityState={{ selected: reportType === opt.key }}
                  onPress={() => setReportType(opt.key)}
                  style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12, backgroundColor: reportType === opt.key ? C.blue : C.white, borderRadius: 12, padding: 14, borderWidth: 1.5, borderColor: reportType === opt.key ? C.blue : C.grayBorder }}
                >
                  <T style={{ fontSize: 15, fontWeight: '700', color: reportType === opt.key ? C.white : C.textDark, textAlign: 'center' }}>{opt.label}</T>
                </TouchableOpacity>
              ))}
            </View>
            {reportType !== 'bug' && (
              <TextInput
                style={{ backgroundColor: C.white, borderRadius: 10, padding: 12, fontSize: 14, color: C.textDark, borderWidth: 1, borderColor: C.grayBorder }}
                accessibilityLabel={reportType === 'cleaner' ? trNow('reportCleanerName') : trNow('reportClientName')}
                placeholder={t.reportTargetPlaceholder}
                placeholderTextColor={C.textSub}
                textAlign={isRTL ? 'right' : 'left'}
                value={reportTarget}
                maxLength={200}
                onChangeText={setReportTarget}
              />
            )}
            <TextInput
              style={{ backgroundColor: C.white, borderRadius: 10, padding: 12, fontSize: 14, color: C.textDark, borderWidth: 1, borderColor: C.grayBorder, minHeight: 110, textAlignVertical: 'top' }}
              accessibilityLabel={t.reportDescLabel}
              placeholder={t.reportDescPlaceholder}
              placeholderTextColor={C.textSub}
              textAlign={isRTL ? 'right' : 'left'}
              value={reportDesc}
              maxLength={4000}
              onChangeText={setReportDesc}
              multiline
            />
            <TouchableOpacity
              style={{ ...BTN, backgroundColor: reportDesc.trim() ? C.error : '#94A3B8' }}
              onPress={handleSendReport}
              disabled={!reportDesc.trim() || reportSending}
            >
              <T style={{ fontSize: 15, fontWeight: '800', color: C.white, textAlign: 'center' }}>{reportSending ? '...' : t.reportSubmit}</T>
            </TouchableOpacity>
          </ScrollView>
      </AppWindow>


    </SafeAreaViewCtx>
  );
}

// ─── Drawer styles ────────────────────────────────────────────────────────────
function createDS(c: AppColors) {
  return StyleSheet.create({
    backdrop:        { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
    // left מחושב בפיקסלים פיזיים ב-inline style — אין right/left כאן בכלל
    panel:           { position: 'absolute', top: 0, bottom: 0, width: PANEL_W, backgroundColor: c.white, elevation: 20, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12 },
    panelHeader:     { backgroundColor: c.white, padding: 28, paddingTop: 50, alignItems: 'center', gap: 8, borderBottomWidth: 1, borderBottomColor: c.grayBorder },
    panelLogo:       { fontSize: 40 },
    panelAppName:    { fontSize: 20, fontWeight: '900', color: c.blueDark },
    item:            { flexDirection: 'row-reverse', alignItems: 'center', padding: 18, borderBottomWidth: 1, borderBottomColor: c.grayBorder },
    itemIcon:        { fontSize: 20, marginStart: 14 },
    itemText:        { fontSize: 15, fontWeight: '600', color: c.textDark, flex: 1, textAlign: 'right' },
    itemArrow:       { fontSize: 16, color: c.textSub },
    langList:        { backgroundColor: c.bluePale, paddingVertical: 4 },
    langItem:        { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 24, gap: 12 },
    langItemActive:  { backgroundColor: c.blueLight },
    langFlag:        { fontSize: 22 },
    langLabel:       { fontSize: 14, fontWeight: '600', color: c.textDark, flex: 1 },
    divider:         { height: 1, backgroundColor: c.grayBorder, marginVertical: 6 },
    sectionDivider:  { height: 8, backgroundColor: c.bluePale, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.grayBorder, marginVertical: 0 },
    toggle:          { width: 44, height: 24, borderRadius: 12, backgroundColor: '#CBD5E1', justifyContent: 'center', paddingHorizontal: 3 },
    toggleOn:        { backgroundColor: c.blue },
    toggleThumb:     { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF', alignSelf: 'flex-start', elevation: 2 },
    toggleThumbOn:   { alignSelf: 'flex-end' },
  });
}

// ─── Main styles ──────────────────────────────────────────────────────────────
function createS(c: AppColors) {
  return StyleSheet.create({
  wrap:         { flex: 1, backgroundColor: c.bluePale },
  header:       { backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingTop: 4, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: '#E6EEF7' },
  headerLogoRow:{ marginBottom: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerTitle:  { fontSize: 24, fontWeight: '900', color: c.white, letterSpacing: -0.5, flex: 1, textAlign: 'center' },
  headerSub:    { fontSize: 11, color: c.blueBorder, width: 48, textAlign: 'left' },
  hamburgerText:{ fontSize: 13, color: c.blueDark, fontWeight: '800' },
  // Messages icon
  msgIconText:  { fontSize: 18 },
  msgBadge:     { position: 'absolute', top: -5, end: -5, backgroundColor: c.error, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderWidth: 1.5, borderColor: c.blueDark },
  msgBadgeText: { color: c.white, fontSize: 10, fontWeight: '800' },
  nearbyBtnActive:   { backgroundColor: c.white },
  nearbyBtnTextActive: { color: c.blue },
  searchWrap:      { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F6FC', borderWidth: 1, borderColor: '#E1EAF5', borderRadius: 12, paddingHorizontal: 12, height: 40, gap: 8 },
  searchInput:     { flex: 1, fontSize: 13, color: c.textDark, padding: 0 },
  // Solid blue, so it stands out beside the search (as on the website).
  boardHelpBtn:    { ...BTN_SM, backgroundColor: c.blue, paddingHorizontal: 14, elevation: 3, shadowColor: '#185FA5', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  boardHelpBtnText:{ fontSize: 13, fontWeight: '800', color: '#fff' },
  searchDropdown:  { position: 'absolute', top: 44, start: 0, end: 0, backgroundColor: c.white, borderRadius: 14, elevation: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.18, shadowRadius: 10, zIndex: 9999, overflow: 'hidden' },
  searchSuggItem:  { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 11 },
  searchSuggText:  { flex: 1, fontSize: 14, color: c.textDark, textAlign: 'right', fontWeight: '500' },
  tabsBar:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, gap: 6, height: 40, minWidth: '100%' },
  tab:          { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  tabActive:    { backgroundColor: c.white, borderColor: c.white },
  tabText:      { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },
  tabTextActive:{ color: c.blueDark, fontWeight: '700' },
  body:         { flex: 1, flexDirection: 'column' },
  mapWrap:      { width: '100%', borderBottomWidth: 1, borderColor: c.blueBorder },
  map:          { flex: 1 },
  list:         { flex: 1 },
  // ── לוח עבודות (מנקה) ──
  // The cleaner's job card — the website's compact phone card. Colours from the
  // palette, so high-contrast mode keeps working.
  jobCard:          { backgroundColor: c.white, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: c.blueBorder, elevation: 2, shadowColor: '#185FA5', shadowOpacity: 0.07, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  jobTitle:         { fontSize: 15, fontWeight: '800', color: c.textDark, textAlign: 'right', flexShrink: 1 },
  jobPrice:         { fontSize: 15.5, fontWeight: '800', color: c.blue },
  jobUrgentBadge:   { backgroundColor: '#7C3AED', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 2 },
  jobUrgentBadgeText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  nextJobCard:      { backgroundColor: c.blue, borderRadius: 16, padding: 14, marginBottom: 14, gap: 3 },
  nextJobLabel:     { fontSize: 13, fontWeight: '800', color: 'rgba(255,255,255,0.85)', textAlign: 'right' },
  nextJobStatus:    { backgroundColor: '#F59E0B', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 1 },
  nextJobStatusText: { color: '#042C53', fontSize: 11, fontWeight: '900' },   // white was 2.2 on this amber (1.1.2027)
  nextJobWhen:      { fontSize: 19, fontWeight: '900', color: '#fff', textAlign: 'right' },
  nextJobWhat:      { fontSize: 14, fontWeight: '600', color: '#fff', textAlign: 'right' },
  nextJobOpen:      { fontSize: 12, fontWeight: '800', color: 'rgba(255,255,255,0.9)', textAlign: 'left', marginTop: 4 },
  jobDemoBadge:     { backgroundColor: '#FEF3C7', borderColor: '#F59E0B', borderWidth: 1, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 1 },
  jobDemoBadgeText: { color: '#92400E', fontSize: 11, fontWeight: '900' },
  jobPerHour:       { fontSize: 12, fontWeight: '600', color: c.textSub, marginTop: 1 },
  jobFactRow:       { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 5 },
  jobFact:          { backgroundColor: c.blueLight, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  jobFactText:      { fontSize: 12.5, fontWeight: '600', color: c.blue, lineHeight: 16 },
  jobNote:          { fontSize: 13, color: c.textSub, textAlign: 'right', lineHeight: 19 },
  jobBtn:           { ...BTN_SM, flex: 1, paddingHorizontal: 6 },
  jobBtnPrimary:    { backgroundColor: c.greenText },
  jobBtnPrimaryText:{ color: '#fff', fontWeight: '800', fontSize: 13, textAlign: 'center' },
  jobBtnGhost:      { backgroundColor: c.white, borderWidth: 1.5, borderColor: c.blueBorder },
  jobBtnGhostText:  { color: c.blue, fontWeight: '800', fontSize: 13, textAlign: 'center' },
  jobBtnDismiss:    { flex: 0, width: 40, paddingHorizontal: 0, backgroundColor: c.grayBg },
  pinHead:      { alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: c.white, elevation: 6, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 3 },
  pinTail:      { width: 0, height: 0, borderStartWidth: 7, borderEndWidth: 7, borderTopWidth: 10, borderStartColor: 'transparent', borderEndColor: 'transparent', marginTop: -1 },
  pinText:      { color: c.white, fontWeight: '900', fontSize: 10 },
  callout:      { width: 140, padding: 8 },
  calloutName:  { fontSize: 13, fontWeight: '700', color: c.textDark, marginBottom: 2 },
  calloutSub:   { fontSize: 11, color: c.textSub, marginBottom: 3 },
  backToList:   { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderColor: c.grayBorder },
  backToListText: { fontSize: 13, fontWeight: '700', color: c.blue },
  card:         { backgroundColor: c.white, borderRadius: 14, padding: 10, borderWidth: 1, borderColor: c.blueBorder, shadowColor: '#185FA5', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  cardSel:      { borderColor: c.blue, borderWidth: 1.5, elevation: 6 },
  cardTop:      { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  avatar:       { width: 44, height: 44, borderRadius: 22, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarLg:     { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  onlineDot:    { position: 'absolute', bottom: 1, end: 1, width: 13, height: 13, borderRadius: 7, backgroundColor: '#22C55E', borderWidth: 2, borderColor: '#fff' },
  verifiedBadge:{ width: 17, height: 17, borderRadius: 9, backgroundColor: '#3B82F6', alignItems: 'center', justifyContent: 'center' },
  pricePill:    { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7, alignItems: 'center', justifyContent: 'center', shadowColor: '#185FA5', shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  pricePillNum: { color: '#fff', fontWeight: '900', fontSize: 16 },
  // "No price yet" on two lines where it is long, as on the website (.cc-price small).
  pricePillSub: { color: '#fff', fontWeight: '600', fontSize: 9, marginTop: 1, maxWidth: 84, textAlign: 'center' },
  avatarText:   { color: c.white, fontWeight: '900', fontSize: 15 },
  cardName:     { fontSize: 14, fontWeight: '700', color: c.blue },
  cardCity:     { fontSize: 11, color: c.textSub },
  priceTag:     { backgroundColor: c.blueLight, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, flexDirection: 'row', alignItems: 'baseline', gap: 1 },
  priceText:    { fontSize: 14, fontWeight: '900', color: c.blue },
  priceSub:     { fontSize: 9, color: c.textSub },
  ratingVal:    { fontSize: 12, fontWeight: '700', color: c.textDark },
  typePill:     { backgroundColor: c.blueLight, borderRadius: 8, paddingHorizontal: 5, paddingVertical: 2 },
  typePillText: { fontSize: 9, fontWeight: '600', color: c.blueDark },
  cardExpanded: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: c.blueBorder },
  // Three in a row (lib/wide): over the row below, like a drawer, as on the website (.cc-expanded).
  // The card growing instead stretched its two neighbours, or left a hole under them.
  // From an edge of its own and not `top: '100%'`: that is a hundred percent of the card without its
  // padding, and on an iPad the drawer covered half of the services (seen 25.12.2026).
  cardEdge:     { position: 'absolute', bottom: 0, start: 0, end: 0, height: 0 },
  cardDrawer:   { position: 'absolute', top: 0, start: -1.5, end: -1.5, marginTop: 0, paddingTop: 0, paddingHorizontal: 10, paddingBottom: 10, backgroundColor: c.white, borderWidth: 1.5, borderTopWidth: 0, borderColor: c.blue, borderBottomStartRadius: 14, borderBottomEndRadius: 14, elevation: 6, shadowColor: '#185FA5', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 8 } },
  payChip:      { backgroundColor: c.grayBg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: c.grayBorder },
  payChipText:  { fontSize: 10, fontWeight: '600', color: c.textDark },
  actionBtn:         { ...BTN_SM, flex: 1, backgroundColor: c.blueLight, paddingHorizontal: 4, borderWidth: 1, borderColor: c.blueBorder },
  // As wide as the button, not as the word: in a box of the word's own width
  // "הזמן" was shrunk on one Samsung (lib/PlainText.tsx).
  actionBtnText:     { alignSelf: 'stretch', fontSize: 13, fontWeight: '800', color: c.blue, textAlign: 'center' },
  actionBtnPrimary:  { ...BTN_SM, flex: 1, backgroundColor: c.greenText, paddingHorizontal: 4 },
  actionBtnPrimaryText: { alignSelf: 'stretch', fontSize: 13, fontWeight: '800', color: c.white, textAlign: 'center' },
  // Every header button: one size and shape (Ofek, 30.11.2026). minHeight, not
  // height: a label that needs two lines (a narrow screen, Russian) grows its
  // button, and the row stretches the others to match.
  // No horizontal padding on the button itself: Yoga counts it into a flex
  // item's basis, so padding on some and not others (the gradient one carries it
  // a layer down) made the "equal" widths unequal. The label carries it instead.
  hdrBtn:           { minHeight: 40, borderRadius: 12, paddingHorizontal: 0, paddingVertical: 4, alignItems: 'center', justifyContent: 'center' },
  hdrBtnLight:      { backgroundColor: '#EEF4FB' },
  hdrBtnText:       { fontSize: 13, fontWeight: '800', color: c.white, textAlign: 'center', paddingHorizontal: 4 },
  // A label that may take two lines inside a header button. No fixed
  // lineHeight: T scales fontSize for the larger-text setting but not
  // lineHeight, and a fixed one would stack the two lines on top of each other.
  headerBtnLabel:   { fontSize: 12.5, textAlign: 'center' },
  empty:        { textAlign: 'center', color: c.textSub, fontSize: 14, marginTop: 40 },
  modalHeader:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.blueDark, padding: 16 },
  modalTitle:   { fontSize: 16, fontWeight: '800', color: c.white },
  // "Typing…" under the name of the chat window, as on the messages screen (its
  // headerWho): the line is always there, with as much over the name, and both use
  // the header's own padding, so the name stands where it stood and nothing moves.
  chatWho:      { flex: 1, alignItems: 'center', marginVertical: -16, paddingTop: 24 },
  chatTyping:   { height: 24, fontSize: 13, lineHeight: 20, fontWeight: '700', color: c.white, textAlign: 'center' },
  profileHeader:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.blueDark, padding: 16 },
  // Beside the back button and not on it, on two lines at the largest text (31.12.2026).
  profileHeaderTitle:{ fontSize: 16, fontWeight: '800', color: c.white, flex: 1, marginHorizontal: 8, textAlign: 'center' },
  profileHero:       { backgroundColor: c.blue, padding: 24, alignItems: 'center', gap: 8 },
  profileAvatar:     { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  profileAvatarText: { color: c.white, fontWeight: '900', fontSize: 28 },
  profileName:       { fontSize: 22, fontWeight: '900', color: c.white, textAlign: 'center' },
  profileCity:       { fontSize: 14, color: 'rgba(255,255,255,0.8)' },
  // The website's width: as wide as its words, the numbers stood on the lines between them (1.1.2027).
  statsRow:     { flexDirection: 'row', width: '100%', maxWidth: 380, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 20, marginTop: 8 },
  statBox:      { flex: 1, alignItems: 'center' },
  statDivider:  { width: 1, backgroundColor: 'rgba(255,255,255,0.3)' },
  statVal:      { fontSize: 20, fontWeight: '900', color: c.white },
  statLabel:    { fontSize: 11, color: c.white, marginTop: 2 },
  profileSection:     { backgroundColor: c.white, margin: 12, marginBottom: 0, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: c.blueBorder, alignItems: 'center' },
  profileSectionTitle:{ fontSize: 15, fontWeight: '800', color: c.textDark, marginBottom: 10, textAlign: 'center' },
  // Service-details rows (location / mobility / range / languages / days).
  // Measured off the deployed web page, not eyeballed: .cprof-card is a flex
  // column with align-items: center, so in a 496px card the list came out
  // 157px wide -- the width of its widest row -- and centred. Every row then
  // shares that width, each label ends flush at the list's right edge, and the
  // value sits directly to its left across a 10px gap.
  //
  // So this list is deliberately NOT stretched: profileSection already centres
  // it, and content width is the layout the web has. An earlier attempt here
  // stretched it to fill the card, which looked nothing like the reference.
  traitList:  { gap: 0 },
  // row-reverse, not row: this app never calls I18nManager.forceRTL, so a plain
  // row starts at the physical left and the Hebrew label would hang off the
  // wrong edge. Reversed, the label hugs the right and the value sits to its
  // left -- which is what the web gets for free from direction: rtl.
  //
  // The value must not take flex: 1. With basis 0 inside a row that is itself
  // sized to content, Yoga leaves it no space to grow into and the text renders
  // into a zero-width box -- which is why every value was invisible while its
  // label showed. Browser flexbox does not reproduce this: CSS holds such a
  // child at min-content, Yoga does not.
  traitRow:   { flexDirection: 'row-reverse', alignItems: 'baseline', flexWrap: 'wrap', gap: 10, paddingVertical: 8 },
  traitRowDivided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.blueBorder },
  traitLabel: { fontSize: 13, fontWeight: '700', color: c.textSub, flexShrink: 0 },
  traitValue: { fontSize: 13.5, fontWeight: '800', color: c.textDark, flexShrink: 1, textAlign: 'right' },
  profileBio:         { fontSize: 14, color: c.textSub, lineHeight: 22, textAlign: 'center' },
  phonePill:          { backgroundColor: c.blueLight, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: c.blueBorder },
  phonePillText:      { fontSize: 14, fontWeight: '700', color: c.blue },
  servicePill:  { backgroundColor: c.blueLight, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  servicePillText: { fontSize: 12, fontWeight: '600', color: c.blueDark },
  areaPill:     { backgroundColor: c.blueLight, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: c.blueBorder },
  areaPillText: { fontSize: 12, fontWeight: '700', color: c.blue },
  // Pale, as on the website: filled, they looked like buttons (1.1.2027).
  payPill:      { backgroundColor: c.blueLight, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: c.blueBorder },
  payPillText:  { fontSize: 12, fontWeight: '600', color: c.blue },
  allReviewsBtn:     { ...BTN_SM, backgroundColor: c.blueLight, marginTop: 8, borderWidth: 1, borderColor: c.blueBorder },
  allReviewsBtnText: { fontSize: 13, fontWeight: '800', color: c.blue, textAlign: 'center' },
  profileFooter:     { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6, backgroundColor: c.bluePale, borderTopWidth: 1, borderColor: c.blueBorder },
  footerChat:   { ...BTN, flex: 1, backgroundColor: c.blueLight, borderWidth: 1, borderColor: c.blueBorder },
  footerChatText: { fontSize: 15, fontWeight: '800', color: c.blue, textAlign: 'center' },
  // Green, like "take the job": the one action each screen is there for.
  footerBook:   { ...BTN, flex: 2, backgroundColor: c.greenText },
  footerBookText: { fontSize: 15, fontWeight: '800', color: c.white, textAlign: 'center' },
  availBadge:   { backgroundColor: c.greenBg, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6 },
  availBadgeOff:{ backgroundColor: 'rgba(255,255,255,0.15)' },
  availBadgeText: { fontSize: 12, fontWeight: '700', color: c.greenText },
  ratingBigCard: { backgroundColor: c.white, borderRadius: 16, padding: 20, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: c.blueBorder },
  ratingBigNum:  { fontSize: 48, fontWeight: '900', color: c.textDark },
  ratingBigCount:{ fontSize: 13, color: c.textSub },
  reviewCard:   { backgroundColor: c.white, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: c.blueBorder, elevation: 2, alignSelf: 'stretch', width: '100%' },
  reviewTop:    { flexDirection: 'row-reverse', gap: 10, alignItems: 'center', marginBottom: 8 },
  reviewAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' },
  reviewAvatarText: { color: c.white, fontWeight: '700', fontSize: 14 },
  reviewName:   { flexShrink: 1, fontSize: 13, fontWeight: '700', color: c.textDark, marginBottom: 3, textAlign: 'right' },
  reviewText:   { fontSize: 13, color: c.textMid, lineHeight: 20, textAlign: 'right' },
  bookingCard:  { backgroundColor: c.white, borderRadius: 14, padding: 14, flexDirection: 'row', gap: 12, borderWidth: 1, borderColor: c.blueBorder },
  bookingAvatar:{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.blue, alignItems: 'center', justifyContent: 'center' },
  bookingAvatarText: { color: c.white, fontWeight: '900', fontSize: 16 },
  bookingName:  { fontSize: 15, fontWeight: '700', color: c.textDark },
  bookingCity:  { fontSize: 12, color: c.textSub },
  fieldLabel:   { fontSize: 13, fontWeight: '700', color: c.textDark, textAlign: 'right' },
  hoursRow:     { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  hourBtn:      { width: 48, height: 48, borderRadius: 12, backgroundColor: c.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.blueBorder },
  hourBtnActive:{ backgroundColor: c.blue, borderColor: c.blue },
  hourBtnText:  { fontSize: 16, fontWeight: '700', color: c.textDark },
  input:        { backgroundColor: c.white, borderRadius: 10, padding: 13, fontSize: 14, color: c.textDark, borderWidth: 1, borderColor: c.blueBorder },
  payRow:       { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  payBtnActive: { backgroundColor: c.blueLight, borderColor: c.blue },
  payIcon:      { fontSize: 20, marginBottom: 4 },
  payLabel:     { fontSize: 11, fontWeight: '600', color: c.textDark, textAlign: 'center' },
  summaryCard:  { backgroundColor: c.white, borderRadius: 14, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: c.blueBorder },
  summaryLabel: { fontSize: 14, color: c.textMid },
  summaryTotal: { fontSize: 24, fontWeight: '900', color: c.blue },
  confirmBtnText: { fontSize: 15, fontWeight: '800', color: c.white },
  successWrap:  { alignItems: 'center', padding: 32 },
  successTitle: { fontSize: 24, fontWeight: '900', color: c.textDark, marginBottom: 10, marginTop: 16 },
  successSub:   { fontSize: 15, color: c.textMid, textAlign: 'center', lineHeight: 26, marginBottom: 24 },
  nextStepsCard:   { backgroundColor: c.white, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: c.blueBorder, width: '100%', marginBottom: 20, gap: 10 },
  nextStepsTitle:  { fontSize: 15, fontWeight: '800', color: c.textDark, marginBottom: 4 },
  nextStepItem:    { fontSize: 14, color: c.textMid, lineHeight: 22 },
  bubble:       { maxWidth: '80%', padding: 12, borderRadius: 16 },
  bubbleClient: { backgroundColor: c.white, borderWidth: 1, borderColor: c.blueBorder },
  bubbleCleaner:{ backgroundColor: c.blue },
  chatRow:      { flexDirection: 'row', gap: 8, padding: 12, backgroundColor: c.white, borderTopWidth: 1, borderColor: c.blueBorder, alignItems: 'center' },
  chatField:    { backgroundColor: c.bluePale, borderRadius: CHAT_FIELD_RADIUS, borderWidth: 1, borderColor: c.blueBorder },
  sendBtn:      { ...CHAT_BTN, backgroundColor: c.blue },
  audioBubble:  { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  audioBubbleClient: { backgroundColor: c.blueLight, borderWidth: 1, borderColor: c.blueBorder },
  audioBubbleCleaner: { backgroundColor: c.blue },
  // Date / Time / Recurring / Promo
  timeSlotBtnActive: { backgroundColor: c.blue, borderColor: c.blue },
  timeSlotText:  { fontSize: 12, fontWeight: '700', color: c.textDark },
  recurBtnActive:{ backgroundColor: c.blue, borderColor: c.blue },
  promoRow:      { flexDirection: 'row', gap: 8, alignItems: 'center' },
  // Badges
  freeBanner:      { backgroundColor: '#ECFDF5', borderRadius: 12, marginHorizontal: 0, marginBottom: 6, height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: '#6EE7B7' },
  freeBannerTitle: { fontSize: 13, fontWeight: '900', color: '#065F46', textAlign: 'center' },
  freeBannerSub:   { fontSize: 11, color: '#047857', textAlign: 'center' },
  });
}

