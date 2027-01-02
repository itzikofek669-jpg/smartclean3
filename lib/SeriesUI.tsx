import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, ScrollView, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { collection, doc, getDoc, getDocs, limit, query, where, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { T, useAppColors } from './LanguageContext';
import { sheetBox, sheetHost } from './wide';
import { trNow, trLang } from './trNow';
import translations from './translations';
import { logError } from './logError';
import { notify } from './notify';
import { BTN, BTN_SM, BTN_SM_TEXT } from './buttonStyles';
import { everyDate, DIARY_BLOCK_NAME, type DiaryEntry } from './workDiary';
import {
  EMPLOYER_INFO_URL, SERIES_AHEAD, isRecurring, seriesDate, seriesDates, seriesClashes, forwardKeeps, staysFor, staysNoted, minutesOfTime, shortDate, type BusyWindow,
} from './recurringSeries';
import { busyWindowsOn } from './cleanerTraits';
import { hoursToMoveTo, movedHour, openingMove, rescheduleDays, withinWorkingHours, slotsExcept, type DayChoice, type MoveFrom } from './reschedulePick';
import { canAskOneOffMove, canOfferHour, oneOffOpenRequest } from './rescheduleOneOff';
import { israelWall, startDateOf } from './bookingSlot';
import { israelNow } from './urgentRequest';
import { tellApproved, tellOffered } from './tellApproved';
import { useNow } from './useNow';
import { useBlocked } from './useBlocked';
import { SAVE_WAIT_MS } from './statusChange';
import { within } from './within';
import { termsBeforeExtension } from './bookingAmount';

/**
 * A regular cleaning as a series approved once (lib/recurringSeries,
 * 17.12.2026) — what each side sees of it in the app:
 *
 *   • SeriesPreview — the booking form: which visits will be booked.
 *   • SeriesApproveBox — the provider's approval: the visits it books for her,
 *     the dates she is busy on struck out.
 *   • SeriesStrip — under the next visit in "my bookings": the rest of it, and
 *     calling visits off.
 *   • SeriesCancelSheet — which visits; the provider also decides whether
 *     their hours stay blocked.
 *   • RescheduleSheet / RescheduleRequest — a new time for a visit, asked by
 *     either side and approved by the other (17.12.2026).
 *   • OneOffMove — the same two on a booking that is no visit of a series
 *     (23.12.2026).
 *
 * The visits themselves are booked, called off and moved by the notify server
 * (worker/notify.js ensureSeries / series_cancel / reschedule_*). The website
 * shows the same: src/components/SeriesUI.tsx.
 */

const LIVE = ['pending', 'confirmed', 'onway', 'active'];

function dayName(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date ?? ''));
  if (!m) return '';
  const wd = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  const pick = (L: string) => (translations as any)[L]?.serDays?.[wd];
  return String(pick(trLang()) ?? pick('he') ?? '');
}

/** Past midnight the clock goes on, as on the job's own card: four hours from 22:00 end at 02:00 and not at "24:00" (24.12.2026). */
function endTime(startTime: string, hours: number): string {
  const s = minutesOfTime(startTime);
  if (s === null) return '';
  const e = (s + Math.round((Number(hours) > 0 ? Number(hours) : 2) * 60)) % (24 * 60);
  return `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`;
}

/** "Every Wednesday · 10:00–13:00", in the reader's language. */
export function seriesHeadline(date: string, startTime: string, hours: number, recurring: unknown): string {
  if (!isRecurring(recurring)) return '';
  // One unit, left to right, on one line: in Hebrew and Arabic the range read
  // backwards and broke after the dash (\u2066…\u2069 isolate it, \u2060 holds it together).
  const time = `\u2066${String(startTime ?? '').trim()}\u2060–\u2060${endTime(startTime, hours)}\u2069`;
  return trNow(recurring === 'weekly' ? 'serWeekly' : 'serMonthly', { day: dayName(date), time });
}

/** Date chips; the ones in `clashes` struck out in amber. */
export function SeriesDateChips({ dates, clashes }: { dates: string[]; clashes?: Set<string> }) {
  const C = useAppColors();
  return (
    <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
      {dates.map(d => {
        const off = !!clashes?.has(d);
        return (
          <View key={d} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1,
            backgroundColor: off ? '#FFF6E5' : C.white, borderColor: off ? '#F3D9A4' : C.blueBorder }}>
            <T style={{ fontSize: 13, fontWeight: '800', color: off ? '#B45309' : C.textDark,
              textDecorationLine: off ? 'line-through' : 'none' }}>{shortDate(d)}</T>
          </View>
        );
      })}
    </View>
  );
}

const box = (C: ReturnType<typeof useAppColors>) => ({
  backgroundColor: C.blueLight, borderWidth: 1.5, borderColor: C.blueBorder, borderRadius: 16, padding: 14, gap: 8,
});

function Heading({ text }: { text: string }) {
  const C = useAppColors();
  return (
    <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
      <MaterialIcons name="repeat" size={18} color={C.blue} />
      <T style={{ flex: 1, fontSize: 15, fontWeight: '900', color: C.textDark, textAlign: 'right' }}>{text}</T>
    </View>
  );
}

/** A regular cleaning may make the client an employer (serEmployer, 25.12.2026): said where it is chosen, before it is sent. */
function EmployerNote() {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  return (
    <View style={{ gap: 2 }}>
      <T style={{ fontSize: 13, color: C.textDark, lineHeight: 20, textAlign: 'right' }}>{trNow('serEmployer')}</T>
      <T accessibilityRole="link" style={{ fontSize: 13, fontWeight: '700', color: C.blue, lineHeight: 20, paddingVertical: 6, textAlign: 'right', textDecorationLine: 'underline' }}
        onPress={() => { Linking.openURL(EMPLOYER_INFO_URL).catch(err => logError('series:employerInfo', err)); }}>
        {trNow('serEmployerLink')}
      </T>
    </View>
  );
}

/** The booking form: every visit the series books, and how it works. */
export function SeriesPreview({ date, startTime, hours, recurring }: {
  date: string; startTime: string; hours: number; recurring: unknown;
}) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  if (!isRecurring(recurring)) return null;
  if (!date) return <View style={box(C)}><EmployerNote /></View>;
  const dates = [date, ...seriesDates(date, recurring, SERIES_AHEAD[recurring]).map(w => w.date)];
  const align = { textAlign: 'right' } as const;
  return (
    <View style={box(C)}>
      <Heading text={seriesHeadline(date, startTime, hours, recurring)} />
      <T style={{ fontSize: 13, fontWeight: '800', color: C.textDark, ...align }}>{trNow('serNext')}</T>
      <SeriesDateChips dates={dates} />
      <T style={{ fontSize: 13, color: C.textDark, lineHeight: 20, ...align }}>{trNow('serExplain')}</T>
      <EmployerNote />
    </View>
  );
}

