/**
 * Keeping a client and a cleaner booking each other through the app (Ofek,
 * 18.11.2026). After a first good cleaning the two could swap numbers and go on
 * privately: nothing in the app asked to book her again, and nobody could see
 * how often a pair stopped after one visit.
 *
 * Shared by the app and the website, byte for byte (scripts/shared-hash.mjs):
 *   shouldOfferRebook — once the client has rated a job, offer to book the
 *                       same cleaner again.
 *   canOrderAgain     — "order again" on the card of a booking that is behind;
 *                       canPostAgain, nobodyTook: of one she called off, and of
 *                       a job nobody took.
 *   pairRetention     — for the admin screen: how many client–cleaner pairs
 *                       came back, and how many stopped after one cleaning.
 *   cleanerLevel      — silver and gold, earned by jobs done through the app.
 */
import { didNotHappen } from './bookingAmount';
import { bookingOrigin, canRepost } from './bookingOrigin';
import { jobOver, startDateOf } from './bookingSlot';

/** Under way right now. */
const UNDER_WAY = ['onway', 'active'];

/** A good review: 4 or 5 stars. 1–2 is a low one (worker/notify.js LOW_REVIEW_MAX_STARS), 3 is neither. */
export const GOOD_STARS = 4;

/** One cleaning, then nothing booked between them for this long: they stopped. */
export const GONE_AFTER_DAYS = 30;

export interface RetentionBooking {
  id?: string;
  status?: string;
  clientUid?: string;
  cleanerId?: string;
  /** Older documents name the cleaner this way. */
  cleanerUid?: string;
  bookingDate?: string;
  startTime?: string;
  finishedAt?: string;
  clientNoShowAt?: string;
  createdAt?: string;
  cleanerRating?: number | null;
}

const cleanerOf = (b: RetentionBooking | null | undefined): string =>
  String(b?.cleanerId || b?.cleanerUid || '');

/** Its start is still ahead. Unreadable counts as ahead — nothing says it is over. */
function slotAhead(b: RetentionBooking, now: Date): boolean {
  const start = startDateOf({ bookingDate: b.bookingDate, startTime: b.startTime || '00:00' });
  return !start || start.getTime() > now.getTime();
}

/**
 * Something booked with her that is still to happen: under way, or confirmed
 * or awaiting an answer with its hour ahead. A request she never answered
 * stays 'pending' after its hour for good (lib/bookingActions leaves those),
 * and must not stand for a next visit.
 */
function bookedAhead(b: RetentionBooking, now: Date): boolean {
  const status = String(b.status);
  if (UNDER_WAY.includes(status)) return true;
  return (status === 'pending' || status === 'confirmed') && slotAhead(b, now);
}

/**
 * Offer "book her again" once the client has rated this job?
 *
 * Only after a good rating (4–5 stars): a client who just gave two stars does
 * not want to be asked. And not while the two already have something booked —
 * a recurring series makes its own next visit, and a client who has booked her
 * again already has no use for the question.
 *
 * `mine` is the client's own bookings, as fresh as their screen holds them.
 */
export function shouldOfferRebook(
  done: RetentionBooking | null | undefined,
  stars: unknown,
  mine: readonly (RetentionBooking | null | undefined)[],
  now: Date = new Date(),
): boolean {
  if (!done || done.status !== 'done') return false;
  if (!(Number(stars) >= GOOD_STARS)) return false;
  const cleaner = cleanerOf(done);
  if (!cleaner) return false;
  return !mine.some((b) => !!b && b.id !== done.id && cleanerOf(b) === cleaner && bookedAhead(b, now));
}

/** A client's booking as its card holds it. */
interface PastCard extends RetentionBooking {
  cancelledBy?: string; repostedFrom?: string; origin?: string; open?: boolean; urgent?: boolean;
  /** Of a job nobody took that he put up for another day: the one it is a copy of (lib/jobNews). */
  againOf?: string;
}

const byOther = (b: PastCard): boolean => b.cancelledBy === 'cleaner' || b.cancelledBy === 'admin';

