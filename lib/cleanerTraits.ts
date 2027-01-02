/**
 * Cleaner traits a client wants to know before booking: which languages the
 * cleaner speaks, and which days they work.
 *
 * Both are stored as stable codes, never as display text. A cleaner who ticks
 * "Русский" must show as "Russian" to an English client and "רוסית" to a Hebrew
 * one — storing the label would freeze it in whatever language the cleaner
 * happened to be using. The labels live in translations.ts under
 * `langNames` / `dayNames`; this file only defines the codes and their order.
 *
 * Byte-identical to the other product's copy. The two must agree: they write
 * to the same Firestore documents.
 */

/** The seven languages the apps themselves are translated into. */
export const LANGUAGE_CODES = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'] as const;
export type LanguageCode = (typeof LANGUAGE_CODES)[number];

/** Flags for the picker — decoration only, never the source of meaning. */
export const LANGUAGE_FLAGS: Record<LanguageCode, string> = {
  he: '🇮🇱', en: '🇬🇧', ru: '🇷🇺', ar: '🇸🇦', fr: '🇫🇷', hi: '🇮🇳', uk: '🇺🇦',
};

/**
 * Work days as JavaScript's `Date.getDay()` numbers, so a stored day can be
 * compared against a booking date without a lookup table: 0 = Sunday through
 * 6 = Saturday. Listed Sunday-first, which is how the Israeli week reads.
 */
export const WORK_DAY_CODES = [0, 1, 2, 3, 4, 5, 6] as const;
export type WorkDayCode = (typeof WORK_DAY_CODES)[number];

/** Keep only recognised language codes, in canonical order. */
export function normalizeLanguages(value: unknown): LanguageCode[] {
  if (!Array.isArray(value)) return [];
  const set = new Set(value.map(String));
  return LANGUAGE_CODES.filter((c) => set.has(c));
}

/**
 * The ordinary cleaning by the names the first builds stored it under. No list of
 * services has them since, so a provider saved so was found by no search for a
 * service, and her price for it by no screen (24.12.2026). `serviceNow`: today's
 * name; any other word comes back as it is.
 */
const OLD_SERVICES: ReadonlyMap<string, string> = new Map([
  ['ניקוי רגיל', 'ניקיון רגיל'],
  ['ניקוי כללי', 'ניקיון רגיל'],
]);
export function serviceNow(name: string): string {
  return OLD_SERVICES.get(name) ?? name;
}
/** Prices by service, under today's names: one already there stands before an old one. */
export function pricesNow<T>(prices: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(prices)
    .filter(([k]) => serviceNow(k) === k || !(serviceNow(k) in prices))
    .map(([k, v]) => [serviceNow(k), v]));
}

/**
 * Does she offer every kind of cleaning a job asks for? One who did not mark one of
 * them is not alerted about it, and finds it on her board all the same (Ofek, 31.12.2026).
 * `asked`: a list, or as a job is stored ("א + ב"). An old profile with no list at all
 * is booked for anything (lib/usualPrice), and is alerted about anything.
 */
export function offersKinds(her: { types?: unknown; services?: unknown }, asked: unknown): boolean {
  const list = Array.isArray(her.types) ? her.types : Array.isArray(her.services) ? her.services : [];
  const hers = new Set(list.map((x) => serviceNow(String(x))));
  const kinds = Array.isArray(asked) ? asked.map(String) : typeof asked === 'string' ? asked.split(' + ') : [];
  return hers.size === 0 || kinds.every((k) => !k.trim() || hers.has(serviceNow(k.trim())));
}

/**
 * Keep only real weekday numbers, sorted Sunday-first and de-duplicated.
 * Accepts numeric strings too — Firestore documents written by older builds
 * (and by hand in the console) are not consistently typed.
 */
export function normalizeWorkDays(value: unknown): WorkDayCode[] {
  if (!Array.isArray(value)) return [];
  const set = new Set(value.map((d) => Number(d)));
  return WORK_DAY_CODES.filter((d) => set.has(d));
}

/**
 * Day keys used by the app's `availability` map, Sunday-first so the index is
 * already a `Date.getDay()` number.
 */
