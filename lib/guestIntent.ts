/**
 * What a visitor was about to do when the app asked them to sign in (Ofek,
 * 22.12.2026: a visitor browses like on the website, and the sign-up ask
 * appears only when they go to order). The app's port of the website's
 * src/lib/guestIntent.ts — the same shape and the same checks — kept in this
 * process's memory instead of the tab's sessionStorage: never on the device,
 * never anything personal. A kind, a provider's id, the day, hour and length
 * chosen on the "when" card, and the search text. After sign-in or sign-up the
 * home screen reads it once and carries on from there: the booking form on that
 * provider at that time, the urgent form, the post form or the chat.
 *
 * It does not survive the app being closed (as the website's does not survive a
 * closed tab): the person then just lands on the home screen.
 *
 * Pure: no Firebase, no React Native — test/guestHome.test.mjs runs it in node,
 * with a store of its own.
 */
import { datePickStart } from './whenDatePick';

/** Anything that answers like sessionStorage. */
export interface IntentStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type IntentKind = 'book' | 'urgent' | 'post' | 'chat';

/** The "when" card's choice: today/tomorrow (`urgent`) or a calendar day, its start hour and length. */
export interface IntentWhen { urgent: boolean; ymd: string; h: number; n: number }

export interface GuestIntent {
  v: 1;
  kind: IntentKind;
  /** The provider pressed on (book, chat). */
  cleanerId?: string;
  when: IntentWhen | null;
  /** The search text, so the list comes back as it was. */
  q?: string;
  /** When it was saved (ms). */
  at: number;
}

export const INTENT_KEY = 'amclean.intent';
/** Older than this, it is not what the person is doing any more. */
export const INTENT_MAX_AGE_MS = 30 * 60_000;

// This process only: the app's "same tab". A cold start begins with nothing.
const mem = new Map<string, string>();
export const memoryStore: IntentStore = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => { mem.set(k, v); },
  removeItem: (k) => { mem.delete(k); },
};

const KINDS: readonly IntentKind[] = ['book', 'urgent', 'post', 'chat'];
const YMD = /^\d{4}-\d{2}-\d{2}$/;
// A document id: what Firestore and the Worker hand out, no more.
const ID = /^[A-Za-z0-9_-]{1,128}$/;

/** The intent as stored, read back field by field — anything else in the slot is dropped. */
function shape(raw: unknown): GuestIntent | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1 || !KINDS.includes(o.kind as IntentKind)) return null;
  const at = Number(o.at);
  if (!Number.isFinite(at)) return null;
  let when: IntentWhen | null = null;
  if (o.when && typeof o.when === 'object') {
    const w = o.when as Record<string, unknown>;
    const h = Number(w.h);
    const n = Number(w.n);
    if (typeof w.ymd === 'string' && YMD.test(w.ymd) && Number.isInteger(h) && h >= 0 && h <= 23
      && Number.isInteger(n) && n >= 1 && n <= 12) {
      when = { urgent: w.urgent === true, ymd: w.ymd, h, n };
    }
  }
  const out: GuestIntent = { v: 1, kind: o.kind as IntentKind, when, at };
  if (typeof o.cleanerId === 'string' && ID.test(o.cleanerId)) out.cleanerId = o.cleanerId;
  if (typeof o.q === 'string' && o.q.trim()) out.q = o.q.trim().slice(0, 120);
  // A booking or a chat with nobody named is nothing to carry on with.
  if ((out.kind === 'book' || out.kind === 'chat') && !out.cleanerId) return null;
  return out;
}

/** Remember what the visitor was about to do. Never throws. */
export function saveIntent(
  intent: { kind: IntentKind; cleanerId?: string; when: IntentWhen | null; q?: string },
  store: IntentStore | null = memoryStore,
  now: number = Date.now(),
): void {
  const clean = shape({ ...intent, v: 1, at: now });
  if (!store || !clean) return;
  try { store.setItem(INTENT_KEY, JSON.stringify(clean)); } catch { /* full or blocked */ }
}

/** Forget it, whatever it held. */
export function clearIntent(store: IntentStore | null = memoryStore): void {
  try { store?.removeItem(INTENT_KEY); } catch { /* blocked */ }
}

/**
 * Read the intent and forget it, in one go: it is acted on once at most. Null
 * when there is none, it is older than `maxAgeMs` (or from the future), or it
 * does not read as one.
 */