/**
 * "Order again" on the card of a booking that is over, and of one that was called off
 * (Ofek, 30.12.2026): the same provider, with the form filled from it. Whether she can
 * still be booked is asked by the screen (its useStillBookable).
 *
 * Over as paying and rating have it (lib/bookingSlot jobOver); not one he said never took
 * place. Of a cancelled one whose hour is still ahead there is one thing to do, and it is
 * another: she or the management called it off — somebody else for that hour ("post
 * again"); or it is up again already, as another booking of his (`mine`).
 */
export function canOrderAgain(
  b: PastCard | null | undefined,
  mine: readonly (PastCard | null | undefined)[],
  now: Date = new Date(),
): boolean {
  if (!b?.cleanerId) return false;
  if (b.status !== 'cancelled') return jobOver(b, now) && !didNotHappen(b);
  if (!slotAhead(b, now)) return true;
  if (byOther(b)) return false;
  return !mine.some((x) => !!x && !!b.id && x.repostedFrom === b.id && x.status !== 'cancelled' && x.status !== 'expired');
}

/**
 * "Post it again" / "find me somebody else for that hour" on the card of a booking the
 * provider or the management called off: the client is the one left with nobody. It was on
 * the website's card alone; in the app the window over the home screen offered it once
 * (31.12.2026). Not of one he called off himself, and only while its hour is ahead.
 *
 * Not once it is up again — nor once that copy was given up in turn: the copy's own card
 * offers it now, and waits there for the server's repost of it. Pressed on the first, it
 * wrote beside that repost, the same hour on the board twice (21.12.2026).
 */
export function canPostAgain(
  b: PastCard | null | undefined,
  mine: readonly (PastCard | null | undefined)[],
  now: Date = new Date(),
): boolean {
  if (!b || b.status !== 'cancelled' || !byOther(b) || !canRepost(b)) return false;
  const start = startDateOf(b);
  return !!start && start.getTime() > now.getTime()
    && !mine.some((x) => !!x && !!b.id && x.repostedFrom === b.id && (x.status !== 'cancelled' || byOther(x)));
}

/**
 * A job of his on the board that nobody took before its hour: there is nobody to pay, to
 * rate or to call off, and one thing to do — "order again", the same job for another day
 * (lib/jobNews jobAgainForm; 31.12.2026). Until then only the alert led there.
 */
export function nobodyTook(b: PastCard | null | undefined, now: Date = new Date()): boolean {
  if (!b || b.cleanerId || bookingOrigin(b) === 'urgent') return false;
  if (b.status === 'expired') return true;
  const start = b.status === 'pending' ? startDateOf(b) : null;
  return !!start && start.getTime() <= now.getTime();
}

/**
 * What he put up of it for another day, the last if there are more: from there on it is
 * that one's card to go on from. Not one he called off himself, nor the old copy of one he
 * edited (the new one carries the mark on).
 */
export function putUpAgain<T extends PastCard>(id: string | undefined, mine: readonly (T | null | undefined)[]): T | undefined {
  if (!id) return undefined;
  return mine.filter((x): x is T => !!x && x.againOf === id && !(x.status === 'cancelled' && !byOther(x)))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
}

export interface PairRetention {
  /** Pairs with at least one finished cleaning. */
  pairs: number;
  /** Came back: two cleanings or more, or one with another booked (confirmed, or a request still ahead). */
  repeat: number;
  /** One cleaning, then nothing booked between them for GONE_AFTER_DAYS. */
  gone: number;
  /** Of `gone`: that one cleaning was rated 4–5 stars — the likeliest to have gone on privately. */
  goneHappy: number;
  /** One cleaning, too recent (or undated) to tell yet. */
  tooEarly: number;
}

/** When the cleaning happened, as a time in ms; NaN when nothing says. */
function whenOf(b: RetentionBooking): number {
  const fin = typeof b.finishedAt === 'string' ? Date.parse(b.finishedAt) : NaN;
  if (!Number.isNaN(fin)) return fin;
  if (b.bookingDate) {
    const slot = Date.parse(`${b.bookingDate}T${b.startTime || '00:00'}`);
    if (!Number.isNaN(slot)) return slot;
  }
  return Date.parse(String(b.createdAt || ''));
}

