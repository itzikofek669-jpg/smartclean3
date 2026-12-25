// Device-calendar sync for confirmed bookings.
//
// A booking is written to the phone's calendar only once BOTH sides are in:
// the client created it and the cleaner approved it (status === 'confirmed').
// Both roles call this, so each party ends up with the job in their own calendar.
//
// Everything here is best-effort. Calendar access is a privilege the user can
// refuse, and a cleaning is still perfectly valid without a calendar entry — so
// no failure in this module is ever allowed to break the booking flow.

// expo-calendar 57 החליף את ה-API הראשי. הייבוא מ-'expo-calendar' מחזיר מאז את
// ה-API החדש, וכל קריאה לשיטה הישנה — getCalendarsAsync, createEventAsync,
// requestCalendarPermissionsAsync — נזרקת עם ההודעה
// "Import the legacy API from expo-calendar/legacy".
//
// כלומר סנכרון היומן היה שבור לגמרי מאז שדרוג ה-SDK, לא רק רועש: כל הוספה וכל
// מחיקה נכשלו, וזה מה שהחזיר 'error' והקפיץ "ההזמנה לא נוספה ליומן" בכל כניסה.
// נקודת הכניסה legacy היא מסלול התאימות הרשמי של הספרייה, וכל השיטות שבשימוש
// כאן קיימות בה.
import * as Calendar from 'expo-calendar/legacy';
import * as SecureStore from 'expo-secure-store';
import { Alert, AppState, Linking, Platform } from 'react-native';
import { useEffect, useState } from 'react';
import { logError } from './logError';
import { auth } from './firebase';
// The slot arithmetic lives on its own so it can be tested without a device —
// it is the part that has already put an event on the wrong day. See
// lib/bookingSlot.ts.
import { startDateOf, endDateOf } from './bookingSlot';
import { fetchDetailsWhenReadable } from './bookingDetails';
import { trNow, trLang } from './trNow';
import translations from './translations';
import { stripEmoji } from './jobUtils';

/**
 * A booking's service as the reader names it: the type is stored in Hebrew
 * ("ניקיון כללי + חלונות"), and the event went into everyone's calendar that
 * way (15.12.2026). Unknown names stay as stored.
 */
function serviceTitle(raw: string): string {
  const types = ((translations as any)[trLang()]?.types ?? {}) as Record<string, string>;
  return raw.split(' + ').map((k) => stripEmoji(types[k] ?? k) || k).join(' + ');
}

/**
 * The names a service went by until 24.12.2026, in this app and on the website,
 * where it is called otherwise today or was called otherwise in the other of the
 * two. An event written before it named its booking is known by its title, and
 * those stay in people's calendars as they were written: a name that is changed
 * in the dictionary goes on here, beside the older ones.
 */
const OLD_NAMES: Record<string, Record<string, string[]>> = {
  en: {
    'סידורי בגדים וארונות': ['Clothes & Wardrobe', 'Wardrobe Organization'],
  },
  ru: {
    'מחסן ועליית גג': ['Склад и чердак'], 'סידורי בגדים וארונות': ['Одежда и гардероб', 'Организация гардероба'],
  },
  ar: {
    'חלונות': ['نوافذ', 'النوافذ'], 'ריצוף': ['أرضيات', 'الأرضيات'], 'מרפסות': ['شرفات', 'الشرفات'], 'גינון': ['بستنة', 'البستنة'],
    'שטיפת רכב': ['غسيل سيارة', 'غسيل السيارة'], 'ניקיון משרדים': ['تنظيف مكاتب', 'تنظيف المكاتب'], 'ניקיון אחרי אירוע': ['بعد الحفلات', 'تنظيف ما بعد الفعاليات'],
    'מחסן ועליית גג': ['مخزن وعلية', 'المستودع والعلية'], 'סידורי בגדים וארונות': ['ملابس وخزانة', 'ترتيب الملابس والخزائن'],
  },
  fr: {
    'ניקיון משרדים': ['Nettoyage bureaux'], 'מחסן ועליית גג': ['Cave & grenier'], 'סידורי בגדים וארונות': ['Vêtements & armoire', 'Organisation de garde-robe'],
  },
  hi: {
    'ניקוי לפסח': ['पेसाच सफाई'], 'חלונות': ['खिड़कियां', 'खिड़की सफाई'], 'ריצוף': ['फर्श', 'फर्श सफाई'], 'שוטף': ['नियमित', 'नियमित सफाई'],
    'לאחר שיפוץ': ['नवीनीकरण बाद', 'नवीनीकरण के बाद'], 'מרפסות': ['बालकनी', 'बालकनी सफाई'], 'ניקיון אחרי אירוע': ['इवेंट बाद', 'इवेंट के बाद सफाई'],
    'מחסן ועליית גג': ['गोदाम & अटारी', 'गोदाम और अटारी'], 'סידורי בגדים וארונות': ['कपड़े & अलमारी', 'कपड़े और अलमारी व्यवस्था'],
  },
  uk: {
    'שוטף': ['Підтримуюче прибирання'], 'שטיפת רכב': ['Мийка авто'], 'סידורי בגדים וארונות': ['Розкладання одягу й шаф'],
  },
};

type Role = 'client' | 'cleaner';

/** What a booking keeps for the other side when they gave no name (lib/docShape): it read "— לקוח" in the titles of before 24.12.2026. By who reads. */
const NO_NAME: Record<Role, string> = { cleaner: 'לקוח', client: 'נותן שירות' };
function otherOf(b: CalendarBooking, role: Role): string {
  const name = role === 'cleaner' ? b.clientName : b.cleanerName;
  return name && name !== NO_NAME[role] ? name : '';
}

/** The event's title: what is cleaned, and the other side's name. */
function titleOf(b: CalendarBooking, role: Role): string {
  const other = otherOf(b, role);
  return `${b.serviceType ? serviceTitle(b.serviceType) : trNow('cleaningDefault')}${other ? ` — ${other}` : ''}`;
}

/** Is this a title of this cleaning's, in any language and by any name its services have gone by, here or on the website? */
function titled(title: string, b: CalendarBooking, role: Role): boolean {
  const text = plain(title);
  const other = otherOf(b, role);
  return (other ? [other] : ['', NO_NAME[role]]).some((who) => {
    const end = who ? ` — ${plain(who)}` : '';
    if (!text.endsWith(end)) return false;
    const said = text.slice(0, text.length - end.length).split(' + ');
    const kinds = b.serviceType ? b.serviceType.split(' + ') : null;
    return Object.entries(translations as Record<string, any>).some(([L, words]) => (kinds
      ? said.length === kinds.length && kinds.every((k, i) => [k, words.types?.[k] ?? k, ...(OLD_NAMES[L]?.[k] ?? [])].some((n) => plain(n) === said[i]))
      : said.length === 1 && said[0] === plain(words.cleaningDefault)));
  });
}

/**
 * SecureStore key holding the created event id for a booking, per signed-in user.
 *
 * The uid matters. Both parties sync the SAME booking id, so a key of just
 * `cal_evt_{bookingId}` is one slot shared by two people. On a device where both
 * roles are used — a tester, or a cleaner who also books cleanings — whoever
 * synced first left the key behind and the second was told `already-synced`:
 * no event, no permission prompt, and nothing on screen, because that result is
 * deliberately silent. Cancellation had the mirror image, the first remover
 * clearing the key out from under the second.
 *
 * Falls back to `anon` when signed out, which only happens on paths that have
 * already checked for a user.
 */
/**
 * @param forUid pass explicitly when the caller cannot rely on `auth.currentUser`
 *   — a background task runs in a fresh JS context where auth persistence has
 *   not been restored yet, and `currentUser` is null there for a moment. Reading
 *   it anyway would silently key on `anon`, find no stored event, and report a
 *   clean no-op while the entry stayed in the calendar. Same shape as the role
 *   bug in lib/resolveRole: null means "not loaded yet", not "nobody".
 */
