/**
 * What a visitor was about to do when the app asked them to sign in (Ofek,
 * 22.12.2026: a visitor browses like on the website, and the sign-up ask
 * appears only when they go to order). The app's port of the website's
 * src/lib/guestIntent.ts — the same shape and the same checks — kept in this
 * process's memory instead of the tab's sessionStorage, never anything personal.
 * A kind, a provider's id, the day, hour and length chosen on the "when" card,
 * and the search text. After sign-in or sign-up the home screen reads it once
 * and carries on from there: the booking form on that provider at that time, the
 * urgent form, the post form or the chat.
 *
 * Half an hour, and only while the app runs — until there is an account it waits
 * for. The mail that confirms the address is read in another app, and this one may
 * be closed meanwhile: from the sign-up on it is good for a day (signUpMade), and a
 * copy goes on the device (keepIntent), with the account it waits for and without
 * the search text, which can be a street. The sign-up form may stay open longer
 * than the half hour (`signUp`), and that is for the account made in it alone:
 * whoever only signs in from it, hours later, may be somebody else. The next start of the
 * app brings it back to memory for that account alone (recallIntent). Signing
 * out, another account, a provider or an admin, and going back to browsing put
 * an end to both.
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

/**
 * The "when" card's choice: today/tomorrow (`urgent`) or a calendar day, its start hour and
 * length. `picked`: he pressed the length himself. Without it `n` is only what the card showed
 * a visitor, whose home nobody knew: it came back as if pressed, and a client of four rooms
 * was asked for two hours (30.12.2026). An order kept before that has no such word: not pressed.
 */
export interface IntentWhen { urgent: boolean; ymd: string; h: number; n: number; picked?: true }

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
  /** The sign-up form was opened for it: good for a day for the account made there (signUpMade). */
  signUp?: true;
}

export const INTENT_KEY = 'amclean.intent';
/** Older than this, it is not what the person is doing any more. */
export const INTENT_MAX_AGE_MS = 30 * 60_000;
/** Once a sign-up began: the time to read a mail. */
export const SIGNUP_MAX_AGE_MS = 24 * 60 * 60_000;

// This process only: the app's "same tab".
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
      when = { urgent: w.urgent === true, ymd: w.ymd, h, n, ...(w.picked === true ? { picked: true } : {}) };
    }
  }
  const out: GuestIntent = { v: 1, kind: o.kind as IntentKind, when, at };
  if (typeof o.cleanerId === 'string' && ID.test(o.cleanerId)) out.cleanerId = o.cleanerId;
  if (typeof o.q === 'string' && o.q.trim()) out.q = o.q.trim().slice(0, 120);
  if (o.signUp === true) out.signUp = true;
  // A booking or a chat with nobody named is nothing to carry on with.
  if ((out.kind === 'book' || out.kind === 'chat') && !out.cleanerId) return null;
  return out;
}