export const AVAILABILITY_DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

/** One day's entry in the `availability` map. Hours are whole numbers, 6–23. */
export interface DayAvailability { active: boolean; start: number; end: number }

/** What the app writes when a day has never been touched. */
export const DEFAULT_DAY: DayAvailability = { active: false, start: 9, end: 18 };

/**
 * One stored day, whatever shape it was written in. The oldest shape is a bare
 * `true`, which the profile screen has always read as working 9–18; it used to
 * be read three ways — working by the booking check, not working by the card,
 * and switched off by the website's editor, which then saved it that way.
 */
function readDay(v: unknown): DayAvailability | null {
  if (v === true) return { ...DEFAULT_DAY, active: true };
  if (!v || typeof v !== 'object') return null;
  const o = v as { active?: unknown; start?: unknown; end?: unknown };
  let start = Number(o.start);
  let end = Number(o.end);
  if (!Number.isFinite(start)) start = DEFAULT_DAY.start;
  if (!Number.isFinite(end)) end = DEFAULT_DAY.end;
  // An inverted or empty window is unusable; read it as the default hours.
  if (end <= start) { start = DEFAULT_DAY.start; end = DEFAULT_DAY.end; }
  return { active: o.active === true, start, end };
}

/**
 * Coerce a stored `availability` map into a complete, well-typed one.
 *
 * Firestore holds whatever was written, and the app only ever stores the days
 * a cleaner actually toggled — so most maps are partial. Filling the gaps here
 * means the editor never has to reason about missing keys.
 */
export function normalizeAvailability(value: unknown): Record<string, DayAvailability> {
  const src = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const out: Record<string, DayAvailability> = {};
  for (const k of AVAILABILITY_DAY_KEYS) {
    const d = readDay(src[k]) ?? DEFAULT_DAY;
    out[k] = {
      active: d.active,
      start: Math.min(23, Math.max(6, d.start)),
      end: Math.min(23, Math.max(6, d.end)),
    };
    // An inverted or empty window is unusable; fall back rather than store it.
    if (out[k].end <= out[k].start) { out[k].start = DEFAULT_DAY.start; out[k].end = DEFAULT_DAY.end; }
  }
  return out;
}

/**
 * Which days a cleaner works, read from the `availability` map the app's
 * profile screen has always written: `{ sun: { active, start, end }, ... }`.
 *
 * This is the single source of truth. A separate `workDays` array was briefly
 * added alongside it and removed again — two editors writing two fields for the
 * same fact means whichever screen was used last silently wins, and the profile
 * shows days the cleaner did not choose on the screen they actually use.
 *
 * The hours in each entry are deliberately ignored here; the profile card shows
 * days only.
 */
export function workDaysFromAvailability(availability: unknown): WorkDayCode[] {
  if (!availability || typeof availability !== 'object') return [];
  const map = availability as Record<string, unknown>;
  return WORK_DAY_CODES.filter((d) => readDay(map[AVAILABILITY_DAY_KEYS[d]])?.active === true);
}

/**
 * Collapse consecutive days into ranges: [0,1,2,3,4] reads as "Sun–Thu" rather
 * than five chips. Returns groups of codes; the caller supplies the labels.
 *
 * Deliberately does NOT wrap around the week boundary — a cleaner working
 * Friday and Sunday means two separate entries, and "Fri–Sun" would wrongly
 * imply Saturday too.
 */
export function groupConsecutiveDays(days: WorkDayCode[]): WorkDayCode[][] {
  const groups: WorkDayCode[][] = [];
  for (const d of days) {
    const last = groups[groups.length - 1];
    if (last && d === last[last.length - 1] + 1) last.push(d);
    else groups.push([d]);
  }
  return groups;
}