/**
 * Her own hours as published on her profile (busySlots, pendingSlots): what a
 * new visit would clash with. Read once; the server checks again when it books.
 */
export function useOwnBusyWindows(uid: string | undefined, enabled: boolean): BusyWindow[] {
  const [rows, setRows] = useState<BusyWindow[]>([]);
  useEffect(() => {
    if (!uid || !enabled) return;
    let live = true;
    getDoc(doc(db, 'users', uid))
      .then(snap => {
        if (!live) return;
        const d: any = snap.data() || {};
        const all = [...(Array.isArray(d.busySlots) ? d.busySlots : []), ...(Array.isArray(d.pendingSlots) ? d.pendingSlots : [])];
        setRows(everyDate(all)
          .filter((w: any) => w && typeof w.date === 'string' && Number.isFinite(Number(w.s)) && Number.isFinite(Number(w.e)))
          .map((w: any) => ({ date: w.date, s: Number(w.s), e: Number(w.e) })));
      })
      .catch(err => logError('series:busy', err));
    return () => { live = false; };
  }, [uid, enabled]);
  return rows;
}

/** The provider's approval of a regular cleaning: what approving books for her. */
export function SeriesApproveBox({ b, busy }: { b: any; busy: BusyWindow[] }) {
  const C = useAppColors();
  const ahead = isRecurring(b?.recurring) ? SERIES_AHEAD[b.recurring as 'weekly' | 'monthly'] : 0;
  const dates = useMemo(
    () => (ahead ? seriesDates(String(b.bookingDate || ''), b.recurring, ahead).map(w => w.date) : []),
    [ahead, b?.bookingDate, b?.recurring],
  );
  const clashes = useMemo(
    () => seriesClashes(dates, String(b?.startTime || ''), Number(b?.hours) || 2, busy),
    [dates, b?.startTime, b?.hours, busy],
  );
  if (!ahead || !dates.length) return null;
  const align = { textAlign: 'right' } as const;
  const free = dates.length - clashes.size;
  return (
    <View style={box(C)}>
      <Heading text={`${trNow('serTitle')} · ${seriesHeadline(String(b.bookingDate), String(b.startTime), Number(b.hours) || 2, b.recurring)}`} />
      {Number(b.total) > 0 && <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, ...align }}>{`₪${Number(b.total)} ${trNow('serPerVisit')}`}</T>}
      {free > 0 && <T style={{ fontSize: 13, color: C.textDark, lineHeight: 20, ...align }}>{trNow('serApproveSub', { n: free })}</T>}
      <SeriesDateChips dates={dates} clashes={clashes} />
      {clashes.size > 0 && (
        <T style={{ fontSize: 12.5, fontWeight: '700', color: '#B45309', lineHeight: 19, ...align }}>
          {trNow('serClash', { dates: [...clashes].map(shortDate).join(', ') })}
        </T>
      )}
    </View>
  );
}

const whenKey = (v: any) => `${v.bookingDate || ''}T${v.startTime || ''}`;

/**
 * "My bookings", active, in date order — each visit of a regular cleaning
 * near its own day (Ofek 18.12.2026). A visit is a card of its own from two
 * weeks before it (SERIES_CARD_DAYS): at most two of a weekly series at a
 * time, one of a monthly, so the list never fills with the whole run; the
 * next visit always is one. The visits further on are listed under the
 * series' first card, in a SeriesStrip, with the buttons for the series.
 */
export const SERIES_CARD_DAYS = 14;
export function collapseSeries<B extends { id: string; seriesId?: string; bookingDate?: string; startTime?: string }>(list: B[], today = localToday().today): { shown: B[]; strips: Map<string, { rest: B[]; all: B[] }> } {
  const until = (() => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + SERIES_CARD_DAYS);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  })();
  const byWhen = (a: B, z: B) => whenKey(a).localeCompare(whenKey(z));
  const groups = new Map<string, B[]>();
  for (const b of list) {
    if (!b.seriesId) continue;
    groups.set(b.seriesId, [...(groups.get(b.seriesId) ?? []), b]);
  }
  const later = new Set<B>();
  const strips = new Map<string, { rest: B[]; all: B[] }>();
  for (const g of groups.values()) {
    const all = [...g].sort(byWhen);
    const rest = all.filter((v, i) => i > 0 && !(until && String(v.bookingDate || '') <= until));
    for (const v of rest) later.add(v);
    strips.set(String(all[0].id), { rest, all });
  }
  return { shown: list.filter((b) => !later.has(b)).sort(byWhen), strips };
}