const evtKey = (bookingId: string, forUid?: string) =>
  `cal_evt_${forUid ?? auth.currentUser?.uid ?? 'anon'}_${bookingId}`;

/**
 * The phone gave no answer: its store could not be read, or its calendar failed
 * at something else than "no such event" (24.12.2026). Never taken for "there is
 * none": a key that could not be read for a moment, as a cleaning was given
 * another time, put a second event beside the first, which stayed on the old hour.
 */
const noAnswer = (err: unknown) => Object.assign(new Error(String((err as { message?: unknown })?.message ?? err)), { noAnswer: true });
const isNoAnswer = (err: unknown) => (err as { noAnswer?: unknown } | null)?.noAnswer === true;

const readStore = (k: string): Promise<string | null> => SecureStore.getItemAsync(k).catch((err) => { throw noAnswer(err); });

/**
 * One thing at a time with the calendar, in the order asked for. Several
 * callers fire on the same status change at once — both root listeners, the
 * confirm handler, a push — and each found no event and wrote one.
 */
let line: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = line.then(job);
  line = run.catch(() => {});
  return run;
}

/**
 * Which bookings have an event of ours in this phone's calendar (24.12.2026),
 * for each account that was signed in here.
 *
 * The store cannot be listed. Two clients asked for the same hour, one was
 * approved, and turning the other down swept the approved one's event away with
 * its alarm. The ids are kept here, so that whoever takes an event out can ask
 * first whose it is.
 */
const idxKey = (uid: string, part: number) => `cal_idx_${uid}${part ? `_${part}` : ''}`;
/** The accounts with such a list: a provider who also books, on one phone. */
const UIDS_KEY = 'cal_uids';
/**
 * One value of the store holds about 2,000 characters, so a list goes on in a
 * second one, and a third. With the 80 newest alone kept, a provider with more
 * visits ahead had the list written again for each of them at every start, each
 * pushing another out (24.12.2026). What is over leaves it (tidyCalendar).
 */
const PART = 1800;
/** The lists as the store has them: read once in a run, and changed here only. */
const lists = new Map<string, string[][]>();
/** Accounts on the list of accounts already, as far as this run knows. */
const known = new Set<string>();

function asList(raw: string | null): string[] {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v.map(String) : [];
  } catch { return []; }
}
const accounts = async () => asList(await readStore(UIDS_KEY));

async function listOf(uid: string): Promise<string[][]> {
  let parts = lists.get(uid);
  if (!parts) {
    parts = [];
    for (let raw = await readStore(idxKey(uid, 0)); raw !== null; raw = await readStore(idxKey(uid, parts.length))) parts.push(asList(raw));
    lists.set(uid, parts);
  }
  return parts;
}

async function writePart(uid: string, part: number, ids: string[]): Promise<void> {
  await SecureStore.setItemAsync(idxKey(uid, part), JSON.stringify(ids));
  (await listOf(uid))[part] = ids;
}

async function noteSynced(bookingId: string, on: boolean, uid: string): Promise<void> {
  try {
    const parts = await listOf(uid);
    const at = parts.findIndex((p) => p.includes(bookingId));
    if (!on) {
      if (at >= 0) await writePart(uid, at, parts[at].filter((x) => x !== bookingId));
      return;
    }
    if (at < 0) {
      const room = parts.findIndex((p) => JSON.stringify([...p, bookingId]).length <= PART);
      await writePart(uid, room < 0 ? parts.length : room, [...(parts[room] ?? []), bookingId]);
    }
    if (known.has(uid)) return;
    const all = await accounts();
    if (!all.includes(uid)) await SecureStore.setItemAsync(UIDS_KEY, JSON.stringify([...all, uid].slice(-40)));
    known.add(uid);
  } catch (err) {
    logError('calendarSync:note', err);
  }
}

/** The times an event was written with. `ok`: it was read there afterwards (since 24.12.2026). */
interface Mark { start: number; end: number; ok: boolean }

async function readMark(key: string): Promise<Mark | null> {
  const [from, until, ok] = String(await readStore(`${key}_at`) ?? '').split('|');
  const m = { start: Date.parse(from), end: Date.parse(until), ok: ok === 'ok' };
  return Number.isFinite(m.start) && Number.isFinite(m.end) ? m : null;
}

// ─── The events themselves ───────────────────────────────────────────────────

/** First line of the notes of every event of ours; the booking is on the second (24.12.2026). */
const OURS = 'A&M Clean';
const notesFor = (bookingId: string) => `${OURS}\n#${bookingId}`;

/** An event of the phone's calendar, as far as this file reads it. */
interface Evt {
  id: string;
  calendarId?: string;
  /** In a calendar that may be somebody else's (whoseIs). Known of what eventsAround found. */
  far?: boolean;
  title: string;
  location: string;
  notes: string;
  start: number;
  end: number;
  alarms: Calendar.Alarm[];
  /** The booking its notes name — the website's file and link write them the same. */
  tag: string | null;
  /** Its notes are ours: the first line, and nothing after it (as every build before 24.12.2026 wrote them). */
  ours: boolean;
  plain: boolean;
}

function shape(x: Calendar.Event): Evt {
  const notes = String(x.notes ?? '');
  // A calendar on the web may keep them as a page: "A&amp;M Clean<br>#…".
  const lines = notes.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').trim().split('\n').map((l) => l.trim());
  const ours = lines[0] === OURS;
  return {
    id: String(x.id), calendarId: x.calendarId, title: String(x.title ?? ''), location: String(x.location ?? ''), notes,
    start: new Date(x.startDate as any).getTime(), end: new Date(x.endDate as any).getTime(), alarms: Array.isArray(x.alarms) ? x.alarms : [],
    tag: (ours && /^#([A-Za-z0-9_-]{1,120})$/.exec(lines[1] ?? '')?.[1]) || null, ours, plain: ours && lines.length === 1,
  };
}

/** The event under this number; null when the phone says there is none. */
async function readEvent(eventId: string): Promise<Evt | null> {
  try {
    return shape(await Calendar.getEventAsync(eventId));
  } catch (err) {
    // Only the system's own "no such event" counts.
    if (/could not be found/i.test(String((err as { message?: unknown })?.message ?? err))) return null;
    throw noAnswer(err);
  }
}

/**
 * Whose calendar is it? (24.12.2026) With her calendar shared with him, to edit,
 * his phone took out the event her app had written in it, for the cleaning stood
 * in his own as well; hers wrote it once more, his took it out again, and it was
 * gone from her calendar for good.
 *
 *   mine    the one this app writes in, others of the same owner, and one that is
 *           on this phone only: whoever sees an event taken out of these sees the
 *           one that stays.
 *   theirs  another person's own, shared with this account: not looked into.
 *   far     neither is sure — a second account, a group's calendar, and on an
 *           iPhone every other one, for it does not say whose they are. An event
 *           there is not taken out for another one's sake, only put on the
 *           cleaning's new time, or taken out when the cleaning is called off:
 *           both are right whoever's it is.
 */
function whoseIs(c: Calendar.Calendar, own: Calendar.Calendar | undefined): 'mine' | 'theirs' | 'far' {
  const { ownerAccount: owner, source, isPrimary } = c as { ownerAccount?: string; source?: { name?: string; type?: string; isLocalAccount?: boolean }; isPrimary?: boolean };
  if (!own || c.id === own.id || source?.isLocalAccount || source?.type === 'local') return 'mine';
  if (owner && owner === (own as { ownerAccount?: string }).ownerAccount) return 'mine';
  return owner && source?.name && owner !== source.name && !isPrimary && /@(?!group\.calendar\.google\.com$)/.test(owner) ? 'theirs' : 'far';
}

/** Every event from the first of these days to the last, and `more` days on: one look, whatever the number of cleanings. */
async function eventsAround(times: (number | null | undefined)[], more = 0): Promise<Evt[]> {
  const at = times.filter((t): t is number => typeof t === 'number' && Number.isFinite(t));
  if (!at.length) return [];
  const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const own = await writableOf(cals);
  const whose = new Map(cals.filter(c => c.allowsModifications).map(c => [c.id, whoseIs(c, own)]));
  const ids = [...whose.keys()].filter((id) => whose.get(id) !== 'theirs');
  if (ids.length === 0) return [];
  // A day more on each side: Android answers with events that lie wholly inside.
  const day = (t: number, more: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + more); return d; };
  return (await Calendar.getEventsAsync(ids, day(Math.min(...at), -1), day(Math.max(...at), 2 + more))).map(shape)
    .map((e) => ({ ...e, far: whose.get(String(e.calendarId)) === 'far' }))
    .filter((e) => Number.isFinite(e.start) && Number.isFinite(e.end));
}

