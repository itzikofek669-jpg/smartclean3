/**
 * The language a first launch opens in, and what a sign-in does to it
 * (21.12.2026, Ofek: "בהתקנה ראשונה לפתוח בשפת הטלפון, אם היא אחת מ-7 השפות.
 * משתמשים קיימים לא מושפעים").
 *
 * A phone or browser that nobody has used here before opens in its own
 * language when that is one of the seven, and in Hebrew otherwise. That is a
 * guess, not a choice: it is not saved as the language picked, and signing in
 * replaces it with the account's own — the language on the profile, or Hebrew
 * for an account made before this change, which is what it always opened in.
 * Every Android user reinstalls for the new signing key (21.12.2026), so this
 * is the path many existing users take, and it has to give them back what they
 * had. A language picked on the device ends the guess, and nothing replaces it.
 *
 * Pure, so both products and their tests share it. Identical in both products
 * (scripts/shared-hash.mjs).
 */

/** The app's seven languages. The same union as Lang in translations.ts. */
export type GuessLang = 'he' | 'en' | 'ru' | 'ar' | 'fr' | 'hi' | 'uk';

const LANGS: readonly string[] = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];

/**
 * One of the seven for a locale tag — 'he-IL', 'en_US', 'iw_IL' (Android's
 * old code for Hebrew), 'ar-EG' — or null for any other language.
 */
export function langOfLocale(tag: unknown): GuessLang | null {
  if (typeof tag !== 'string') return null;
  const code = tag.trim().toLowerCase().split(/[-_]/)[0];
  if (code === 'iw') return 'he';
  return LANGS.includes(code) ? (code as GuessLang) : null;
}

/**
 * The language a device set to `locales` opens in. Its first language is the
 * one it shows: that one when it is among the seven, else Hebrew — not the
 * next one down the list.
 */
export function guessLang(locales: readonly unknown[] | null | undefined): GuessLang {
  const first = Array.isArray(locales)
    ? locales.find((l) => typeof l === 'string' && l.trim() !== '')
    : undefined;
  return langOfLocale(first) ?? 'he';
}

/**
 * Accounts made from this day on are new to it. Both sign-up forms write the
 * language on the profile (preferredLang), so a profile without one is in
 * practice an account from before.
 */
export const GUESS_FROM = Date.parse('2026-12-22T00:00:00+02:00');

/**
 * Signed in on a device whose language was only guessed: the language to
 * switch to, or null to keep the guess.
 *  - no profile (null): an account being made this moment, whose sign-up
 *    writes the language on screen — wait for it;
 *  - a language on the profile: that one, picked in the app or on the site;
 *  - none, on an account made before this change: Hebrew, as it always opened;
 *  - none, on an account made since: the guess stands.
 */
export function langAfterSignIn(profile: unknown): GuessLang | null {
  if (!profile || typeof profile !== 'object') return null;
  const p = profile as { preferredLang?: unknown; createdAt?: unknown };
  if (typeof p.preferredLang === 'string' && LANGS.includes(p.preferredLang)) {
    return p.preferredLang as GuessLang;
  }
  const made = createdMs(p.createdAt);
  return made != null && made >= GUESS_FROM ? null : 'he';
}

/** When the account was made: an ISO string from sign-up, a number, or a Firestore timestamp. */
function createdMs(v: unknown): number | null {
  if (typeof v === 'string') {
    const n = Date.parse(v);
    return Number.isFinite(n) ? n : null;
  }
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v && typeof v === 'object') {
    const s = (v as { seconds?: unknown }).seconds;
    if (typeof s === 'number' && Number.isFinite(s)) return s * 1000;
  }
  return null;
}