/** Under the next visit of a series: the visits after it, and calling some off. */
export function SeriesStrip({ first, rest, all: every, forCleaner, uid, inCard = false }: { first: any; rest: any[]; all?: any[]; forCleaner: boolean; uid?: string; inCard?: boolean }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const SHOW = 4;
  const later = rest.filter(v => LIVE.includes(String(v.status)));
  const dates = later.map(v => String(v.bookingDate));
  const align = { textAlign: 'right' } as const;
  const name = forCleaner ? (first.clientName || trNow('clientWord')) : (first.cleanerName || trNow('providerWord'));
  const [moveSheet, setMoveSheet] = useState(false);
  // Moving and calling off go through the server, which hears no blocked account.
  const blocked = useBlocked();
  // Every visit of the series, the ones with cards of their own above too:
  // the buttons act on the whole series.
  const all = every?.length ? every : [first, ...rest];
  // One request at a time: while one waits, it is shown instead of the button. Until
  // the visit's own hour, as the server takes an answer and as on a one-off booking:
  // it stayed all day, and "approve" said the hour asked for was no longer free
  // (24.12.2026).
  const now = useNow();
  const asked = all.find(v => v?.reschedule && typeof v.reschedule === 'object'
    && (v.status === 'pending' || v.status === 'confirmed') && (startDateOf(v)?.getTime() ?? Infinity) > now);
  // "Every <day> · <hours>" from the visits that keep the rhythm: the latest
  // one not moved on its own (a visit moved alone is off it).
  // A visit a "from now on" move wrote (rescheduleOne false) comes first: a
  // later one it left on the old day must not bring the old rhythm back
  // (review 18.12.2026).
  const latest = [...all].filter(v => LIVE.includes(String(v.status))).sort((a, z) => whenKey(z).localeCompare(whenKey(a)));
  const rhythm = latest.find(v => v.rescheduleOne === false) ?? latest.find(v => v.rescheduleOne !== true) ?? first;
  // The series' own terms, not one visit's more time: approved on today's
  // visit, it read "every Tuesday · 07:35–10:35 · ₪360" while every other
  // visit stays ₪270 (verify, 22.12.2026). An extension is for that visit
  // only (lib/bookingAmount termsBeforeExtension); its card says it.
  const rhythmHours = termsBeforeExtension(rhythm).hours;
  const agreed = termsBeforeExtension(first).total;
  return (
    // Inside the client's card, which opens the booking when tapped: the box
    // takes its own touches, so a tap on its dates does not open it too.
    <View onStartShouldSetResponder={inCard ? () => true : undefined} style={inCard ? box(C) : { ...box(C), marginTop: -6, marginBottom: 12, borderTopStartRadius: 6, borderTopEndRadius: 6 }}>
      <Heading text={trNow('serWith', { name })} />
      <T style={{ fontSize: 13, fontWeight: '700', color: C.textDark, ...align }}>
        {seriesHeadline(String(rhythm.bookingDate), String(rhythm.startTime), Number(rhythmHours) || 2, rhythm.recurring)}
        {agreed != null ? ` · ₪${String(agreed)} ${trNow('serPerVisit')}` : ''}
      </T>
      {dates.length > 0 && (
        <>
          <T style={{ fontSize: 13, fontWeight: '800', color: C.textDark, ...align }}>{trNow(all.length > rest.length + 1 ? 'serLater' : 'serNext')}</T>
          <SeriesDateChips dates={open ? dates : dates.slice(0, SHOW)} />
          {dates.length > SHOW && (
            <TouchableOpacity accessibilityRole="button" onPress={() => setOpen(o => !o)} style={{ alignSelf: 'flex-end', paddingVertical: 2 }}>
              <T style={{ fontSize: 13, fontWeight: '800', color: C.blue, textAlign: 'center' }}>
                {open ? trNow('serHide') : trNow('serMore', { n: dates.length - SHOW })}
              </T>
            </TouchableOpacity>
          )}
        </>
      )}
      {asked && !blocked && <RescheduleRequest visit={asked} visits={all} forCleaner={forCleaner} name={name} />}
      {/* Small, side by side — not across the card (Ofek 18.12.2026). */}
      {!blocked && <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
        {!asked && (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setMoveSheet(true)}
            style={{ ...BTN_SM, backgroundColor: C.blue }}
          >
            <T style={{ ...BTN_SM_TEXT, color: '#fff', textAlign: 'center' }}>{trNow('rsBtn')}</T>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => setSheet(true)}
          style={{ ...BTN_SM, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue }}
        >
          <T style={{ ...BTN_SM_TEXT, color: C.blue, textAlign: 'center' }}>{trNow('serCancelBtn')}</T>
        </TouchableOpacity>
      </View>}
      {moveSheet && (
        <RescheduleSheet visits={all} forCleaner={forCleaner} name={name} onClose={() => setMoveSheet(false)} />
      )}
      <SeriesCancelSheet
        visible={sheet}
        visits={all}
        forCleaner={forCleaner}
        uid={uid}
        onClose={() => setSheet(false)}
      />
    </View>
  );
}

/**
 * "שינוי מועד" on a booking that is no visit of a series (Ofek, 23.12.2026):
 * the button, or in its place the request that waits on the booking — the
 * series' own sheet and box. On both sides' cards under "פעילות", where a
 * series has its box. On a request the provider has not answered it is hers
 * alone, "להציע מועד אחר" (24.12.2026): the client's yes closes the booking at
 * the hour she offered.
 *
 * Which booking, and until when, is the shared rule the server asks too
 * (lib/rescheduleOneOff), on the minute clock: the button and the box go by
 * themselves once the booking's hour has come. Null for a visit of a series.
 */
export function OneOffMove({ b, forCleaner }: { b: any; forCleaner: boolean }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const C = useAppColors();
  const now = israelNow(new Date(useNow())).getTime();
  const [sheet, setSheet] = useState(false);
  const blocked = useBlocked();
  const open = oneOffOpenRequest(b, now);
  const offers = forCleaner && canOfferHour(b, now);
  const can = offers || canAskOneOffMove(b, now);
  // The booking changed under an open sheet (the other side asked first, she is
  // on her way): the sheet goes, and is shut for good. Left "open", it came up
  // by itself the moment that request was declined.
  if (sheet && !can) setSheet(false);
  if (!open && !can) return null;
  if (blocked) return null;
  const name = forCleaner ? (b.clientName || trNow('clientWord')) : (b.cleanerName || trNow('providerWord'));
  return (
    // The client's card opens the booking when tapped: this row takes its own
    // touches, as the series' box does there.
    <View onStartShouldSetResponder={() => true} style={{ gap: 8 }}>
      {open ? <RescheduleRequest visit={b} visits={[b]} forCleaner={forCleaner} name={name} single /> : (
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setSheet(true)}
            style={{ ...BTN_SM, backgroundColor: C.blue }}
          >
            <T style={{ ...BTN_SM_TEXT, color: '#fff', textAlign: 'center' }}>{trNow(offers ? 'rsCounter' : 'rsBtn')}</T>
          </TouchableOpacity>
        </View>
      )}
      {sheet && can && <RescheduleSheet visits={[b]} forCleaner={forCleaner} name={name} single onClose={() => setSheet(false)} />}
    </View>
  );
}

/** Visits still ahead that can be called off: not under way, not over. */
function cancellable(visits: any[], now = Date.now()): any[] {
  return visits
    .filter(v => v.status === 'pending' || v.status === 'confirmed')
    .filter(v => {
      const at = startDateOf(v);
      return !at || at.getTime() > now;
    })
    .sort((a, z) => whenKey(a).localeCompare(whenKey(z)));
}

const newKey = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * Call visits of a series off. The provider who keeps her hours gets each as a
 * block in her work diary first — her app publishes her hours from her live
 * bookings and her diary, so without one they would free up at the next
 * publish. Resolves true when the server did it.
 */