/**
 * Whether a booking falls inside the days and hours a cleaner said she works.
 *
 *   'ok'            — inside that day's window.
 *   'day-off'       — she does not work that day.
 *   'outside-hours' — she works that day, but the job starts before her window
 *                     or runs past its end.
 *   'unset'         — no day is marked and `daysChosen` is false. Profiles older
 *                     than the setting have nothing here, and the website's
 *                     editor saves a full week of "off" for anyone who never
 *                     touched it, so "never works" cannot be read into that:
 *                     callers allow it. `daysChosen` is the profile's
 *                     `availabilitySet` — written when she actually sets her
 *                     days — and with it, a week of all days off means that.
 *
 * Nothing checked this before: a client could book a cleaner on a day she had
 * switched off, or at six in the morning when her day starts at nine.
 *
 * `day` is `Date.getDay()` of the booking's local date; `startHour` is decimal
 * (9.5 is 09:30). A day stored as a bare `true` — the oldest shape — is read as
 * 9–18, the way the profile screen has always read it. The hours that apply are
 * returned with the verdict so the message can say what they are.
 */

export function workingHoursVerdict(
  availability: unknown,
  day: number,
  startHour: number,
  hours: number,
  daysChosen = false,
): { verdict: 'ok' | 'day-off' | 'outside-hours' | 'unset'; start?: number; end?: number } {
  const map = (availability && typeof availability === 'object' ? availability : {}) as Record<string, unknown>;
  const days = AVAILABILITY_DAY_KEYS.map((k) => readDay(map[k]));
  if (!days.some((d) => d?.active)) return { verdict: daysChosen ? 'day-off' : 'unset' };
  const d = days[((Math.trunc(day) % 7) + 7) % 7];
  if (!d?.active) return { verdict: 'day-off' };
  if (startHour < d.start || startHour + hours > d.end) {
    return { verdict: 'outside-hours', start: d.start, end: d.end };
  }
  return { verdict: 'ok', start: d.start, end: d.end };
}

/**
 * Is this cleaner worth alerting about work at this time?
 *
 * Used by the urgent-request broadcast in both products. A cleaner who told us
 * she does not work Saturdays, or does not start before 09:00, was still being
 * woken by a 🚨 push for a Saturday job at 07:00 — a notification she can do
 * nothing with, on the one channel the app is allowed to interrupt her on.
 *
 * `unset` is deliberately alertable. A cleaner who never filled in her hours
 * has not said no to anything, and silencing her would quietly cut every
 * cleaner who skipped that step out of the urgent market.
 *
 * `daysChosen` is the profile's `availabilitySet` flag, and it matters for one
 * case: every day switched off. Without the flag that reads as "never set her
 * hours" and she is alerted for everything; with it, she deliberately chose to
 * work no days, and alerting her for anything is exactly wrong. Every other
 * caller of workingHoursVerdict already passes it — this one did not.
 *
 * This decides ALERTS only — the push, and the app's in-app urgent popup. The
 * request still reaches her board either way: declining to ring someone's
 * phone is not the same as hiding work from her.
 *
 * A job that STARTS inside her day rings her, even when it would run past the
 * end of it. It used to have to fit whole — and almost every profile carries
 * the hours it was registered with, ending at 18:00, while an urgent job is
 * two hours unless the client changes it, from the next half hour at the
 * earliest. So from four in the afternoon an urgent request rang nobody: the
 * client was told "the providers nearby do not work at these hours" under a
 * list showing them available that minute.
 * Whether to stay late for a job is hers to decide; she cannot decide about a
 * job her phone never told her of. A job starting when her day is over, or
 * before it begins, still does not ring. (A direct booking must still fit her
 * hours whole — that is workingHoursVerdict, and it is unchanged.)
 */
export function worksAt(
  availability: unknown,
  day: number,
  startHour: number,
  hours: number,
  daysChosen = false,
): boolean {
  const v = workingHoursVerdict(availability, day, startHour, hours, daysChosen);
  if (v.verdict === 'day-off') return false;
  if (v.verdict !== 'outside-hours') return true;
  return startHour >= (v.start ?? 0) && startHour < (v.end ?? 0);
}

