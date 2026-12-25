import { trNow } from '../lib/trNow';
import HeaderButton, { CHAT_BTN, CHAT_FIELD_RADIUS } from '../lib/HeaderButton';
import { ChatIcon } from '../lib/ChatIcon';
import { botDate, botReplyI18n, botWelcomeI18n, isBotLang, pickRelevantBooking } from '../lib/supportBotI18n';
import { A11Y_WORDS, a11yHelp } from '../lib/accessibilityStatement';
import React, { useEffect, useRef, useState } from 'react';
import {
  View, StyleSheet,
  TouchableOpacity,  FlatList, KeyboardAvoidingView,
  Platform, Animated, Keyboard, Linking, BackHandler,
} from 'react-native';
import TextInput from '../lib/DirTextInput';
import { useAnimatedValue } from '../lib/useAnimatedValue';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { collection, query, where, getDocs, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { resolveRole } from '../lib/resolveRole';
import { logError } from '../lib/logError';
import { bookingAmount, closedAsDone, countsAsDoneWork, didNotHappen } from '../lib/bookingAmount';
import { settleWords } from '../lib/settleWords';
import { shapeJob } from '../lib/docShape';
import { topInset } from '../lib/topInset';
import HeaderClock from '../lib/HeaderClock';
import { PAGE_COL } from '../lib/wide';
import { useRouter } from 'expo-router';
import { useLanguage, T, rtlRows } from '../lib/LanguageContext';
import { TAB_BAR_CONTENT_HEIGHT } from '../lib/BottomTabBar';
import { BTN_SM } from '../lib/buttonStyles';
import { TEXT } from '../lib/textColors';

// ─── Palette ──────────────────────────────────────────────────────────────────
const C_DEFAULT = {
  bg:        '#F0F4FF',
  botBg:     '#FFFFFF',
  userBg:    '#2563EB',
  blue:      '#2563EB',
  blueDark:  '#1E3A8A',
  blueLight: '#EFF6FF',
  text:      '#1A1A2E',
  sub:       TEXT.grey,
  border:    '#E5E7EB',
  white:     '#FFFFFF',
  green:     '#10B981',
  red:       '#EF4444',
};

// ─── Types ────────────────────────────────────────────────────────────────────
interface Message {
  id: string;
  from: 'bot' | 'user';
  text: string;
  quickReplies?: string[];
  time: Date;
}

interface BotContext {
  userName: string;
  // null = not known yet. It defaulted to 'client', so a cleaner whose profile
  // read failed was answered as a client with no bookings — the exact bug the
  // resolveRole change was meant to stop, left alive in the default state.
  role: 'client' | 'cleaner' | null;
  activeBooking: any | null;
  allBookings: any[];
  lastTopic?: string;   // זיכרון הקשר — נושא השיחה האחרון
  fromButton?: boolean; // נלחץ כפתור תשובה מהירה, לא הוקלד
}

// ─── Chatbot Engine ───────────────────────────────────────────────────────────

// ── נרמול חכם: ניקוד, אותיות סופיות, פיסוק, רווחים ──
const HEB_FINALS: Record<string, string> = { 'ם': 'מ', 'ן': 'נ', 'ץ': 'צ', 'ף': 'פ', 'ך': 'כ' };
function stripNiqqud(s: string) { return s.replace(/[֑-ׇ]/g, ''); }
function normFinals(s: string) { return s.replace(/[םןץףך]/g, c => HEB_FINALS[c] || c); }

function normalize(text: string) {
  let t = stripNiqqud(String(text || '').trim().toLowerCase());
  t = t.replace(/['’`"]/g, '');                          // גרשים/מרכאות > הסרה (צ'אט→צאט)
  t = t.replace(/[?!.,;:؛،\-_/\\()\[\]{}]/g, ' ');       // שאר הפיסוק > רווח
  t = normFinals(t);                                       // אותיות סופיות > רגילות
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

// מרחק עריכה (Levenshtein) — לסבילות שגיאות כתיב
function editDistance(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[n];
}

// נרמול מילת-מפתח לאותו פורמט כמו ההודעה (כולל הסרת גרשים/מרכאות כמו ב-normalize)
function normKw(kw: string) {
  return normFinals(stripNiqqud(String(kw || '').toLowerCase())).replace(/['’`"]/g, '').replace(/\s+/g, ' ').trim();
}

// התאמה מבוססת-מילים עם מודעות לקידומות/סיומות עבריות — מונעת התאמות שווא
// (כמו "שלום" בתוך "תשלום", או "ביט" בתוך "ביטוח").
const HEB_PREFIX = new Set(['ה', 'ו', 'ב', 'ל', 'כ', 'מ', 'ש', 'ד']);
function tokenMatch(tok: string, kw: string): boolean {
  if (tok === kw) return true;
  if (kw.length < 4) return false;                              // מילה קצרה — מילה מלאה בלבד
  if (tok.startsWith(kw)) return true;                          // נטייה בסיומת: הזמנ→הזמנות
  // קידומת עברית בודדת: מחיר→המחיר/למחיר/במחיר (אך לא "שלום"→"תשלום")
  if (tok.length > kw.length && tok.length - kw.length <= 1 && tok.endsWith(kw) && HEB_PREFIX.has(tok[0])) return true;
  return false;
}
function matchAny(msg: string, keywords: string[]): boolean {
  const tokens = msg.split(' ').filter(Boolean);
  return keywords.some(raw => {
    const kw = normKw(raw);
    if (!kw) return false;
    if (kw.includes(' ')) return msg.includes(kw);              // ביטוי רב-מילים
    return tokens.some(tok => tokenMatch(tok, kw));
  });
}

// ניקוד כוונה — כמה מילות-מפתח תואמות (לבחירת התשובה הכי רלוונטית בנפילה)
function intentScore(msg: string, keywords: string[]): number {
  const tokens = msg.split(' ').filter(Boolean);
  let score = 0;
  for (const raw of keywords) {
    const kw = normKw(raw);
    if (!kw) continue;
    if (kw.includes(' ')) { if (msg.includes(kw)) score += 2; continue; }
    if (msg.includes(kw)) { score += 1; continue; }
    const maxDist = kw.length >= 6 ? 2 : kw.length >= 4 ? 1 : 0;
    if (maxDist > 0 && tokens.some(tok => tok.length >= 3 && editDistance(tok, kw) <= maxDist)) score += 0.5;
  }
  return score;
}

function getStatusText(b: any): string {
  return ({
    pending:   'ממתין לאישור נותן השירות',
    confirmed: `אושר — מגיע ב-${botDate(b)} בשעה ${b.startTime || ''}`,
    onway:     'נותן השירות בדרך אליך עכשיו!',
    active:    'הניקוי מתבצע כרגע',
    done:      'הניקוי הסתיים בהצלחה',
    cancelled: 'ההזמנה בוטלה',
  } as Record<string, string>)[b.status] || b.status;
}

interface BotResponse {
  text: string;
  quickReplies?: string[];
  navigateTo?: string;
  action?: 'sendEmail';
  topic?: string;
}

// ── זיהוי נושא (לזיכרון הקשר) ──────────────────────────────────────────────
const TOPICS: { topic: string; kw: string[] }[] = [
  { topic: 'מחיר',   kw: ['מחיר', 'עולה', 'עלות', 'תעריף', 'כסף', 'עמלה', 'יקר', 'זול'] },
  { topic: 'ביטול',  kw: ['ביטול', 'לבטל', 'בטל', 'מבטל', 'החזר', 'זיכוי'] },
  { topic: 'סטטוס',  kw: ['סטטוס', 'מתי מגיע', 'איפה המנקה', 'איפה נותן השירות', 'הזמנה שלי', 'עדכון', 'מתי יגיע'] },
  { topic: 'מנקה',   kw: ['מנקה', 'נותן שירות', 'פרטי המנקה', 'פרטי נותן השירות', 'טלפון של המנקה', 'טלפון של נותן השירות', 'מי מגיע'] },
  { topic: 'תשלום',  kw: ['תשלום', 'לשלם', 'bit', 'ביט', 'paybox', 'פייבוקס', 'מזומן', 'העברה בנקאית', 'אשראי'] },
  { topic: 'ביטוח',  kw: ['ביטוח', 'נזק', 'אחריות', 'תביעה'] },
  { topic: 'הזמנה',  kw: ['להזמין', 'מזמינים', 'הזמנה חדשה', 'לקבוע', 'להזמין מנקה', 'להזמין נותן שירות', 'דחוף'] },
  { topic: 'זמינות', kw: ['זמינות', 'שעות', 'ימים', 'לוח זמנים'] },
  { topic: 'רווחים', kw: ['הרווחתי', 'רווח', 'הכנסה'] },
  { topic: 'הרשמה',  kw: ['הרשמה', 'להירשם', 'נרשמים', 'להצטרף', 'משתמש חדש'] },
  { topic: 'דירוג',  kw: ['דירוג', 'ביקורת', 'כוכב', 'לדרג', 'מדרגים', 'חוות דעת'] },
];
function detectTopic(msg: string): string | undefined {
  let best: { topic: string; score: number } | null = null;
  for (const tEntry of TOPICS) {
    const sc = intentScore(msg, tEntry.kw);
    if (sc > 0 && (!best || sc > best.score)) best = { topic: tEntry.topic, score: sc };
  }
  return best?.topic;
}
function isFollowUp(msg: string): boolean {
  if (!msg) return false;
  const cues = ['עוד', 'ספר', 'למה', 'איך', 'כמה', 'מתי', 'איפה', 'וזה', 'זה', 'המשך', 'ועוד', 'פרטים', 'הסבר', 'נוסף'];
  return msg.length <= 16 && matchAny(msg, cues) && !detectTopic(msg);
}

function getBotResponse(input: string, ctx: BotContext): BotResponse {
  let msg = normalize(input);
  const { userName, role, activeBooking, allBookings } = ctx;
  const isCleaner = role === 'cleaner';

  // ── זיכרון הקשר: שאלת המשך גנרית > השלם מהנושא האחרון ─────────────────────
  // לא לכפתור: כפתור הוא שאלה שלמה. הנושא הקודם הודבק גם לפניו, ולכן "איך
  // נרשמים?" או "איך מדרגים?" שנלחצו אחרי שאלת סטטוס קיבלו שוב את הסטטוס.
  if (ctx.lastTopic && !ctx.fromButton && isFollowUp(msg)) {
    msg = ctx.lastTopic + ' ' + msg;
  }

  // ── ניתוב לפי תפקיד ───────────────────────────────────────────────────────
  // הנגישות (החלטה 31) לפני "בעיה" ומילות התפריט, לשני התפקידים.
  const resp = matchAny(msg, A11Y_WORDS)
    ? { text: a11yHelp('he'), quickReplies: ['חזור לתפריט'] } as BotResponse
    : isCleaner
    ? getCleanerResponse(msg, userName, allBookings)
    : getClientResponse(msg, userName, activeBooking, allBookings);

  // זכור את נושא השיחה הנוכחי (להמשך)
  resp.topic = detectTopic(msg) || ctx.lastTopic;
  return resp;
}

// ══════════════════════════════════════════════════════════════════════════════
// תשובות ללקוח
// ══════════════════════════════════════════════════════════════════════════════
/** "לקבל את הכסף בחזרה" is a refund, and the cancellation answer is the right one. */
const REFUND = /חזרה|החזר|החזיר|זיכוי|לבטל|ביטול|ביטלתי|בוטל|refund/;
/** Money coming back to a client. "כסף" alone went to the booking's price. The message
 *  comes with no final letters (normalize), so these words are written without them. */
const isRefundQ = (msg: string) => REFUND.test(msg) && /כספ|תשלומ|שילמתי|החזר|זיכוי|refund/.test(msg);

/** Who holds the money: under the two lines of the policy, wherever they are said (24.12.2026). */
const PAID_DIRECTLY = 'התשלום מתבצע ישירות בינך לבין נותן השירות, אז החזר מתואם מולו.';
const REFUND_TEXT = `מדיניות החזרים:\n\nביטול עד 24 שעות לפני המועד — החזר מלא\nביטול פחות מ-24 שעות — ללא החזר\n\n${PAID_DIRECTLY}`;

/** Ways of asking how an account is deleted, and the answer, the same for both roles. */
const DELETE_ACCOUNT = [
  'למחוק חשבון', 'למחוק את החשבון', 'מוחקים חשבון', 'מוחקים את החשבון', 'מוחק חשבון', 'מוחק את החשבון', 'מוחקת חשבון', 'מוחקת את החשבון',
  'מחיקת חשבון', 'מחיקת החשבון', 'לסגור חשבון', 'לסגור את החשבון', 'להתנתק לצמיתות',
];
const DELETE_ACCOUNT_TEXT = 'מחיקת חשבון:\n\nבפרופיל שלך, בתחתית הדף, יש "מחיקת חשבון". נמחקים הפרופיל, הפרטים האישיים, התמונות וחשבון הכניסה. אם יש לך הזמנה שעוד לא התקיימה, צריך לבטל אותה קודם.\n\nצריך עזרה? cleantouchapp@gmail.com';

/** Asking for another day or hour. Not the bare word "שינוי": it took "שינוי שפה" too. */
const MOVE = ['שינוי מועד', 'לשנות מועד', 'לשנות את המועד', 'משנים מועד', 'לשנות תאריך', 'לשנות את התאריך', 'שינוי תאריך', 'לשנות שעה', 'לשנות את השעה', 'שינוי שעה', 'לשנות הזמנה', 'לעדכן הזמנה'];

const GREET = ['שלום', 'היי', 'הי', 'בוקר טוב', 'ערב טוב', 'צהריים', 'מה שלומך', 'מה נשמע', 'מה המצב', 'מה קורה'];
const THANKS = ['תודה', 'מעולה', 'סבבה', 'ממש עזרת', 'יפה', 'כל הכבוד', 'אחלה', 'גדול'];
/**
 * A thanks and no question beside it: "תודה על העזרה", "תודה, לא צריך". Answered
 * first, or the words around it ("עזרה", "לא צריך") would answer for it. A thanks
 * with a question, like a greeting, waits until nothing else has an answer:
 * "שלום, איך מבטלים?" got only "היי" (24.12.2026).
 */
function onlyThanks(msg: string): boolean {
  if (!matchAny(msg, THANKS)) return false;
  const rest = ` ${msg} `.replace(/ לא (?:רוצה|צריכה?) /g, ' ');
  return !/ (?:ו?איכ|ו?מה|ו?כמה|ו?מתי|ו?איפה|למה|האמ|אפשר|מי|ו?רוצה|צריכה?) /.test(rest);
}

function getClientResponse(msg: string, userName: string, activeBooking: any, allBookings: any[]): BotResponse {
  const thanked = (): BotResponse => ({
    text: `בשמחה ${userName}!\n\nיש עוד משהו שנוכל לעזור בו?`,
    quickReplies: ['כן, יש לי שאלה נוספת', 'לא, הכל בסדר', 'שאלה שלא נענתה — שלח מייל'],
  });

  // ── כן, יש עוד שאלות ──────────────────────────────────────────────────────
  if (matchAny(msg, ['כן יש לי שאלה', 'יש לי שאלה נוספת', 'כן יש עוד', 'יש עוד שאלה', 'כן יש לי שאלה נוספת'])) {
    return {
      text: `בכיף! מה השאלה שלך?`,
      quickReplies: [
        'מה הסטטוס שלי?', 'רוצה לבטל', 'כמה זה עולה?',
        'פרטי נותן השירות', 'הזמנות שלי', 'ביטוח', 'צור קשר',
      ],
    };
  }

  // ── לא, הכל בסדר ──────────────────────────────────────────────────────────
  if (matchAny(msg, ['לא הכל בסדר', 'הכל בסדר', 'הכל ברור', 'אין שאלות', 'לא תודה', 'לא יש עוד', 'לא כל הכבוד', 'לא הכל ברור'])) {
    return {
      text: `מעולה!\nיום טוב ונקי ${userName}!`,
      quickReplies: [],
    };
  }

  // ── תודה ──────────────────────────────────────────────────────────────────
  // After "לא, תודה" and "הכל בסדר, תודה".
  if (onlyThanks(msg)) return thanked();

  // ── שלח מייל לתמיכה ──────────────────────────────────────────────────────
  if (matchAny(msg, ['שלח מייל', 'שאלה שלא נענתה', 'שלח לתמיכה', 'מייל לתמיכה', 'שאלה שלא נענתה — שלח מייל'])) {
    return {
      text: `כמובן\nנפתח את אפליקציית המייל שלך כדי שתוכל לפנות ישירות לצוות שלנו.\n\ncleantouchapp@gmail.com\n\nנחזור אליך תוך 24 שעות.`,
      quickReplies: ['חזור לתפריט'],
      action: 'sendEmail',
    };
  }

  // ── סטטוס הזמנה ───────────────────────────────────────────────────────────
  if (matchAny(msg, ['סטטוס', 'הזמנה שלי', 'מתי מגיע', 'מתי המנקה', 'מתי נותן השירות', 'איפה המנקה', 'איפה נותן השירות', 'מה קורה עם', 'עדכון', 'מגיע היום'])) {
    if (!activeBooking) {
      return {
        text: 'אין לך הזמנה פעילה כרגע.\nרוצה להזמין נותן שירות חדש?',
        quickReplies: ['כן, להזמין', 'ראה היסטוריה', 'חזור לתפריט'],
      };
    }
    const b = activeBooking;
    return {
      text: `הזמנה פעילה:\n\nנותן שירות: ${b.cleanerName || '—'}\nתאריך: ${botDate(b)} | ${b.startTime || '—'}\nעיר: ${b.addrCity || b.city || '—'}\nשעות: ${b.hours || 1}\nסכום: ₪${b.total || 0}\n\nסטטוס: ${getStatusText(b)}`,
      quickReplies: ['פרטי נותן השירות', 'רוצה לבטל', 'חזור לתפריט'],
    };
  }

  // ── ביטול הזמנה ───────────────────────────────────────────────────────────
  // "שמור הזמנה" — the button the cancellation answer offers. It had no handler,
  // so keeping the booking answered "I didn't understand". Before the cancel
  // handler: "לא לבטל" contains "לבטל".
  if (matchAny(msg, ['שמור הזמנה', 'לא לבטל', 'להשאיר את ההזמנה', 'משאיר את ההזמנה'])) {
    return {
      text: 'ההזמנה נשארת בתוקף — שום דבר לא בוטל.',
      quickReplies: ['מה הסטטוס שלי?', 'חזור לתפריט'],
    };
  }

  // "איך נרשמים?" — offered by the hints below, and answered by nothing.
  if (matchAny(msg, ['איך נרשמים', 'נרשמים', 'להירשם', 'איך נרשם', 'פתיחת חשבון'])) {
    return {
      text: 'הרשמה ל-A&M Clean:\n\n1 במסך הכניסה לחץ/י "הרשמה חדשה"\n2 בחר/י: לקוח או נותן שירות\n3 מלא/י שם, אימייל, סיסמה וטלפון\n4 אשר/י את המייל שנשלח אליך\n\nזהו — אפשר להזמין, או לקבל עבודות.',
      quickReplies: ['איך מזמינים?', 'חזור לתפריט'],
    };
  }

  if (isRefundQ(msg) || matchAny(msg, ['לבטל', 'ביטול', 'מבטל', 'לא רוצה', 'בטל הזמנה', 'cancel', 'לא צריך'])) {
    if (!activeBooking) {
      if (isRefundQ(msg)) return { text: REFUND_TEXT, quickReplies: ['הזמנות שלי', 'צור קשר', 'חזור לתפריט'] };
      return {
        text: 'אין הזמנה פעילה לביטול.',
        quickReplies: ['חזור לתפריט'],
      };
    }
    const b = activeBooking;
    return {
      text: `מדיניות ביטול A&M Clean:\n\nביטול עד 24 שעות לפני — החזר מלא\nביטול פחות מ-24 שעות — אין החזר\n\n${PAID_DIRECTLY}\n\nלביטול ההזמנה עם ${b.cleanerName || 'נותן השירות'} ב-${botDate(b)}:\nכנס לפרופיל ולחץ "בטל הזמנה" בהזמנה.`,
      quickReplies: ['הזמנות שלי', 'שמור הזמנה', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── שינוי תאריך ───────────────────────────────────────────────────────────
  if (matchAny(msg, [...MOVE, 'לדחות'])) {
    return {
      text: 'שינוי תאריך:\n\nהזמנה שאושרה (גם ניקיון קבוע) — כנס לפרופיל ולחץ "שינוי מועד" בהזמנה. הצד השני מאשר, ועד אז המועד לא משתנה.\nמודעה בלוח — כנס לפרופיל ולחץ "עריכת המודעה".\nהזמנה שעוד לא אושרה — בטל אותה והזמן מחדש בתאריך המועדף.\n\nהביטול חינמי עד 24 שעות לפני!',
      quickReplies: ['הזמנות שלי', 'רוצה לבטל', 'חזור לתפריט'],
    };
  }

  // ── מחיר ──────────────────────────────────────────────────────────────────
  if (matchAny(msg, ['כמה עולה', 'מחיר', 'עלות', 'תעריף', 'כמה זה', 'כסף', 'עמלה', 'דמי שירות'])) {
    if (activeBooking) {
      const b = activeBooking;
      const perHour = b.hours ? Math.round((b.total || 0) / b.hours) : 0;
      return {
        text: `עלות ההזמנה הנוכחית:\n\n${b.hours ? `${settleWords('he').hours(Number(b.hours))} × ₪${perHour}/שעה\n` : ''}סה"כ: ₪${b.total || 0}\nתשלום ב: ${b.payment === 'cash' ? 'מזומן' : b.payment === 'bit' ? 'Bit' : b.payment === 'paybox' ? 'PayBox' : b.payment === 'bank' ? 'העברה בנקאית' : b.payment === 'card' ? 'כרטיס אשראי' : (b.payment || '—')}\n\n₪0 דמי שירות — A&M Clean חינמי!`,
        quickReplies: ['מה הסטטוס?', 'חזור לתפריט'],
      };
    }
    return {
      text: 'מחירי השירות:\n\nכל נותן שירות קובע את המחיר שלו לשעה.\n\nניתן לראות את המחיר של כל נותן שירות ישירות בכרטיס שלו במסך הראשי.\n\n₪0 דמי שירות — אתה משלם רק לנותן השירות!',
      quickReplies: ['איך להזמין?', 'חזור לתפריט'],
    };
  }

  // ── קבלת תשלום (שאלת מנקה שהגיע לפה) ─────────────────────────────────────
  if (!REFUND.test(msg) && matchAny(msg, ['מקבלים תשלום', 'מקבל תשלום', 'לקבל תשלום', 'קבלת תשלום', 'איך מקבל', 'לקבל כסף', 'תשלום מלקוח', 'תשלום ממני', 'תשלום ממנקה'])) {
    return {
      text: `קבלת תשלום מלקוחות:\n\nמזומן — הלקוח משלם לך ישירות בסיום הניקוי\nBit — הלקוח שולח העברה מיידית לטלפון שלך\nPayBox — הלקוח שולח תשלום דרך PayBox\nהעברה בנקאית — הלקוח מעביר לחשבון שלך\n\nA&M Clean לא גובה עמלה — 100% מהסכום הולך אליך!\n\nשיטת התשלום נקבעת עם הלקוח בעת ההזמנה.`,
      // A client has no earnings to ask about: "כמה הרווחתי?" was offered here and answered by nothing.
      quickReplies: ['עמלה', 'חזור לתפריט'],
    };
  }

  // ── שיטת תשלום ───────────────────────────────────────────────────────────
  if (matchAny(msg, ['איך משלמים', 'שיטת תשלום', 'שיטות תשלום', 'לשלם', 'ביט', 'בביט', 'paybox', 'פייבוקס', 'אשראי', 'מזומן', 'כרטיס אשראי', 'ויזה', 'העברה בנקאית'])) {
    return {
      text: 'שיטות תשלום מקובלות:\n\nמזומן — בסיום העבודה\nBit — העברה מיידית\nPayBox — תשלום מהיר באפליקציה\nהעברה בנקאית — לחשבון נותן השירות\n\nשיטת התשלום נבחרת בעת ההזמנה.',
      quickReplies: ['כמה עולה?', 'חזור לתפריט'],
    };
  }

  // ── פרטי מנקה ────────────────────────────────────────────────────────────
  if (matchAny(msg, ['פרטי המנקה', 'פרטי נותן השירות', 'מי המנקה', 'מי נותן השירות', 'טלפון', 'טלפון מנקה', 'טלפון נותן שירות', 'ליצור קשר', 'מספר טלפון', 'להתקשר למנקה', 'להתקשר לנותן השירות'])) {
    if (!activeBooking) {
      return {
        text: 'אין הזמנה פעילה כרגע.',
        quickReplies: ['חזור לתפריט'],
      };
    }
    return {
      text: `פרטי נותן השירות שלך:\n\nשם: ${activeBooking.cleanerName || '—'}\nתאריך: ${botDate(activeBooking)} | שעה: ${activeBooking.startTime || '—'}\n\nלשיחה עם נותן השירות:\nכנס לפרופיל ולחץ "צ'אט" בהזמנה, או פתח את ההודעות.`,
      quickReplies: ['הזמנות שלי', 'מה הסטטוס?', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── דירוג / ביקורת ────────────────────────────────────────────────────────
  if (matchAny(msg, ['לדרג', 'ביקורת', 'דירוג', 'כוכבים', 'לתת דירוג', 'לדרג מנקה', 'לדרג נותן שירות', 'חוות דעת', 'מדרגים'])) {
    return {
      text: 'כיצד לדרג את נותן השירות:\n\n1 אחרי סיום הניקוי תקבל התראה\n2 כנס לפרופיל > "היסטוריה"\n3 לחץ "דרג את השירות"\n4 תן כוכבים וכתוב ביקורת\n\nחשוב לדרג תוך 7 ימים!',
      quickReplies: ['הזמנות שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── מה כולל הניקוי ───────────────────────────────────────────────────────
  if (matchAny(msg, ['מה כולל', 'מה הניקוי', 'מה עושים', 'סוגי שירות', 'שירותים', 'ניקוי עמוק', 'ניקוי פסח', 'מדרגות'])) {
    return {
      text: 'סוגי ניקוי ב-A&M Clean:\n\n• ניקיון רגיל — רצפות, אבק, מטבח וחדרי רחצה\n• ניקוי לפסח — ניקוי יסודי והסרת חמץ\n• חלונות — זגוגיות, מסגרות וסורגים\n• לאחר שיפוץ — פינוי אבק ופסולת בנייה\n• ניקיון משרדים\n• ניקיון אחרי אירוע\n• ניקוי חדר מדרגות — מדרגות, מעקות ולובי\n• מחסן ועליית גג / סידורי בגדים וארונות\n• שטיפת רכב',
      quickReplies: ['כמה עולה?', 'איך להזמין?', 'חזור לתפריט'],
    };
  }

  // ── חומרי ניקוי ──────────────────────────────────────────────────────────
  if (matchAny(msg, ['חומרים', 'מוצרים', 'ציוד', 'שואב', 'מטאטא', 'חומר', 'מי מביא'])) {
    return {
      text: 'חומרי ניקוי:\n\nכל נותן שירות מציין בפרופיל שלו:\n\n"נותן השירות מביא חומרים" — אין מה להכין\n"הלקוח מספק חומרים" — יש להכין מראש\n\nראה בפרופיל נותן השירות לפני ההזמנה.',
      quickReplies: ['חזור לתפריט'],
    };
  }

  // ── ביטוח ─────────────────────────────────────────────────────────────────
  if (matchAny(msg, ['ביטוח', 'נזק', 'אחריות', 'שבר', 'פגע', 'תביעה', 'הגנה'])) {
    return {
      text: 'נזק או ביטוח:\n\nA&M Clean מחברת בין לקוחות לנותני שירות עצמאיים, ואינה מבטחת את השירות. נזק מוסדר ישירות בין הצדדים.\n\nאפשר לבקש מנותן השירות אישור על ביטוח צד ג׳ לפני ההזמנה.\n\nלדיווח על בעיה או על אדם — "דיווח" בתפריט, או:\ncleantouchapp@gmail.com',
      quickReplies: ['צור קשר', 'חזור לתפריט'],
    };
  }

  // ── אזורים ───────────────────────────────────────────────────────────────
  if (matchAny(msg, ['אזורים', 'איפה עובדים', 'כיסוי', 'יגיע אלי', 'מגיע ל', 'עיר', 'פועלים'])) {
    return {
      text: 'אזורי שירות:\n\nצפון — חיפה, נצרת, טבריה, עכו, קריות\nמרכז — ת"א, ירושלים, ר"ג, פ"ת, נתניה, רחובות\nדרום — ב"ש, אשדוד, אשקלון, אילת\n\nנותני שירות חדשים מצטרפים כל יום!',
      quickReplies: ['איך להזמין?', 'חזור לתפריט'],
    };
  }

  // ── שעות פעילות ──────────────────────────────────────────────────────────
  if (matchAny(msg, ['שעות פעילות', 'שעות', 'מתי אפשר', 'בשבת', 'ימי עבודה', 'מתי אתם פתוחים'])) {
    return {
      text: 'שעות פעילות:\n\nכל נותן שירות קובע את הזמינות שלו.\nרוב נותני השירות פעילים:\n\n• א׳–ה׳: 07:00–20:00\n• ו׳: 07:00–14:00\n• שבת: לפי נותן שירות (בסינון: "זמינים עכשיו בלבד")',
      quickReplies: ['איך להזמין?', 'חזור לתפריט'],
    };
  }

  // ── איך להזמין ────────────────────────────────────────────────────────────
  if (matchAny(msg, ['איך מזמינים', 'איך להזמין', 'לחפש מנקה', 'לחפש נותן שירות', 'להזמין מנקה', 'להזמין נותן שירות', 'להזמין', 'לקבוע ניקוי', 'לקבוע ניקיון'])) {
    return {
      text: 'איך להזמין נותן שירות:\n\n1 חפש נותן שירות במפה\n2 לחץ על כרטיס נותן השירות\n3 לחץ "הזמן"\n4 בחר תאריך ושעת התחלה\n5 הכנס כתובת + שיטת תשלום\n6 לחץ "אשר הזמנה"\n\nנותן השירות יקבל התראה ויאשר את ההזמנה.',
      quickReplies: ['כמה עולה?', 'חזור לתפריט'],
    };
  }

  // ── הזמנות קודמות ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['היסטוריה', 'הזמנות קודמות', 'הזמנות ישנות', 'הזמנות שלי', 'כמה הזמנות'])) {
    const count = allBookings.length;
    const done = allBookings.filter(closedAsDone).length;
    return {
      text: `ההזמנות שלך:\n\nסה"כ הזמנות: ${count}\nבוצעו: ${done}\n\nלרשימה המלאה — כנס לפרופיל`,
      quickReplies: ['הזמנות שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── סיסמה / כניסה ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['שכחתי סיסמה', 'לשנות סיסמה', 'סיסמה', 'לא נכנס', 'לאפס', 'איפוס'])) {
    return {
      text: 'לאיפוס סיסמה:\n\n1 צא מהחשבון\n2 במסך הכניסה לחץ "שכחתי סיסמה"\n3 הכנס אימייל > קבל קישור לאיפוס\n4 לחץ על הקישור ובחר סיסמה חדשה',
      quickReplies: ['חזור לתפריט'],
    };
  }

  // ── שינוי פרטים ───────────────────────────────────────────────────────────
  if (matchAny(msg, ['לשנות פרטים', 'עדכון פרטים', 'שם', 'טלפון שלי', 'כתובת אימייל', 'לעדכן'])) {
    return {
      text: 'לשינוי פרטים אישיים:\n\nכנס לפרופיל שלך ולחץ "ערוך פרופיל".\nניתן לשנות שם, טלפון והגדרות.',
      quickReplies: ['הפרופיל שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── מחיקת חשבון ──────────────────────────────────────────────────────────
  if (matchAny(msg, DELETE_ACCOUNT)) {
    return { text: DELETE_ACCOUNT_TEXT, quickReplies: ['חזור לתפריט'] };
  }



  // ── עמלות ─────────────────────────────────────────────────────────────────
  if (matchAny(msg, ['עמלה', 'דמי שירות', 'כמה אתם לוקחים', 'חינם', 'בחינם', 'ללא עמלה', 'אחוז'])) {
    return {
      text: 'A&M Clean — 0% עמלה!\n\nלנותני שירות: שומרים 100% מהתשלום\nללקוחות: ₪0 דמי שירות\n\nהפלטפורמה חינמית לחלוטין.',
      quickReplies: ['חזור לתפריט'],
    };
  }

  // ── תמיכה / נציג ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['לדבר עם אדם', 'נציג', 'שירות לקוחות', 'צור קשר', 'להתקשר', 'אדם אמיתי', 'תמיכה אנושית'])) {
    return {
      text: 'צוות התמיכה של A&M Clean:\n\ncleantouchapp@gmail.com\nWhatsApp: 052-628-8156\n\nשעות מענה:\nא׳–ה׳: 09:00–18:00',
      quickReplies: ['חזור לתפריט'],
    };
  }

  // ── מנקה לא הגיע ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['לא הגיע', 'לא הופיע', 'עזב', 'אין מנקה', 'אין נותן שירות', 'מאחר', 'איחור'])) {
    return {
      text: 'נותן השירות לא הגיע?\n\n1 נסה לפנות לנותן השירות דרך הצ׳אט בהזמנה\n2 אם אין מענה תוך 15 דקות — צור קשר:\nWhatsApp: 052-628-8156\n\nנטפל בזה מיידית!',
      quickReplies: ['הזמנות שלי', 'צור קשר', 'חזור לתפריט'],
    };
  }

  // ── תלונה / בעיה ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['תלונה', 'בעיה', 'לא מרוצה', 'גרוע', 'גרועה', 'להתלונן', 'פגם', 'נזק'])) {
    return {
      text: 'מצטערים לשמוע!\n\nלדיווח על בעיה:\n1 כנס לפרופיל שלך\n2 לחץ "דיווח"\n3 מלא את הפרטים\n\nאו צור קשר ישיר:\ncleantouchapp@gmail.com',
      quickReplies: ['הפרופיל שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── מה אתה יכול / עזרה ────────────────────────────────────────────────────
  if (matchAny(msg, ['מה אתה יכול', 'עזרה', 'help', 'אפשרויות', 'מה יש', 'תפריט', 'חזור לתפריט'])) {
    return {
      text: `היי ${userName}, על מה תרצה עזרה?`,
      quickReplies: [
        'מה הסטטוס שלי?',
        'רוצה לבטל',
        'כמה זה עולה?',
        'פרטי נותן השירות',
        'ביטוח',
        'שיטת תשלום',
        'צור קשר',
      ],
    };
  }

  // ── מה האפליקציה / על החברה ──────────────────────────────────────────────
  if (matchAny(msg, ['מה זה', 'מה האפליקציה', 'מי אתם', 'על החברה', 'A&M Clean', 'clean touch', 'אודות', 'about'])) {
    return {
      text: 'A&M Clean:\n\nפלטפורמה לחיבור בין לקוחות לנותני שירות מקצועיים.\n\nנותני שירות עצמאיים, עם דירוגים של לקוחות\n0% עמלה — חינמי לחלוטין\nהזמנה בדקות\nכל הארץ — צפון, מרכז, דרום',
      quickReplies: ['איך להזמין?', 'כמה זה עולה?', 'חזור לתפריט'],
    };
  }

  // ── מפה / מיקום ───────────────────────────────────────────────────────────
  if (matchAny(msg, ['מפה', 'מיקום', 'gps', 'לאתר מנקה', 'לאתר נותן שירות', 'ליד הבית', 'קרוב אלי', 'מנקה קרוב', 'נותן שירות קרוב'])) {
    return {
      text: 'מציאת נותן שירות לפי מיקום:\n\n1 פתח את מסך הבית\n2 לחץ על כפתור המיקום שעל המפה\n3 ה-GPS ימצא נותני שירות בסביבתך\n4 לחץ על הסיכה לפרטי נותן השירות\n\nאו חפש לפי עיר / אזור בשורת החיפוש!',
      quickReplies: ['איך להזמין?', 'חזור לתפריט'],
    };
  }

  // ── ניקוי דחוף ───────────────────────────────────────────────────────────
  // The header button became the "when" card (21.12.2026): the answer names the
  // card and its row, as they read on the screen.
  if (matchAny(msg, ['דחוף', 'מיידי', 'עכשיו', 'היום', 'הכי מהר', 'ניקוי מהיר', 'ניקוי דחוף'])) {
    return {
      text: 'ניקיון דחוף:\n\n1 במסך הבית, בכרטיס "מתי צריך ניקיון?", בוחרים "היום" או "מחר", שעת התחלה וכמה שעות\n2 לוחצים "ניקיון דחוף: בקשה אחת לכולם"\n3 בוחרים שירות, כתובת ואת המחיר לשעה שתשלמו, ושולחים\n4 הבקשה נשלחת לכל נותני השירות הזמינים שמגיעים לאזור שלך\n5 הראשון שמאשר מתאם איתך בצ׳אט, ותקבל התראה\n\nליום אחר בוחרים "תאריך אחר": העבודה מתפרסמת לכל נותני השירות באזור.',
      quickReplies: ['כמה זה עולה?', 'פרטי נותן השירות', 'חזור לתפריט'],
    };
  }

  // ── התראות ────────────────────────────────────────────────────────────────
  if (matchAny(msg, ['התראה', 'push', 'הודעה', 'לא קיבלתי', 'לא הגיעה הודעה', 'נוטיפיקציה', 'notifications'])) {
    return {
      text: 'התראות:\n\nלהפעלת התראות:\n1 הגדרות הטלפון > אפליקציות\n2 בחר A&M Clean\n3 הפעל "התראות"\n\nסוגי התראות:\nאישור הזמנה\nנותן שירות בדרך\nסיום ניקוי\nבקשת דירוג',
      quickReplies: ['מה הסטטוס שלי?', 'חזור לתפריט'],
    };
  }

  // ── שפה ──────────────────────────────────────────────────────────────────
  if (matchAny(msg, ['שפה', 'אנגלית', 'ערבית', 'רוסית', 'language', 'לשנות שפה', 'עברית'])) {
    return {
      text: 'שינוי שפה:\n\nA&M Clean תומכת ב-7 שפות:\nעברית | English | العربية\nРусский | Français | हिंदी | Українська\n\nלשינוי:\n1 לחץ על "תפריט"\n2 בחר "שינוי שפה"\n3 בחר את השפה',
      quickReplies: ['חזור לתפריט'],
    };
  }

  // ── ביקורת ממנקה ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['מנקה גרוע', 'נותן שירות גרוע', 'לא מרוצה מהניקוי', 'ניקוי גרוע', 'עבודה לא טובה', 'מנקה לא מקצועי', 'נותן שירות לא מקצועי'])) {
    return {
      text: 'מצטערים על החוויה!\n\nמה לעשות:\n1 דרג את נותן השירות 1–2 כוכבים עם ביאור\n2 כנס לפרופיל > "דיווח"\n3 תאר את הבעיה\n\nנבדוק את נותן השירות ונחזור אליך תוך 24 שעות.\ncleantouchapp@gmail.com',
      quickReplies: ['שאלה שלא נענתה — שלח מייל', 'חזור לתפריט'],
    };
  }

  // ── הזמנה חוזרת ──────────────────────────────────────────────────────────
  if (matchAny(msg, ['הזמנה חוזרת', 'כל שבוע', 'כל חודש', 'קבועה', 'תדירות', 'להזמין קבוע', 'weekly', 'monthly'])) {
    return {
      text: 'הזמנה חוזרת:\n\nניתן לקבוע ניקיון קבוע:\nשבועי — כל שבוע באותו יום\nחודשי — פעם בחודש\n\nאיך:\n1 הזמן כרגיל\n2 בחלון ההזמנה, בתיבה "פעם אחת או ניקיון קבוע?", בחר "כל שבוע" או "כל חודש"\n3 שלח — נותן השירות מאשר פעם אחת, וכל הביקורים נקבעים',
      quickReplies: ['איך להזמין?', 'חזור לתפריט'],
    };
  }

  // ── איך להזמין מנקה ──────────────────────────────────────────────────────
  if (matchAny(msg, ['איך להזמין', 'להזמין מנקה', 'להזמין נותן שירות', 'הזמנה חדשה', 'לקבוע ניקוי', 'איך מזמינים', 'רוצה להזמין', 'כן להזמין'])) {
    return {
      text: 'איך מזמינים נותן שירות:\n\n1 במסך הראשי בחר נותן שירות (לפי דירוג/מחיר/מרחק)\n2 לחץ "הזמן עכשיו"\n3 בחר סוג שירות, מספר שעות ותאריך\n4 אשר את הכתובת ושיטת התשלום\n5 לחץ "אשר הזמנה"\n\nנותן השירות יקבל התראה ויאשר את ההזמנה.',
      quickReplies: ['כמה זה עולה?', 'שיטות תשלום', 'חזור לתפריט'],
    };
  }

  // ── מה כלול בניקוי / חומרים ───────────────────────────────────────────────
  if (matchAny(msg, ['מה כולל', 'מה כלול', 'חומרי ניקוי', 'צריך חומרים', 'מביא חומרים', 'ציוד', 'מה מקבלים', 'כולל חומרים'])) {
    return {
      text: 'מה כלול בניקוי:\n\nכל נותן שירות מגדיר אם הוא מביא חומרים וציוד.\nאת זה רואים בפרופיל נותן השירות ("חומרי ניקוי").\n\nאם נותן השירות לא מביא — יש להכין:\nחומרי ניקוי, מטליות, דלי, מגב, שואב.\n\nשווה לתאם מראש עם נותן השירות בצ\'אט!',
      quickReplies: ['פרטי נותן השירות', 'איך להזמין?', 'חזור לתפריט'],
    };
  }

  // ── החלפת מנקה ────────────────────────────────────────────────────────────
  if (matchAny(msg, ['להחליף מנקה', 'להחליף נותן שירות', 'מנקה אחר', 'נותן שירות אחר', 'לא רוצה את המנקה', 'לא רוצה את נותן השירות', 'מנקה אחרת', 'להחליף'])) {
    return {
      text: 'להחליף נותן שירות:\n\nאם עדיין לא אושרה — בטל את ההזמנה (חינם עד 24 שעות לפני) והזמן נותן שירות אחר.\n\nאם כבר אושרה ויש בעיה — דווח לנו ונעזור למצוא חלופה:\ncleantouchapp@gmail.com',
      quickReplies: ['רוצה לבטל', 'איך להזמין?', 'חזור לתפריט'],
    };
  }

  // ── תקלה / האפליקציה לא עובדת ─────────────────────────────────────────────
  if (matchAny(msg, ['לא עובד', 'תקלה', 'באג', 'נתקע', 'קורס', 'בעיה טכנית', 'מסך לבן', 'לא נטען', 'crash', 'שגיאה'])) {
    return {
      text: 'בעיה טכנית? נסה:\n\n1 סגור ופתח מחדש את האפליקציה\n2 ודא חיבור אינטרנט תקין\n3 עדכן לגרסה האחרונה בחנות\n4 הפעל מחדש את הטלפון\n\nאם לא נפתר — דווח לנו עם צילום מסך:\ncleantouchapp@gmail.com',
      quickReplies: ['שאלה שלא נענתה — שלח מייל', 'חזור לתפריט'],
    };
  }

  // ── ברכות ─────────────────────────────────────────────────────────────────
  // Small talk with no question the rules above know. Before the guesses below:
  // "שלום" is one letter from "משלם", and they would guess the price.
  if (matchAny(msg, GREET)) {
    return {
      text: `היי ${userName}!\nשמחים שפנית — במה נוכל לעזור לך היום?`,
      quickReplies: ['מה הסטטוס שלי?', 'רוצה לבטל', 'כמה זה עולה?', 'פרטי נותן השירות'],
    };
  }

  if (matchAny(msg, THANKS)) return thanked();

  // ── ברירת מחדל משופרת — זיהוי כוונה חלקית ────────────────────────────────

  // מנסה לנחש את הנושא לפי מילות מפתח חלקיות
  type IntentHint = { keywords: string[]; label: string; replies: string[] };
  const intentHints: IntentHint[] = [
    {
      keywords: ['הזמנ', 'להזמין', 'לבדוק', 'זמין', 'מגיע', 'מנקה', 'נותן שירות', 'ניקוי', 'ניקיון', 'עובד', 'יבוא', 'מתי', 'איפה', 'דחוף', 'הזמין'],
      label: 'סטטוס הזמנה',
      replies: ['מה הסטטוס שלי?', 'פרטי נותן השירות', 'הזמנות שלי'],
    },
    {
      keywords: ['כסף', 'שקל', 'עלות', 'תשלום', 'מחיר', 'עמלה', 'ויזה', 'ביט', 'bit', 'paybox', 'פייבוקס', 'אשראי', 'משלם', 'לשלם', 'יקר', 'זול', 'כמה'],
      label: 'מחיר ותשלום',
      replies: ['כמה זה עולה?', 'שיטת תשלום', 'חזור לתפריט'],
    },
    {
      keywords: ['בטל', 'ביטל', 'לבטל', 'להחזיר', 'החזר', 'זיכוי', 'רפנד', 'cancel', 'מבטל'],
      label: 'ביטול הזמנה',
      replies: ['רוצה לבטל', 'מה הסטטוס שלי?', 'חזור לתפריט'],
    },
    {
      keywords: ['תלונ', 'שבר', 'גרוע', 'לא מרוצ', 'בעיה', 'פגם', 'איחור', 'לא הגיע', 'מאוכזב', 'נורא', 'גנב', 'חצוף'],
      label: 'בעיה / תלונה',
      replies: ['שאלה שלא נענתה — שלח מייל', 'צור קשר', 'חזור לתפריט'],
    },
    {
      keywords: ['ביטוח', 'נזק', 'אחריות', 'תביעה', 'הגנה', 'נשבר', 'התקלקל'],
      label: 'ביטוח',
      replies: ['ביטוח', 'צור קשר', 'חזור לתפריט'],
    },
    {
      keywords: ['סיסמ', 'חשבון', 'להיכנס', 'לא נכנס', 'אימייל', 'מייל', 'לאפס', 'התחבר', 'כניסה', 'נעול'],
      label: 'סיסמה / כניסה',
      replies: ['שכחתי סיסמה', 'שאלה שלא נענתה — שלח מייל', 'חזור לתפריט'],
    },
    {
      keywords: ['הרשמ', 'להירשם', 'נרשם', 'להצטרף', 'חדש', 'פתיחת חשבון', 'הרשמה', 'משתמש חדש'],
      label: 'הרשמה / הצטרפות',
      replies: ['איך נרשמים?', 'איך מזמינים?', 'חזור לתפריט'],
    },
    {
      keywords: ['דירוג', 'ביקורת', 'כוכב', 'לדרג', 'חוות דעת', 'משוב', 'review', 'feedback'],
      label: 'דירוג וביקורות',
      replies: ['איך מדרגים?', 'מה הסטטוס שלי?', 'חזור לתפריט'],
    },
    {
      keywords: ['אפליקצי', 'נתקע', 'קורס', 'באג', 'לא עובד', 'תקלה', 'שגיאה', 'crash', 'מסך לבן', 'נתקע לי'],
      label: 'תקלה טכנית באפליקציה',
      replies: ['שאלה שלא נענתה — שלח מייל', 'צור קשר', 'חזור לתפריט'],
    },
  ];

  // דירוג כל הנושאים לפי קרבה (כולל שגיאות כתיב) ובחירת הטובים ביותר
  const ranked = intentHints
    .map(h => ({ h, score: intentScore(msg, h.keywords) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (ranked.length > 0) {
    const top = ranked.slice(0, 2).map(x => x.h);
    const suggestionLine = top.length > 1
      ? `אולי התכוונת ל: ${top[0].label} או ${top[1].label}?`
      : `אולי התכוונת ל: ${top[0].label}?`;
    return {
      text: `לא הצלחתי לזהות את שאלתך במדויק\n\n${suggestionLine}\n\nבחר מהאפשרויות למטה, או שלח מייל לצוות שלנו:`,
      quickReplies: [
        ...Array.from(new Set(top.flatMap(h => h.replies))),
        'שאלה שלא נענתה — שלח מייל',
      ],
    };
  }

  // ברירת מחדל כללית — לא נמצאה כוונה
  return {
    text: `לא הצלחנו להבין בדיוק מה שאלת.\n\nתנסה לכתוב אחרת, או בחר נושא מהרשימה. אם לא מצאת תשובה — שלח לנו מייל ונחזור אליך תוך 24 שעות.`,
    quickReplies: [
      'מה הסטטוס שלי?',
      'כמה זה עולה?',
      'רוצה לבטל',
      'ביטוח',
      'צור קשר',
      'שאלה שלא נענתה — שלח מייל',
      'חזור לתפריט',
    ],
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// תשובות למנקה
// ══════════════════════════════════════════════════════════════════════════════
function getCleanerResponse(msg: string, userName: string, allBookings: any[]): BotResponse {
  const pending   = allBookings.filter(b => b.status === 'pending').length;
  // Done as her profile counts it (lib/bookingAmount countsAsDoneWork): a job of
  // yesterday nobody closed is in her earnings there, and was missing here. Such a
  // job is not one still ahead, so it is not among the approved as well.
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const work      = allBookings.filter(b => countsAsDoneWork(b, today));
  const confirmed = allBookings.filter(b => b.status === 'confirmed' && !didNotHappen(b) && !countsAsDoneWork(b, today)).length;
  const done      = work.length;
  const totalEarned = work.reduce((s, b) => s + bookingAmount(b), 0);

  // ── תודה ────────────────────────────────────────────────────────────────
  const thanked = (): BotResponse => ({
    text: `בשמחה ${userName}!\n\nיש עוד משהו שנוכל לעזור בו?`,
    quickReplies: ['כן, יש לי שאלה נוספת', 'לא, הכל בסדר', 'שאלה שלא נענתה — שלח מייל'],
  });
  if (onlyThanks(msg)) return thanked();

  // ── הזמנות שלי ───────────────────────────────────────────────────────────
  if (matchAny(msg, ['הזמנות שלי','כמה הזמנות','ההזמנות','הזמנה חדשה','הזמנות ממתינות','בדיקת הזמנות'])) {
    return {
      text: `סיכום ההזמנות שלך, ${userName}:\n\nממתינות לאישור: ${pending}\nמאושרות: ${confirmed}\nהושלמו: ${done}\n\nלניהול הזמנות — כנס לפרופיל שלך.`,
      quickReplies: ['הפרופיל שלי', 'כמה הרווחתי?', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── קבלת תשלום ───────────────────────────────────────────────────────────
  if (matchAny(msg, [
    'איך מקבלים תשלום', 'איך מקבל תשלום', 'קבלת תשלום',
    'לקבל תשלום', 'מקבל תשלום', 'תשלום מלקוח', 'תשלום מה',
    'ביט', 'מזומן', 'אשראי', 'אמצעי תשלום', 'כרטיס',
    'העברה', 'תשלום', 'איך מקבל', 'לקבל כסף',
  ])) {
    return {
      text: `קבלת תשלום מלקוחות:\n\nמזומן — הלקוח משלם לך ישירות בסיום הניקוי\nBit — הלקוח שולח העברה מיידית לטלפון שלך\nPayBox — הלקוח שולח תשלום דרך PayBox\nהעברה בנקאית — הלקוח מעביר לחשבון שלך\n\nA&M Clean לא גובה עמלה — 100% מהסכום הולך אליך!\n\nשיטת התשלום נקבעת עם הלקוח בעת ההזמנה.`,
      quickReplies: ['כמה הרווחתי?', 'עמלה', 'חזור לתפריט'],
    };
  }

  // ── הכנסות ───────────────────────────────────────────────────────────────
  if (matchAny(msg, ['כמה הרווחתי','הכנסות','הרוויח','כסף','תשלום שקיבלתי','סה"כ','כמה קיבלתי'])) {
    return {
      text: `ההכנסות שלך, ${userName}:\n\nניקיונות שהושלמו: ${done}\nסה"כ הכנסות: ₪${totalEarned}\n\nA&M Clean לא גובה עמלה — 100% הולך אליך!`,
      quickReplies: ['ההזמנות שלי', 'איך מקבלים תשלום?', 'חזור לתפריט'],
    };
  }

  // ── עדכון זמינות ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['עדכון זמינות','לעדכן זמינות','זמינות','ימי עבודה','שעות עבודה','לשנות זמינות','להגדיר ימים'])) {
    return {
      text: `עדכון זמינות:

1 כנס לפרופיל שלך
2 לחץ "ערוך פרופיל" וגלול אל "ימי ושעות עבודה"
3 בחר את הימים והשעות שבהם אתה זמין
4 לחץ שמור

לקוחות יוכלו להזמין אותך רק בשעות שהגדרת!`,
      quickReplies: ['הפרופיל שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── עדכון מחיר ───────────────────────────────────────────────────────────
  if (matchAny(msg, ['לשנות מחיר','עדכון מחיר','מחיר לשעה','תעריף','לעדכן תעריף','כמה לגבות'])) {
    return {
      text: `עדכון מחיר:\n\n1 כנס לפרופיל שלך\n2 לחץ "ערוך פרופיל"\n3 עדכן את המחיר לשעה\n4 שמור שינויים\n\nטיפ: כדאי להשוות למחירים של נותני שירות אחרים באזור שלך`,
      quickReplies: ['הפרופיל שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── אישור הזמנה ──────────────────────────────────────────────────────────
  if (matchAny(msg, ['לאשר הזמנה','אישור הזמנה','איך מאשרים','מאשר','לקבל הזמנה','לאשר','לדחות הזמנה','לסרב'])) {
    return {
      text: `אישור/דחיית הזמנה:\n\n1 תקבל התראה על הזמנה חדשה\n2 כנס לפרופיל ולחץ "אשר הזמנה" בהזמנה שממתינה\n3 לא מתאים? לחץ "דחה"\n\nהזמנה שלא אושרה עד המועד שלה — נסגרת.`,
      quickReplies: ['הפרופיל שלי', 'ההזמנות שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── התחלת ניקוי ──────────────────────────────────────────────────────────
  if (matchAny(msg, ['להתחיל ניקוי','התחלת ניקוי','התחלת','להתחיל','כפתור התחלה','איך מתחילים','הגעתי ללקוח','להתחיל עבודה'])) {
    return {
      text: `התחלת ניקוי:

1 לחץ "אני בדרך" כשאתה יוצא לכיוון הלקוח
2 הגעת ללקוח — לחץ "התחל ניקיון"
3 בסיום — לחץ "סיים ניקיון"

הלקוח יקבל התראה בכל שלב`,
      quickReplies: ['הפרופיל שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── דירוג וביקורות ───────────────────────────────────────────────────────
  if (matchAny(msg, ['דירוג','ביקורת','כוכבים','ביקורות שלי','דירוג שלי','לקוח דירג','ציון'])) {
    return {
      text: `דירוגים וביקורות:\n\nהדירוג שלך מחושב מממוצע כל הביקורות.\n\nטיפ: שירות מצוין = ביקורות טובות = יותר לקוחות!`,
      quickReplies: ['הפרופיל שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── פרופיל ותמונה ────────────────────────────────────────────────────────
  if (matchAny(msg, ['פרופיל','תמונה','עריכת פרופיל','לשנות פרטים','תיאור','bio','להוסיף תמונה'])) {
    return {
      text: `עריכת פרופיל:\n\n1 כנס לפרופיל שלך\n2 לחץ "ערוך פרופיל"\n3 עדכן: שם / תמונה / תיאור / מחיר / שירותים\n\nתמונה ברורה עוזרת ללקוחות לבחור בך!`,
      quickReplies: ['הפרופיל שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── מחיקת חשבון ──────────────────────────────────────────────────────────
  if (matchAny(msg, DELETE_ACCOUNT)) {
    return { text: DELETE_ACCOUNT_TEXT, quickReplies: ['חזור לתפריט'] };
  }

  // ── שינוי מועד ───────────────────────────────────────────────────────────
  // Not 'לדחות': from her it is turning a request down, answered above.
  if (matchAny(msg, MOVE)) {
    return {
      text: 'שינוי מועד:\n\nהזמנה שאושרה (גם ניקיון קבוע) — כנס לפרופיל ולחץ "שינוי מועד" בהזמנה. הלקוח מאשר, ועד אז המועד לא משתנה.\nהזמנה שעוד לא אישרת — כדאי לתאם עם הלקוח בצ׳אט לפני האישור.',
      quickReplies: ['ההזמנות שלי', 'הפרופיל שלי', 'חזור לתפריט'],
    };
  }

  // ── ביטול הזמנה ──────────────────────────────────────────────────────────
  if (matchAny(msg, ['לבטל הזמנה','ביטול הזמנה','לא יכול להגיע','לסגת','לבטל','מבטל'])) {
    return {
      text: `ביטול הזמנה:

1 כנס לפרופיל > "פעילות"
2 בחר את ההזמנה
3 לחץ "בטל הזמנה"

ביטולים רבים עלולים להשפיע על הדרגה שלך.
מומלץ לעדכן זמינות כדי למנוע מצב זה.`,
      quickReplies: ['עדכון זמינות', 'הפרופיל שלי', 'חזור לתפריט'],
    };
  }

  // ── צ'אט עם לקוח ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['צ\'אט','לשלוח הודעה ללקוח','לדבר עם לקוח','ליצור קשר עם לקוח','הודעה'])) {
    return {
      text: `צ'אט עם לקוח:\n\n1 כנס לפרופיל > "פעילות"\n2 בחר הזמנה\n3 לחץ "צ'אט"\n\nכל ההודעות נשמרות ומאובטחות`,
      quickReplies: ['הפרופיל שלי', 'חזור לתפריט'],
      navigateTo: '/profile',
    };
  }

  // ── עמלה ─────────────────────────────────────────────────────────────────
  if (matchAny(msg, ['עמלה','דמי שירות','כמה לוקחים','אחוז','חינם','בחינם','ללא עמלה'])) {
    return {
      text: `עמלת A&M Clean: 0%!

אתה שומר 100% מהתשלום מהלקוח
אין דמי רישום
אין תשלום חודשי

הפלטפורמה חינמית לחלוטין לנותני שירות!`,
      quickReplies: ['איך מקבלים תשלום?', 'חזור לתפריט'],
    };
  }

  // ── תמיכה אנושית ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['לדבר עם אדם','נציג','שירות לקוחות','צור קשר','אדם אמיתי','תמיכה אנושית'])) {
    return {
      text: `תמיכה לנותני שירות:\n\ncleantouchapp@gmail.com\nWhatsApp: 052-628-8156\n\nשעות מענה לצוות נותני שירות:\nא׳–ה׳: 08:00–20:00`,
      quickReplies: ['שאלה שלא נענתה — שלח מייל', 'חזור לתפריט'],
    };
  }

  // ── כן יש עוד שאלות ─────────────────────────────────────────────────────
  if (matchAny(msg, ['כן יש לי שאלה','יש לי שאלה נוספת','כן יש עוד','יש עוד שאלה'])) {
    return {
      text: `בכיף! מה השאלה שלך?`,
      quickReplies: ['ההזמנות שלי', 'כמה הרווחתי?', 'עדכון זמינות', 'דירוג וביקורות', 'עמלה', 'צור קשר'],
    };
  }

  // ── לא הכל בסדר ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['לא הכל בסדר','הכל בסדר','הכל ברור','אין שאלות','לא תודה'])) {
    return {
      text: `מעולה! עבודה פורה ${userName}`,
      quickReplies: [],
    };
  }

  // ── שלח מייל ────────────────────────────────────────────────────────────
  if (matchAny(msg, ['שלח מייל','שאלה שלא נענתה','שלח לתמיכה','מייל לתמיכה','שאלה שלא נענתה — שלח מייל'])) {
    return {
      text: `בוודאי!\nנפתח את אפליקציית המייל שלך.\n\ncleantouchapp@gmail.com\n\nנחזור אליך תוך 24 שעות!`,
      quickReplies: ['חזור לתפריט'],
      action: 'sendEmail',
    };
  }

  // ── תפריט ────────────────────────────────────────────────────────────────
  if (matchAny(msg, ['תפריט','חזור לתפריט','עזרה','help','אפשרויות','מה יש'])) {
    return {
      text: `היי ${userName}, על מה תרצה עזרה?`,
      quickReplies: [
        'ההזמנות שלי',
        'כמה הרווחתי?',
        'איך מקבלים תשלום?',
        'עדכון זמינות',
        'אישור הזמנה',
        'התחלת ניקוי',
        'דירוג וביקורות',
        'עמלה',
        'צור קשר',
      ],
    };
  }

  // ── לא מגיעות הזמנות ─────────────────────────────────────────────────────
  if (matchAny(msg, ['לא מגיעות הזמנות', 'אין הזמנות', 'לא מוצאים אותי', 'ללקוחות', 'כמה מנקים', 'כמה נותני שירות'])) {
    return {
      text: 'לא מגיעות הזמנות? טיפים:\n\nודא שאתה מסומן "זמין"\nהוסף תמונת פרופיל\nבדוק שהמחיר שלך מתאים לאזור\nהרחב את ימי הזמינות שלך\nהגדל את מרחק ההגעה שלך',
      quickReplies: ['עדכון זמינות', 'עדכון מחיר', 'פרופיל ותמונה', 'חזור לתפריט'],
    };
  }

  // ── לקוח ביטל ────────────────────────────────────────────────────────────
  if (matchAny(msg, ['לקוח ביטל', 'ביטל עלי', 'בוטלה הזמנה', 'לקוח לא הגיע', 'לקוח לא נמצא'])) {
    return {
      text: 'לקוח ביטל הזמנה:\n\nביטול עד 24 שעות לפני — ללא פיצוי\nביטול פחות מ-24 שעות — התשלום מוסדר ישירות מול הלקוח',
      quickReplies: ['צור קשר', 'חזור לתפריט'],
    };
  }

  // ── כיצד מוצגים בתוצאות ──────────────────────────────────────────────────
  if (matchAny(msg, ['למעלה בתוצאות', 'בתוצאות', 'תוצאות', 'לעלות בחיפוש', 'rank', 'דירוג חיפוש', 'איך נראים', 'חשיפה'])) {
    return {
      text: 'הסדר ברשימה מתחלף בכל כניסה, ושווה לכולם. לקוחות רואים קודם את מי שמגיע אליהם, לכן כדאי לבדוק את העיר ואת מרחק ההגעה, להשאיר "זמין" דלוק ולהגדיר שעות עבודה.',
      quickReplies: ['דירוג וביקורות', 'עדכון זמינות', 'חזור לתפריט'],
    };
  }

  // ── חשבונית / מס ─────────────────────────────────────────────────────────
  if (matchAny(msg, ['חשבונית', 'מס', 'מעמ', 'מע"מ', 'עוסק', 'דוח', 'הכנסות למס', 'רשות המסים'])) {
    return {
      text: 'חשבוניות ומס:\n\nהתשלום עובר ישירות מהלקוח אליך — אתה האחראי לדיווח להכנסות.\n\nמומלץ:\n• לפתוח תיק עוסק פטור/מורשה\n• לשמור תיעוד של ההכנסות (הן מופיעות באפליקציה)\n• להתייעץ עם רואה חשבון\n\nA&M Clean לא מנכה מס — 100% מהסכום שלך.',
      quickReplies: ['כמה הרווחתי?', 'איך מקבלים תשלום?', 'חזור לתפריט'],
    };
  }

  // ── חופשה / השבתת זמינות ──────────────────────────────────────────────────
  if (matchAny(msg, ['חופשה', 'לא זמין', 'להשבית', 'לא לקבל הזמנות', 'לעצור הזמנות', 'מחלה', 'לא עובד היום', 'הפסקה'])) {
    return {
      text: 'לצאת לחופשה / להשבית זמינות:\n\n1 פתחו את "יומן עבודה"\n2 לחצו "חסימת שעות לעבודה פרטית" וחסמו את ימי החופשה — אי אפשר יהיה להזמין אתכם בהם\n\nיש גם מתג זמינות בפרופיל: כשהוא כבוי רואים אתכם ברשימה, אבל אי אפשר להזמין אתכם ממנה. אחרי החופשה צריך להפעיל אותו שוב.',
      quickReplies: ['עדכון זמינות', 'חזור לתפריט'],
    };
  }

  // ── תמונת פרופיל ──────────────────────────────────────────────────────────
  if (matchAny(msg, ['תמונת פרופיל', 'להוסיף תמונה', 'תמונה שלי', 'להחליף תמונה', 'פרופיל ותמונה'])) {
    return {
      text: 'תמונת פרופיל:\n\nלקוחות בוחרים באנשים שהם רואים.\n\nאיך להוסיף:\n1 פרופיל > "ערוך פרופיל"\n2 לחץ על אזור התמונה\n3 בחר תמונה ברורה ומקצועית\n4 שמור\n\nחיוך, רקע נקי, תאורה טובה.',
      quickReplies: ['לא מגיעות הזמנות', 'חזור לתפריט'],
    };
  }

  // ── ברכות ────────────────────────────────────────────────────────────────
  // Small talk with no question the rules above know.
  if (matchAny(msg, GREET)) {
    return {
      text: `היי ${userName}!\nשמחים שפנית — על מה תרצה עזרה?`,
      quickReplies: ['ההזמנות שלי', 'כמה הרווחתי?', 'איך מקבלים תשלום?', 'עדכון זמינות', 'חזור לתפריט'],
    };
  }

  if (matchAny(msg, THANKS)) return thanked();

  // ── ברירת מחדל למנקה — הצעת הנושא הקרוב ביותר (כולל שגיאות כתיב) ──────────
  const cleanerHints: { keywords: string[]; label: string; replies: string[] }[] = [
    { keywords: ['הזמנ', 'עבודה', 'ניקיון', 'לקוח'], label: 'ההזמנות שלי', replies: ['ההזמנות שלי', 'אישור הזמנה', 'חזור לתפריט'] },
    { keywords: ['הרווח', 'כסף', 'תשלום', 'רווח', 'כמה קיבלתי'], label: 'תשלומים ורווחים', replies: ['כמה הרווחתי?', 'איך מקבלים תשלום?', 'חזור לתפריט'] },
    { keywords: ['זמינ', 'שעות', 'ימים', 'לוח'], label: 'עדכון זמינות', replies: ['עדכון זמינות', 'חזור לתפריט'] },
    { keywords: ['עמלה', 'אחוז', 'דמי', 'כמה לוקחים'], label: 'עמלה', replies: ['עמלה', 'חזור לתפריט'] },
    { keywords: ['דירוג', 'ביקורת', 'כוכב'], label: 'דירוג וביקורות', replies: ['דירוג וביקורות', 'חזור לתפריט'] },
    { keywords: ['לא מגיע', 'אין הזמנות', 'מוצאים אותי', 'חשיפה', 'תוצאות'], label: 'לא מגיעות הזמנות', replies: ['עדכון זמינות', 'פרופיל ותמונה', 'חזור לתפריט'] },
    { keywords: ['סיסמ', 'חשבון', 'כניסה', 'להיכנס'], label: 'סיסמה / כניסה', replies: ['צור קשר', 'חזור לתפריט'] },
  ];
  const cRanked = cleanerHints
    .map(h => ({ h, score: intentScore(msg, h.keywords) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score);

  if (cRanked.length > 0) {
    const top = cRanked.slice(0, 2).map(x => x.h);
    const line = top.length > 1 ? `אולי התכוונת ל: ${top[0].label} או ${top[1].label}?` : `אולי התכוונת ל: ${top[0].label}?`;
    return {
      text: `לא הצלחתי לזהות במדויק\n\n${line}\n\nבחר מהאפשרויות, או שלח מייל ונחזור תוך 24 שעות.`,
      quickReplies: [...Array.from(new Set(top.flatMap(h => h.replies))), 'שאלה שלא נענתה — שלח מייל'],
    };
  }

  return {
    text: `לא הצלחנו להבין בדיוק מה שאלת.\n\nתנסה לכתוב אחרת, או בחר מהנושאים. אפשר גם לשלוח מייל ונחזור אליך תוך 24 שעות.`,
    quickReplies: [
      'ההזמנות שלי',
      'כמה הרווחתי?',
      'עדכון זמינות',
      'עמלה',
      'צור קשר',
      'שאלה שלא נענתה — שלח מייל',
    ],
  };
}

// ─── Typing indicator ─────────────────────────────────────────────────────────
function TypingDots({ s }: { s: ReturnType<typeof createS> }) {
  const dot1 = useAnimatedValue(0);
  const dot2 = useAnimatedValue(0);
  const dot3 = useAnimatedValue(0);

  useEffect(() => {
    const anim = (dot: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, { toValue: -6, duration: 250, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0,  duration: 250, useNativeDriver: true }),
          Animated.delay(500),
        ])
      );
    const a1 = anim(dot1, 0);
    const a2 = anim(dot2, 150);
    const a3 = anim(dot3, 300);
    a1.start(); a2.start(); a3.start();
    return () => { a1.stop(); a2.stop(); a3.stop(); };
  }, []);

  return (
    <View style={s.typingWrap}>
      <View style={s.typingBubble}>
        {[dot1, dot2, dot3].map((dot, i) => (
          <Animated.View
            key={i}
            style={[s.typingDot, { transform: [{ translateY: dot }] }]}
          />
        ))}
      </View>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function SupportScreen() {
  const { t, highContrast, flipSide, isRTL, lang } = useLanguage();
  // Every language but Hebrew talks to the shared assistant (lib/supportBotI18n).
  const botLang = isBotLang(lang) ? lang : null;
  // Nobody's name: the Hebrew assistant says "אורח", the shared one leaves the name out.
  const noName = botLang ? '' : 'אורח';
  const insets = useSafeAreaInsets();
  const C = highContrast ? {
    bg:        '#FFFFFF', botBg:  '#F0F0F0', userBg: '#0040CC',
    blue:      '#0040CC', blueDark: '#002080', blueLight: '#FFFFFF',
    text:      '#000000', sub:    '#1A1A1A',  border:   '#000000',
    white:     '#FFFFFF', green:  '#005C00',  red:      '#B30000',
  } : C_DEFAULT;
  const s = rtlRows(createS(C), isRTL, ['headerCenter', 'onlineRow', 'qrWrap']);
  const router = useRouter();
  const flatRef = useRef<FlatList>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      router.back();
      return true;
    });
    return () => sub.remove();
  }, []);

  const [messages,  setMessages]  = useState<Message[]>([]);
  const [input,     setInput]     = useState('');
  const [typing,    setTyping]    = useState(false);
  const [context,   setContext]   = useState<BotContext>({
    userName:      noName,
    // אורח — אין תפקיד לחכות לו, והוא נענה כמו קודם. מחושב כאן ולא ב-effect:
    // setState סינכרוני בתוך effect הוא בדיוק מה שכללי הקומפיילר אוסרים.
    role:          auth.currentUser ? null : 'client',
    activeBooking:  null,
    allBookings:   [],
  });

  // ── Load user context ──────────────────────────────────────────────────────
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      // Guest greeting
      setTimeout(() => {
        if (botLang) {
          const w = botWelcomeI18n({ userName: '', role: null, activeBooking: null, allBookings: [] }, botLang);
          pushBotMessage(w.text, w.quickReplies);
          return;
        }
        pushBotMessage(
          'היי! שמחים שפנית\nעל מה תרצה עזרה?',
          ['מה הסטטוס שלי?', 'כמה זה עולה?', 'ניקיון דחוף', 'צור קשר'],
        );
      }, 600);
      return;
    }

    (async () => {
      // ── קריאת פרטי משתמש כולל תפקיד ────────────────────────────────────
      // resolveRole, ולא ניחוש. הקוד כאן אתחל role ל-'client' וקרא את המסמך
      // בתוך try עם catch ריק — כלומר מסמך חסר או קריאה שנכשלה השאירו מנקה
      // מסומנת כלקוחה. שש שורות אחר כך זה בוחר את שדה השאילתה, וההערה שם
      // מתעדת בדיוק מה זה עולה: אפס הזמנות לכל מנקה ששאלה על העבודות שלה.
      let userName = noName;
      let role: 'client' | 'cleaner' | null = null;
      try {
        const uSnap = await getDoc(doc(db, 'users', uid));
        const data = uSnap.exists() ? uSnap.data() : null;
        userName = data?.name || noName;
        role = resolveRole({ exists: uSnap.exists(), data });
      } catch (err) {
        logError('support:readUser', err);
      }
      if (!role) {
        // בלי תפקיד אין למי לענות. עדיף להגיד את זה מאשר לענות כלקוח.
        pushBotMessage(trNow('botProfileLoading'));
        return;
      }

      // ── הזמנות לפי תפקיד ────────────────────────────────────────────────
      let allBookings: any[] = [];
      let activeBooking: any = null;
      try {
        // `cleanerId`, not `cleanerUid`. Every booking writer in the app stores
        // the cleaner under `cleanerId` — this queried a field that has never
        // existed, so the support assistant saw zero bookings for every cleaner
        // who ever asked it about their jobs, and answered from an empty set.
        const bookingField = role === 'cleaner' ? 'cleanerId' : 'clientUid';
        // No orderBy: with the where() it needs a composite index the project
        // does not have, so the query failed on every call and the catch below
        // hid it — the assistant answered everyone from an empty list. All of
        // them, newest first: the counts and earnings are totals, and the newest
        // 20 told a cleaner with 45 jobs about a fraction of her income (audit
        // 22.11.2026). The website's bot reads every booking too.
        const q = query(collection(db, 'bookings'), where(bookingField, '==', uid));
        const snap = await getDocs(q);
        const every = snap.docs.map(d => ({ ...(shapeJob(d.data()) as any), id: d.id }));
        allBookings = [...every]
          .sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        if (role === 'client') {
          // The booking coming up next, from all of them — not the newest-created
          // one still open, which was a request from yesterday nobody took (or one
          // already expired) over a confirmed cleaning tomorrow. The same pick as
          // the website's, for every language (lib/supportBotI18n).
          activeBooking = pickRelevantBooking(every);
        }
      } catch (_) {}

      const ctx: BotContext = { userName, role, activeBooking, allBookings };
      setContext(ctx);

      // ── ברכת פתיחה לפי תפקיד ────────────────────────────────────────────
      setTimeout(() => {
        if (botLang) {
          const w = botWelcomeI18n(ctx, botLang);
          pushBotMessage(w.text, w.quickReplies, ctx);
          return;
        }
        if (role === 'cleaner') {
          pushBotMessage(
            `היי ${userName}! שמחים שפנית\nעל מה תרצה עזרה?`,
            ['ההזמנות שלי', 'כמה הרווחתי?', 'איך מקבלים תשלום?', 'עדכון זמינות', 'צור קשר'],
            ctx
          );
        } else {
          pushBotMessage(
            `היי ${userName}! שמחים שפנית\nעל מה תרצה עזרה?`,
            ['מה הסטטוס שלי?', 'רוצה לבטל', 'כמה זה עולה?', 'פרטי נותן השירות', 'ניקיון דחוף'],
            ctx
          );
        }
      }, 600);
    })();
  }, []);

  // ── Message helpers ────────────────────────────────────────────────────────
  // A phone with no mail app refuses mailto: — the promise was left to reject
  // and "contact us" did nothing at all. The address is then shown in the chat
  // instead, to copy (found making the tutorial video, 25.11.2026).
  const openMail = (addr: string, subject: string, body: string) => {
    Linking.openURL(`mailto:${addr}?subject=${subject}&body=${body}`)
      .catch(() => pushBotMessage(`${addr}`));
  };
  const pushBotMessage = (
    text: string,
    quickReplies?: string[],
    _ctx?: BotContext
  ) => {
    setMessages(prev => [...prev, {
      id:    Date.now().toString(),
      from:  'bot',
      text,
      quickReplies,
      time:  new Date(),
    }]);
    setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const pushUserMessage = (text: string) => {
    setMessages(prev => [...prev, {
      id:   Date.now().toString() + 'u',
      from: 'user',
      text,
      time: new Date(),
    }]);
    setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100);
  };

  // ── Send flow ──────────────────────────────────────────────────────────────
  const contextRef = useRef(context);
  useEffect(() => { contextRef.current = context; }, [context]);

  const handleSend = (text: string, fromButton = false) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setInput('');
    Keyboard.dismiss();
    pushUserMessage(trimmed);

    if (botLang) {
      setTyping(true);
      setTimeout(() => {
        setTyping(false);
        const ctx = contextRef.current;
        if (!ctx.role && auth.currentUser) {
          pushBotMessage(trNow('botProfileLoading'));
          return;
        }
        // product: the app's home has the "when" card the website does not
        // (21.12.2026), and the urgent answer names it only here.
        const resp = botReplyI18n(trimmed, { ...ctx, product: 'app' }, botLang);
        pushBotMessage(resp.text, resp.quickReplies);
        if (resp.action === 'sendEmail') {
          const isCleaner = ctx.role === 'cleaner';
          const emailAddr = 'cleantouchapp@gmail.com';
          const subject = encodeURIComponent(`${t.supportEmailSubject} (${isCleaner ? t.cleanerLabel : t.clientLabel})`);
          const body = encodeURIComponent(`${t.supportEmailGreeting},\n\n${ctx.userName ? `${ctx.userName}\n\n` : ''}`);
          setTimeout(() => openMail(emailAddr, subject, body), 1200);
        }
        if (resp.navigateTo) {
          const to = resp.navigateTo;
          setTimeout(() => router.push(to as any), 1200);
        }
      }, 700 + Math.random() * 300);
      return;
    }

    // Handle navigation shortcuts
    if (trimmed === 'הזמנות שלי' || trimmed === 'הפרופיל שלי') {
      setTyping(true);
      setTimeout(() => {
        setTyping(false);
        pushBotMessage('מעביר אותך לפרופיל...');
        setTimeout(() => router.push('/profile'), 800);
      }, 700);
      return;
    }

    // ── תשלום — תפוס ישירות ללא תלות ב-role ──────────────────────────────
    const norm = normalize(trimmed);
    const isPaymentQ = !REFUND.test(norm) && (norm.includes('מקבלים תשלום') || norm.includes('מקבל תשלום') ||
      norm.includes('קבלת תשלום') || norm.includes('לקבל תשלום') ||
      norm.includes('איך מקבל') || norm.includes('לקבל כסף') ||
      trimmed === 'איך מקבלים תשלום?');
    if (isPaymentQ) {
      setTyping(true);
      setTimeout(() => {
        setTyping(false);
        pushBotMessage(
          'קבלת תשלום מלקוחות:\n\nמזומן — הלקוח משלם לך ישירות בסיום הניקוי\nBit — הלקוח שולח העברה מיידית לטלפון שלך\nPayBox — הלקוח שולח תשלום דרך PayBox\nהעברה בנקאית — הלקוח מעביר לחשבון שלך\n\nA&M Clean לא גובה עמלה — 100% מהסכום הולך אליך!\n\nשיטת התשלום נקבעת עם הלקוח בעת ההזמנה.',
          contextRef.current.role === 'cleaner' ? ['כמה הרווחתי?', 'עמלה', 'חזור לתפריט'] : ['עמלה', 'חזור לתפריט']
        );
      }, 800);
      return;
    }

    setTyping(true);
    setTimeout(() => {
      setTyping(false);
      const ctx = contextRef.current;
      if (!ctx.role) {
        // עדיין לא ידוע אם זו מנקה או לקוח. עונים את זה, לא מנחשים.
        pushBotMessage(trNow('botProfileLoading'));
        return;
      }
      const response = getBotResponse(trimmed, { ...ctx, fromButton });
      // שמור את נושא השיחה לזיכרון הקשר (לשאלות המשך)
      if (contextRef.current) contextRef.current.lastTopic = response.topic;
      pushBotMessage(response.text, response.quickReplies);

      // Open email client if needed
      if (response.action === 'sendEmail') {
        const isCleaner = ctx.role === 'cleaner';
        const emailAddr = 'cleantouchapp@gmail.com';
        const roleLabel = isCleaner ? 'נותן שירות' : 'לקוח';
        const subject = encodeURIComponent(`שאלה שלא נענתה — פנייה לתמיכה A&M Clean (${roleLabel})`);
        const body = encodeURIComponent(
          `שלום צוות A&M Clean,\n\nשמי: ${ctx.userName}\nתפקיד: ${roleLabel}\n\nאנא פנו אלי בנוגע לשאלה הבאה:\n\n`
        );
        setTimeout(() => openMail(emailAddr, subject, body), 1200);
      }
    }, 800 + Math.random() * 400);
  };

  // ── Render message ─────────────────────────────────────────────────────────
  const renderMessage = ({ item }: { item: Message }) => {
    const isBot = item.from === 'bot';
    return (
      <View style={[s.msgRow, isBot ? s.msgRowBot : s.msgRowUser]}>
        <View style={{ maxWidth: '80%' }}>
          <View style={[s.bubble, isBot ? s.bubbleBot : s.bubbleUser]}>
            <T style={[s.bubbleText, isBot ? s.bubbleTextBot : s.bubbleTextUser]}>
              {/* Hebrew and Arabic: a line that opens with "Bit" or "A&M Clean" took
                  its direction from that word and read back to front. */}
              {isRTL ? item.text.split('\n').map(l => (l ? '\u200F' + l : l)).join('\n') : item.text}
            </T>
          </View>
          <T style={[s.timeText, isBot ? { textAlign: 'left' } : { textAlign: 'right' }]}>
            {item.time.getHours().toString().padStart(2, '0')}:
            {item.time.getMinutes().toString().padStart(2, '0')}
          </T>

          {/* Quick replies */}
          {isBot && item.quickReplies && item.quickReplies.length > 0 && (
            <View style={s.qrWrap}>
              {item.quickReplies.map(qr => (
                <TouchableOpacity
                  key={qr}
                  style={s.qrChip}
                  onPress={() => handleSend(qr, true)}
                >
                  <T style={s.qrChipText}>{qr}</T>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </View>
    );
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <View style={s.root}>
      <HeaderClock color={C.blueDark} />
      {/* The strip under the clock in the header's blue: on the page's light
          background the white clock and battery were invisible (25.11.2026). */}
      <View style={{ height: topInset(insets), backgroundColor: C.blueDark }} />

      {/* Header */}
      <View style={[s.header, flipSide && { flexDirection: 'row-reverse' }]}>
        <HeaderButton label={trNow('wordBack')} onPress={() => router.back()} />
        <View style={s.headerCenter}>
          <View>
            <T style={s.headerName}>{t.supportCenterTitle}</T>
            <View style={s.onlineRow}>
              <View style={s.onlineDot} />
              <T style={s.onlineText}>{t.supportAvailable247}</T>
            </View>
          </View>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        // The page's column is here and not on the list: the writing line is in it too.
        style={{ ...PAGE_COL, flex: 1, backgroundColor: C.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        {/* Messages */}
        <FlatList
          ref={flatRef}
          data={messages}
          renderItem={renderMessage}
          keyExtractor={m => m.id}
          style={{ flex: 1 }}
          contentContainerStyle={s.msgList}
          onContentSizeChange={() => flatRef.current?.scrollToEnd({ animated: true })}
          ListFooterComponent={typing ? <TypingDots s={s} /> : null}
        />

        {/* Input bar */}
        {/* Send first, then the field — the order messages.tsx uses, so the
            button sits where it does in every other chat, in every language
            (audit 22.11.2026: here it stood on the other side). */}
        <View style={[s.inputBar, insets.bottom > 0 && { paddingBottom: insets.bottom + 10 }]}>
          <TouchableOpacity
            style={[s.sendBtn, !input.trim() && { opacity: 0.4 }]}
            onPress={() => handleSend(input)}
            disabled={!input.trim()}
            accessibilityRole="button"
            accessibilityLabel={trNow('wordSend')}
          >
            <ChatIcon name="send" color="#fff" />
          </TouchableOpacity>
          <TextInput
            style={s.textInput}
            value={input}
            onChangeText={setInput}
            accessibilityLabel={t.supportAskPlaceholder}
            placeholder={t.supportAskPlaceholder}
            placeholderTextColor={C.sub}
            onSubmitEditing={() => handleSend(input)}
            returnKeyType="send"
            multiline={false}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
function createS(c: typeof C_DEFAULT) { return StyleSheet.create({
  root:          { flex: 1, backgroundColor: c.bg },

  // Header
  header:        { backgroundColor: c.blueDark, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12, gap: 8 },
  headerCenter:  { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerName:    { color: '#fff', fontSize: 16, fontWeight: '800' },
  onlineRow:     { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  onlineDot:     { width: 8, height: 8, borderRadius: 4, backgroundColor: c.green },
  onlineText:    { color: 'rgba(255,255,255,0.75)', fontSize: 12 },

  // Messages
  msgList:       { paddingHorizontal: 16, paddingVertical: 12, gap: 8, paddingBottom: 4 },
  msgRow:        { flexDirection: 'row', gap: 8, marginVertical: 4 },
  msgRowBot:     { alignSelf: 'flex-start', maxWidth: '90%' },
  msgRowUser:    { alignSelf: 'flex-end',   flexDirection: 'row-reverse', maxWidth: '90%' },


  // Bubbles
  bubble:        { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '100%' },
  bubbleBot:     { backgroundColor: c.white, borderBottomStartRadius: 4, borderWidth: 1, borderColor: c.border, elevation: 3, shadowColor: '#000', shadowOpacity: 0.10, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  bubbleUser:    { backgroundColor: c.blue, borderBottomEndRadius: 4, borderWidth: 1, borderColor: c.blueDark },
  bubbleText:    { fontSize: 14, lineHeight: 22 },
  bubbleTextBot: { color: c.text },
  bubbleTextUser:{ color: '#fff' },
  timeText:      { fontSize: 10, color: c.sub, marginTop: 3, paddingHorizontal: 4 },

  // Quick replies
  qrWrap:        { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  qrChip:        { ...BTN_SM, backgroundColor: c.white, paddingHorizontal: 12, borderWidth: 1.5, borderColor: c.blue },
  qrChipText:    { fontSize: 13, fontWeight: '800', color: c.blue, textAlign: 'center' },

  // Typing
  typingWrap:    { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 6 },
  typingBubble:  { backgroundColor: c.white, borderRadius: 18, borderBottomStartRadius: 4, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', gap: 4, elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  typingDot:     { width: 8, height: 8, borderRadius: 4, backgroundColor: c.sub },

  // Input bar
  inputBar:      { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.white, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.border },
  textInput:     { flex: 1, minHeight: 40, backgroundColor: c.bg, borderRadius: CHAT_FIELD_RADIUS, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: c.text, maxHeight: 80, borderWidth: 1, borderColor: c.border, textAlign: 'right' },
  sendBtn:       { ...CHAT_BTN, backgroundColor: c.blue },
}); }




