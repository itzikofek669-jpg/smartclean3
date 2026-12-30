import { sendEmailVerification, type User } from 'firebase/auth';
import { auth } from './firebase';

// הכלל עצמו חי ב-verifyRule, בלי תלות ב-Firebase, כדי שאפשר יהיה לבדוק אותו.
export { VERIFY_REQUIRED_FROM, mustVerifyEmail } from './verifyRule';

/** הדף שאליו ממשיך הקישור שבמייל: אצלנו באתר (pages/Confirmed שם), ובלי שום פרט על מי שאישר. */
export const CONFIRMED_URL = 'https://smartclean1-db1fb.web.app/confirmed';

/** תשובות שניסיון שני רק יחזור עליהן: אין קליטה, יותר מדי מיילים, או חשבון שכבר איננו. */
const SAME_AGAIN = new Set([
  'auth/network-request-failed', 'auth/too-many-requests', 'auth/user-disabled', 'auth/user-not-found',
  'auth/user-token-expired', 'auth/invalid-user-token',
]);

/** שליחה (או שליחה חוזרת) של קישור האימות. */
export async function sendVerificationEmail(user: User, lang?: string): Promise<void> {
  // Firebase בוחר את שפת תבנית המייל לפי זה. קוד שפה שאינו נתמך נופל לאנגלית
  // ולא נכשל, ולכן בטוח להעביר כל ערך.
  if (lang) auth.languageCode = lang;
  // מהדף של Firebase הקישור ממשיך לדף שלנו, שאומר שאפשר לחזור לאפליקציה
  // (30.12.2026). כתובת המשך חייבת להופיע ברשימת הדומיינים המורשים של Auth,
  // וכשהיא לא שם Firebase דוחה את כל הקריאה עם auth/unauthorized-continue-uri —
  // לא נשלח מייל, והתסמין היחיד הוא שליחה ששקטה ולא עשתה כלום. לכן כתובת
  // שנדחתה יורדת, והמייל הפשוט יוצא כמו קודם: שהמייל יגיע חשוב מלאן הוא מוביל.
  try {
    await sendEmailVerification(user, { url: CONFIRMED_URL });
  } catch (err) {
    if (SAME_AGAIN.has(String((err as { code?: unknown } | null)?.code))) throw err;
    await sendEmailVerification(user);
  }
}