/**
 * The dot beside a cleaner's photo: green while she is at work right now, red
 * otherwise.
 *
 * At work = available (`isAvailableNow`, passed in: the manual switch and no
 * job underway) AND inside the hours she set for today. When her day ends the
 * dot turns red, and green again when the next one starts. Today's window is
 * start ≤ now < end, so at 18:00 a 9–18 day is over.
 *
 * Only the dot. Booking still reads availability alone: a client looking in the
 * evening books her for tomorrow, when she will be at work, and must be able to.
 * A cleaner who never set her hours (`unset`) counts as inside them, as every
 * other check here treats her.
 */
export function isOnShiftNow(
  availableNow: boolean,
  availability: unknown,
  daysChosen = false,
  now: Date = new Date(),
): boolean {
  if (!availableNow) return false;
  const h = now.getHours() + now.getMinutes() / 60;
  const v = workingHoursVerdict(availability, now.getDay(), h, 0, daysChosen);
  if (v.verdict === 'unset') return true;
  if (v.verdict === 'day-off') return false;
  return h >= (v.start ?? 0) && h < (v.end ?? 24);
}

/**
 * The quiet hours (Ofek, 2.1.2027): every night from 20:00 to 08:00, and from Friday at
 * 16:00 to Sunday at 08:00. What rings in them all the same is the rule of ringsNow, for a
 * provider. `now` is Israel's wall clock (lib/urgentRequest israelNow). The notify server
 * holds the same hours and has the last word.
 */
export function quietHours(now: Date): boolean {
  const day = now.getDay();
  const h = now.getHours();
  return day === 6 || h < 8 || h >= (day === 5 ? 16 : 20);
}

/** The switch "alerts outside my working hours" (`pushOffHours`) lets them through in the evening until this hour, and never later (Ofek, 2.1.2027). */
const SWITCH_UNTIL = 21;

/**
 * May an order or a request about another day ring her on Friday from 16:00 and on Saturday,
 * in hours she set or by the switch? Ofek, 2.1.2027: "only if the work is on
 * Saturday!" Of that Saturday's work, and of that same Friday evening's, she is rung then;
 * and on Saturday from 20:00 of a Sunday's that starts before 09:00, which cannot wait.
 */
const SATURDAY_OTHER_DAYS = false;

/** How many days after the day of `now` a date (YYYY-MM-DD) is; NaN when it cannot be read. */
export function daysAhead(date: unknown, now: Date): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ''));
  return m ? (Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000 : NaN;
}

/**
 * May a push ring this provider now, about a job on `jobDate` (YYYY-MM-DD; none: about no
 * job) that starts at `jobStart` (HH:MM)? By Ofek's rule of 2.1.2027, `now` on Israel's wall clock:
 *
 *   By day, inside the hours of today, or at any hour with the switch (`pushOffHours`).
 *   In the quiet hours (quietHours), inside the hours she set for today: until 22:00 or
 *   23:00, from 06:00, Friday until 20:00, Saturday. With the switch, in the evening until
 *   21:00; on Friday from 16:00 and on Saturday from 08:00 only if she set Saturday too.
 *   From Friday at 16:00 to Sunday, of no other day's job (SATURDAY_OTHER_DAYS).
 *   A job on a Saturday, at no hour to one who did not set Saturday.
 *
 * Who never set her hours has none in the quiet hours, and is on by day as ever. What both
 * products ask before ringing her about urgent work (lib/urgentReach), and before they say
 * that an order will ring nobody now (lib/urgentNight). The server holds the same.
 */
export function ringsNow(
  c: { availability?: unknown; availabilitySet?: unknown; pushOffHours?: unknown } | null | undefined,
  now: Date = new Date(),
  jobDate?: string,
  jobStart?: string,
): boolean {
  const today = now.getDay();
  const h = now.getHours() + now.getMinutes() / 60;
  const set: number[] = workDaysFromAvailability(c?.availability);
  const ahead = jobDate === undefined ? NaN : daysAhead(jobDate, now);
  if (Number.isFinite(ahead) && (((today + ahead) % 7) + 7) % 7 === 6 && !set.includes(6)) return false;
  const inHers = isOnShiftNow(true, c?.availability, c?.availabilitySet === true, now);
  const anyHour = c?.pushOffHours === true;
  if (!quietHours(now)) return inHers || anyHour;
  const shabbat = today === 6 || (today === 5 && h >= 16);
  const early = today === 6 && h >= 20 && ahead === 1 && Number.parseInt(jobStart ?? '', 10) < 9;
  if (shabbat && !SATURDAY_OTHER_DAYS && jobDate !== undefined && ahead !== 0 && !early && !(today === 5 && ahead === 1)) return false;
  if (inHers && set.includes(today)) return true;
  return anyHour && h >= 8 && h < SWITCH_UNTIL && (!shabbat || set.includes(6));
}