export async function cancelSeriesVisits(opts: {
  seriesId: string; visits: any[]; all: boolean; keep: boolean; forCleaner: boolean; uid?: string;
}): Promise<boolean> {
  const { seriesId, visits, all, keep, forCleaner, uid } = opts;
  const key = newKey();
  const blocks: string[] = [];
  const takeBack = async () => {
    const undo = writeBatch(db);
    blocks.forEach(id => undo.delete(doc(db, 'users', uid!, 'diary', id)));
    await undo.commit().catch(err => logError('series:keepUndo', err));
  };
  if (forCleaner && keep && uid && visits.length) {
    try {
      const batch = writeBatch(db);
      const now = new Date().toISOString();
      for (const v of visits) {
        const ref = doc(collection(db, 'users', uid, 'diary'));
        const entry: DiaryEntry = {
          date: String(v.bookingDate), startTime: String(v.startTime).trim(),
          hours: Math.min(12, Number(v.hours) > 0 ? Number(v.hours) : 2), repeat: 'once', skip: [],
        };
        batch.set(ref, { ...entry, clientName: DIARY_BLOCK_NAME, createdAt: now, updatedAt: now });
        blocks.push(ref.id);
      }
      await within(SAVE_WAIT_MS, batch.commit());
    } catch (err) {
      logError('series:keep', err);
      // With no answer they may still land, over visits that were never called off:
      // the taking back waits in the same queue, behind them (24.12.2026).
      void takeBack();
      return false;
    }
  }
  const r = await notify({
    event: 'series_cancel', seriesId, key,
    ...(all ? { all: true } : { ids: visits.map(v => v.id) }),
    ...(forCleaner ? { keep } : {}),
  });
  if (r.ok) return true;
  // No answer is not "not done": the server may have called them off and the
  // reply been lost. Undoing her blocks then freed the hours she chose to keep
  // (review 17.12.2026) — so look first.
  if (await calledOffBy(key, forCleaner, uid)) return true;
  if (blocks.length && uid) {
    // Not called off: the blocks would only hold her hours twice. Take them back.
    // Not without end either: the answer above may be missing because the line is.
    await within(SAVE_WAIT_MS, takeBack()).catch(() => {});
  }
  return false;
}

/**
 * Whether this request (its key) already called visits off. A query by the
 * caller's own side, not a read of each visit: the rules refuse the provider a
 * single read of a booking once it is cancelled (review 17.12.2026).
 */
async function calledOffBy(key: string, forCleaner: boolean, uid?: string): Promise<boolean> {
  if (!uid) return false;
  try {
    const snap = await getDocs(query(collection(db, 'bookings'),
      where(forCleaner ? 'cleanerId' : 'clientUid', '==', uid), where('seriesCancel', '==', key), limit(1)));
    return !snap.empty;
  } catch {
    return false;
  }
}

/** Which visits to call off — some or all; the provider also says what becomes of her hours. */
export function SeriesCancelSheet({ visible, visits, forCleaner, uid, onClose }: {
  visible: boolean; visits: any[]; forCleaner: boolean; uid?: string; onClose: () => void;
}) {
  const C = useAppColors();
  const { width: winW } = useWindowDimensions();
  const list = useMemo(() => cancellable(visits), [visits]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) { setPicked(new Set()); setKeep(true); } }, [visible]);
  const seriesId = String(visits.find(v => v.seriesId)?.seriesId || '');
  const align = { textAlign: 'right' } as const;
  const toggle = (id: string) => setPicked(p => {
    const n = new Set(p);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const run = async (all: boolean) => {
    if (busy || !seriesId) return;
    const chosen = all ? list : list.filter(v => picked.has(v.id));
    if (!all && !chosen.length) { Alert.alert('', trNow('serPickOne')); return; }
    setBusy(true);
    try {
      const ok = await cancelSeriesVisits({ seriesId, visits: chosen, all, keep, forCleaner, uid });
      if (ok) onClose();
      else Alert.alert('', trNow('serFailed'));
    } finally {
      setBusy(false);
    }
  };
  const askAll = () => Alert.alert(trNow('serCancelAll'), trNow('serAllConfirm'), [
    { text: trNow('closeBtn'), style: 'cancel' },
    { text: trNow('serCancelAll'), style: 'destructive', onPress: () => { void run(true); } },
  ]);
  const radio = (on: boolean, title: string, sub: string, onPress: () => void) => (
    <TouchableOpacity accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={onPress}
      style={{ flexDirection: 'row-reverse', gap: 10, alignItems: 'flex-start', padding: 12, borderRadius: 14, borderWidth: 1.5,
        borderColor: on ? C.blue : C.blueBorder, backgroundColor: on ? C.blueLight : C.white }}>
      <MaterialIcons name={on ? 'radio-button-checked' : 'radio-button-unchecked'} size={22} color={C.blue} />
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontSize: 14, fontWeight: '800', color: C.textDark, ...align }}>{title}</T>
        <T style={{ fontSize: 12.5, color: C.textSub, lineHeight: 18, ...align }}>{sub}</T>
      </View>
    </TouchableOpacity>
  );
  const n = picked.size;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', ...sheetHost(winW) }}>
        <View style={[{ backgroundColor: C.white, borderTopStartRadius: 28, borderTopEndRadius: 28, padding: 22, paddingBottom: 36, gap: 12, maxHeight: '88%' }, sheetBox(winW)]}>
          <T style={{ fontSize: 20, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>{trNow('serSheetTitle')}</T>
          {list.length === 0 ? (
            <T style={{ fontSize: 14, color: C.textSub, textAlign: 'center' }}>{trNow('serNoneToCancel')}</T>
          ) : (
            <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ gap: 6 }}>
              {list.map(v => {
                const on = picked.has(v.id);
                return (
                  <TouchableOpacity key={v.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(v.id)}
                    style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12,
                      borderWidth: 1, borderColor: on ? C.blue : C.blueBorder, backgroundColor: on ? C.blueLight : C.white }}>
                    <MaterialIcons name={on ? 'check-box' : 'check-box-outline-blank'} size={22} color={C.blue} />
                    <T style={{ flex: 1, fontSize: 14, fontWeight: '700', color: C.textDark, ...align }}>
                      {`${dayName(String(v.bookingDate))} ${shortDate(String(v.bookingDate))} · ${String(v.startTime || '')}`}
                    </T>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
          {forCleaner && list.length > 0 && (
            <View style={{ gap: 6 }}>
              <T style={{ fontSize: 14, fontWeight: '900', color: C.textDark, ...align }}>{trNow('serKeepQ')}</T>
              {radio(keep, trNow('serKeepYes'), trNow('serKeepYesSub'), () => setKeep(true))}
              {radio(!keep, trNow('serKeepNo'), trNow('serKeepNoSub'), () => setKeep(false))}
            </View>
          )}
          {list.length > 0 && (
            <TouchableOpacity accessibilityRole="button" disabled={busy || n === 0} onPress={() => run(false)}
              style={{ ...BTN, backgroundColor: C.blue, opacity: busy || n === 0 ? 0.55 : 1 }}>
              {busy ? <ActivityIndicator color="#fff" /> : (
                <T style={{ fontSize: 15, fontWeight: '900', color: '#fff', textAlign: 'center' }}>
                  {n === 0 ? trNow('serCancelBtn') : n === 1 ? trNow('serCancelOne') : trNow('serCancelN', { n })}
                </T>
              )}
            </TouchableOpacity>
          )}
          {list.length > 0 && (
            <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={askAll}
              style={{ ...BTN, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue, opacity: busy ? 0.55 : 1 }}>
              <T style={{ fontSize: 15, fontWeight: '900', color: C.blue, textAlign: 'center' }}>{trNow('serCancelAll')}</T>
            </TouchableOpacity>
          )}
          <TouchableOpacity accessibilityRole="button" onPress={onClose} style={{ alignItems: 'center', paddingVertical: 8 }}>
            <T style={{ fontSize: 14, color: C.textSub, fontWeight: '600', textAlign: 'center' }}>{trNow('closeBtn')}</T>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// ── A new time for a visit (Ofek, 17.12.2026) ───────────────────────────────

export const visitLabel = (date: string, time: string) => `${dayName(date)} ${shortDate(date)} · ${time}`;

function localToday(): { today: string; nowMinutes: number } {
  const il = israelWall(new Date());
  return { today: il.date, nowMinutes: il.min };
}

/** A field with an arrow that opens its list — as on the booking form. */
function PickField({ label, value, open, onPress, disabled, stacked }: {
  label: string; value: string; open: boolean; onPress: () => void; disabled?: boolean; stacked?: boolean;
}) {
  const C = useAppColors();
  // Two side by side (the day and the hour): the label above, the value under it.
  if (stacked) {
    return (
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityState={{ expanded: open, disabled }}
        disabled={disabled} onPress={onPress}
        style={{ flex: 1, gap: 3, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14,
          borderWidth: 1.5, borderColor: open ? C.blue : C.blueBorder, backgroundColor: C.white, opacity: disabled ? 0.5 : 1 }}>
        <T style={{ fontSize: 12.5, fontWeight: '700', color: C.textSub }}>{label}</T>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 4 }}>
          <T numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}
            style={{ flex: 1, fontSize: 15, fontWeight: '900', color: C.textDark, textAlign: 'right' }}>{value}</T>
          <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={20} color={C.blue} />
        </View>
      </TouchableOpacity>
    );
  }
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open, disabled }} disabled={disabled} onPress={onPress}
      style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14,
        borderWidth: 1.5, borderColor: open ? C.blue : C.blueBorder, backgroundColor: C.white, opacity: disabled ? 0.5 : 1 }}>
      <T style={{ fontSize: 13, fontWeight: '700', color: C.textSub }}>{label}</T>
      <T style={{ flex: 1, fontSize: 15, fontWeight: '900', color: C.textDark, textAlign: 'left' }}>{value}</T>
      <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={22} color={C.blue} />
    </TouchableOpacity>
  );
}