/**
 * How client–cleaner pairs behaved after their first cleaning together.
 *
 * Counted over the bookings handed in — the admin screens hold the latest few
 * hundred, so a pair whose earlier visits fell outside them can look newer than
 * it is. Cancelled and expired bookings say nothing about coming back and are
 * left out, and so is a request whose hour went by unanswered: the client did
 * come back to ask, but nothing came of it. Nor does a cleaning the client said
 * never took place. A confirmed visit counts whatever
 * its date — one the provider never closed most likely happened.
 */
export function pairRetention(
  bookings: readonly (RetentionBooking | null | undefined)[],
  now: Date = new Date(),
): PairRetention {
  const byPair = new Map<string, { done: RetentionBooking[]; live: number }>();
  for (const b of bookings) {
    if (!b || didNotHappen(b)) continue;
    const client = String(b.clientUid || '');
    const cleaner = cleanerOf(b);
    if (!client || !cleaner) continue;
    const status = String(b.status);
    const live = UNDER_WAY.includes(status) || status === 'confirmed'
      || (status === 'pending' && slotAhead(b, now));
    if (status !== 'done' && !live) continue;
    const key = `${client}|${cleaner}`;
    const pair = byPair.get(key) ?? { done: [], live: 0 };
    if (status === 'done') pair.done.push(b);
    else pair.live += 1;
    byPair.set(key, pair);
  }

  const out: PairRetention = { pairs: 0, repeat: 0, gone: 0, goneHappy: 0, tooEarly: 0 };
  const cutoff = now.getTime() - GONE_AFTER_DAYS * 24 * 60 * 60 * 1000;
  for (const pair of byPair.values()) {
    if (pair.done.length === 0) continue;
    out.pairs += 1;
    if (pair.done.length >= 2 || pair.live > 0) { out.repeat += 1; continue; }
    const at = whenOf(pair.done[0]);
    if (Number.isNaN(at) || at > cutoff) { out.tooEarly += 1; continue; }
    out.gone += 1;
    if (Number(pair.done[0].cleanerRating) >= GOOD_STARS) out.goneHappy += 1;
  }
  return out;
}

/** Share of pairs that came back, of those that can be told (0–100), or null with none yet. */
export function repeatRate(r: PairRetention): number | null {
  const known = r.repeat + r.gone;
  return known > 0 ? Math.round((r.repeat / known) * 100) : null;
}

// ── The cleaner's level ──────────────────────────────────────────────────────
// Built from jobs done through the app only (Ofek, 18.11.2026): her rating and
// review count can be written by nobody but a client rating a finished booking
// in the app (firestore.rules isValidRatingUpdate), so a job done privately —
// her own diary included (lib/workDiary) — adds nothing to it. That is the
// point: the level is what a client sees on her card. It does not decide her
// place in the list (24.12.2026, lib/displayOrder).
//
// Four levels, harder to reach (Ofek, 28.11.2026: "15 דירוגים למנקה זהב זה
// כלום, אני רוצה תכנית יותר מאתגרת עם פרסים בהמשך"), and harder again
// (Ofek, 23.12.2026): only cleanings with a good review count — bronze from 30,
// silver over 70, gold over 150. Besides those and the average of all her
// ratings, a level asks for few cancellations on her side and time on the app,
// and it is kept only while the average of the last 90 days still meets its
// bar. Those need her bookings and the dates of her reviews, which a screen
// cannot read for every card it draws — so the notify server works the level
// out (worker/notify.js, daily and after every review) and writes `level` and
// `levelStats` on her profile, and the rules keep both out of her hands.
// A screen only reads them: cleanerLevel never computes a level of its own.

export type Level = 'bronze' | 'silver' | 'gold' | 'platinum';
export type CleanerLevel = Level | null;
export const LEVEL_ORDER: readonly Level[] = ['bronze', 'silver', 'gold', 'platinum'];

/**
 * What each level asks: cleanings through the app with a good review
 * (GOOD_STARS), the average of all her ratings, at most this share of her
 * confirmed jobs cancelled by her, and whole months since she joined. Silver is
 * "over 70" and gold "over 150", so 71 and 151 (LEVEL_OVER, for the words).
 * worker/notify.js keeps the same table (LEVELS there).
 */
