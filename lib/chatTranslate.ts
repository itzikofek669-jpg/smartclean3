/**
 * Chat translation — shared byte-for-byte by the app (lib/chatTranslate.ts)
 * and the website (src/lib/chatTranslate.ts).
 *
 * A message the other side wrote is shown in the reader's language when it is
 * written in another alphabet than that language's: Hebrew for a reader in
 * Russian, Arabic for a reader in Hebrew. Same-alphabet pairs
 * (English and French, Russian and Ukrainian) are not guessed at: most of what
 * reaches a reader in her own alphabet is in her own language, and a call for
 * every message of every Hebrew chat would spend the day's free allocation to
 * change nothing.
 *
 * The notification server translates (worker/notify.js, POST /translate), with
 * Cloudflare Workers AI, in its free daily allocation. It is given the chat and
 * the message, never text: it reads the message itself, from a chat the caller
 * is in. The result is kept on the device that asked — the server keeps no copy
 * of anyone's words.
 *
 * The text does go to an AI service (Cloudflare's), so it is on its own only
 * after the reader agreed, once (autoTranslate, in the private half of the
 * profile): until then each foreign message offers a translation, and that tap
 * asks (20.12.2026).
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

export const TRANSLATE_LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'] as const;

type Script = 'hebrew' | 'latin' | 'cyrillic' | 'arabic' | 'devanagari';

const SCRIPT_OF: Record<string, Script> = {
  he: 'hebrew', en: 'latin', fr: 'latin', ru: 'cyrillic', uk: 'cyrillic', ar: 'arabic', hi: 'devanagari',
};

// Letters only: digits, emoji, punctuation and Hebrew vowel points say nothing
// about the language. Hindi's vowel signs do count: without them "हाँ" (yes)
// is one letter.
const WORDS: [Script, RegExp][] = [
  ['hebrew', /[\u05D0-\u05EA]+/g],
  ['arabic', /[\u0620-\u064A\u0671-\u06D3]+/g],
  ['cyrillic', /[\u0400-\u04FF]+/g],
  ['devanagari', /[\u0900-\u0963]+/g],
  ['latin', /[A-Za-z\u00C0-\u024F]+/g],
];

// Links and mail addresses are in Latin letters in every language: a short
// Hebrew line with a Waze link is still Hebrew.
const NOT_WORDS = /\S+@\S+|(?:https?:\/\/|www\.)\S+|[\w-]+(?:\.[\w-]+)+\/\S*/gi;

// No word and no address worth reading is longer. Without this a message of
// 4,000 letters and no space took the pattern above a tenth of a second, in
// every chat that holds it (review 20.12.2026).
const LONGEST_WORD = 200;

// A door code or a Wi-Fi password: "A1B2C3" is not three English words. An hour
// and a floor are: "3pm works, תודה" is for translating.
const CODE = /(?!\d+(?:st|nd|rd|th|am|pm)\b)[\w-]*\d[\w-]*/gi;