/** Take an event out. True once it is surely not there. */
async function takeOff(eventId: string): Promise<boolean> {
  try {
    await Calendar.deleteEventAsync(eventId);
  } catch (err) {
    logError('calendarSync:delete', err);
  }
  return (await readEvent(eventId)) === null;
}

/** A cleaning, whose it is here, and where its event belongs. */
interface Spot { id: string; uid: string; key: string; start: number; end: number; role: Role; b?: CalendarBooking }

type Slot = { start: number; end: number };
const stands = (e: Slot, c: Slot) => e.start === c.start && e.end === c.end;

const plain = (x: unknown) => stripEmoji(String(x ?? '')).replace(/[\u200E\u200F]/g, '').replace(/\s+/g, ' ').trim();
const same = (a: unknown, b: unknown) => plain(a) === plain(b);

/** The slots a moved cleaning is known to have left: the server's note on it, and what this run saw. */
const left = new Map<string, number[]>();
function slotsLeft(b: CalendarBooking | undefined, key: string): number[] {
  const from = b && startDateOf({ bookingDate: b.movedFromDate, startTime: b.movedFromTime });
  return [...(from ? [from.getTime()] : []), ...(left.get(key) ?? [])];
}
/** Its event was written elsewhere than where it is now: a slot it left. */
function noteLeft(c: Spot, mark: Mark | null): void {
  if (mark && mark.start !== c.start && !left.get(c.key)?.includes(mark.start)) left.set(c.key, [...(left.get(c.key) ?? []), mark.start]);
}
const wasMoved = (b: CalendarBooking | undefined, key: string) => !!b?.rescheduledAt || slotsLeft(b, key).length > 0;

/**
 * Does an event that names no booking stand where this cleaning stands, or is
 * known to have stood? One the server moved before it told where from: anywhere
 * on its day. With the slot it left known, no other hour is its own — it may be
 * that of a cleaning of another account in the same home.
 */
function onItsSlots(e: Slot, c: Spot): boolean {
  if (e.start === c.start || slotsLeft(c.b, c.key).includes(e.start)) return true;
  const day = (t: number) => new Date(t).toDateString();
  return !!c.b?.rescheduledAt && !startDateOf({ bookingDate: c.b.movedFromDate, startTime: c.b.movedFromTime }) && day(e.start) === day(c.start);
}

/**
 * Is the event under the stored number still this cleaning's? The phone gives
 * its numbers out again when its calendar was read anew (the account taken off
 * and put back): the number of a cleaning became somebody's dentist, and the
 * move of the cleaning moved the dentist.
 */
async function isItsOwn(e: Evt, c: Spot, mark: Mark | null): Promise<boolean> {
  if (e.tag) return e.tag === c.id;
  const there = stands(e, c) || (!!mark && stands(e, mark));
  // What a move by an earlier build left on an iPhone: an update blanks what it is not given.
  if (Platform.OS === 'ios' && !e.title && !e.notes) return true;
  // Its owner wrote other notes on it.
  if (!e.ours) return !!c.b && (titled(e.title, c.b, c.role) || (there && !!c.b.address && same(e.location, c.b.address)));
  if (there || !mark || slotsLeft(c.b, c.key).includes(e.start)) return true;
  // Ours, and where nobody put it: dragged there by hand — unless this cleaning's
  // still stands where it was written, under another number.
  return !(await eventsAround([mark.start])).some((x) => x.id !== e.id && x.ours && stands(x, mark) && same(x.title, e.title) && same(x.location, e.location));
}

/**
 * Which events this phone keeps, and for whom: every account that was signed in
 * here, and both sides of these bookings (a provider who also books). Asked
 * before an event that is not surely ours is touched; if the store does not
 * answer, nothing is.
 */
type Keepers = Map<string, { uid: string; id: string }[]>;
async function keepers(uid: string, rows: CalendarBooking[]): Promise<Keepers> {
  const keys = new Map<string, { uid: string; id: string }>();
  const add = (u: string | undefined, id: string) => { if (u) keys.set(evtKey(id, u), { uid: u, id }); };
  for (const u of new Set([uid, ...await accounts()])) for (const id of (await listOf(u)).flat()) add(u, id);
  for (const b of rows) for (const u of [uid, b.clientUid, b.cleanerId]) add(u, b.id);
  const out: Keepers = new Map();
  for (const [key, who] of keys) {
    const eventId = await readStore(key);
    if (eventId) out.set(eventId, [...(out.get(eventId) ?? []), who]);
  }
  return out;
}

/**
 * Not to be touched for this cleaning: another account's event of it, or — of
 * one that names no booking — another cleaning's. A number kept by another
 * cleaning for an event that names this one is only an old number.
 */
const anothers = (e: Evt, kin: Keepers, c: { id: string; uid: string }): boolean =>
  !!kin.get(e.id)?.some((k) => (k.id === c.id ? k.uid !== c.uid : e.tag !== c.id));

/** Put an event where its cleaning is, with everything it had. True when it was read there afterwards. */
async function putThere(e: Evt, c: Spot, own: boolean): Promise<boolean> {
  try {
    await Calendar.updateEventAsync(e.id, wordsOf(e, c, own));
  } catch (err) {
    logError('calendarSync:move', err);
  }
  const now = await readEvent(e.id);
  return !!now && stands(now, c);
}

/**
 * All of it, every time: Android takes every reminder off an event that is
 * updated, and puts back only those it is given; an iPhone blanks the title,
 * the place and the notes too. Its own words stay, its owner may have added some.
 * `own`: it is the one this phone keeps for the cleaning, not one taken over.
 */
function wordsOf(e: Evt, c: Spot, own: boolean) {
  const alarms = e.alarms.filter((a) => typeof a?.relativeOffset === 'number' && !a.absoluteDate)
    .map((a) => ({ relativeOffset: Math.round(Number(a.relativeOffset)), ...(a.method ? { method: a.method } : {}) }));
  return {
    title: e.title || (c.b ? titleOf(c.b, c.role) : undefined),
    location: e.location || c.b?.address || undefined,
    notes: e.plain || !e.notes.trim() ? notesFor(c.id) : e.notes,
    startDate: new Date(c.start),
    endDate: new Date(c.end),
    timeZone: 'Asia/Jerusalem',
    // None on its own, since these are written with their booking: its owner took it off.
    alarms: alarms.length || (own && e.tag && !e.alarms.length) ? alarms : [{ relativeOffset: -60 }],
  };
}

/**
 * Not spoilt by a move of an earlier build: that one took its alarm off, and on
 * an iPhone its title. One the push moved on since names its booking, and has no
 * title all the same: the push does not know it.
 */