export const LEVELS: Record<Level, { good: number; rating: number; cancelPct: number; months: number }> = {
  bronze: { good: 30, rating: 4.5, cancelPct: 5, months: 0 },
  silver: { good: 71, rating: 4.7, cancelPct: 4, months: 3 },
  gold: { good: 151, rating: 4.8, cancelPct: 3, months: 6 },
  platinum: { good: 250, rating: 4.9, cancelPct: 2, months: 12 },
};
/** Asked for as "over N": the table holds N + 1, the text says N. */
const LEVEL_OVER: readonly Level[] = ['silver', 'gold'];

/** The window whose average must still meet the level's bar. */
export const LEVEL_WINDOW_DAYS = 90;
/** Fewer reviews than this in the window say too little to take a level away. */
export const LEVEL_MIN_RECENT = 5;

/** What the server counted for her (levelStats on her profile). */
export interface LevelStats {
  good: number;             // of the rated jobs, those with a good review (GOOD_STARS)
  reviews: number;          // rated jobs through the app, all time
  rating: number;           // their average
  reviews90: number;        // rated in the last 90 days
  rating90: number | null;  // their average; null with none
  jobs: number;             // bookings she confirmed, all time
  cancels: number;          // of those, cancelled by her
  months: number | null;    // whole months since she joined; null when unknown
}

export interface LevelInput {
  /** The profile's id: sample profiles get no level (see cleanerLevel). */
  id?: unknown;
  /** Written by the notify server only. */
  level?: unknown;
  levelStats?: unknown;
  rating?: unknown;
  /** Under any of the spellings the documents carry. */
  reviewCount?: unknown;
  reviewsCount?: unknown;
  reviews?: unknown;
}