// Vowel points, maqaf, quotes and apostrophes: inside a word, not between two.
const INSIDE = /[\u0591-\u05C7\u064B-\u065F\u0670'’`"״׳]/g;

/**
 * Whether a message is shown translated to a reader of `lang`. By words, not
 * letters: Hebrew and Arabic words are short, and every language writes names
 * and brands in Latin letters, so "שלחתי ב-PayBox" was English to a reader in
 * English and was never offered (review 20.12.2026).
 */
export function wantsTranslation(text: unknown, lang: string): boolean {
  const own = SCRIPT_OF[lang];
  if (!own || typeof text !== 'string') return false;
  let line = text.split(/\s+/).filter((w) => w.length <= LONGEST_WORD).join(' ').replace(NOT_WORDS, ' ').replace(INSIDE, '');
  // Only beside words in her own letters: "5pm ok?" alone is English.
  if (own !== 'latin' && WORDS.some(([script, re]) => script === own && line.search(re) >= 0)) line = line.replace(CODE, ' ');
  let letters = 0;
  let words = 0;
  let mine = 0;
  // Words that are neither hers nor Latin: nobody writes those in passing.
  let strange = 0;
  let strangeLetters = 0;
  let latin = 0;
  for (const [script, re] of WORDS) {
    const found = line.match(re) ?? [];
    const n = found.join('').length;
    letters += n;
    words += found.length;
    if (script === 'latin') latin = n;
    if (script === own) mine = found.length;
    else if (script !== 'latin') { strange += found.length; strangeLetters += n; }
  }
  // Two Latin letters are "ok" or a unit, in any language; two in another
  // alphabet are a whole answer — "לא", "כן", "да", "لا" (review 20.12.2026).
  if (letters < (latin === letters ? 3 : 2)) return false;
  // One whole word she cannot read is enough: "Ring the bell of כהן please"
  // is missing the word that matters.
  return mine < words / 2 || strangeLetters >= 3 || (strangeLetters >= 2 && strange >= words / 3);
}

/** POST to the server's /translate: its status and JSON body. `check` asks only whether it translates at all. */
export type TranslatePost = (body: { chatId: string; messageId: string; lang: string } | { check: true }) =>
  Promise<{ status: number; data: unknown }>;

/** Where a device keeps its translations: one string (localStorage, AsyncStorage). */
export interface TranslatorStore {
  load: () => Promise<string | null>;
  save: (value: string) => Promise<void>;
}

/**
 * How a message on screen stands: on its way; tried and tried, and the line or
 * the server is down; or none to be had — declined, or no more today.
 */
export type TranslationState = 'waiting' | 'failed' | 'none';

/**
 * What the screens hold on to. A message that should be translated is followed
 * for as long as it is on screen, and everything else happens here: asking,
 * asking again after a fault, waiting out a pause. Reads are plain values, told
 * of by `subscribe`.
 */
export interface Translator {
  subscribe: (listener: () => void) => () => void;
  /** The translation, when this device has it. */
  look: (chatId: string, messageId: string, lang: string) => string | null;
  state: (chatId: string, messageId: string, lang: string) => TranslationState;
  /** This message is on screen and wanted; returns how to let go of it. */
  follow: (chatId: string, messageId: string, lang: string) => () => void;
  /** The reader asks for it now, whatever was tried before. */
  again: (chatId: string, messageId: string, lang: string) => void;
  /** Whether the server translates at all: nothing is offered that will not come. */
  isOn: () => boolean;
  /** Somebody on screen depends on isOn(); returns how to let go. */
  needOn: () => () => void;
  /** Sign-out, by whatever way: nothing of this account's chats stays on the device. */
  forget: () => Promise<void>;
}

/** Translated on their own when a chat opens: its last this many. An older one is a tap away. */
export const TRANSLATE_LAST = 40;

/** How much a device keeps, the least lately shown go first: so many, and so many letters (Android reads back 2 MB at most). */
const KEEP = 800;
const KEEP_LETTERS = 300_000;
/** Requests at once. */
const AT_ONCE = 4;
/** After a dropped line or a server fault: again this much later, and every last one of these from then on. */
const AGAIN_AFTER_MS = [4_000, 20_000, 60_000, 5 * 60_000];
/** So many faults, and the reader is told it did not work. */
const FAILED_AFTER = 3;
/** The server translates nothing (no key, no credit, an older one): not asked again for this long. */
const OFF_MS = 30 * 60_000;
/** The day's ceiling is reached: not asked again for this long. */
const LIMIT_MS = 60 * 60_000;

/**
 * The kept translations as one string, least lately shown first, within what a
 * device keeps. The map given stays whole: cut down here, a message still on
 * screen was asked for, and paid for, again (review 20.12.2026).
 */
export function packTranslations(all: ReadonlyMap<string, string>): string {
  const kept = new Map(all);
  let letters = 0;
  for (const [k, v] of kept) letters += k.length + v.length;
  for (const [k, v] of kept) {
    if (kept.size <= KEEP && letters <= KEEP_LETTERS) break;
    kept.delete(k);
    letters -= k.length + v.length;
  }
  return JSON.stringify(Object.fromEntries(kept));
}

export function unpackTranslations(raw: string | null): Map<string, string> {
  const m = new Map<string, string>();
  try {
    const obj: unknown = raw ? JSON.parse(raw) : null;
    if (obj && typeof obj === 'object') {
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) if (typeof v === 'string') m.set(k, v);
    }
  } catch { /* a damaged store starts empty */ }
  return m;
}