/** The device's own store, as expo-secure-store answers: late, and sometimes not at all. */
export interface DeviceStore {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

/** Longer than this for one answer of the device, and it is left for another start. */
export const DEVICE_WAIT_MS = 1000;

// Goes up with every change here: an answer of the device from before it is not put back.
let turn = 0;

let device: DeviceStore | null = null;
// Read as the app loads, beside its fonts and settings: the first screen of whoever is
// signed in waits for this answer, and stood for a slow device to give it (30.12.2026).
let ahead: { turn: number; raw: Promise<string | null | undefined> } | null = null;
/** Where the copy lives: app/_layout gives the device's, once, and what is there is read at once. None (a test, a device without one): memory alone. */
export function keepIntentsOn(store: DeviceStore | null): void {
  device = store;
  ahead = store ? { turn, raw: onDevice((d) => d.getItemAsync(INTENT_KEY)) } : null;
}

// One at a time and in the order asked: a copy still being written when its owner
// signs out would land after it was wiped. One that never answers holds nobody up.
let line: Promise<unknown> = Promise.resolve();
function onDevice<R>(work: (d: DeviceStore) => Promise<R>): Promise<R | undefined> {
  const d = device;
  if (!d) return Promise.resolve(undefined);
  const mine = line.then(() => new Promise<R | undefined>((done) => {
    const tm = setTimeout(() => done(undefined), DEVICE_WAIT_MS);
    const end = (v?: R) => { clearTimeout(tm); done(v); };
    try { work(d).then(end, () => end()); } catch { end(); }
  }));
  line = mine;
  return mine;
}

/** Remember what the visitor was about to do. Never throws. */
export function saveIntent(
  intent: { kind: IntentKind; cleanerId?: string; when: IntentWhen | null; q?: string },
  store: IntentStore | null = memoryStore,
  now: number = Date.now(),
): void {
  const clean = shape({ ...intent, v: 1, at: now });
  if (!store || !clean) return;
  turn++;
  try { store.setItem(INTENT_KEY, JSON.stringify(clean)); } catch { /* full or blocked */ }
}

/** Forget it, whatever it held: here, and the copy on the device. */
export function clearIntent(store: IntentStore | null = memoryStore): void {
  turn++;
  try { store?.removeItem(INTENT_KEY); } catch { /* blocked */ }
  void onDevice((d) => d.deleteItemAsync(INTENT_KEY));
}

/**
 * What was stored, and the account it waits for (once kept for one), when it is
 * still good at `now`: for that account a day; for nobody yet `maxAgeMs`, or a day
 * too when the account was `made` in the sign-up form it waited under.
 */
function good(raw: string | null | undefined, now: number, maxAgeMs: number, made = false): { it: GuestIntent; uid?: string } | null {
  if (!raw) return null;
  let o: unknown = null;
  try { o = JSON.parse(raw); } catch { return null; }
  const it = shape(o);
  if (!it) return null;
  const age = now - it.at;
  const uid = (o as { uid?: unknown }).uid;
  const owned = typeof uid === 'string' && !!uid;
  if (age < 0 || age > (owned || (made && it.signUp) ? SIGNUP_MAX_AGE_MS : maxAgeMs)) return null;
  return { it, ...(owned ? { uid } : {}) };
}
function held(store: IntentStore | null): string | null {
  try { return store?.getItem(INTENT_KEY) ?? null; } catch { return null; }
}

/**
 * Read the intent and forget it, in one go: it is acted on once at most. Null
 * when there is none, it is older than `maxAgeMs` (a day once it waits for an
 * account; or it is from the future), or it does not read as one.
 */
export function takeIntent(
  maxAgeMs: number = INTENT_MAX_AGE_MS,
  store: IntentStore | null = memoryStore,
  now: number = Date.now(),
): GuestIntent | null {
  const raw = held(store);
  turn++;
  // Nothing here: a copy the device did not hand over in time stays for the next start.
  if (!raw) return null;
  clearIntent(store);
  return good(raw, now, maxAgeMs)?.it ?? null;
}

/** Is there an intent waiting (without reading it out)? */
export function hasIntent(store: IntentStore | null = memoryStore): boolean {
  return !!held(store);
}

/** The sign-up form is open: an order still held waits for the account made in it, a day from when it was asked for. */
export function signUpBegan(store: IntentStore | null = memoryStore, now: number = Date.now()): void {
  const g = good(held(store), now, INTENT_MAX_AGE_MS);
  if (!g || g.it.signUp) return;
  try { store?.setItem(INTENT_KEY, JSON.stringify({ ...g.it, signUp: true })); } catch { /* full or blocked */ }
}

/**
 * Somebody whose mail is still to be read stands at the door: a copy of the order
 * goes on the device, for that account alone. Nothing waits for it.
 */
export function keepIntent(uid: string, store: IntentStore | null = memoryStore, now: number = Date.now(), made = false): void {
  const g = good(held(store), now, INTENT_MAX_AGE_MS, made);
  if (!g || !uid || g.uid === uid) return;
  turn++;
  const { q, ...rest } = { ...g.it, signUp: true, uid };
  try { store?.setItem(INTENT_KEY, JSON.stringify({ ...rest, ...(q ? { q } : {}) })); } catch { /* full or blocked */ }
  void onDevice((d) => d.setItemAsync(INTENT_KEY, JSON.stringify(rest)));
}

/** The account was made here, in the sign-up form the order waited under: theirs, however long the form was open. */
export function signUpMade(uid: string, store: IntentStore | null = memoryStore, now: number = Date.now()): void {
  keepIntent(uid, store, now, true);
}

/**
 * Someone is signed in. An order that waits for another account is gone, here and
 * on the device; their own copy comes back to memory, unless something newer is
 * there. app/_layout waits for this before the first screen: the home screen asks
 * once, as it opens.
 */
export async function recallIntent(uid: string, store: IntentStore | null = memoryStore, now: () => number = Date.now): Promise<void> {
  const here = good(held(store), now(), INTENT_MAX_AGE_MS);
  if (here?.uid && here.uid !== uid) { clearIntent(store); return; }
  const at = turn;
  // What was read as the app loaded, once, and only if nothing has changed since.
  const first = ahead?.turn === at ? ahead.raw : null;
  ahead = null;
  const raw = await (first ?? onDevice((d) => d.getItemAsync(INTENT_KEY)));
  if (!raw || at !== turn) return;
  const kept = good(raw, now(), INTENT_MAX_AGE_MS);
  if (kept?.uid !== uid) { void onDevice((d) => d.deleteItemAsync(INTENT_KEY)); return; }
  if (good(held(store), now(), INTENT_MAX_AGE_MS)) return;
  try { store?.setItem(INTENT_KEY, raw); } catch { /* full or blocked */ }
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