const num = (v: unknown, d = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const countOf = (c: LevelInput | null | undefined): number => {
  const n = Number(c?.reviewCount ?? c?.reviewsCount ?? c?.reviews ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};
const isLevel = (v: unknown): v is Level => typeof v === 'string' && (LEVEL_ORDER as readonly string[]).includes(v);

/**
 * Her cancellations as a share of the jobs she confirmed, 0–100, for the text
 * only — rounded UP to a tenth, so a share just over the bar never reads as on it
 * ("up to 4% (now 4%)" for 4.04%). The rule compares the counts themselves.
 */
export function cancelPctOf(s: Pick<LevelStats, 'jobs' | 'cancels'>): number {
  return s.jobs > 0 ? Math.ceil((Math.max(0, s.cancels) / s.jobs) * 1000 - 1e-9) / 10 : 0;
}

/**
 * Within the level's cancellations? Counts, not a rounded share: the server
 * (worker/notify.js levelFromCounts) asks exactly this, so the diary never says
 * "you meet everything" to someone the server will not raise.
 */
const cancelsWithin = (s: Pick<LevelStats, 'jobs' | 'cancels'>, pct: number): boolean =>
  Math.max(0, s.cancels) * 100 <= pct * Math.max(0, s.jobs);

function meets(s: LevelStats, l: Level): boolean {
  const need = LEVELS[l];
  return s.good >= need.good
    && s.rating >= need.rating
    && cancelsWithin(s, need.cancelPct)
    && (s.months ?? 0) >= need.months
    // Kept only while the last 90 days hold up — once there are enough of them
    // to say something: one poor review, or none at all, is no sign of a fall.
    && (s.reviews90 < LEVEL_MIN_RECENT || s.rating90 === null || s.rating90 >= need.rating);
}

/** The level these counts earn — what the server writes as `level`. */
export function levelFromStats(s: LevelStats | null | undefined): CleanerLevel {
  if (!s) return null;
  for (let i = LEVEL_ORDER.length - 1; i >= 0; i--) if (meets(s, LEVEL_ORDER[i])) return LEVEL_ORDER[i];
  return null;
}

/** levelStats as stored, made safe; null when the server has not counted her yet. */
export function statsOf(c: LevelInput | null | undefined): LevelStats | null {
  const v = c?.levelStats;
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const months = o.months == null ? null : Math.max(0, Math.floor(num(o.months)));
  const rating90 = o.rating90 == null ? null : num(o.rating90);
  const reviews = Math.max(0, Math.floor(num(o.reviews)));
  return {
    // Counts written before the server kept `good` (23.12.2026): every rating
    // stands in for it, until the next daily run.
    good: o.good == null ? reviews : Math.max(0, Math.floor(num(o.good))),
    reviews,
    rating: num(o.rating),
    reviews90: Math.max(0, Math.floor(num(o.reviews90))),
    rating90,
    jobs: Math.max(0, Math.floor(num(o.jobs))),
    cancels: Math.max(0, Math.floor(num(o.cancels))),
    months,
  };
}

/** The levels are counted once a night (worker/notify.js updateAllLevels); past this, a night was missed. */
export const LEVELS_LATE_HOURS = 36;
/**
 * For the admin screens: were the levels counted last night? A run the server
 * cut in the middle left no word of it anywhere, and the levels just stood still.
 * How many providers it had counted once and not these 36 hours, out of how many:
 * all of them means the run was cut, one means that one profile. Not the oldest
 * alone, which a single profile that cannot be written would keep late for good.
 * Null when none was counted yet. In Hebrew only, as those screens are.
 */
export function levelsNightLine(users: readonly object[], now: number = Date.now()): { late: number; of: number; text: string } | null {
  let of = 0;
  let late = 0;
  for (const u of users as readonly { role?: unknown; levelStats?: { updatedAt?: unknown } | null }[]) {
    const at = Date.parse(String(u?.levelStats?.updatedAt ?? ''));
    if (u?.role !== 'cleaner' || !Number.isFinite(at)) continue;
    of += 1;
    if (now - at > LEVELS_LATE_HOURS * 3600e3) late += 1;
  }
  if (!of) return null;
  const text = !late ? 'הדרגות של נותני השירות עודכנו הלילה.'
    : late === of ? `הדרגות של נותני השירות לא עודכנו כבר ${LEVELS_LATE_HOURS} שעות: החישוב בלילה לא הגיע לסופו.`
    : `דרגות של נותני שירות: ${late} מתוך ${of} לא עודכנו כבר ${LEVELS_LATE_HOURS} שעות.`;
  return { late, of, text };
}

/** The level her profile shows: the one the server wrote, never one worked out here. */
export function cleanerLevel(c: LevelInput | null | undefined): CleanerLevel {
  // Sample profiles — the website's bot-…, the app's bot_… and its numbered
  // mock list — carry made-up ratings. They get no level: on a test screen
  // nearly every card wore one, and it would rank them above real people.
  const id = c?.id == null ? '' : String(c.id);
  if (/^bot[-_]/.test(id) || /^\d+$/.test(id)) return null;
  return isLevel(c?.level) ? c.level : null;
}

/** For ordering: platinum 4, gold 3, silver 2, bronze 1, none 0. */
export function levelRank(level: CleanerLevel): number {
  return level ? LEVEL_ORDER.indexOf(level) + 1 : 0;
}

/** What the next level still needs; a field is absent when it is already met. */
export interface LevelMissing {
  good?: number;        // more cleanings with a good review
  rating?: number;      // the average it asks for
  cancelPct?: number;   // the most cancellations it allows
  months?: number;      // more months on the app
}

/**
 * Where she stands: her level, the next one and what it still needs. Before the
 * server has counted her, her profile's rating and review count stand in for
 * the counts, and nothing is said about cancellations or months.
 */
export function levelProgress(c: LevelInput | null | undefined): {
  level: CleanerLevel;
  next: Level | null;
  missing: LevelMissing;
  stats: LevelStats;
  counted: boolean;
} {
  const level = cleanerLevel(c);
  const counted = statsOf(c);
  const stats: LevelStats = counted ?? {
    good: countOf(c), reviews: countOf(c), rating: num(c?.rating), reviews90: 0, rating90: null, jobs: 0, cancels: 0, months: null,
  };
  const next = level === 'platinum' ? null : LEVEL_ORDER[levelRank(level)];
  const missing: LevelMissing = {};
  if (next) {
    const need = LEVELS[next];
    if (stats.good < need.good) missing.good = need.good - stats.good;
    const avg = stats.reviews90 >= LEVEL_MIN_RECENT && stats.rating90 !== null ? Math.min(stats.rating, stats.rating90) : stats.rating;
    if (avg < need.rating) missing.rating = need.rating;
    if (counted && !cancelsWithin(stats, need.cancelPct)) missing.cancelPct = need.cancelPct;
    if (counted && stats.months !== null && stats.months < need.months) missing.months = need.months - stats.months;
  }
  return { level, next, missing, stats, counted: !!counted };
}

// ── The level in words, in the seven languages ───────────────────────────────
// Here rather than in each product's translations, so the card, the profile and
// the diary say the same thing on the site and in the app.

type LevelLang = 'he' | 'en' | 'ru' | 'ar' | 'fr' | 'hi' | 'uk';
const LEVEL_TEXT: Record<LevelLang, {
  names: Record<Level, string>;
  /** "at least 30 cleanings", or "over 70 cleanings". */
  count: (n: number, over: boolean) => string;
  explain: (name: string, count: string, r: number, c: number, m: number) => string;
  keep: string;
  forNext: (name: string) => string;
  good: (k: number) => string;
  rating: (r: number) => string;
  cancels: (c: number, now: number) => string;
  months: (k: number) => string;
  top: string;
  pending: (name: string) => string;
}> = {
  he: {
    names: { bronze: 'ברונזה', silver: 'כסף', gold: 'זהב', platinum: 'פלטינה' },
    count: (n, over) => `${over ? 'מעל' : 'לפחות'} ${n} ניקיונות`,
    explain: (name, count, r, c, m) => `דרגת ${name}: ${count} דרך האפליקציה עם ביקורת טובה (4 או 5 כוכבים), ממוצע ${r} ומעלה, עד ${c}% ביטולים${m ? `, ${m} חודשים באפליקציה` : ''}`,
    keep: 'הדרגה נשמרת כל עוד הממוצע של 90 הימים האחרונים עומד ברף שלה.',
    forNext: (name) => `לדרגת ${name} חסר:`,
    good: (k) => (k === 1 ? 'עוד ניקיון אחד עם ביקורת טובה' : `עוד ${k} ניקיונות עם ביקורת טובה`),
    rating: (r) => `ממוצע ${r} ומעלה`,
    cancels: (c, now) => `עד ${c}% ביטולים (עכשיו ${now}%)`,
    months: (k) => (k === 1 ? 'עוד חודש אחד באפליקציה' : `עוד ${k} חודשים באפליקציה`),
    top: 'הגעת לדרגה הגבוהה ביותר',
    pending: (name) => `נראה שעמדת בכל התנאים לדרגת ${name}. הדרגה מתעדכנת פעם ביום.`,
  },
  en: {
    names: { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' },
    count: (n, over) => `${over ? 'more than' : 'at least'} ${n} cleanings`,
    explain: (name, count, r, c, m) => `${name} level: ${count} through the app with a good review (4 or 5 stars), an average of ${r}+, cancellations at ${c}% or less${m ? `, ${m} months on the app` : ''}`,
    keep: 'A level is kept while the average of the last 90 days meets its bar.',
    forNext: (name) => `For ${name}:`,
    good: (k) => `${k} more ${k === 1 ? 'cleaning' : 'cleanings'} with a good review`,
    rating: (r) => `an average of ${r}+`,
    cancels: (c, now) => `cancellations at ${c}% or less (now ${now}%)`,
    months: (k) => `${k} more ${k === 1 ? 'month' : 'months'} on the app`,
    top: "You've reached the top level",
    pending: (name) => `You seem to meet every condition for ${name}. Levels are updated once a day.`,
  },
  ru: {
    names: { bronze: 'Бронза', silver: 'Серебро', gold: 'Золото', platinum: 'Платина' },
    count: (n, over) => `${over ? 'более' : 'не менее'} ${n} уборок`,
    explain: (name, count, r, c, m) => `Уровень «${name}»: ${count} через приложение с хорошим отзывом (4 или 5 звёзд), средняя оценка от ${r}, не более ${c}% отмен${m ? `, ${m} мес. в приложении` : ''}`,
    keep: 'Уровень сохраняется, пока средняя оценка за последние 90 дней соответствует его планке.',
    forNext: (name) => `До уровня «${name}»:`,
    good: (k) => `ещё уборок с хорошим отзывом: ${k}`,
    rating: (r) => `средняя оценка от ${r}`,
    cancels: (c, now) => `не более ${c}% отмен (сейчас ${now}%)`,
    months: (k) => `ещё ${k} мес. в приложении`,
    top: 'Вы достигли высшего уровня',
    pending: (name) => `Похоже, все условия уровня «${name}» выполнены. Уровень обновляется раз в день.`,
  },
  ar: {
    names: { bronze: 'برونزي', silver: 'فضي', gold: 'ذهبي', platinum: 'بلاتيني' },
    count: (n, over) => (over ? `أكثر من ${n} مهمة تنظيف` : `${n} مهمة تنظيف على الأقل`),
    explain: (name, count, r, c, m) => `المستوى ${name}: ${count} عبر التطبيق بتقييم جيد (4 أو 5 نجوم)، بمتوسط ${r} فأكثر، وإلغاءات حتى ${c}%${m ? `، و${m} ${m > 10 ? 'شهرًا' : 'أشهر'} في التطبيق` : ''}`,
    keep: 'يبقى المستوى ما دام متوسط آخر 90 يومًا يبلغ حدّه.',
    forNext: (name) => `للوصول إلى المستوى ${name}:`,
    good: (k) => `مهام تنظيف أخرى بتقييم جيد: ${k}`,
    rating: (r) => `متوسط ${r} فأكثر`,
    cancels: (c, now) => `إلغاءات حتى ${c}% (الآن ${now}%)`,
    months: (k) => (k === 1 ? 'شهر واحد آخر في التطبيق' : k === 2 ? 'شهران آخران في التطبيق' : k > 10 ? `${k} شهرًا آخر في التطبيق` : `${k} أشهر أخرى في التطبيق`),
    top: 'وصلت إلى أعلى مستوى',
    pending: (name) => `يبدو أنك استوفيت كل شروط المستوى ${name}. يُحدَّث المستوى مرة واحدة يوميًا.`,
  },
  fr: {
    names: { bronze: 'Bronze', silver: 'Argent', gold: 'Or', platinum: 'Platine' },
    count: (n, over) => `${over ? 'plus de' : 'au moins'} ${n} ménages`,
    explain: (name, count, r, c, m) => `Niveau ${name} : ${count} via l’application avec un bon avis (4 ou 5 étoiles), une moyenne de ${r} ou plus, ${c} % d’annulations au maximum${m ? `, ${m} mois sur l’application` : ''}`,
    keep: 'Un niveau est conservé tant que la moyenne des 90 derniers jours atteint son seuil.',
    forNext: (name) => `Pour le niveau ${name} :`,
    good: (k) => `encore ${k} ${k === 1 ? 'ménage' : 'ménages'} avec un bon avis`,
    rating: (r) => `une moyenne d’au moins ${r}`,
    cancels: (c, now) => `${c} % d’annulations au maximum (actuellement ${now} %)`,
    months: (k) => `encore ${k} mois sur l’application`,
    top: 'Vous avez atteint le niveau le plus élevé',
    pending: (name) => `Vous semblez remplir toutes les conditions du niveau ${name}. Le niveau est mis à jour une fois par jour.`,
  },
  hi: {
    names: { bronze: 'कांस्य', silver: 'रजत', gold: 'स्वर्ण', platinum: 'प्लैटिनम' },
    count: (n, over) => (over ? `${n} से ज़्यादा सफ़ाई के काम` : `कम से कम ${n} सफ़ाई के काम`),
    explain: (name, count, r, c, m) => `${name} स्तर: ऐप से ${count}, अच्छी समीक्षा (4 या 5 स्टार) के साथ, औसत ${r} या अधिक, अधिकतम ${c}% रद्दीकरण${m ? `, ऐप पर ${m} महीने` : ''}`,
    keep: 'स्तर तब तक बना रहता है जब तक पिछले 90 दिनों का औसत उसकी सीमा पर रहता है।',
    forNext: (name) => `${name} के लिए:`,
    good: (k) => (k === 1 ? 'अच्छी समीक्षा वाला 1 और सफ़ाई का काम' : `अच्छी समीक्षा वाले ${k} और सफ़ाई के काम`),
    rating: (r) => `औसत ${r} या अधिक`,
    cancels: (c, now) => `अधिकतम ${c}% रद्दीकरण (अभी ${now}%)`,
    months: (k) => `ऐप पर ${k} और ${k === 1 ? 'महीना' : 'महीने'}`,
    top: 'आप सबसे ऊँचे स्तर पर हैं',
    pending: (name) => `लगता है आपने ${name} की सभी शर्तें पूरी कर ली हैं। स्तर दिन में एक बार अपडेट होता है।`,
  },
  uk: {
    names: { bronze: 'Бронза', silver: 'Срібло', gold: 'Золото', platinum: 'Платина' },
    count: (n, over) => `${over ? 'понад' : 'щонайменше'} ${n} прибирань`,
    explain: (name, count, r, c, m) => `Рівень «${name}»: ${count} через застосунок з добрим відгуком (4 або 5 зірок), середня оцінка від ${r}, не більше ${c}% скасувань${m ? `, ${m} міс. у застосунку` : ''}`,
    keep: 'Рівень зберігається, поки середня оцінка за останні 90 днів відповідає його планці.',
    forNext: (name) => `До рівня «${name}»:`,
    good: (k) => `ще прибирань з добрим відгуком: ${k}`,
    rating: (r) => `середня оцінка від ${r}`,
    cancels: (c, now) => `не більше ${c}% скасувань (зараз ${now}%)`,
    months: (k) => `ще ${k} міс. у застосунку`,
    top: 'Ви досягли найвищого рівня',
    pending: (name) => `Схоже, усі умови рівня «${name}» виконано. Рівень оновлюється раз на день.`,
  },
};
const textOf = (lang: string) =>
  (Object.prototype.hasOwnProperty.call(LEVEL_TEXT, lang) ? LEVEL_TEXT[lang as LevelLang] : LEVEL_TEXT.he);

/** The badge's colours, the same on the card in both products. */
export const LEVEL_COLORS: Record<Level, { fg: string; bg: string }> = {
  bronze: { fg: '#7C2D12', bg: '#FFEDD5' },
  silver: { fg: '#334155', bg: '#E2E8F0' },
  gold: { fg: '#92400E', bg: '#FEF3C7' },
  platinum: { fg: '#1E3A8A', bg: '#E0E7FF' },
};

/** The level's name in `lang`. */
export function levelName(level: Level, lang: string): string {
  return textOf(lang).names[level];
}

/** What the level asks, in one sentence, and the 90-day rule after it. */
export function levelExplain(level: Level, lang: string): string {
  const T = textOf(lang);
  const need = LEVELS[level];
  const over = LEVEL_OVER.includes(level);
  return `${T.explain(T.names[level], T.count(over ? need.good - 1 : need.good, over), need.rating, need.cancelPct, need.months)}. ${T.keep}`;
}

/** The diary's lines: the next level's name, then what it still needs (or that it is on its way). Empty at the top. */
export function levelNeedsText(p: ReturnType<typeof levelProgress>, lang: string): { head: string; lines: string[] } {
  const T = textOf(lang);
  if (!p.next) return { head: T.top, lines: [] };
  const lines: string[] = [];
  if (p.missing.good) lines.push(T.good(p.missing.good));
  if (p.missing.rating) lines.push(T.rating(p.missing.rating));
  if (p.missing.cancelPct !== undefined) lines.push(T.cancels(p.missing.cancelPct, cancelPctOf(p.stats)));
  if (p.missing.months) lines.push(T.months(p.missing.months));
  // Nothing missing yet no level: the server counts once a day. One sentence,
  // as at the top — under "missing for silver:" it would read as a contradiction.
  if (!lines.length) return { head: T.pending(T.names[p.next]), lines: [] };
  return { head: T.forNext(T.names[p.next]), lines };
}