/** The list a PickField opens: one row each; a row that cannot be picked is grey, with why. */
function PickList<V>({ rows, chosen, onPick }: {
  rows: { key: string; label: string; value: V; off?: string }[]; chosen: string; onPick: (v: V) => void;
}) {
  const C = useAppColors();
  const list = useRef<ScrollView>(null);
  return (
    <ScrollView ref={list} style={{ maxHeight: 230, borderWidth: 1, borderColor: C.blueBorder, borderRadius: 14, backgroundColor: C.white }}
      contentContainerStyle={{ paddingVertical: 4 }} nestedScrollEnabled>
      {rows.map(r => {
        const on = r.key === chosen;
        return (
          <TouchableOpacity key={r.key} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !!r.off }} disabled={!!r.off}
            onPress={() => onPick(r.value)}
            // It opens on the one chosen — a visit weeks ahead is far down the list.
            onLayout={on ? e => list.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 80), animated: false }) : undefined}
            style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingVertical: 11, paddingHorizontal: 14,
              backgroundColor: on ? C.blueLight : 'transparent' }}>
            <T style={{ flex: 1, fontSize: 15, fontWeight: on ? '900' : '700', color: r.off ? C.textSub : C.textDark,
              textAlign: 'right', opacity: r.off ? 0.55 : 1 }}>{r.label}</T>
            {r.off ? <T style={{ fontSize: 12.5, fontWeight: '700', color: C.textSub }}>{r.off}</T>
              : on ? <MaterialIcons name="check" size={20} color={C.blue} /> : null}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const rsKey = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/**
 * The key of a request, the same for as long as the same visit, scope, day and hour
 * are asked for: pressed again when no answer came, it is the same request to the
 * server, and not a second one (24.12.2026).
 */
const useAskKey = () => {
  const made = useRef({ of: '', key: '' });
  return (...asked: unknown[]) => {
    const of = asked.join('|');
    if (made.current.of !== of) made.current = { of, key: rsKey() };
    return made.current.key;
  };
};

/**
 * Ask for a new time, all on one page (Ofek, 20.12.2026): which visit, whether
 * only it or it and every one after it, the day and the hour — only her working
 * days, a busy hour shown and never pickable — and send. Nothing moves until
 * the other side approves.
 *
 * `counter` (20.12.2026): the other side's open request, answered with another
 * time instead of a yes or a no. The visit and the scope are the request's, so
 * only the day and the hour are chosen.
 *
 * `single` (23.12.2026): a booking that is no visit of a series (OneOffMove).
 * There is nothing after it, so it is not asked whether they move too, and the
 * texts say "booking" where a series says "visit".
 */
