/**
 * The cleaner's work diary (Ofek, 18.11.2026): her jobs through the app and the
 * hours she blocks herself, in one list by day, with what the coming week holds.
 *
 * A block ("חסימת שעות", Ofek 9.12.2026 — it was "עבודה פרטית", a private job
 * with its client's name, phone, address and price) is only a date, an hour, a
 * length and how it repeats. Blocks live at users/{uid}/diary/{id}, readable and
 * writable by her alone (firestore.rules, diaryEntrySane). Their hours go into
 * the busySlots she publishes, so no client is let book her into them. Entries
 * written before 9.12 may still hold the client fields; they are kept, read as
 * they are, and never asked for; a new block is stored with DIARY_BLOCK_NAME.
 * Blocks earn no rating and no level: those come from jobs done through the
 * app only (lib/retention cleanerLevel).
 *
 * A block may carry one short line of her own (Ofek, 21.12.2026 — "שורה קטנה
 * שיכול לכתוב מה יש לו באותה חסימה רק הוא רואה את זה"), stored as `notes`: it
 * titles the block in her diary and goes nowhere else. Not into the busySlots
 * (diaryBusySlots carries a date and hours only), not into a push, a log or a
 * screen of anyone else's — a client still sees only that she is busy.
 *
 * Shared by the app and the website, byte for byte (scripts/shared-hash.mjs).
 */
import { busySlotOf } from './bookingActions';
import { bookingAmount } from './bookingAmount';
import { israelNow } from './urgentRequest';

export type DiaryRepeat = 'once' | 'weekly' | 'biweekly';

/** One block of hours, or one series of them, as stored. */
export interface DiaryEntry {
  id?: string;
  /** Before 9.12.2026 only: the private job's client. Never asked for now. */
  clientName?: string;
  phone?: string;
  address?: string;
  /** YYYY-MM-DD: the only visit, or the first of a series. */
  date: string;
  /** HH:MM */
  startTime: string;
  hours: number;
  /** Before 9.12.2026 only: ₪ for one visit. */
  price?: number | null;
  /**
   * Since 21.12.2026: the block's own line, what she has in it — DIARY_NOTE_MAX
   * long at most, seen by her alone. Before 9.12.2026: the private job's notes,
   * which may be longer (up to DIARY_LIMITS.notes).
   */
  notes?: string;
  repeat: DiaryRepeat;
  /** Visits of a series that are off (YYYY-MM-DD). */
  skip?: string[];
  createdAt?: string;
  updatedAt?: string;
}

/**
 * The name a block is stored under (9.12.2026). Builds installed before then
 * leave out an entry with no name — and with it its hours from the busySlots
 * they publish, so a client could book her into a block; the rules ask for a
 * name too. A dash keeps both: those builds show it as the empty title they
 * already draw as "—", and this file reads it as no name at all.
 */
export const DIARY_BLOCK_NAME = '—';

/** The bounds firestore.rules holds a diary entry to — kept in step by hand. */
export const DIARY_LIMITS = { name: 80, phone: 30, address: 200, notes: 500, skip: 60, maxHours: 12, maxPrice: 100000 };

/**
 * How long a block's line may be (Ofek, 21.12.2026): one short line, what the
 * block is for. The form's cap and diaryNote's, not the rules': DIARY_LIMITS.notes
 * stays 500, since a lower bound there would make diaryEntryProblem refuse an
 * entry from before 9.12 with longer notes, diaryVisits would skip it, and its
 * busy hours would vanish from the busySlots.
 */
export const DIARY_NOTE_MAX = 80;

/**
 * A block's line as it is saved: trimmed, and cut at DIARY_NOTE_MAX — never
 * through the middle of an emoji, which would leave half a character behind.
 * '' when there is nothing to save.
 */