const sound = (e: Evt) => (e.tag ? !!e.title : !e.plain && !!e.notes.trim()) || (!!e.title && e.alarms.length > 0);

/** This is the cleaning's event from now on. */
async function keep(c: Spot, eventId: string): Promise<void> {
  // Not kept: the event is found by its notes the next time, and kept then.
  await SecureStore.setItemAsync(c.key, eventId).catch((err) => logError('calendarSync:keep', err));
  await setMark(c, true);
  await noteSynced(c.id, true, c.uid);
}
async function setMark(c: Spot, ok: boolean): Promise<void> {
  const k = `${c.key}_at`;
  await SecureStore.setItemAsync(k, `${new Date(c.start).toISOString()}|${new Date(c.end).toISOString()}${ok ? '|ok' : ''}`)
    // The older one goes: read as where the event stands, it left the event there
    // when the cleaning was given its former time back. With none it is looked at.
    .catch(() => SecureStore.deleteItemAsync(k).catch(() => {}));
}

/**
 * One event for a cleaning, on its time: its own, else one that stands there
 * already, else another of `more`; the rest of them go. One that will not move
 * is written anew, once the old one is surely out. False: the calendar lets
 * none of it be changed, and nothing was added.
 */
async function leaveOne(c: Spot, own: Evt | null, more: Evt[]): Promise<boolean> {
  let all = [...(own ? [own] : []), ...[...more].sort((a, z) => Number(stands(z, c)) - Number(stands(a, c)))];
  let stays: string | null = null;
  for (const e of all) {
    if ((stands(e, c) && sound(e) && (e === own || e.alarms.length > 0)) || await putThere(e, c, e === own)) { stays = e.id; break; }
  }
  // On its time, though its words could not be mended.
  stays ??= all.find((e) => stands(e, c))?.id ?? null;
  if (!stays) {
    const [old, ...rest] = all;
    const calendarId = old.calendarId ?? await writableCalendarId();
    if (!calendarId) return false;
    // Taken out by us, not by its owner: until it stands on its time it is still
    // to be written, also when it was written anew once before.
    const again = `${c.key}_again`;
    const once = await readStore(again);
    if (once) await SecureStore.deleteItemAsync(again);
    const made = await takeOff(old.id) ? String(await Calendar.createEventAsync(calendarId, wordsOf(old, c, old === own))) : null;
    if (once) await SecureStore.setItemAsync(again, once).catch(() => {});
    if (!made) return false;
    stays = made;
    all = rest;
  }
  if (stays !== own?.id) await keep(c, stays); else await setMark(c, true);
  for (const e of all) if (e.id !== stays) await takeOff(e.id);
  return true;
}

/**
 * The same cleaning in the calendar of another account of this phone — a
 * provider who also books: its event goes along to the new time, and is never
 * taken out from here.
 */
async function alongside(c: Spot): Promise<void> {
  for (const uid of new Set([...await accounts(), c.b?.clientUid, c.b?.cleanerId])) {
    if (!uid || uid === c.uid) continue;
    const other: Spot = { ...c, uid, key: evtKey(c.id, uid), role: c.role === 'client' ? 'cleaner' : 'client' };
    const eventId = await readStore(other.key);
    const e = eventId ? await readEvent(eventId) : null;
    const mark = eventId ? await readMark(other.key) : null;
    if (!e || stands(e, c) || !(await isItsOwn(e, other, mark))) continue;
    // Put on this time already, and seen there: its owner dragged it since.
    if (mark?.ok && stands(mark, c) && !slotsLeft(c.b, c.key).includes(e.start)) continue;
    if (await putThere(e, other, true)) await setMark(other, true);
  }
}

/** How many times each booking was brought here (addBookingToCalendar). */
const asked = new Map<string, number>();
/** Events looked for on the phone since the app started: once each. */
const lookedFor = new Set<string>();
/** The booking as it was last brought here, with its address: the lists carry none. */
const told = new Map<string, CalendarBooking>();
/** …and when: an app that is awake hears of every change by itself, within moments. */
const heardAt = new Map<string, number>();
/** Moved by the push, with the app running: the app is still to hear of it (bringIn). */
const carried = new Set<string>();

export interface CalendarBooking {
  id: string;
  bookingDate?: string;   // YYYY-MM-DD
  startTime?: string;     // HH:mm
  hours?: number;
  address?: string;
  serviceType?: string;
  cleanerName?: string;
  clientName?: string;
  status?: string;
  clientUid?: string;
  cleanerId?: string;
  /** What it was when it was called off: 'pending' was never approved, so never in a calendar. */
  cancelledFrom?: string;
  /** When it was last given another time, and the slot it left (the notification server, reschedule_answer). */
  rescheduledAt?: string;
  movedFromDate?: string;
  movedFromTime?: string;
}

/**
 * Pick a calendar the user can actually see, and that we may write to.
 *
 * Writability alone is not enough, and that cost a whole round of debugging.
 * An Android phone carries several writable calendars, and the first one is
 * usually a local, unsynced account — id "1" on the device this was traced on.
 * Events written there are created perfectly: the API returns an id, the sync
 * reports 'added', and the entry never appears in the user's calendar app,
 * because that app does not display that calendar. From the outside it is
 * indistinguishable from a booking that never synced at all.
 *
 * So `isVisible` is the property that matters most, and it is checked before
 * anything else. Ordering after that goes from the strongest signal of "this
 * is the calendar this person lives in" to the weakest.
 */
async function writableCalendarId(): Promise<string | null> {
  return (await writableOf(await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT)))?.id ?? null;
}

async function writableOf(cals: Calendar.Calendar[]): Promise<Calendar.Calendar | undefined> {
  const writable = cals.filter(c => c.allowsModifications);
  if (writable.length === 0) return undefined;

  if (Platform.OS === 'ios') {
    try {
      const def = await Calendar.getDefaultCalendarAsync();
      const own = writable.find(c => c.id === def?.id);
      if (own) return own;
    } catch (_) { /* fall through to the heuristics below */ }
  }

  // isVisible is undefined on platforms that do not report it; treat only an
  // explicit false as hidden, so a missing field never empties the list.
  const shown = writable.filter(c => (c as any).isVisible !== false);
  const pool = shown.length > 0 ? shown : writable;

  const synced = pool.filter(c => (c as any).isSynced !== false);
  const google = synced.filter(c => String(c.source?.type ?? '').includes('google'));

  const pick =
    // the account's own calendar: its owner is the account itself
    google.find(c => (c as any).ownerAccount && (c as any).ownerAccount === c.source?.name)
    ?? google.find(c => (c as any).isPrimary)
    ?? google[0]
    ?? synced.find(c => (c as any).isPrimary)
    // anything but the local phone account, which is the trap above
    ?? synced.find(c => c.source?.isLocalAccount !== true)
    ?? synced[0]
    ?? pool[0];

  return pick;
}

/** Marks that we've already offered calendar access once on this install. */
const ASKED_KEY = 'cal_perm_asked';

/**
 * Ask for calendar access once, shortly after sign-in, instead of ambushing the
 * user mid-flow.
 *
 * The permission used to be requested at the moment a cleaner approved a
 * booking — which can be hours later, with the phone in a pocket. A system
 * dialog that appears then is easy to miss or dismiss reflexively, and Android
 * stops asking after two dismissals, so one badly-timed prompt can disable the
 * feature permanently and invisibly.
 *
 * Asked here, with a sentence of context first, the user knows what they are
 * agreeing to and finds out immediately whether it worked.
 *
 * Deliberately best-effort and non-blocking:
 *  - only when the status is still `undetermined`, so we never re-prompt
 *    someone who already decided, in either direction;
 *  - only once per install, even if they choose "later" — the booking flow
 *    still asks if it comes to that, so nothing is lost by not nagging;
 *  - never awaited by the caller, so a slow dialog can't hold up sign-in.
 */