export function RescheduleSheet({ visits, forCleaner, name, onClose, counter, counterId, single }: {
  visits: any[]; forCleaner: boolean; name: string; onClose: () => void; counter?: any; counterId?: string; single?: boolean;
}) {
  const C = useAppColors();
  const { width: winW } = useWindowDimensions();
  const align = { textAlign: 'right' } as const;
  const ahead = useMemo(() => cancellable(visits), [visits]);
  const [visitId, setVisitId] = useState<string>(counterId ?? ahead[0]?.id ?? '');
  const [scope, setScope] = useState<'one' | 'forward'>(counter?.scope === 'forward' ? 'forward' : 'one');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  // The hour pressed in the list by the person himself; '' until then.
  const [picked, setPicked] = useState('');
  const [openList, setOpenList] = useState<'visit' | 'day' | 'hour' | null>(null);
  const [prof, setProf] = useState<{ availability: unknown; availabilitySet: boolean; slots: unknown[] } | null>(null);
  const [sending, setSending] = useState(false);
  const askKey = useAskKey();
  const [reload, setReload] = useState(0);
  // An offer is for the visit that was asked about, never another one.
  const visit = ahead.find(v => v.id === visitId) ?? (counter ? undefined : ahead[0]);
  const cleanerId = String(visit?.cleanerId || '');
  const recurring = visit?.recurring;
  // A request nobody approved yet (OneOffMove): another hour is offered for it.
  const asked = !!single && visit?.status === 'pending';
  const hours = Number(visit?.hours) > 0 ? Number(visit.hours) : 2;

  // Her working hours and everything she is busy at — read fresh each time.
  useEffect(() => {
    if (!cleanerId) return;
    let live = true;
    getDoc(doc(db, 'users', cleanerId))
      .then(snap => {
        if (!live) return;
        const d: any = snap.data() || {};
        setProf({
          availability: d.availability, availabilitySet: d.availabilitySet === true,
          slots: [...(Array.isArray(d.busySlots) ? d.busySlots : []), ...(Array.isArray(d.pendingSlots) ? d.pendingSlots : [])],
        });
      })
      .catch(err => { logError('reschedule:profile', err); if (live) setProf({ availability: null, availabilitySet: false, slots: [] }); });
    return () => { live = false; };
  }, [cleanerId, reload]);

  // What moves: this visit, or it and every visit of the series after it.
  const moving = useMemo(() => {
    if (!visit) return [];
    if (scope === 'one') return [visit];
    const k = Number(visit.seriesIndex);
    return ahead.filter(v => Number.isInteger(Number(v.seriesIndex)) && Number(v.seriesIndex) >= k);
  }, [visit, scope, ahead]);
  const slots = useMemo(() => slotsExcept(prof?.slots ?? [], moving), [prof, moving]);
  // "From now on" never starts before a visit that stays on the old rhythm:
  // that would be two visits in one week (review 18.12.2026).
  const prevDate = useMemo(() => {
    if (scope !== 'forward' || !visit) return '';
    const k = Number(visit.seriesIndex);
    return visits
      .filter((v: any) => v.status !== 'cancelled' && Number.isInteger(Number(v.seriesIndex)) && Number(v.seriesIndex) < k)
      .map((v: any) => String(v.bookingDate || ''))
      .sort()
      .pop() || '';
  }, [scope, visit, visits]);
  const days: DayChoice[] = useMemo(() => {
    if (!prof) return [];
    const { today, nowMinutes } = localToday();
    const all = rescheduleDays({ availability: prof.availability, availabilitySet: prof.availabilitySet, hours, slots, today, nowMinutes });
    return prevDate ? all.filter((d) => d.date > prevDate) : all;
  }, [prof, hours, slots, prevDate]);
  const day = days.find(d => d.date === date);
  const hourBusy = !!day?.hours.find(h => h.time === time)?.busy;
  const ownDate = String(visit?.bookingDate || '');
  const ownTime = String(visit?.startTime || '').trim();
  const same = !!time && date === ownDate && time === ownTime;
  // An offer of the very time they asked for is no other time: that is a yes.
  const askedDate = String(counter?.date || '');
  const askedTime = String(counter?.time || '').trim();
  const sameAsked = !!time && date === askedDate && time === askedTime;
  const fits = !!date && !!time && !!day?.works && !hourBusy && !same && !sameAsked;

  // What the hour of a day is worked out from (lib/reschedulePick movedHour,
  // 24.12.2026): the one he picked, else the visit's own, else the free one
  // nearest to it — it was the first free hour of the day, and a cleaning at
  // 10:00 was asked for at 07:00. An offer goes by the hour it shows and by the
  // one that was asked for.
  // The hour picked comes first there too: a day on which it is taken, passed on the way, threw it away (1.1.2027).
  const from: MoveFrom = useMemo(
    () => ({ ownDate, ownTime, askedDate, askedTime, chosen: picked || (askedTime ? time : '') }),
    [ownDate, ownTime, askedDate, askedTime, time, picked]);

  // Where the pickers open: the visit's own day, with the hour left to choose —
  // one tap on send must never ask for a time nobody chose — else the first free
  // day. An offer opens on the day that was asked for.
  useEffect(() => {
    if (!days.length) return;
    const on = days.find(d => d.date === date);
    if (on) {
      // Today's hours begin an hour from now, so the hour chosen can go off the
      // list while the sheet is open: the field then showed one hour and send
      // asked for another (23.12.2026).
      if (time && !on.hours.some(h => h.time === time)) setTime(movedHour(on, from));
      return;
    }
    const open = openingMove(days, from);
    setDate(open?.date ?? '');
    setTime(open?.time ?? '');
  }, [days, date, time, from]);

  // "From now on": the visits ahead that stay where they are — her new date
  // taken, or a day she does not work. Each keeps its old hour, which the
  // others then count as busy (forwardKeeps, as the server works it out); if
  // that reaches this visit's own new hour, the hour is not free after all.
  const { skip, mainBlocked } = useMemo(() => {
    const none = { skip: [] as string[], mainBlocked: false };
    if (scope !== 'forward' || !visit || !date || !time || !isRecurring(recurring)) return none;
    const k = Number(visit.seriesIndex);
    const plan = moving
      .map((v: any) => ({
        id: String(v.id), date: seriesDate(date, recurring, Number(v.seriesIndex) - k) || '',
        oldDate: String(v.bookingDate || ''), oldTime: String(v.startTime || '').trim(),
      }))
      .filter((m) => m.date);
    const windows = plan.flatMap((m) => busyWindowsOn(slots, m.date).map((w) => ({ date: m.date, s: w.s, e: w.e })));
    for (const m of plan) {
      if (!withinWorkingHours(prof?.availability, prof?.availabilitySet, m.date, time, hours)) windows.push({ date: m.date, s: 0, e: 24 * 60 });
    }
    const kept = forwardKeeps(plan, time, hours, windows);
    return {
      skip: plan.filter((m) => kept.has(m.id) && m.id !== String(visit.id)).map((m) => m.date).sort(),
      mainBlocked: kept.has(String(visit.id)),
    };
  }, [scope, visit, date, time, recurring, moving, slots, hours, prof]);

  const ready = fits && !mainBlocked;

  const send = async () => {
    if (!visit || sending || !ready) return;
    setSending(true);
    try {
      const key = askKey(visit.id, scope, date, time, counter?.key);
      const r = await notify({ event: 'reschedule_ask', bookingId: visit.id, scope, date, time, key, ...(counter ? { counter: String(counter.key || '') } : {}) });
      if (r.ok) {
        // Also in the chat: a client whose app is too old for the box reads it there.
        if (asked && forCleaner) void tellOffered(visit, key, date, time);
        onClose();
        return;
      }
      if (r.status === 409 && r.why && r.why !== 'busy' && r.why !== 'client busy') {
        // The visit or the request changed meanwhile: the card shows what is true now.
        Alert.alert('', trNow(single ? 'rsChangedOne' : 'rsChanged'));
        onClose();
        return;
      }
      if (r.status === 409) {
        // 'client busy' (23.12.2026): the client's own other cleaning at that
        // hour, said to the client alone.
        Alert.alert('', trNow(r.why === 'client busy' ? 'jobDupMsg' : 'rsTaken'));
        setTime(''); setPicked(''); setReload(n => n + 1);
        return;
      }
      Alert.alert('', trNow('rsFailed'));
    } finally {
      setSending(false);
    }
  };

  const segment = (on: boolean, title: string, hint: string, onPress: () => void) => (
    <TouchableOpacity accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityHint={hint} onPress={onPress}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, paddingHorizontal: 6, backgroundColor: on ? C.blue : C.white }}>
      <T style={{ fontSize: 14, fontWeight: '800', color: on ? '#fff' : C.textDark, textAlign: 'center' }}>{title}</T>
    </TouchableOpacity>
  );
  const warn = (text: string) => (
    <T style={{ fontSize: 13, fontWeight: '700', color: '#B45309', lineHeight: 19, ...align }}>{text}</T>
  );
  const primary = (label: string, onPress: () => void, disabled = false) => (
    <TouchableOpacity accessibilityRole="button" disabled={disabled || sending} onPress={onPress}
      style={{ ...BTN, backgroundColor: C.blue, opacity: disabled || sending ? 0.55 : 1 }}>
      {sending ? <ActivityIndicator color="#fff" /> : <T style={{ fontSize: 15, fontWeight: '900', color: '#fff', textAlign: 'center' }}>{label}</T>}
    </TouchableOpacity>
  );
  const quiet = (label: string, onPress: () => void) => (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} style={{ alignItems: 'center', paddingVertical: 8 }}>
      <T style={{ fontSize: 14, color: C.textSub, fontWeight: '600', textAlign: 'center' }}>{label}</T>
    </TouchableOpacity>
  );
  const oldLabel = visit ? visitLabel(ownDate, ownTime) : '';
  const title = trNow(counter || asked ? 'rsCounter' : 'rsBtn');
  const toggle = (l: 'visit' | 'day' | 'hour') => setOpenList(o => (o === l ? null : l));

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', ...sheetHost(winW) }}>
        <View style={[{ backgroundColor: C.white, borderTopStartRadius: 28, borderTopEndRadius: 28, padding: 22, paddingBottom: 36, gap: 12, maxHeight: '90%' }, sheetBox(winW)]}>
          {!visit ? (
            <>
              <T style={{ fontSize: 15, color: C.textSub, textAlign: 'center' }}>{trNow(single ? 'rsChangedOne' : 'rsNoneAhead')}</T>
              {quiet(trNow('closeBtn'), onClose)}
            </>
          ) : (
            <>
              <T style={{ fontSize: 20, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>{title}</T>
              {counter && (
                <View style={{ alignItems: 'center', gap: 2 }}>
                  <T style={{ fontSize: 14, color: C.textSub, textAlign: 'center' }}>{trNow('rsTheyAsked', { name, when: visitLabel(askedDate, askedTime) })}</T>
                  {scope === 'forward' && <T style={{ fontSize: 13, fontWeight: '800', color: C.blue, textAlign: 'center' }}>{trNow(recurring === 'monthly' ? 'rsFwdMonthly' : 'rsFwdWeekly')}</T>}
                </View>
              )}
              <ScrollView style={{ flexShrink: 1, flexGrow: 0 }} contentContainerStyle={{ gap: 12 }} nestedScrollEnabled>
                {!counter && ahead.length > 1 && (
                  <PickField label={trNow('rsWhichVisit')} value={oldLabel} open={openList === 'visit'} onPress={() => toggle('visit')} />
                )}
                {openList === 'visit' && (
                  <PickList chosen={visit.id} onPick={(id: string) => { setVisitId(id); setOpenList(null); setDate(''); setTime(''); setPicked(''); }}
                    rows={ahead.map(v => ({ key: v.id, value: v.id, label: visitLabel(String(v.bookingDate), String(v.startTime || '').trim()) }))} />
                )}
                {!counter && !single && <View accessibilityRole="radiogroup"
                  style={{ flexDirection: 'row-reverse', borderRadius: 14, borderWidth: 1.5, borderColor: C.blueBorder, overflow: 'hidden' }}>
                  {segment(scope === 'one', trNow('rsThisVisit'), trNow('rsOnlyThisSub'), () => setScope('one'))}
                  {segment(scope === 'forward', trNow(recurring === 'monthly' ? 'rsFwdMonthly' : 'rsFwdWeekly'), trNow('rsFwdSub'), () => setScope('forward'))}
                </View>}
                {!prof ? <ActivityIndicator color={C.blue} style={{ marginVertical: 24 }} /> : (
                  <>
                    <View style={{ flexDirection: 'row-reverse', gap: 10 }}>
                      <PickField stacked label={trNow('rsNewDay')} value={date ? `${dayName(date)} ${shortDate(date)}` : '—'}
                        open={openList === 'day'} onPress={() => toggle('day')} />
                      <PickField stacked label={trNow('rsNewHour')} value={time || (day?.works && hoursToMoveTo(day, from).length ? trNow('selectTime') : '—')} disabled={!day?.works}
                        open={openList === 'hour'} onPress={() => toggle('hour')} />
                    </View>
                    {openList === 'day' && (
                      <PickList chosen={date} onPick={(d: DayChoice) => { setDate(d.date); setTime(movedHour(d, from)); setOpenList(null); }}
                        rows={days.map(d => ({
                          key: d.date, value: d, label: `${dayName(d.date)} ${shortDate(d.date)}`,
                          off: !d.works ? trNow('rsDayOff') : d.hours.every(h => h.busy) ? trNow('rsBusy') : undefined,
                        }))} />
                    )}
                    {openList === 'hour' && day && (
                      <PickList chosen={time} onPick={(t: string) => { setTime(t); setPicked(t); setOpenList(null); }}
                        rows={day.hours.map(h => ({ key: h.time, value: h.time, label: h.time, off: h.busy ? trNow('rsBusy') : undefined }))} />
                    )}
                    {day && day.works && day.hours.every(h => h.busy) ? warn(trNow('rsNoFree'))
                      : mainBlocked || hourBusy ? warn(trNow('rsTaken'))
                      : same ? warn(trNow('rsSameTime'))
                      : sameAsked ? warn(trNow('rsSameAsked', { name })) : null}
                    {/* What is asked, in one look — out of the way while a list is open. */}
                    {ready && openList === null && (
                      <View style={{ ...box(C), alignItems: 'center', gap: 2 }}>
                        <T style={{ fontSize: 14, color: C.textSub, textDecorationLine: 'line-through', textAlign: 'center' }}>{oldLabel}</T>
                        <T style={{ fontSize: 18, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>{visitLabel(date, time)}</T>
                      </View>
                    )}
                    {ready && skip.length > 0 && warn(trNow(forCleaner ? 'rsSkipMe' : 'rsSkip', { dates: skip.map(shortDate).join(', '), name }))}
                  </>
                )}
              </ScrollView>
              {primary(trNow('rsSendFor', { name }), () => { void send(); }, !ready)}
              {quiet(trNow('closeBtn'), onClose)}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

/**
 * A request waiting on a visit: the asker can take it back; the other side
 * approves, offers another time (20.12.2026) or declines. `single`: as in the sheet.
 */
export function RescheduleRequest({ visit, visits, forCleaner, name, single }: { visit: any; visits: any[]; forCleaner: boolean; name: string; single?: boolean }) {
  const C = useAppColors();
  const [busy, setBusy] = useState(false);
  // The request the offer sheet was opened for: another one never finds it open.
  const [offer, setOffer] = useState('');
  const r = visit.reschedule || {};
  const mine = r.by === (forCleaner ? 'cleaner' : 'client');
  // On a request nobody approved yet (24.12.2026): a yes closes the booking.
  const asked = !!single && visit.status === 'pending';
  const answer = async (ok: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await notify({ event: 'reschedule_answer', bookingId: visit.id, ok, key: String(r.key || '') });
      if (!res.ok) Alert.alert('', trNow(res.status === 409 ? (single ? 'rsChangedOne' : 'rsChanged') : 'rsFailed'));
      else if (res.note === 'busy') Alert.alert('', trNow(asked ? 'rqGone' : single ? 'rsGoneOne' : 'rsGone'));
      // Visits that stay after all: another cleaning was booked there since the request was made.
      else if (staysNoted(res.note).length) Alert.alert('', staysNoted(res.note).map(({ his, dates }) => trNow(his === forCleaner ? 'rsSkip' : 'rsSkipMe', { dates: dates.map(shortDate).join(', '), name })).join('\n'));
      // Her yes to his other hour is an approval: the same line in the chat.
      else if (ok && asked && forCleaner && res.note === 'moved') void tellApproved({ ...visit, id: String(visit.id), bookingDate: String(r.date || ''), startTime: String(r.time || '') });
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue, borderRadius: 14, padding: 12, gap: 8, alignItems: 'center' }}>
      <T style={{ fontSize: 14, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>
        {trNow(mine ? (asked ? 'rqWaiting' : 'rsWaiting') : asked && !forCleaner ? 'rqOffers' : r.counter ? 'rsOffers' : 'rsAsks', { name })}
      </T>
      <T style={{ fontSize: 14, color: C.textSub, textDecorationLine: 'line-through' }}>{visitLabel(String(r.oldDate || ''), String(r.oldTime || ''))}</T>
      <T style={{ fontSize: 17, fontWeight: '900', color: C.textDark }}>
        {visitLabel(String(r.date || ''), String(r.time || ''))}
      </T>
      {r.scope === 'forward' && <T style={{ fontSize: 12.5, fontWeight: '800', color: C.blue }}>{trNow(visit?.recurring === 'monthly' ? 'rsFwdMonthly' : 'rsFwdWeekly')}</T>}
      {!mine && r.counter && !!r.askedDate && (
        <T style={{ fontSize: 12.5, color: C.textSub, textAlign: 'center' }}>{trNow('rsYouAsked', { when: visitLabel(String(r.askedDate), String(r.askedTime || '')) })}</T>
      )}
      {/* The visits that stay where they are — the one who approves sees them too (review 18.12.2026). */}
      {staysFor(r).map(({ his, dates }) => (
        <T key={String(his)} style={{ fontSize: 12.5, fontWeight: '700', color: '#B45309', textAlign: 'center', lineHeight: 18 }}>
          {trNow(his === forCleaner ? 'rsSkip' : 'rsSkipMe', { dates: dates.map(shortDate).join(', '), name })}
        </T>
      ))}
      {asked && !mine && <T style={{ fontSize: 12.5, color: C.textSub, textAlign: 'center', lineHeight: 18 }}>{trNow(forCleaner ? 'rqCounterSub' : 'rqOffersSub')}</T>}
      {mine ? (
        <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => { void answer(false); }} style={{ paddingVertical: 6 }}>
          {busy ? <ActivityIndicator color={C.blue} /> : <T style={{ fontSize: 14, fontWeight: '800', color: C.blue }}>{trNow(asked ? 'rqWithdraw' : 'rsWithdraw')}</T>}
        </TouchableOpacity>
      ) : (
        <View style={{ gap: 8, alignSelf: 'stretch' }}>
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => { void answer(true); }}
            style={{ ...BTN, backgroundColor: C.blue, opacity: busy ? 0.55 : 1 }}>
            {busy ? <ActivityIndicator color="#fff" /> : <T style={{ fontSize: 15, fontWeight: '900', color: '#fff', textAlign: 'center' }}>{trNow('rsApprove')}</T>}
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => setOffer(String(r.key || ''))}
            style={{ ...BTN, backgroundColor: C.white, borderWidth: 1.5, borderColor: C.blue, opacity: busy ? 0.55 : 1 }}>
            <T style={{ fontSize: 15, fontWeight: '900', color: C.blue, textAlign: 'center' }}>{trNow('rsCounter')}</T>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => { void answer(false); }}
            style={{ alignItems: 'center', paddingVertical: 8 }}>
            <T style={{ fontSize: 14, fontWeight: '700', color: C.textSub, textAlign: 'center' }}>{trNow('rsDecline')}</T>
          </TouchableOpacity>
        </View>
      )}
      {!!offer && offer === r.key && !mine && (
        <RescheduleSheet visits={visits} forCleaner={forCleaner} name={name} counter={r} counterId={String(visit.id)} single={single} onClose={() => setOffer('')} />
      )}
    </View>
  );
}