export function diaryNote(text: unknown): string {
  const s = String(text ?? '').trim();
  if (s.length <= DIARY_NOTE_MAX) return s;
  const cut = s.slice(0, DIARY_NOTE_MAX);
  return (/[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut).trimEnd();
}

/** How far ahead a block that repeats is published date by date; past it, as one entry that says so (diaryBusySlots). */
export const DIARY_DAYS_PUBLISHED = 56;

const DATE_RE = /^20\d{2}-[01]\d-[0-3]\d$/;
const TIME_RE = /^[0-2]\d:[0-5]\d$/;

/** Day number (days since 1970-01-01) of a real calendar date, or null. */
function dayNum(ymd: string): number | null {
  if (!DATE_RE.test(ymd)) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d);
  const back = new Date(t);
  // 2026-02-30 rolls over to March; a date that does not exist is refused.
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return t / 86400000;
}

function dayStr(n: number): string {
  const d = new Date(n * 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/**
 * The skipped dates worth keeping, with `add` among them: past ones go, so a
 * long series never reaches the cap the rules hold the list to.
 */
export function prunedSkip(skip: readonly string[] | null | undefined, today: string, add?: string): string[] {
  const out = new Set((Array.isArray(skip) ? skip : []).filter((d) => typeof d === 'string' && d >= today));
  if (add) out.add(add);
  return [...out].sort().slice(-DIARY_LIMITS.skip);
}

/** Today in Israel as YYYY-MM-DD; with `now` given, by its own local fields (lib/urgentRequest israelNow). */
export function todayYmd(now: Date = israelNow()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Add days to a YYYY-MM-DD date. */
export function addDays(ymd: string, n: number): string {
  const d = dayNum(ymd);
  return d === null ? ymd : dayStr(d + n);
}

/**
 * The dates whose bookings can hold hours on `ymd`: the day before, the day
 * itself and the day after. A job is stored under the day it starts, with its
 * end past 1440 when it runs past midnight (bookingActions busySlotOf), so a
 * 20:00 job of twelve hours holds 07:00 the next morning, and a job tonight
 * can run into one tomorrow. The checks that read `bookingDate == ymd` alone
 * saw neither, and both could be approved (21.12.2026). No screen writes a
 * job long enough to reach two days on (twelve hours plus four more at most).
 * A date that cannot be read is asked for alone, as before.
 */
export function daysAround(ymd: string): string[] {
  const d = dayNum(ymd);
  return d === null ? [ymd] : [dayStr(d - 1), ymd, dayStr(d + 1)];
}

/**
 * What is wrong with an entry before it is saved, or null. The same bounds
 * the rules enforce, so the form says which field instead of the save failing.
 */
export function diaryEntryProblem(e: Partial<DiaryEntry> | null | undefined):
  'date' | 'time' | 'hours' | 'end' | 'price' | 'repeat' | 'text' | null {
  if (!e) return 'date';
  if (dayNum(String(e.date ?? '')) === null) return 'date';
  const time = String(e.startTime ?? '');
  if (!TIME_RE.test(time) || Number(time.slice(0, 2)) > 23) return 'time';
  const h = Number(e.hours);
  if (!Number.isFinite(h) || h < 0.5 || h > DIARY_LIMITS.maxHours) return 'hours';
  // Over by midnight: a slot past 24:00 is read within its own day only, so
  // the next morning would show free (review 18.11.2026).
  if (Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + h * 60 > 24 * 60) return 'end';
  if (e.price != null && (!Number.isFinite(Number(e.price)) || Number(e.price) < 0 || Number(e.price) > DIARY_LIMITS.maxPrice)) return 'price';
  if (!['once', 'weekly', 'biweekly'].includes(String(e.repeat))) return 'repeat';
  if (String(e.clientName ?? '').length > DIARY_LIMITS.name
    || String(e.phone ?? '').length > DIARY_LIMITS.phone
    || String(e.address ?? '').length > DIARY_LIMITS.address
    || String(e.notes ?? '').length > DIARY_LIMITS.notes) return 'text';
  return null;
}

/** One day of a block of hours (or of a private job written before 9.12). */
export interface DiaryVisit {
  entryId: string;
  date: string;
  startTime: string;
  hours: number;
  price: number | null;
  clientName: string;
  address: string;
  phone: string;
  notes: string;
  repeat: DiaryRepeat;
}

const STEP: Record<DiaryRepeat, number> = { once: 0, weekly: 7, biweekly: 14 };

/** A private job's client from before 9.12, or '' for a block. */
function nameOf(e: DiaryEntry): string {
  const name = String(e.clientName ?? '').trim();
  return name === DIARY_BLOCK_NAME ? '' : name;
}

/**
 * Every visit of these entries from `fromYmd` for `days` days, soonest first.
 * A series runs on from its first date with no end; dates in `skip` are off.
 */
export function diaryVisits(
  entries: readonly (DiaryEntry | null | undefined)[],
  fromYmd: string,
  days: number,
): DiaryVisit[] {
  const start = dayNum(fromYmd);
  if (start === null || !(days > 0)) return [];
  const end = start + days;
  const out: DiaryVisit[] = [];
  for (const e of entries) {
    if (!e || diaryEntryProblem(e)) continue;
    const first = dayNum(e.date) as number;
    const step = STEP[e.repeat];
    const skip = new Set(Array.isArray(e.skip) ? e.skip : []);
    let d = first;
    if (step > 0 && d < start) d += Math.ceil((start - d) / step) * step;
    for (; d < end; d += step) {
      if (d >= start && !skip.has(dayStr(d))) {
        out.push({
          entryId: String(e.id ?? ''), date: dayStr(d), startTime: e.startTime, hours: Number(e.hours),
          price: e.price == null ? null : Number(e.price), clientName: nameOf(e),
          address: String(e.address ?? ''), phone: String(e.phone ?? ''), notes: String(e.notes ?? ''), repeat: e.repeat,
        });
      }
      if (step === 0) break;
    }
  }
  return out.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
}

/**
 * The blocked hours ahead, as busy slots in the shape a booking's slot has
 * (lib/bookingActions busySlotOf) — so every reader of busySlots already
 * understands them — plus `p: 1`. The notify Worker frees the hour of a
 * cancelled booking on her document; `p` tells it this hour is not a
 * booking's, so a booking created at that hour and cancelled cannot wipe it
 * (worker/notify.js freeProviderHours).
 *
 * At any distance (1.1.2027): a client could order hours she had blocked nine weeks
 * ahead, since nothing past eight was published. A single block stands there
 * however far it is. One that repeats is written out for eight weeks, as every
 * build reads it, and its first date after them once more with `every`: each so
 * many days from there on, as busyWindowsOn reads it (lib/cleanerTraits). A year
 * of dates instead would be sixty entries for each block, downloaded by every
 * client, and more than the notification server looks at.
 */
export function diaryBusySlots(
  entries: readonly (DiaryEntry | null | undefined)[],
  today: string,
  days: number = DIARY_DAYS_PUBLISHED,
): BlockSlot[] {
  const slots = (visits: DiaryVisit[], every?: number): BlockSlot[] => visits
    .map((v) => busySlotOf({ bookingDate: v.date, startTime: v.startTime, hours: v.hours } as never))
    .filter((s): s is NonNullable<typeof s> => !!s)
    .map((s) => ({ ...s, p: 1 as const, ...(every ? { every } : {}) }));
  const from = dayNum(today);
  if (from === null) return [];
  return entries.flatMap((e) => {
    if (!e) return [];
    const step = STEP[e.repeat] ?? 0;
    if (!step) return slots(diaryVisits([e], today, Math.max(days, (dayNum(e.date) ?? 0) - from + 1)));
    // A visit that is off further on than that: written out until it has gone by.
    const off = Math.max(0, ...(Array.isArray(e.skip) ? e.skip : []).map((d) => (dayNum(d) ?? 0) - from + 1));
    const far = Math.max(days, off, (dayNum(e.date) ?? 0) - from);
    return [...slots(diaryVisits([e], today, far)), ...slots(diaryVisits([e], addDays(today, far), step), step)];
  }).sort((a, b) => (a.date + String(a.s).padStart(4, '0')).localeCompare(b.date + String(b.s).padStart(4, '0')));
}

/** A blocked hour as it is published. `every`: again each so many days from there on. */
export interface BlockSlot { date: string; s: number; e: number; from: string; until: string; p: 1; every?: number }

/** What firestore.rules takes in a list of hours (slotListSane): a longer one is refused whole, and the hours before it stay. */
export const SLOTS_MAX = 1000;

/** `slots`, in their order, as many as may be stored: the furthest blocks give way, never a job. */
export function slotsThatFit<T>(slots: T[]): T[] {
  let over = slots.length - SLOTS_MAX;
  if (over <= 0) return slots;
  return slots.reduceRight<T[]>((out, x) => {
    if (over > 0 && (x as { p?: unknown } | null)?.p) { over -= 1; return out; }
    out.push(x);
    return out;
  }, []).reverse();
}

/**
 * Published hours with every date of a repeating block written out, a year and a
 * regular cleaning's visits ahead: for whoever compares many dates at once.
 */
export function everyDate<T>(slots: readonly T[]): (T | { date: string; s: number; e: number; p: 1 })[] {
  return slots.flatMap((x) => {
    const { date, s, e, every } = (x ?? {}) as unknown as BlockSlot;
    if (!(Number(every) > 0) || dayNum(String(date)) === null) return [x];
    return [x, ...Array.from({ length: Math.floor(458 / Number(every)) }, (_, i) => ({ date: addDays(date, Number(every) * (i + 1)), s, e, p: 1 as const }))];
  });
}

/**
 * The blocked hours still ahead of her this week — the nearest, and how many
 * follow it — for the one line above her active bookings (20.12.2026): a block
 * that repeats is easy to forget, and all that time no client can book her.
 * `days` counts today, so a weekday's name is never two different dates. A
 * block already over today is not ahead. Null when there is none. `now` is
 * Israel's clock (israelNow), as the hours themselves are.
 */
export function blocksAhead(
  entries: readonly (DiaryEntry | null | undefined)[],
  now: Date = israelNow(),
  days: number = 7,
): { next: DiaryVisit; more: number } | null {
  const today = todayYmd(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const ahead = diaryVisits(entries, today, days)
    .filter((v) => v.date > today || minutesOfTime(v.startTime) + v.hours * 60 > nowMin);
  return ahead.length ? { next: ahead[0], more: ahead.length - 1 } : null;
}

/** What the diary needs of one of her bookings in the app. */
export interface DiaryAppJob {
  id?: string;
  status?: string;
  bookingDate?: string;
  startTime?: string;
  hours?: number;
  total?: number | null;
  clientName?: string;
  addrCity?: string;
  address?: string;
  serviceType?: string;
  /** A visit of a regular cleaning (lib/recurringSeries). */
  seriesId?: string;
}

/**
 * One line of the diary: a job through the app, hours she blocked ('private'),
 * or a window she has put up as free this week (lib/freeSlots — "פנוי · פורסם").
 */
export interface DiaryItem {
  kind: 'app' | 'private' | 'free';
  id: string;
  date: string;
  startTime: string;
  hours: number;
  price: number | null;
  /** An app job's client; a block's own line (privateTitleOf), '' when it has none. */
  title: string;
  place: string;
  /** The booking's status for an app job ('pending' awaits her answer). */
  status?: string;
  /** An app job that is a visit of a regular cleaning. */
  series?: boolean;
  visit?: DiaryVisit;
}

/** App bookings that belong in her diary: still to happen, under way, or done. */
const DIARY_STATUSES = ['pending', 'confirmed', 'onway', 'active', 'done'];

/**
 * What her block is called in the day and the week (Ofek, 21.12.2026): its own
 * line. An entry from before 9.12 may hold a client's name too — then "name ·
 * line", or whichever of them it has. '' for neither, and the screen puts its
 * own word there ("עבודה פרטית" in the day, "חסום" in the week). Notes written
 * before then could run to several lines; a title is one.
 */
function privateTitleOf(v: DiaryVisit): string {
  return [v.clientName, v.notes.replace(/\s+/g, ' ').trim()].filter(Boolean).join(' · ');
}

export interface DiaryTotals { count: number; hours: number; money: number }

/**
 * Her days from `fromYmd` for `days` days: app jobs and blocked hours side by
 * side, each day's in time order, and the totals of each kind.
 */
export function diaryAgenda(
  appJobs: readonly (DiaryAppJob | null | undefined)[],
  entries: readonly (DiaryEntry | null | undefined)[],
  fromYmd: string,
  days: number,
  /** Her windows still on offer (lib/freeSlots activeFreeSlots); in no total. */
  free: readonly { id: string; date: string; s: number; e: number }[] = [],
): { days: { date: string; items: DiaryItem[] }[]; app: DiaryTotals; private: DiaryTotals } {
  const start = dayNum(fromYmd);
  const items: DiaryItem[] = [];
  if (start !== null) {
    for (const b of appJobs) {
      if (!b || !DIARY_STATUSES.includes(String(b.status))) continue;
      const d = dayNum(String(b.bookingDate ?? ''));
      if (d === null || d < start || d >= start + days || !TIME_RE.test(String(b.startTime ?? ''))) continue;
      items.push({
        kind: 'app', id: String(b.id ?? ''), date: String(b.bookingDate), startTime: String(b.startTime),
        hours: Number(b.hours) > 0 ? Number(b.hours) : 2,
        price: b.status === 'done' ? bookingAmount(b as never) : (Number(b.total) >= 0 && b.total != null ? Number(b.total) : null),
        title: String(b.clientName || ''), place: String(b.addrCity || ''), status: String(b.status),
        ...(b.seriesId ? { series: true } : {}),
      });
    }
  }
  for (const v of diaryVisits(entries, fromYmd, days)) {
    items.push({
      kind: 'private', id: `${v.entryId}|${v.date}`, date: v.date, startTime: v.startTime, hours: v.hours,
      price: v.price, title: privateTitleOf(v), place: v.address, visit: v,
    });
  }
  for (const f of free) {
    const d = dayNum(f.date);
    if (start === null || d === null || d < start || d >= start + days) continue;
    const t = `${String(Math.floor(f.s / 60)).padStart(2, '0')}:${String(f.s % 60).padStart(2, '0')}`;
    items.push({ kind: 'free', id: `free|${f.id}`, date: f.date, startTime: t, hours: (f.e - f.s) / 60, price: null, title: '', place: '' });
  }
  items.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  const byDay = new Map<string, DiaryItem[]>();
  for (const it of items) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);
  const sum = (kind: DiaryItem['kind']): DiaryTotals => items.filter((i) => i.kind === kind)
    .reduce((t, i) => ({ count: t.count + 1, hours: t.hours + i.hours, money: t.money + (i.price ?? 0) }), { count: 0, hours: 0, money: 0 });
  return {
    days: [...byDay.entries()].map(([date, list]) => ({ date, items: list })),
    app: sum('app'),
    private: sum('private'),
  };
}

// ── The diary as a calendar (Ofek, 12.12.2026): a day on a line of hours, a
// week, a month, and several blocks saved at once. ─────────────────────────────

/** Minutes since midnight of an HH:MM time (24:00 is 1440). */
export function minutesOfTime(hhmm: string): number {
  const [h, m] = String(hhmm).split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/** HH:MM of minutes since midnight, 00:00 to 24:00. */
export function timeOfMinutes(min: number): string {
  const m = Math.max(0, Math.min(24 * 60, Math.round(min)));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * An item on the day's or the week's line of hours, which ends at `gridEnd`
 * (minutes; 24:00 at the latest). A job through the app may run on past
 * midnight — one starting 20:00 may be twelve hours long, an urgent one from
 * 22:00 too, and an extension adds up to four — and its bar ran on below the
 * last hour (21.12.2026). `e` is where it really ends, past 1440 on the next
 * day; `shown` where its bar stops, never after the grid; `cut` when the two
 * differ. `end` is the end as its time says it: "02:00 +1" on the next day,
 * so the day's "11:00–24:00" no longer hides two more hours. A block of her
 * own cannot get there: diaryEntryProblem refuses one past 24:00.
 */
export function diarySpan(
  it: { startTime: string; hours: number },
  gridEnd: number = 24 * 60,
): { s: number; e: number; shown: number; cut: boolean; end: string } {
  const s = minutesOfTime(it.startTime);
  const e = s + Math.max(0, Math.round(Number(it.hours) * 60) || 0);
  const shown = Math.max(s, Math.min(e, gridEnd));
  const later = e > 24 * 60 ? Math.floor((e - 1) / (24 * 60)) : 0;
  return { s, e, shown, cut: e > shown, end: later ? `${timeOfMinutes(e - later * 24 * 60)} +${later}` : timeOfMinutes(e) };
}

/** The weekday of a YYYY-MM-DD date, 0 for Sunday, or -1. (1.1.1970 was a Thursday.) */
export function weekdayOf(ymd: string): number {
  const d = dayNum(ymd);
  return d === null ? -1 : (((d + 4) % 7) + 7) % 7;
}

/** The Sunday that opens the week of `ymd`. */
export function weekStartOf(ymd: string): string {
  const w = weekdayOf(ymd);
  return w < 0 ? ymd : addDays(ymd, -w);
}

/** The month of `ymd`: its first day and how many days it has. */
export function monthSpanOf(ymd: string): { from: string; days: number } {
  const [y, m] = String(ymd).split('-').map(Number);
  if (!y || !m) return { from: ymd, days: 0 };
  return { from: `${y}-${String(m).padStart(2, '0')}-01`, days: new Date(Date.UTC(y, m, 0)).getUTCDate() };
}

/** The month of `ymd` as calendar rows of seven, Sunday first; '' before the 1st and after the last. */
export function monthGridOf(ymd: string): string[][] {
  const { from, days } = monthSpanOf(ymd);
  if (!days) return [];
  const cells: string[] = Array.from({ length: weekdayOf(from) }, () => '');
  for (let i = 0; i < days; i++) cells.push(addDays(from, i));
  while (cells.length % 7) cells.push('');
  const rows: string[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/**
 * Side by side, for a day's items that overlap in time: each one's lane, and
 * how many lanes the cluster it overlaps with needs. In the order given.
 */
export function diaryLanes(items: readonly { startTime: string; hours: number }[]): { lane: number; lanes: number }[] {
  const order = items.map((it, i) => ({ i, s: minutesOfTime(it.startTime), e: minutesOfTime(it.startTime) + Math.round(Number(it.hours) * 60) }))
    .sort((a, b) => a.s - b.s || b.e - a.e);
  const out: { lane: number; lanes: number }[] = items.map(() => ({ lane: 0, lanes: 1 }));
  let cluster: typeof order = [];
  let laneEnds: number[] = [];
  let clusterEnd = 0;
  const close = () => { for (const c of cluster) out[c.i].lanes = laneEnds.length; cluster = []; laneEnds = []; };
  for (const it of order) {
    if (cluster.length && it.s >= clusterEnd) close();
    if (!cluster.length) clusterEnd = it.e;
    let lane = laneEnds.findIndex((end) => end <= it.s);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(it.e); } else laneEnds[lane] = it.e;
    out[it.i].lane = lane;
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  if (cluster.length) close();
  return out;
}

/** The stretches between `fromMin` and `toMin` that none of `items` covers, `minMinutes` long at least. */
export function diaryGaps(
  items: readonly { startTime: string; hours: number }[],
  fromMin: number,
  toMin: number,
  minMinutes = 60,
): { s: number; e: number }[] {
  const busy = items.map((it) => ({ s: minutesOfTime(it.startTime), e: minutesOfTime(it.startTime) + Math.round(Number(it.hours) * 60) }))
    .sort((a, b) => a.s - b.s);
  const out: { s: number; e: number }[] = [];
  let at = fromMin;
  for (const b of busy) {
    // Past the range: the time up to its end is still free. Skipped, it also
    // carried `at` past the end, so the free hours before it were lost too.
    if (b.s >= toMin) break;
    if (b.s - at >= minMinutes) out.push({ s: at, e: b.s });
    at = Math.max(at, b.e);
  }
  if (toMin - at >= minMinutes) out.push({ s: at, e: toMin });
  return out;
}

/**
 * Minutes these items cover, overlaps counted once: blocks 08:00–11:00 and
 * 09:00–12:00 on one day are 4 hours, not 6 (the diary's "hours blocked" chip).
 */
export function diaryCoveredMinutes(items: readonly { startTime: string; hours: number }[]): number {
  const spans = items.map((it) => ({ s: minutesOfTime(it.startTime), e: minutesOfTime(it.startTime) + Math.round(Number(it.hours) * 60) }))
    .sort((a, b) => a.s - b.s);
  let total = 0;
  let s = -1;
  let e = -1;
  for (const b of spans) {
    if (b.s > e) {
      if (e > s) total += e - s;
      s = b.s;
      e = b.e;
    } else e = Math.max(e, b.e);
  }
  if (e > s) total += e - s;
  return total;
}

/**
 * One block of the form that saves several at once: its weekdays (0 = Sunday),
 * its hours, and what she has in it (21.12.2026; optional, hers alone).
 */
export interface DiaryBlockRow { days: number[]; start: string; end: string; note?: string }

/**
 * The blocks to save from that form (Ofek, 12.12.2026 — "שיהיה אופציה להכניס כמה
 * חסימות"): each row's hours on each of its weekdays, from the first such day on
 * or after `fromYmd`, all with one repeat. Two rows that give the same block
 * give it once. The first problem stops it, with the row it is in (0-based):
 * 'days' — a row with no day; 'order' — it ends before it starts; or one of
 * diaryEntryProblem's. No cap on how many: the rules hold each entry, not their count.
 * A row's line goes on every block it gives, as `notes` (diaryNote), and only
 * when there is one; of two rows that give the same block, the first one's.
 */
export function diaryBlocksFromRows(
  rows: readonly DiaryBlockRow[],
  fromYmd: string,
  repeat: DiaryRepeat,
): { entries: DiaryEntry[]; problem: null } | { entries: DiaryEntry[]; problem: string; row: number } {
  const entries: DiaryEntry[] = [];
  const seen = new Set<string>();
  if (dayNum(fromYmd) === null) return { entries: [], problem: 'date', row: 0 };
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const days = [...new Set((row?.days ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
    if (!days.length) return { entries: [], problem: 'days', row: r };
    const s = minutesOfTime(row.start);
    const e = minutesOfTime(row.end);
    if (e <= s) return { entries: [], problem: 'order', row: r };
    const notes = diaryNote(row.note);
    for (const d of days) {
      const date = addDays(fromYmd, (d - weekdayOf(fromYmd) + 7) % 7);
      const entry: DiaryEntry = { date, startTime: row.start, hours: (e - s) / 60, repeat, skip: [], ...(notes ? { notes } : {}) };
      const problem = diaryEntryProblem(entry);
      if (problem) return { entries: [], problem, row: r };
      const key = `${date}|${row.start}|${entry.hours}`;
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push(entry);
    }
  }
  entries.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  return { entries, problem: null };
}

/**
 * The form's rows once its date moves: a row on only the old date's weekday
 * follows it to the new one. Opened on a Saturday and stepped to Tuesday, the
 * row still said Saturday, so the block was saved for the next Saturday and
 * Tuesday stayed open to bookings (review, 12.12.2026). A row on other days,
 * or on several, is left as it is.
 */
export function rowsFollowingDate(rows: readonly DiaryBlockRow[], fromYmd: string, toYmd: string): DiaryBlockRow[] {
  const was = weekdayOf(fromYmd);
  const now = weekdayOf(toYmd);
  if (was < 0 || now < 0 || was === now) return rows.slice();
  return rows.map((r) => (r.days.length === 1 && r.days[0] === was ? { ...r, days: [now] } : r));
}