/** Minutes from midnight of one day; `s < e`, and `e` may run past 1440. */
export interface DayWindow { s: number; e: number }

/**
 * A cleaner's stored busy slots, as windows on the day `date` (`YYYY-MM-DD`).
 *
 * Both stored shapes are read: `{ date, s, e }` in minutes (current), and
 * `{ from, until }` as ISO instants (older clients) — the latter read on the
 * reader's local wall clock, as every other check that reads them does. A slot
 * from the day before that runs past midnight lands at the start of this one.
 * One with `every` comes again each so many days (lib/workDiary diaryBusySlots).
 */
export function busyWindowsOn(slots: unknown, date: string): DayWindow[] {
  const dayNo = (d: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000 : NaN;
  };
  const target = dayNo(date);
  if (!Number.isFinite(target) || !Array.isArray(slots)) return [];
  // Local wall-clock minutes relative to `date`. Not (instant - midnight):
  // on the day the clocks change that is an hour off, and a slot at 10:00
  // read as 11:00.
  const wallMinutes = (iso: string) => {
    const t = new Date(iso);
    if (!Number.isFinite(t.getTime())) return NaN;
    const day = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 86400000;
    return (day - target) * 1440 + t.getHours() * 60 + t.getMinutes();
  };
  const out: DayWindow[] = [];
  for (const raw of slots) {
    const slot = raw as { date?: unknown; s?: unknown; e?: unknown; from?: unknown; until?: unknown; every?: unknown } | null;
    if (!slot || typeof slot !== 'object') continue;
    let s: number;
    let e: number;
    if (typeof slot.date === 'string' && typeof slot.s === 'number' && typeof slot.e === 'number') {
      const days = dayNo(slot.date) - target;
      if (!Number.isFinite(days)) continue;
      const offset = days * 1440;
      s = slot.s + offset;
      e = slot.e + offset;
      // Past its first date: its visit on this day, and the next one after.
      if (typeof slot.every === 'number' && slot.every > 0 && days < 0) {
        const since = (days % slot.every) * 1440;
        for (const at of [since, since + slot.every * 1440]) if (slot.e + at > 0 && slot.s + at < 1440 * 2) out.push({ s: slot.s + at, e: slot.e + at });
        continue;
      }
    } else if (typeof slot.from === 'string' && typeof slot.until === 'string') {
      s = wallMinutes(slot.from);
      e = wallMinutes(slot.until);
      if (!Number.isFinite(s) || !Number.isFinite(e)) continue;
    } else continue;
    if (e > s && e > 0 && s < 1440 * 2) out.push({ s, e });
  }
  return out;
}

/**
 * The start times a direct booking can offer on one day, in half hours
 * (decimal: 9.5 is 09:30).
 *
 *   min   — the start of her working day, or `earliest` when that is later
 *           (today: the next slot from now).
 *   max   — the last start that still finishes by the end of her working day,
 *           so the clock runs to the last hour she works and no further.
 *   first — the hour to put on the clock: the first start from `min` whose
 *           job overlaps none of `busy`. `min` again when every start in the
 *           range collides, and `allBusy` says so.
 *
 * With no working hours set at all (see workingHoursVerdict: 'unset') the
 * clock keeps the old general range, `fallback` — and opens where it always
 * did, `fallback.first` (09:00), not at the range's first hour: 07:00 is on
 * offer for someone who never set her hours, not the suggestion. `null` when
 * the day cannot take this job: a day off, or less of her day left than the
 * job needs.
 *
 * `cap`: the latest start either product allows at all (20:00 since 2.12.2026,
 * MAX_BOOKING_HOUR), whatever her own day runs to — a day ending at 23:00
 * offered 21:00 for a two-hour job.
 */