export async function primeCalendarPermission(): Promise<void> {
  try {
    if (await SecureStore.getItemAsync(ASKED_KEY).catch(() => null)) return;

    const { status } = await Calendar.getCalendarPermissionsAsync();
    if (status !== 'undetermined') {
      // Already granted or already refused — record it so we stop checking.
      await SecureStore.setItemAsync(ASKED_KEY, '1').catch(() => {});
      return;
    }

    const proceed = await new Promise<boolean>(resolve => {
      Alert.alert(
        trNow('calSyncTitle'),
        trNow('calSyncBody'),
        [
          { text: trNow('notNowBtn'), style: 'cancel', onPress: () => resolve(false) },
          { text: trNow('okBtn'), onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });

    // Recorded either way: someone who said "not now" should not be asked again
    // on every launch.
    await SecureStore.setItemAsync(ASKED_KEY, '1').catch(() => {});
    if (proceed) await Calendar.requestCalendarPermissionsAsync();
    // Into the shared reading now, not only at the next return to the app:
    // a yes here writes in the bookings already confirmed (review 18.12.2026).
    await refreshCalendarAccess();
  } catch (err) {
    logError('calendarSync:prime', err);
  }
}

/**
 * SecureStore key marking that this booking's sync failure has been reported.
 *
 * Scoped by uid and by role for the same reason evtKey is (see above): both
 * parties sync the SAME booking id. A key of just `cal_warned_{bookingId}` was
 * one slot shared by two people, so on a device where both roles are used the
 * client's warning silenced the cleaner's — and after a sign-out the next
 * account inherited the previous one's marks.
 */
const warnKey = (bookingId: string, role: string) =>
  `cal_warned_${auth.currentUser?.uid ?? 'anon'}_${role}_${bookingId}`;

/**
 * האם כבר סיפרנו למשתמש הזה על כישלון הסנכרון של ההזמנה הזו.
 *
 * הסנכרון רץ מחדש בכל עליית אפליקציה, וכישלון הוא בדרך כלל מצב קבוע: יומן שלא
 * ניתן לכתוב אליו, הרשאה שנשללה, שגיאה שחוזרת על עצמה. הדגל שהיה קודם היה
 * משתנה מקומי בתוך ה-effect, כלומר הוא אופס בכל פתיחה — ולכן אותה הזמנה
 * הקפיצה את אותה הודעה בכל כניסה לאפליקציה, בלי סוף.
 *
 * הבדיקה והסימון הופרדו בכוונה. קודם הייתה כאן פונקציה אחת שגם בדקה וגם
 * סימנה, והקורא היה יכול לוותר על ההודעה *אחרי* שהסימון כבר נכתב (הזמנה אחרת
 * זכתה במרוץ על דגל הריצה) — כלומר האסימון נשרף בלי שאיש ראה הודעה, וההזמנה
 * הזו לא תדווח לעולם. עכשיו הסימון נכתב רק כשההודעה באמת מוצגת.
 *
 * כשל באחסון נופל למצב "עוד לא הוזהר": הודעה כפולה עדיפה על אזהרה שנעלמת.
 */
export async function hasWarnedCalendar(bookingId: string, role: string): Promise<boolean> {
  if (!bookingId) return true;
  try {
    return (await SecureStore.getItemAsync(warnKey(bookingId, role))) != null;
  } catch {
    return false;
  }
}

/** מסמן שההודעה על ההזמנה הזו כבר הוצגה. נקרא רק אחרי שהיא באמת הוצגה. */
export async function markCalendarWarned(bookingId: string, role: string): Promise<void> {
  if (!bookingId) return;
  try {
    await SecureStore.setItemAsync(warnKey(bookingId, role), new Date().toISOString());
  } catch (err) {
    // אחסון לא זמין — הדגל של הקורא עדיין מגביל לפעם אחת בריצה הזו.
    logError('calendarSync:markWarned', err);
  }
}

/**
 * A message worth showing the user, or '' when the outcome needs no comment.
 *
 * Only the two causes a person can actually act on get surfaced. 'already-synced'
 * is the common case and must stay silent; 'bad-slot' and 'no-id' are our bugs,
 * not theirs, and go to logError instead.
 */
export function calendarSyncMessage(r: CalendarSyncResult): string {
  if (r === 'denied') {
    return trNow('calErrDenied');
  }
  if (r === 'no-calendar') {
    return trNow('calErrNoCalendar');
  }
  if (r === 'error') {
    return trNow('calErrGeneric');
  }
  return '';
}

/**
 * Why a sync attempt ended. Every one of these used to be an undifferentiated
 * `false`, which is why a client reporting "nothing happened" could not be
 * told apart from six different causes — including two the user can fix
 * themselves (a refused permission, a phone with no writable calendar).
 */
export type CalendarSyncResult =
  | 'added'
  | 'already-synced'
  | 'moved'           // was there, and went along to the booking's new time
  | 'later'           // the phone did not answer: nothing was written, asked again at the next change
  | 'no-id'
  | 'bad-slot'        // date/time not in the expected format
  | 'denied'          // user refused, or permission previously denied
  | 'declined'        // said "not now" to the offer: no system dialog, no warning
  | 'no-calendar'     // no writable calendar on the device (no account synced)
  | 'error';

/**
 * A confirmed booking in the device calendar: written in, or moved with the
 * booking when it was given another time.
 *
 * Idempotent across both repeats and concurrency: the event's id is stored per
 * booking and per user, one caller goes at a time (inTurn), and before a new
 * event is written the calendar itself is asked for one of this cleaning.
 */
export async function addBookingToCalendar(
  b: CalendarBooking,
  opts: { role: Role; title?: string; notes?: string } = { role: 'client' },
): Promise<CalendarSyncResult> {
  if (!b?.id) return 'no-id';
  const uid = auth.currentUser?.uid ?? 'anon';
  // One that waited, for the address or for the phone, gives way to a later
  // one: with the booking's old time in hand it would put the event back.
  const key = evtKey(b.id, uid);
  const turn = (asked.get(key) ?? 0) + 1;
  asked.set(key, turn);
  const late = () => asked.get(key) !== turn;
  const once = async (): Promise<CalendarSyncResult> => {
    const res = await inTurn(() => bringIn(b, opts, uid, false));
    if (res !== 'no-address') return res;
    // Since 9.11.2026 the cleaner reads the address only once the booking is
    // confirmed — so the copy she approved from has none. It is readable now
    // (the approve write came first); fetch it, or the event has no location.
    // Outside the line: it may wait on the network, and the others do not.
    const det = await fetchDetailsWhenReadable({ id: b.id, status: b.status });
    if (late()) return 'later';
    return await inTurn(() => bringIn(det.address ? { ...b, address: det.address } : b, opts, uid, true)) as CalendarSyncResult;
  };
  try {
    return await once().catch(async (err) => {
      if (!isNoAnswer(err)) throw err;
      // A moment later it usually does.
      await new Promise((r) => setTimeout(r, 2000));
      return late() ? 'later' : once();
    });
  } catch (err) {
    // Never let a calendar problem surface as a booking failure — but do not
    // lose the evidence either. A silently swallowed throw here is what made
    // this whole path undiagnosable from a user's "nothing happened".
    logError('calendarSync:add', err);
    return isNoAnswer(err) ? 'later' : 'error';
  }
}

async function bringIn(
  b: CalendarBooking,
  opts: { role: Role; title?: string; notes?: string },
  uid: string,
  addressAsked: boolean,
): Promise<CalendarSyncResult | 'no-address'> {
  const key = evtKey(b.id, uid);
  const from = startDateOf(b);
  const until = endDateOf(b);
  const kept = await readStore(key);
  if (!from || !until) return kept ? 'already-synced' : 'bad-slot';
  const c: Spot = { id: b.id, uid, key, start: from.getTime(), end: until.getTime(), role: opts.role, b };
  // A screen's copy of before the move: the event is on the new time already.
  const last = told.get(key);
  if (last?.rescheduledAt && last.rescheduledAt > (b.rescheduledAt ?? '')) return 'already-synced';
  told.set(key, b.address ? b : { ...b, address: last?.address });
  heardAt.set(key, Date.now());

  // Already synced? Bail before prompting for permission — unless the booking
  // has moved since (a visit of a regular cleaning given a new time,
  // reschedule_answer 17.12.2026): then the event moves with it. `_at` holds
  // the times the event was written with. And once in every run the event of a
  // cleaning ahead is looked at itself: it may be gone while its id is still
  // kept, or have stayed on the old hour while its record says it moved.
  const mark = kept ? await readMark(key) : null;
  const current = !!mark && stands(c, mark);
  const ahead = c.end > Date.now();
  if (kept && ahead) await noteSynced(b.id, true, uid);
  // The push was here before the booking was: moved all the same, and the
  // calendar is still to be read for others of it (tidyCalendar).
  if (kept && current && (!ahead || lookedFor.has(key))) return carried.delete(key) ? 'moved' : 'already-synced';

  // Never the system dialog from here. Every sync on every launch asked
  // again, so "not now" — and Android's first refusal — was followed by the
  // system prompt on the next start: asked twice, and more. Access is asked
  // for once, with a sentence of context, by primeCalendarPermission.
  const { status } = await Calendar.getCalendarPermissionsAsync();
  if (status !== 'granted') return kept ? 'already-synced' : status === 'undetermined' ? 'declined' : 'denied';

  noteLeft(c, mark);
  const found = kept ? await readEvent(kept) : null;
  lookedFor.add(key);
  const own = found && await isItsOwn(found, c, mark) ? found : null;

  if (own) {
    const there = stands(own, c);
    // Off its time, though the record says it was put there: an update an
    // earlier build never checked, or one the account took back. Anywhere else
    // its owner dragged it by hand, and it stays there until the next move.
    const astray = !there && (!current || slotsLeft(b, key).includes(own.start) || (!mark!.ok && !!b.rescheduledAt));
    if (!astray && (!there || sound(own))) {
      if (there && !(current && mark!.ok)) await setMark(c, true);
      return 'already-synced';
    }
    if (!(await leaveOne(c, own, []))) { logError('calendarSync:stuck', b.id); return 'already-synced'; }
    if (there) return 'already-synced';
    await alongside(c);
    return 'moved';
  }

  // No event under its number, or no number. One of this cleaning may be there
  // all the same: put in from the website, by this app before it was installed
  // again, by another phone of the same calendar. Then that one is it.
  const near = (await eventsAround([c.start, ...slotsLeft(b, key)]))
    .filter((e) => !e.far && (e.tag === b.id || (e.plain && stands(e, c) && readsAs(e, c, found))));
  if (near.length) {
    const kin = await keepers(uid, [b]);
    const free = near.filter((e) => !anothers(e, kin, c));
    if (free.length) {
      if (!(await leaveOne(c, null, free))) { logError('calendarSync:stuck', b.id); return 'already-synced'; }
      return kept && !current ? 'moved' : 'already-synced';
    }
  }
  if (kept) {
    // Written again, once only for a booking: one its owner deletes by hand
    // after that stays deleted.
    if (!ahead || await readStore(`${key}_again`)) {
      if (!current) await setMark(c, false);
      return 'already-synced';
    }
  }

  if (!b.address && !addressAsked) return 'no-address';

  // A phone with no account synced has no writable calendar at all. Nothing
  // the app can do about it, but the user can — so say so rather than
  // vanishing.
  const calendarId = await writableCalendarId();
  if (!calendarId) return 'no-calendar';

  const eventId = await Calendar.createEventAsync(calendarId, {
    title: opts.title ?? titleOf(b, opts.role),
    startDate: from,
    endDate: until,
    location: b.address || undefined,
    notes: opts.notes ?? notesFor(b.id),
    timeZone: 'Asia/Jerusalem',
    alarms: [{ relativeOffset: -60 }],   // remind an hour before
  });
  if (!eventId) return 'error';
  await keep(c, String(eventId));
  if (kept) await SecureStore.setItemAsync(`${key}_again`, '1').catch(() => {});
  return 'added';
}

/**
 * Does it read as this cleaning's event does, title and place? In every
 * language: the website may have been read in another one than the app. `like`:
 * the event this phone has for it, whose words may be older than the booking's.
 */
const readsAs = (e: Evt, c: Spot, like: { title?: string; location?: string } | null): boolean =>
  ((!!like?.title && same(e.title, like.title)) || (!!c.b && titled(e.title, c.b, c.role)))
  && [like?.location, c.b?.address].some((x) => x !== undefined && same(e.location, x));

/**
 * One event for each cleaning ahead (Ofek, 24.12.2026: a visit was moved, and
 * the phone's calendar held both hours).
 *
 * The app moves the event it wrote. One put in from the website on the same
 * phone, or left behind by an earlier installation, was a second event nobody
 * knew of, and stayed on the old hour. So once in every run, and whenever a
 * cleaning is given another time, the calendar is read — one look for all of
 * them — and of the events of one cleaning one is left, on its time:
 *
 *   • an event that names the booking in its notes is surely the cleaning's;
 *   • one of before 24.12.2026 names none. It goes only when it reads the same,
 *     title and place, stands where this cleaning stands or is known to have
 *     stood, and no other booking of this person begins there.
 *
 * Of a cleaning that was called off none is left, by the same two rules.
 *
 * Never an event this phone keeps for another booking or for another account,
 * nor one in a calendar that may be somebody else's (whoseIs).
 * `rows`: every booking of the account, both lists, as the server has them — one
 * missing here would leave its event looking like nobody's.
 */
export function tidyCalendar(uid: string, rows: CalendarBooking[]): Promise<void> {
  return inTurn(async () => {
    if ((await Calendar.getCalendarPermissionsAsync()).status !== 'granted') return;
    const all = [...new Map(rows.map((b) => [b.id, b])).values()].flatMap((b) => {
      const from = startDateOf(b);
      const until = endDateOf(b);
      const key = evtKey(b.id, uid);
      const role: Role = b.cleanerId === uid ? 'cleaner' : 'client';
      return from && until ? [{ id: b.id, uid, key, start: from.getTime(), end: until.getTime(), role, b: { ...b, address: b.address || told.get(key)?.address } }] : [];
    });
    const ahead = all.filter((c) => c.end > Date.now() && (c.b.status === 'confirmed' || c.b.status === 'cancelled'));
    if (!ahead.length) return;
    // From today on, not from the first of the known hours: a cleaning moved
    // twice before the app knew of it left a slot nobody can name any more, and
    // an event there may still name the cleaning. And as far the other way.
    const events = await eventsAround([Date.now(), ...ahead.flatMap((c) => [c.start, ...slotsLeft(c.b, c.key)])], 90);

    /** Does another booking of this person, not called off, begin at that minute? */
    const taken = (t: number, but: string) => all.some((x) => x.id !== but && x.start === t && !['cancelled', 'expired'].includes(String(x.b.status)));
    let kin: Keepers | null = null;
    const notAnothers = async (some: Evt[], c: Spot) => {
      if (!some.length) return some;
      const from = Math.min(...events.map((e) => e.start));
      const to = Math.max(...events.map((e) => e.end));
      const numbers = kin ??= await keepers(uid, all.filter((x) => x.start >= from && x.start <= to).map((x) => x.b));
      return some.filter((e) => !anothers(e, numbers, c));
    };
    /** Seen to already, as another cleaning's. */
    const settled = new Set<string>();
    /** The old ones that name no booking, and are this cleaning's all the same. */
    const nameless = (c: Spot, like: { title?: string; location?: string } | null) =>
      events.filter((e) => e.plain && !settled.has(e.id) && onItsSlots(e, c) && !taken(e.start, c.id) && readsAs(e, c, like));
    for (const c of ahead) {
      try {
        const tagged = events.filter((e) => e.tag === c.id);
        // Called off: every event that names it goes, whoever put it there; and
        // one that names none, on an hour it stood at. How its own read was kept
        // as that was taken out (removeBookingFromCalendar). A request nobody
        // approved had none.
        if (c.b.status === 'cancelled') {
          for (const e of tagged) await takeOff(e.id);
          const was = await readStore(`${c.key}_was`);
          const old = c.b.cancelledFrom === 'pending' ? [] : nameless(c, was ? JSON.parse(was) : null).filter((e) => !e.far);
          for (const e of await notAnothers(old, c)) { settled.add(e.id); await takeOff(e.id); }
          if (was) await SecureStore.deleteItemAsync(`${c.key}_was`).catch(() => {});
          continue;
        }

        const kept = await readStore(c.key);
        const its = async (e: Evt | null) => (e && await isItsOwn(e, c, await readMark(c.key)) ? e : null);
        const held = events.find((e) => e.id === kept) ?? null;
        const own = await its(held);
        const free = await notAnothers([...tagged, ...nameless(c, own)].filter((e) => e !== own), c);
        const near = (e: Evt) => !e.far || (!!own && e.calendarId === own.calendarId);
        if (free.some(near)) {
          // Its own is somewhere this look did not reach — a calendar its owner hid, another month: not decided here.
          const elsewhere = !held && !!kept && !!(await its(await readEvent(kept)));
          if (!elsewhere) {
            for (const e of free) settled.add(e.id);
            if (!(await leaveOne(c, own, free.filter(near)))) logError('calendarSync:stuck', c.id);
          }
        }
        // Perhaps somebody else's: it stays, but not on an hour the cleaning left.
        for (const e of free) if (!near(e) && e.start !== c.start && onItsSlots(e, c)) { settled.add(e.id); await putThere(e, c, false); }
        if (wasMoved(c.b, c.key)) await alongside(c);
      } catch (err) {
        // In doubt it is left: seen to at the next start.
        logError('calendarSync:tidy', err);
      }
    }
    // What is over, or not this account's any more, leaves the list.
    const still = new Set(all.filter((c) => c.end > Date.now()).map((c) => c.id));
    for (const [i, ids] of (await listOf(uid)).entries()) if (ids.some((id) => !still.has(id))) await writePart(uid, i, ids.filter((id) => still.has(id)));
  }).catch((err) => logError('calendarSync:tidy', err));
}

/**
 * Cleanings given another time, told by the push while the app is closed
 * (lib/calendarTask): their events go along now, not at the next opening. Only
 * for the account the push names, and only an event this phone has; one it has
 * not is written when the app is next open.
 *
 * `uid` comes from the push for the reason `evtKey` gives.
 */
export function moveInCalendar(moves: { bookingId: string; bookingDate: string; startTime: string; uid?: string }[]): Promise<void> {
  if (!moves.some((m) => m.uid)) return Promise.resolve();
  return inTurn(async () => {
    if ((await Calendar.getCalendarPermissionsAsync()).status !== 'granted') return;
    const todo: { c: Spot; own: Evt | null; mark: Mark | null; was: number[] }[] = [];
    for (const m of moves) {
      if (!m.uid) continue;
      try {
        const key = evtKey(m.bookingId, m.uid);
        const kept = await readStore(key);
        if (!kept) continue;
        const mark = await readMark(key);
        const e = await readEvent(kept);
        // Put there already, by the app itself: its owner may have dragged it since.
        if (mark?.ok && mark.start === startDateOf(m)?.getTime()) continue;
        // As long as it was: a move changes the day and the hour only.
        const span = mark ?? e;
        const from = startDateOf(m);
        // Held up on the way: the app has just heard of a later move, away from
        // there. Heard a while ago, it is asleep, and this one moves it back.
        const last = Date.now() - (heardAt.get(key) ?? 0) < 120000 ? told.get(key) : undefined;
        if (from && last && startDateOf({ bookingDate: last.movedFromDate, startTime: last.movedFromTime })?.getTime() === from.getTime()) continue;
        const until = span && endDateOf({ ...m, hours: (span.end - span.start) / 3600000 });
        if (!from || !until) continue;
        const c: Spot = { id: m.bookingId, uid: m.uid, key, start: from.getTime(), end: until.getTime(), role: 'client' };
        todo.push({ c, own: e && await isItsOwn(e, c, mark) ? e : null, mark, was: [...(mark ? [mark.start] : []), ...(e ? [e.start] : [])] });
      } catch (err) {
        logError('calendarSync:push', err);
      }
    }
    if (!todo.length) return;
    const events = await eventsAround(todo.flatMap((x) => [x.c.start, ...x.was]));
    for (const { c, own, mark } of todo) {
      try {
        // Which of the old ones without a booking in their notes are this
        // cleaning's cannot be told here, without the list of bookings.
        const tagged = events.filter((e) => e.tag === c.id && e.id !== own?.id && (!e.far || e.calendarId === own?.calendarId));
        const kin = tagged.length ? await keepers(c.uid, [{ id: c.id }]) : null;
        const free = tagged.filter((e) => !anothers(e, kin!, c));
        if (own || free.length) {
          if (await leaveOne(c, own, free)) carried.add(c.key); else logError('calendarSync:stuck', c.id);
          noteLeft(c, mark);
        }
        await alongside(c);
      } catch (err) {
        logError('calendarSync:push', err);
      }
    }
  }).catch((err) => logError('calendarSync:push', err));
}

/**
 * Take a booking's events out (cancelled, or given back): the one written here,
 * and any other that names it in its notes. Silently does nothing if there is none.
 */
export function removeBookingFromCalendar(
  bookingId: string,
  b?: CalendarBooking,
  opts: { sweep?: boolean; uid?: string } = {},
): Promise<void> {
  const uid = opts.uid ?? auth.currentUser?.uid ?? 'anon';
  return inTurn(async () => {
    const key = evtKey(bookingId, uid);
    const kept = await readStore(key);
    const start = b ? startDateOf(b)?.getTime() : undefined;
    const end = b ? endDateOf(b)?.getTime() : undefined;
    const mark = kept ? await readMark(key) : null;
    let own: Evt | null = null;
    // Called off, and not given back or declined: a push of the background task says only that.
    const cancelled = !b || b.status === 'cancelled';
    // No stored event means this device never added one for the booking —
    // nothing to remove.
    if (kept) {
      const c: Spot = { id: bookingId, uid, key, start: start ?? NaN, end: end ?? NaN, role: b?.cleanerId === uid ? 'cleaner' : 'client', b };
      const e = await readEvent(kept);
      own = e && await isItsOwn(e, c, mark) ? e : null;
      // The key is only dropped once the event is actually gone. It used to
      // be deleted regardless: a failed delete then left the entry sitting
      // in the calendar with nothing left pointing at it, so no later
      // cancellation could ever find it again.
      if (!own || await takeOff(kept)) {
        for (const k of [key, `${key}_at`, `${key}_again`]) await SecureStore.deleteItemAsync(k).catch(() => {});
        await noteSynced(bookingId, false, uid);
        // How it read, for the next look in the calendar: one put in from the
        // website may stand on an hour this cleaning left, and only the list of all
        // the bookings tells whose that hour is now (tidyCalendar).
        if (own && cancelled && own.end > Date.now()) {
          await SecureStore.setItemAsync(`${key}_was`, JSON.stringify({ title: own.title, location: own.location })).catch(() => {});
        }
      }
    }
    // One there was nothing of here, months ago, on every launch: no look for each.
    if (!kept && !opts.sweep) return;

    // The sweep is OFF unless asked for, and that default matters.
    //
    // It exists to catch duplicates left by a race that older builds had, and
    // it identifies events by start minute alone — it cannot tell which booking
    // an event belongs to. Run it on every snapshot, as the root listener did,
    // and every past cancellation keeps re-sweeping its old slot: book the same
    // hour again later and the new event is created and then deleted moments
    // afterwards by the ghost of the cancelled one.
    //
    // So it runs only on a genuine transition to cancelled, once, and never
    // again for that booking. Never for a request nobody approved, which had no
    // event to leave behind, and never on an event kept for another booking.
    // One that stood with its own, and read the same, goes with it either way.
    const sweep = !!opts.sweep && !!b && b.cancelledFrom !== 'pending' && start !== undefined;
    const events = (await eventsAround([start, mark?.start, ...slotsLeft(b, key)]))
      .filter((e) => (e.tag === bookingId ? !e.far || cancelled : e.plain && !e.far && ((sweep && e.start === start)
        || (!!own?.title && stands(e, own) && same(e.title, own.title) && same(e.location, own.location)))));
    if (!events.length) return;
    const kin = await keepers(uid, b ? [b] : [{ id: bookingId }]);
    for (const e of events) {
      // Another account's of this phone stays — unless the cleaning is off, which it is for both.
      const off = b?.status === 'cancelled' && (kin.get(e.id) ?? []).every((k) => k.id === bookingId || e.tag === bookingId);
      if (off || !anothers(e, kin, { id: bookingId, uid })) await takeOff(e.id);
    }
  }).catch((err) => logError('calendarSync:remove', err));
}

/** Closed cleanings whose event was seen to since the app started. */
const placeClosed = new Set<string>();

/**
 * The client's address goes out of the provider's own calendar as well, once the
 * server has closed it to her, three days after the cleaning (24.12.2026): the
 * event stays, with everything its owner wrote on it, and without the place. Only
 * an event this app wrote for that cleaning. Hers alone: a client keeps his own.
 */
export async function closeCalendarPlaces(rows: readonly (CalendarBooking & { closedAt?: string })[]): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  for (const b of rows) {
    if (!b?.closedAt || b.cleanerId !== uid || placeClosed.has(b.id)) continue;
    placeClosed.add(b.id);
    const key = evtKey(b.id, uid);
    try {
      // Most have none here, or were seen to on an earlier day: one look in the store, and no queue.
      const kept = await readStore(key);
      if (!kept || await readStore(`${key}_shut`)) continue;
      if ((await Calendar.getCalendarPermissionsAsync()).status !== 'granted') { placeClosed.delete(b.id); return; }
      await inTurn(async () => {
        const e = await readEvent(kept);
        if (e?.ours && (!e.tag || e.tag === b.id) && e.location) {
          const c: Spot = { id: b.id, uid, key, start: e.start, end: e.end, role: 'cleaner' };
          await Calendar.updateEventAsync(kept, { ...wordsOf(e, c, true), location: '' });
        }
        await SecureStore.setItemAsync(`${key}_shut`, '1');
      });
    } catch (err) {
      placeClosed.delete(b.id);
      logError('calendarSync:place', err);
    }
  }
}

// ─── Calendar access, as the booking cards show it (Ofek 18.12.2026) ─────────
//
// With access, every confirmed booking goes into the phone's calendar by itself
// (the listeners in app/_layout), so a card needs no button. Without it nothing
// does — so the card offers "add to calendar", and one tap asks for access and
// puts every booking in, not only the one tapped. The cards, the profile switch
// and the listeners share this one reading of the permission.

/** null until the permission has been read once. */
export type CalendarAccess = 'granted' | 'off' | null;

let access: CalendarAccess = null;
const accessSubs = new Set<(a: CalendarAccess) => void>();
const grantedSubs = new Set<() => void>();
let watchingAppState = false;

/** Read once more on every return to the app: access is also given (or taken)
 *  in the system settings, and the cards should follow without a restart. */
function watchAppState(): void {
  if (watchingAppState) return;
  watchingAppState = true;
  AppState.addEventListener('change', st => { if (st === 'active') void refreshCalendarAccess(); });
}

export async function refreshCalendarAccess(): Promise<CalendarAccess> {
  try {
    const { status } = await Calendar.getCalendarPermissionsAsync();
    const next: CalendarAccess = status === 'granted' ? 'granted' : 'off';
    const was = access;
    access = next;
    if (was !== next) {
      accessSubs.forEach(f => f(next));
      // Turned on while the app runs — the card's button, the profile switch,
      // or the system settings and back: the bookings already there go into
      // the calendar now, not at the next launch.
      if (next === 'granted' && was === 'off') grantedSubs.forEach(f => f());
    }
  } catch (err) {
    logError('calendarSync:access', err);
  }
  return access;
}

/** Called each time access goes from off to on while the app runs. */
export function onCalendarGranted(f: () => void): () => void {
  grantedSubs.add(f);
  watchAppState();
  void refreshCalendarAccess();
  return () => { grantedSubs.delete(f); };
}

/**
 * Does the app keep this phone's calendar? Told at once, and at every change:
 * access is given, and there is a calendar to write in.
 */
export function onCalendarKept(f: (kept: boolean) => void): () => void {
  let live = true;
  const tell = (a: CalendarAccess) => {
    if (a !== 'granted') { if (a) f(false); return; }
    writableCalendarId().then((id) => { if (live && access === 'granted') f(!!id); }, (err) => logError('calendarSync:kept', err));
  };
  accessSubs.add(tell);
  watchAppState();
  if (access) tell(access);
  void refreshCalendarAccess();
  return () => { live = false; accessSubs.delete(tell); };
}

export function useCalendarAccess(): CalendarAccess {
  const [a, setA] = useState<CalendarAccess>(access);
  useEffect(() => {
    accessSubs.add(setA);
    watchAppState();
    setA(access);
    void refreshCalendarAccess();
    return () => { accessSubs.delete(setA); };
  }, []);
  return a;
}

/**
 * The card's "add to calendar" and the profile switch: asks for access, and
 * where the system will not ask again (refused for good on Android, denied on
 * iOS) offers its settings page, the only way left. On success every confirmed
 * booking is written in (onCalendarGranted, in app/_layout).
 */
let enabling: Promise<boolean> | null = null;

export function enableCalendarSync(): Promise<boolean> {
  // One request at a time: a quick double tap made a second one (rejected on
  // Android, a second "open settings" alert on iOS — review 18.12.2026).
  if (!enabling) enabling = enableCalendarSyncOnce().finally(() => { enabling = null; });
  return enabling;
}

async function enableCalendarSyncOnce(): Promise<boolean> {
  try {
    const { status, canAskAgain } = await Calendar.requestCalendarPermissionsAsync();
    const granted = status === 'granted';
    if (!granted && !canAskAgain) {
      Alert.alert(trNow('calSectionTitle'), trNow('calBlockedMsg'), [
        { text: trNow('cancel'), style: 'cancel' },
        { text: trNow('openSettingsBtn'), onPress: () => { Linking.openSettings().catch(() => {}); } },
      ]);
    }
    await refreshCalendarAccess();
    return granted;
  } catch (err) {
    logError('calendarSync:enable', err);
    return false;
  }
}