export function takeIntent(
  maxAgeMs: number = INTENT_MAX_AGE_MS,
  store: IntentStore | null = memoryStore,
  now: number = Date.now(),
): GuestIntent | null {
  if (!store) return null;
  let raw: string | null = null;
  try { raw = store.getItem(INTENT_KEY); } catch { return null; }
  clearIntent(store);
  if (!raw) return null;
  let parsed: unknown = null;
  try { parsed = JSON.parse(raw); } catch { return null; }
  const it = shape(parsed);
  if (!it) return null;
  const age = now - it.at;
  if (age < 0 || age > maxAgeMs) return null;
  return it;
}

/** Is there an intent waiting (without reading it out)? */
export function hasIntent(store: IntentStore | null = memoryStore): boolean {
  try { return !!store?.getItem(INTENT_KEY); } catch { return false; }
}

/**
 * May the signed-in home read the visitor's intent now (app/home's resume)?
 *  - 'wait': not yet — the role is not known, the providers have not loaded
 *    (an empty list is no answer), or a gate covers the screen (a new account
 *    waits under "verify your email", lib/screenCover);
 *  - 'drop': never — a provider or an admin; an order a visitor started is a
 *    client's (the website's rule), so it is forgotten;
 *  - 'take': read it once, and carry on.
 */
export function resumeGate(s: { role: string | null | undefined; cleanersLoaded: boolean; screenCovered: boolean }): 'wait' | 'drop' | 'take' {
  if (!s.role) return 'wait';
  if (s.role !== 'client') return 'drop';
  if (!s.cleanersLoaded || s.screenCovered) return 'wait';
  return 'take';
}

/** What the signed-in home does with the intent (app/home's actOnIntent carries it out). */
export type ResumeAction =
  /** The booking form on her, at the card's day, hour and length. */
  | { act: 'bookAt'; cleanerId: string }
  /** She is no longer free then: say so (guestResumeTaken) over the list of who is. */
  | { act: 'taken' }
  /** The booking form on her, with no time set (or "not found" when she is gone). */
  | { act: 'book'; cleanerId: string }
  /** The post form, on that calendar day at that start and length. */
  | { act: 'post'; ymd: string; h: number; n: number }
  /** The post form, blank. */
  | { act: 'postNew' }
  /** The urgent form; `preset`: on the card's today or tomorrow, hour and length. */
  | { act: 'urgent'; preset: boolean }
  /** The chat with her (or "not found" when she is gone). */
  | { act: 'chat'; cleanerId: string };

/** The signed-in home as the intent finds it, once the restored day is drawn. */
export interface ResumeView {
  /** The card names a time that can still be booked directly (whenOn && whenPick && !whenLate). */
  bookable: boolean;
  /** The card is on today or tomorrow (an urgent request's day). */
  urgentCard: boolean;
  /** She is on the list for the card's time. */
  inList(id: string): boolean;
  /** Free then with her bookings counted, whatever her reach (whenFreeVerdict — the website's). */
  freeThen(id: string): boolean;
  /** The post form's hours on that calendar day (whenRangeOf); null once the day has gone. */
  boardRange(ymd: string): { lo: number; hi: number } | null;
}

/**
 * Where an intent leads, signed in: a booking at the time the card was on when
 * she is still free then (else a note that she is not), a booking with no time
 * when there is none; a calendar day's post form on its hour if it is still
 * open (else the day's usual start, lib/whenDatePick), a blank one when the day
 * has gone; the urgent form on the card's day; the chat.
 */
export function resumeAction(it: GuestIntent, v: ResumeView): ResumeAction {
  const id = it.cleanerId ?? '';
  if (it.kind === 'book') {
    if (it.when && v.bookable) return v.inList(id) || v.freeThen(id) ? { act: 'bookAt', cleanerId: id } : { act: 'taken' };
    return { act: 'book', cleanerId: id };
  }
  if (it.kind === 'post') {
    const range = it.when && !it.when.urgent ? v.boardRange(it.when.ymd) : null;
    if (!it.when || !range) return { act: 'postNew' };
    const at = it.when.h >= range.lo && it.when.h <= range.hi ? { h: it.when.h, n: it.when.n } : datePickStart(range);
    return { act: 'post', ymd: it.when.ymd, ...at };
  }
  if (it.kind === 'urgent') return { act: 'urgent', preset: !!it.when?.urgent && v.urgentCard };
  return { act: 'chat', cleanerId: id };
}