export function bookableStarts(
  availability: unknown,
  day: number,
  hours: number,
  daysChosen: boolean,
  opts: { earliest: number; fallback: { min: number; max: number; first?: number }; busy?: DayWindow[]; cap?: number },
): { min: number; max: number; first: number; allBusy: boolean; fromProfile: boolean } | null {
  const up = (h: number) => Math.ceil(h * 2 - 1e-9) / 2;
  const down = (h: number) => Math.floor(h * 2 + 1e-9) / 2;
  const map = (availability && typeof availability === 'object' ? availability : {}) as Record<string, unknown>;
  const days = AVAILABILITY_DAY_KEYS.map((k) => readDay(map[k]));
  const len = Math.max(0.5, Number(hours) || 0);

  let min: number;
  let max: number;
  let fromProfile = true;
  if (!days.some((d) => d?.active) && !daysChosen) {
    fromProfile = false;
    min = up(Math.max(opts.fallback.min, opts.earliest));
    max = down(opts.fallback.max);
  } else {
    const d = days[((Math.trunc(day) % 7) + 7) % 7];
    if (!d?.active) return null;
    min = up(Math.max(d.start, opts.earliest));
    max = down(d.end - len);
  }
  if (typeof opts.cap === 'number') max = Math.min(max, down(opts.cap));
  if (!(max >= min)) return null;

  const busy = opts.busy ?? [];
  const free = (h: number) => {
    const s = h * 60;
    const e = s + len * 60;
    return !busy.some((b) => s < b.e && e > b.s);
  };
  // Her own day is searched from its start. The general range from its usual
  // opening hour, and only then the hours before it.
  const from = fromProfile ? min : Math.min(max, Math.max(min, up(opts.fallback.first ?? min)));
  for (let h = from; h <= max + 1e-9; h += 0.5) if (free(h)) return { min, max, first: h, allBusy: false, fromProfile };
  for (let h = min; h < from - 1e-9; h += 0.5) if (free(h)) return { min, max, first: h, allBusy: false, fromProfile };
  return { min, max, first: from, allBusy: true, fromProfile };
}

/**
 * What is still open on a day on which no start fits the whole job
 * (bookableStarts `allBusy`): her free stretches of an hour or more, in minutes
 * from midnight, in order.
 *
 * `allBusy` answers for the length asked: with one job at 13:30 and hours
 * blocked at 10:00, a two-hour cleaning fits nowhere, and the form said "all
 * her hours are taken" over a day with three of them open (Ofek, 20.12.2026).
 * Empty when not even an hour — the shortest cleaning — fits: that day is full.
 */
export function freeStretches(
  availability: unknown,
  day: number,
  daysChosen: boolean,
  opts: Parameters<typeof bookableStarts>[4],
): DayWindow[] {
  const w = bookableStarts(availability, day, 1, daysChosen, opts);
  if (!w || w.allBusy) return [];
  const busy = opts.busy ?? [];
  const out: DayWindow[] = [];
  for (let h = w.min; h <= w.max + 1e-9; h += 0.5) {
    const s = h * 60;
    const e = s + 60;
    if (busy.some((b) => s < b.e && e > b.s)) continue;
    const last = out[out.length - 1];
    if (last && s <= last.e) last.e = e;
    else out.push({ s, e });
  }
  // The latest start (`cap`) is not the end of her day: open until 22:00 was said as until 21:00 (1.1.2027).
  const last = out[out.length - 1];
  const map = (availability && typeof availability === 'object' ? availability : {}) as Record<string, unknown>;
  const end = w.fromProfile ? (readDay(map[AVAILABILITY_DAY_KEYS[((Math.trunc(day) % 7) + 7) % 7]])?.end ?? 0) * 60 : 0;
  if (last && last.e === w.max * 60 + 60 && end > last.e) last.e = Math.min(end, ...busy.map((b) => b.s).filter((x) => x >= last.e));
  return out;
}