/** A message on screen. */
interface Row {
  key: string;
  chatId: string;
  messageId: string;
  lang: string;
  /** Rows of the screen that show it. */
  held: number;
  faults: number;
  /** Not asked before this. */
  after: number;
  /** Was let off its wait once, when another message got through. */
  hurried: boolean;
}

/** A clock a test can turn. */
export interface TranslatorClock {
  now: () => number;
  /** Run `f` in `ms`; returns how to call it off. */
  later: (f: () => void, ms: number) => () => void;
}

const realClock: TranslatorClock = {
  now: () => Date.now(),
  later: (f, ms) => { const id = setTimeout(f, ms); return () => clearTimeout(id); },
};

export function createTranslator(post: TranslatePost, store?: TranslatorStore, clock: TranslatorClock = realClock): Translator {
  // Raised by forget(): whatever was asked for before it belongs to an account
  // that is gone from this device, and is neither kept nor shown.
  let epoch = 0;
  let kept: Map<string, string> | null = null;
  // Messages the server gave its last word on: not asked again before the next start.
  const refused = new Set<string>();
  // On screen now, in the order they came; the newest are asked for first.
  const rows = new Map<string, Row>();
  let asking = new Set<string>();
  let pausedUntil = 0;
  let on = false;
  let onNeeded = 0;
  let checking = false;
  let checkFaults = 0;
  let checkAfter = 0;
  let cancelTimer: (() => void) | null = null;
  let timerAt = Infinity;

  const listeners = new Set<() => void>();
  const tell = () => { for (const f of [...listeners]) f(); };
  const paused = () => clock.now() < pausedUntil;
  const keyOf = (chatId: string, messageId: string, lang: string) => `${chatId}/${messageId}:${lang}`;
  const backoff = (faults: number) => AGAIN_AFTER_MS[Math.min(faults, AGAIN_AFTER_MS.length) - 1] ?? 0;

  // One save after the other, each writing what is kept when its turn comes: an
  // older one can never land on top of a sign-out's. One waiting is enough.
  let saving: Promise<void> = Promise.resolve();
  let queued: Promise<void> | null = null;
  const save = (): Promise<void> => {
    queued ??= saving = saving.then(async () => {
      queued = null;
      try { await store?.save(packTranslations(kept ?? new Map())); } catch { /* kept for this session only */ }
    });
    return queued;
  };

  /** To the young end of what is kept. */
  const keep = (key: string, text: string) => { kept?.delete(key); kept?.set(key, text); };

  /** A whole-server answer: it translates nothing now, or no more today. */
  const pausesOn = (r: { status: number; data: unknown }): boolean => {
    const error = (r.data as { error?: unknown } | null)?.error;
    // Only the server's own word. A bare 503 is Cloudflare's page for one
    // request that ran too long, and it used to switch translation off until
    // the app was opened again (review 20.12.2026).
    if ((r.status === 503 && error === 'translation off') || (r.status === 404 && error === 'unknown route')) {
      pausedUntil = clock.now() + OFF_MS;
      on = false;
      return true;
    }
    if (r.status === 429) {
      pausedUntil = clock.now() + LIMIT_MS;
      return true;
    }
    return false;
  };

  const answer = (row: Row, r: { status: number; data: unknown } | null) => {
    if (r) {
      if (pausesOn(r)) return;
      const text = (r.data as { text?: unknown } | null)?.text;
      if (r.status === 200 && typeof text === 'string' && text.trim()) {
        keep(row.key, text);
        void save();
        // The line is back: whoever waits out a fault need not. Once each: one
        // message that always fails is not tried again with every other.
        for (const other of rows.values()) {
          if (other.faults > 0 && !other.hurried) { other.after = 0; other.hurried = true; }
        }
        return;
      }
      // Its last word, unless it is about the moment: a session being renewed,
      // or a yes given here that has not reached the server yet.
      const passing = r.status >= 500 || r.status === 401 || (r.data as { error?: unknown } | null)?.error === 'not agreed';
      if (!passing) { refused.add(row.key); return; }
    }
    row.faults += 1;
    row.after = clock.now() + backoff(row.faults);
  };

  const ask = async (row: Row) => {
    const at = epoch;
    asking.add(row.key);
    let r: { status: number; data: unknown } | null = null;
    try { r = await post({ chatId: row.chatId, messageId: row.messageId, lang: row.lang }); } catch { /* a dropped line */ }
    if (at !== epoch) return;
    asking.delete(row.key);
    answer(row, r);
    tell();
    pump();
  };

  const check = async () => {
    const at = epoch;
    checking = true;
    let r: { status: number; data: unknown } | null = null;
    try { r = await post({ check: true }); } catch { /* a dropped line */ }
    if (at !== epoch) return;
    checking = false;
    if (!r || !pausesOn(r)) {
      on = r?.status === 200 && (r.data as { on?: unknown } | null)?.on === true;
      checkFaults = on ? 0 : checkFaults + 1;
      checkAfter = clock.now() + backoff(checkFaults);
    }
    tell();
    pump();
  };

  /** Wake up in `ms`, or earlier if something else asked for that. */
  const wakeIn = (ms: number) => {
    const at = clock.now() + ms;
    if (cancelTimer && timerAt <= at) return;
    cancelTimer?.();
    timerAt = at;
    cancelTimer = clock.later(() => { cancelTimer = null; timerAt = Infinity; tell(); pump(); }, ms);
  };

  /** Ask for whatever is due, and see to it that this runs again when the next is. */
  function pump(): void {
    if (!kept || (!rows.size && !onNeeded)) return;
    const t = clock.now();
    const open = [...rows.values()].filter((r) => !kept?.has(r.key) && !refused.has(r.key) && !asking.has(r.key));
    if (!open.length && !(onNeeded && !on)) return;
    if (t < pausedUntil) { wakeIn(pausedUntil - t); return; }
    if (onNeeded && !on && !checking) {
      if (checkAfter <= t) void check();
      else wakeIn(checkAfter - t);
    }
    // From the end: a list comes from its oldest message to its newest, and the
    // newest are the ones on screen.
    for (const row of open.reverse()) {
      if (row.after > t) { wakeIn(row.after - t); continue; }
      if (asking.size < AT_ONCE) void ask(row);
    }
  }
  // After everything that asks at the same moment has asked.
  let starting = false;
  const start = () => {
    if (starting) return;
    starting = true;
    setTimeout(() => { starting = false; pump(); }, 0);
  };

  // Read now, so the first chat opened finds what is already here.
  void (async () => {
    const at = epoch;
    let raw: string | null = null;
    try { raw = store ? await store.load() : null; } catch { /* starts empty */ }
    if (at !== epoch) return;
    kept = unpackTranslations(raw);
    tell();
    pump();
  })();

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    look: (chatId, messageId, lang) => kept?.get(keyOf(chatId, messageId, lang)) ?? null,
    state(chatId, messageId, lang) {
      const key = keyOf(chatId, messageId, lang);
      if (refused.has(key) || paused()) return 'none';
      return (rows.get(key)?.faults ?? 0) >= FAILED_AFTER ? 'failed' : 'waiting';
    },
    follow(chatId, messageId, lang) {
      if (!(TRANSLATE_LANGS as readonly string[]).includes(lang)) return () => {};
      const key = keyOf(chatId, messageId, lang);
      // Shown again: among the last to go when there are too many.
      const have = kept?.get(key);
      if (have !== undefined) keep(key, have);
      const row = rows.get(key) ?? { key, chatId, messageId, lang, held: 0, faults: 0, after: 0, hurried: false };
      rows.set(key, row);
      row.held += 1;
      start();
      let mine = true;
      return () => {
        if (!mine) return;
        mine = false;
        row.held -= 1;
        // The chat is closed: whatever was not sent yet is never sent.
        if (row.held === 0 && rows.get(key) === row) rows.delete(key);
      };
    },
    again(chatId, messageId, lang) {
      const key = keyOf(chatId, messageId, lang);
      refused.delete(key);
      const row = rows.get(key);
      if (row) {
        row.faults = 0;
        row.after = 0;
        rows.delete(key);
        rows.set(key, row);
      }
      tell();
      start();
    },
    isOn: () => on && !paused(),
    needOn() {
      onNeeded += 1;
      start();
      let mine = true;
      return () => { if (mine) { mine = false; onNeeded -= 1; } };
    },
    async forget() {
      epoch += 1;
      kept = new Map();
      refused.clear();
      rows.clear();
      asking = new Set();
      pausedUntil = 0;
      on = false;
      checking = false;
      checkFaults = 0;
      checkAfter = 0;
      tell();
      await save();
    },
  };
}

/** The line under an incoming message: what it says, and what a tap on it does. */
export type TranslationNote =
  /** Not agreed yet: the tap asks (each product in its own dialog). */
  | 'ask'
  /** An older message, or one that failed: the tap translates it. */
  | 'translate'
  | 'waiting'
  /** No translation to be had now. */
  | 'none'
  /** Translated; the tap shows the original. */
  | 'translated'
  /** The original of a translated one; the tap goes back. */
  | 'original';

/**
 * One incoming message: the text to show, and the line under it (null: none).
 *
 * `agreed`: whether the reader agreed to automatic translation; undefined
 * while that is not known yet — nothing is sent and nothing offered.
 * `recent`: among the last TRANSLATE_LAST of its chat when it came on screen.
 */
export function useAutoTranslation(
  translator: Translator, chatId: string, messageId: string, text: string, lang: string,
  agreed: boolean | undefined, recent: boolean,
): { shown: string; note: TranslationNote | null; press: () => void } {
  const foreign = !!chatId && !!messageId && wantsTranslation(text, lang);
  const wanted = foreign && agreed === true;
  const askable = foreign && agreed === false;
  const key = `${chatId}/${messageId}:${lang}`;
  // As it was when it came: messages that follow push it further up, and a
  // translation under the reader's eyes must not go away for that.
  const [onItsOwn] = useState(recent);
  const [tapped, setTapped] = useState('');
  const [original, setOriginal] = useState(false);
  const got = useSyncExternalStore(translator.subscribe, () => (wanted ? translator.look(chatId, messageId, lang) : null));
  const asks = wanted && (onItsOwn || tapped === key || got !== null);
  const state = useSyncExternalStore(translator.subscribe, () => (asks ? translator.state(chatId, messageId, lang) : null));
  const on = useSyncExternalStore(translator.subscribe, () => askable && translator.isOn());
  useEffect(() => (asks ? translator.follow(chatId, messageId, lang) : undefined), [translator, chatId, messageId, lang, asks]);
  useEffect(() => (askable ? translator.needOn() : undefined), [translator, askable]);

  if (got !== null) {
    // The same words: it was hers already.
    if (got.trim() === text.trim()) return { shown: text, note: null, press: () => {} };
    return { shown: original ? text : got, note: original ? 'original' : 'translated', press: () => setOriginal((o) => !o) };
  }
  const note = wanted
    ? (state === null || state === 'failed' ? 'translate' : state)
    : askable && on ? 'ask' : null;
  return {
    shown: text,
    note,
    press: () => { if (note === 'translate') { setTapped(key); translator.again(chatId, messageId, lang); } },
  };
}
