// The cleaner's work diary (Ofek, 18.11.2026): her jobs through the app and the
// hours she blocks herself, with her level, which only jobs through the app
// build (lib/retention).
//
// As a calendar (Ofek, 12.12.2026 — "שלא יראה כמו רשימת מכולת"): a day on a line
// of hours, with the free time between jobs and a line at the time now; a week
// of seven columns; a month of days. It opens on today.
//
// "חסימת שעות" (Ofek, 9.12.2026 — it was "עבודה פרטית", with the client's name,
// phone, address, price and notes): a date, a start, a length and a repeat,
// nothing else. Several are saved at once (12.12.2026): each with its weekdays
// and hours. The blocks are hers alone (users/{uid}/diary, firestore.rules).
// Their hours are published as busy by the home screen's listener (app/home.tsx
// syncBusySlots), so no client books her into one. The website has the same
// screen (src/pages/Diary.tsx); the logic both use is lib/workDiary.
//
// A block's own line (Ofek, 21.12.2026 — "שורה קטנה שיכול לכתוב מה יש לו באותה
// חסימה רק הוא רואה את זה"): optional, DIARY_NOTE_MAX long, saved as `notes`. It
// titles the block in her day and week and goes nowhere else — the busy hours
// clients see carry a date and hours only.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio,
  View, ScrollView, TouchableOpacity, Modal, Alert, Platform, KeyboardAvoidingView, useWindowDimensions, type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import {
  collection, query, where, onSnapshot, doc, updateDoc, deleteDoc, writeBatch,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { closingHours } from '../lib/herHours';
import HeaderButton from '../lib/HeaderButton';
import TextInput from '../lib/DirTextInput';
import { useUnsaved } from '../lib/unsaved';
import { logError } from '../lib/logError';
import { listWatch, type ListLoad } from '../lib/listLoad';
import { ListNotLoaded } from '../lib/ListNotLoaded';
import { sendOrSay } from '../lib/sendOrSay';
import { useLanguage, useAppColors, T, type AppColors } from '../lib/LanguageContext';
import { pinDirection, trNow, trLang } from '../lib/trNow';
import { formatJobDate } from '../lib/jobUtils';
import { useNow } from '../lib/useNow';
import {
  diaryAgenda, diaryEntryProblem, todayYmd, addDays, prunedSkip, DIARY_BLOCK_NAME, DIARY_NOTE_MAX, diaryNote,
  minutesOfTime, timeOfMinutes, weekdayOf, weekStartOf, monthSpanOf, monthGridOf, diaryLanes, diaryGaps, diaryBlocksFromRows,
  type DiaryEntry, type DiaryItem, type DiaryRepeat, type DiaryBlockRow, diaryCoveredMinutes, rowsFollowingDate, diarySpan,
} from '../lib/workDiary';
import { israelNow } from '../lib/urgentRequest';
import { levelProgress, levelName as levelNameIn, levelNeedsText, levelExplain } from '../lib/retention';
import { activeFreeSlots } from '../lib/freeSlots';
import { AVAILABILITY_DAY_KEYS, normalizeAvailability } from '../lib/cleanerTraits';
import { shapeJob, shapeOwnProfile } from '../lib/docShape';
import { settleWords } from '../lib/settleWords';
import { topInset } from '../lib/topInset';
import HeaderClock from '../lib/HeaderClock';
import { PAGE_COL, sheetBox, sheetHost } from '../lib/wide';
import { roomsOf, roomsWords } from '../lib/rooms';
import { FREE_TEAL, FREE_TEAL_BG, FREE_TEAL_TEXT } from '../lib/FreeSlotSheet';
import { BTN } from '../lib/buttonStyles';

/** A city key in the screen's language — own keys only, so typed text such as
 *  "__proto__" can't come back as an object and crash the render (review 26.11.2026). */
function cityOf(t: any, x: any): string {
  const c = t?.cities;
  return typeof x === 'string' && c && Object.prototype.hasOwnProperty.call(c, x) ? String(c[x]) : (x ?? '');
}

type CalView = 'day' | 'week' | 'month';

/**
 * One block being written: a new form has its weekdays, an edit has its date.
 * `noteWas`: an edit's line as the field opened with it, so saving writes the
 * line only once she changes it ('' for a new form).
 */
type Form = {
  id: string; occurrence: string; date: string; rows: DiaryBlockRow[]; repeat: DiaryRepeat; skip: string[]; noteWas: string;
};

const HOUR_H = 52;
const WEEK_HOUR_H = 34;
const HOURS_W = 40;

/** 10.12 — a short date for the calendar's own labels. */
const shortDate = (ymd: string) => {
  const [, m, d] = ymd.split('-').map(Number);
  return `${d}.${m}`;
};

const step30 = (hhmm: string, minutes: number, lo: number, hi: number) =>
  timeOfMinutes(Math.min(hi, Math.max(lo, minutesOfTime(hhmm) + minutes)));

/** The look of one item: its fill, its text and its dot in the month. */
function kindLook(C: AppColors, it: DiaryItem) {
  if (it.kind === 'free') return { bg: FREE_TEAL_BG, fg: FREE_TEAL_TEXT, dot: FREE_TEAL, dashed: false };
  if (it.kind === 'private') return { bg: '#ECEBE6', fg: '#3F3E3A', dot: '#8A8A84', dashed: true };
  if (it.status === 'pending') return { bg: C.orangeBg, fg: '#92400E', dot: C.orange, dashed: false };
  if (it.status === 'done') return { bg: C.greenBg, fg: '#166534', dot: C.green, dashed: false };
  return { bg: C.blueLight, fg: C.textDark, dot: C.blue, dashed: false };
}

// − and + pinned left to right in every language, like the app's other steppers.
function Stepper({ C, value, onMinus, onPlus, compact }: { C: AppColors; value: string; onMinus: () => void; onPlus: () => void; compact?: boolean }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const pad = compact ? 10 : 14;
  return (
    <View style={{ flex: compact ? 1 : undefined, flexDirection: 'row', direction: 'ltr', alignItems: 'center', borderWidth: 1, borderColor: C.blueBorder, borderRadius: 12, overflow: 'hidden', backgroundColor: C.white }}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={trNow('a11yDecrease')} onPress={onMinus} style={{ paddingHorizontal: pad, paddingVertical: 10, backgroundColor: C.blueLight }}>
        <T style={{ fontSize: 18, fontWeight: '900', color: C.blue, textAlign: 'center' }}>−</T>
      </TouchableOpacity>
      <T accessibilityLiveRegion="polite" style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '800', color: C.textDark }}>{value}</T>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={trNow('a11yIncrease')} onPress={onPlus} style={{ paddingHorizontal: pad, paddingVertical: 10, backgroundColor: C.blueLight }}>
        <T style={{ fontSize: 18, fontWeight: '900', color: C.blue, textAlign: 'center' }}>+</T>
      </TouchableOpacity>
    </View>
  );
}

function Label({ C, children }: { C: AppColors; children: React.ReactNode }) {
  return <T style={{ fontSize: 13, fontWeight: '800', color: C.textDark, textAlign: 'right', marginTop: 6 }}>{children}</T>;
}

export default function DiaryScreen() {
  const { t, lang, textScale } = useLanguage();
  const { width: winW } = useWindowDimensions();
  // The size the words really have: the app's own text size times the phone's.
  const k = textScale * PixelRatio.getFontScale();
  const rtl = lang === 'he' || lang === 'ar';
  const tt = t as any;
  const C = useAppColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const uid = auth.currentUser?.uid || '';
  const nowMs = useNow();
  // Israel's day and hour, as the jobs' own are, whatever the phone's clock is set to.
  const wall = israelNow(new Date(nowMs));
  const today = todayYmd(wall);
  const nowMin = wall.getHours() * 60 + wall.getMinutes();

  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [appJobs, setAppJobs] = useState<any[]>([]);
  // Are there none, or did they not load (lib/listLoad)?
  const [entriesLoad, setEntriesLoad] = useState<ListLoad>('wait');
  const [jobsLoad, setJobsLoad] = useState<ListLoad>('wait');
  const [tries, setTries] = useState(0);
  const [me, setMe] = useState<any>(null);
  // Her own document: the free windows she published come from it.
  const [meIn, setMeIn] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  useUnsaved(() => !!form); // a personal link from outside asks before it takes the form away (app/n)
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [view, setView] = useState<CalView>('day');
  // A day to open on: the line above her active bookings leads to its block.
  const { day: askedDay } = useLocalSearchParams<{ day?: string }>();
  const [sel, setSel] = useState(/^20\d{2}-\d{2}-\d{2}$/.test(String(askedDay ?? '')) ? String(askedDay) : today);

  useEffect(() => {
    if (!uid) return;
    setEntriesLoad('wait');
    setJobsLoad('wait');
    const watchE = listWatch(setEntriesLoad);
    const watchJ = listWatch(setJobsLoad);
    const unsubs = [
      watchE.stop, watchJ.stop,
      onSnapshot(collection(db, 'users', uid, 'diary'), { includeMetadataChanges: true },
        snap => { watchE.heard(snap); setEntries(snap.docs.map(d => ({ ...(d.data() as any), id: d.id }))); },
        err => { logError('diary:entries', err); watchE.lost(); }),
      onSnapshot(query(collection(db, 'bookings'), where('cleanerId', '==', uid)), { includeMetadataChanges: true },
        snap => { watchJ.heard(snap); setAppJobs(snap.docs.map(d => ({ ...(shapeJob(d.data()) as any), id: d.id }))); },
        err => { logError('diary:bookings', err); watchJ.lost(); }),
      // Her own document, as the home screen reads it (lib/docShape
      // shapeOwnProfile, 23.12.2026): the public half, as any other profile.
      // Its owner writes it, and this was the last listener on it that read
      // the stored document as it was — a word where the busy hours' list
      // belongs, a map for the level. Nothing here needs the private half.
      onSnapshot(doc(db, 'users', uid), snap => {
        setMe(snap.exists() ? shapeOwnProfile(snap.data(), {}) as Record<string, any> : null);
        setMeIn(true);
      }, err => { logError('diary:me', err); setMeIn(true); }),
    ];
    return () => unsubs.forEach(u => u());
  }, [uid, tries]);
  // "No jobs on this day" only when both have answered.
  const allIn = jobsLoad === 'ready' && entriesLoad === 'ready';

  // Her "התפנה לי מקום" windows still on offer, beside the jobs (lib/freeSlots).
  const freeActive = useMemo(
    () => activeFreeSlots(me?.freeSlots, me?.busySlots, me?.pendingSlots, israelNow(new Date(nowMs))),
    [me?.freeSlots, me?.busySlots, me?.pendingSlots, nowMs],
  );
  // The days on screen: the week of the chosen day (its strip and the week), or its month.
  const span = useMemo(() => (view === 'month' ? monthSpanOf(sel) : { from: weekStartOf(sel), days: 7 }), [view, sel]);
  const agenda = useMemo(() => diaryAgenda(appJobs, entries, span.from, span.days, freeActive), [appJobs, entries, span, freeActive]);
  // How many rooms each job's home has (lib/rooms, 21.12.2026), on its block.
  // Looked up here: the agenda (lib/workDiary, shared with the website) does not carry it.
  const roomsById = useMemo(() => new Map(appJobs.map(b => [String(b.id), roomsOf(b.rooms)])), [appJobs]);
  const itemsOf = useMemo(() => {
    const m = new Map<string, DiaryItem[]>();
    for (const d of agenda.days) m.set(d.date, d.items);
    return (ymd: string) => m.get(ymd) ?? [];
  }, [agenda]);
  const progress = levelProgress(me);

  const dayNames: string[] = tt.dayNames || ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  const dayShort: string[] = tt.dayNamesShort || ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
  const months: string[] = tt.diaryMonths || ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  // "1 שעות" read wrong: one hour and two hours by name (12.12.2026).
  const hoursText = (h: number) => (h === 1 ? (tt.diaryOneHour || 'שעה אחת') : h === 2 ? (tt.diaryTwoHours || 'שעתיים')
    : settleWords(lang).hours(Number.isInteger(h) ? h : Number(h.toFixed(1))));

  const blankRow = (date: string): DiaryBlockRow => ({ days: [Math.max(0, weekdayOf(date))], start: '09:00', end: '12:00' });
  // A new form's rows follow the date (rowsFollowingDate); an edit has no days.
  const moveDate = (f: Form, date: string): Form => ({ ...f, date, rows: f.id ? f.rows : rowsFollowingDate(f.rows, f.date, date) });
  // Which opening of the form it is: a save that waited for a connection closes its
  // own form, and not another one opened since.
  const formNo = useRef(0);
  // Once by default: a block that repeats every week is chosen, not stumbled into.
  const openNew = (date = sel < today ? today : sel, row?: DiaryBlockRow) => {
    setFormError('');
    formNo.current += 1;
    setForm({ id: '', occurrence: '', date, rows: [row ?? blankRow(date)], repeat: 'once', skip: [], noteWas: '' });
  };
  const openEdit = (it: DiaryItem) => {
    const e = entries.find(x => x.id === it.visit?.entryId);
    if (!e) return;
    setFormError('');
    formNo.current += 1;
    const start = e.startTime;
    // Its line on one line, as its title reads it: notes from before 9.12 may
    // run over several.
    const note = String(e.notes ?? '').replace(/\s+/g, ' ').trim();
    setForm({
      id: String(e.id), occurrence: it.date, date: e.date, repeat: e.repeat, skip: Array.isArray(e.skip) ? e.skip : [], noteWas: note,
      rows: [{ days: [], start, end: timeOfMinutes(minutesOfTime(start) + Math.round((Number(e.hours) || 2) * 60)), note }],
    });
  };
  // A job through the app opens where it is answered: a request on its approval.
  const openJob = (it: DiaryItem) => {
    if (it.kind !== 'app') return;
    if (it.status === 'pending') router.push({ pathname: '/profile', params: { tab: 'bookings', confirmBookingId: it.id } });
    else router.push({ pathname: '/profile', params: { section: it.status === 'done' ? 'history' : 'active' } });
  };
  const pressItem = (it: DiaryItem) => (it.kind === 'private' ? openEdit(it) : openJob(it));

  const problemText = (p: string) => ({
    date: tt.diaryErrDate ?? 'התאריך לא תקין',
    time: tt.diaryErrTime ?? 'השעה לא תקינה',
    hours: tt.diaryErrHours ?? 'מספר השעות צריך להיות בין חצי שעה ל-12',
    price: tt.diaryErrPrice ?? 'המחיר לא תקין',
    end: tt.diaryErrEnd ?? 'החסימה צריכה להסתיים עד חצות',
    repeat: tt.diaryErrRepeat ?? 'בחרו תדירות',
    text: tt.diaryErrText ?? 'אחד השדות ארוך מדי',
    days: tt.diaryErrDays ?? 'בחרו לפחות יום אחד',
    order: tt.diaryErrOrder ?? 'שעת הסיום צריכה להיות אחרי שעת ההתחלה',
  } as Record<string, string>)[p] || '';
  const failed = tt.diarySaveFailed ?? 'השמירה נכשלה. בדקו את החיבור ונסו שוב.';

  // What the form would save, as the button counts it and the line under it lists it.
  const planned = useMemo(() => (form && !form.id ? diaryBlocksFromRows(form.rows, form.date, form.repeat) : null), [form]);

  const thisForm = () => {
    const mine = formNo.current;
    return {
      closeIt: () => { if (formNo.current === mine) setForm(null); },
      sayFailed: () => { if (formNo.current === mine) setFormError(failed); },
    };
  };
  const save = async () => {
    if (!form || saving || !uid) return;
    const { closeIt, sayFailed } = thisForm();
    if (form.id) {
      // One block changed. Only its own fields: an entry from before 9.12 keeps
      // its client fields (updateDoc merges), shown as they were and never asked for.
      const row = form.rows[0];
      const s = minutesOfTime(row.start);
      const e = minutesOfTime(row.end);
      if (e <= s) { setFormError(problemText('order')); return; }
      // Her line only once she changed it ('' when she cleared it): notes from
      // before 9.12 may be longer than a line, and changing only the hours must
      // not cut them. Such notes, edited, are kept as long as the field let them be (noteCap).
      const note = String(row.note ?? '').trim();
      const notes = note === form.noteWas ? {} : { notes: form.noteWas.length > DIARY_NOTE_MAX ? note : diaryNote(note) };
      const entry: DiaryEntry = { date: form.date, startTime: row.start, hours: (e - s) / 60, repeat: form.repeat, skip: prunedSkip(form.skip, today), ...notes };
      const problem = diaryEntryProblem(entry);
      if (problem) { setFormError(problemText(problem)); return; }
      setSaving(true);
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'diary', form.id), { ...entry, updatedAt: new Date().toISOString() } as any);
        closingHours(batch, uid);
        await sendOrSay(batch.commit());
        closeIt();
      } catch (err) { logError('diary:save', err); sayFailed(); }
      finally { setSaving(false); }
      return;
    }
    const plan = diaryBlocksFromRows(form.rows, form.date, form.repeat);
    if (plan.problem !== null) {
      const msg = problemText(plan.problem);
      setFormError(form.rows.length > 1 ? String(tt.diaryErrInBlock ?? 'חסימה {n}: {err}').replace('{n}', String(plan.row + 1)).replace('{err}', msg) : msg);
      return;
    }
    setSaving(true);
    const refs = plan.entries.map(() => doc(collection(db, 'users', uid, 'diary')));
    let written = 0;
    try {
      const now = new Date().toISOString();
      // One batch takes 500 writes; past 400 blocks it is several.
      for (let i = 0; i < plan.entries.length; i += 400) {
        const batch = writeBatch(db);
        plan.entries.slice(i, i + 400).forEach((entry, k) => {
          // Under the dash name, so builds from before 9.12 still publish its hours (lib/workDiary).
          batch.set(refs[i + k], { ...entry, clientName: DIARY_BLOCK_NAME, createdAt: now, updatedAt: now });
        });
        closingHours(batch, uid);
        await sendOrSay(batch.commit());
        written = Math.min(plan.entries.length, i + 400);
      }
      closeIt();
    } catch (err) {
      logError('diary:save', err);
      // All or none: a later batch failing left the earlier ones written, and
      // saving again wrote them twice. Take them back.
      for (let i = 0; i < written; i += 400) {
        const undo = writeBatch(db);
        refs.slice(i, Math.min(written, i + 400)).forEach(r => undo.delete(r));
        // Not waited for: it goes out after what it takes back, whenever that is.
        undo.commit().catch(e => logError('diary:undo', e));
      }
      sayFailed();
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!form?.id || saving || !uid) return;
    const { closeIt, sayFailed } = thisForm();
    Alert.alert('', tt.diaryDeleteConfirm ?? 'למחוק את החסימה? אם היא חוזרת — היא תימחק בכל השבועות.', [
      { text: t.cancel, style: 'cancel' },
      {
        text: tt.diaryDelete ?? 'מחיקה', style: 'destructive', onPress: async () => {
          setSaving(true);
          try { await sendOrSay(deleteDoc(doc(db, 'users', uid, 'diary', form.id))); closeIt(); }
          catch (err) { logError('diary:delete', err); sayFailed(); }
          finally { setSaving(false); }
        },
      },
    ]);
  };

  const skipOne = async () => {
    if (!form?.id || !form.occurrence || saving || !uid) return;
    const { closeIt, sayFailed } = thisForm();
    setSaving(true);
    try {
      // The list written whole, past dates dropped — it never reaches the cap.
      await sendOrSay(updateDoc(doc(db, 'users', uid, 'diary', form.id), { skip: prunedSkip(form.skip, today, form.occurrence), updatedAt: new Date().toISOString() }));
      closeIt();
    } catch (err) {
      logError('diary:skip', err);
      sayFailed();
    } finally {
      setSaving(false);
    }
  };

  const card = { backgroundColor: C.white, borderRadius: 16, borderWidth: 1, borderColor: C.blueBorder, padding: 14, gap: 8 } as const;
  const row = { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 } as const;
  const levelName = (l: ReturnType<typeof levelProgress>['level']) => (l ? levelNameIn(l, trLang()) : (tt.levelNone ?? 'עוד אין דרגה'));
  const needs = levelNeedsText(progress, trLang());

  // ── Moving through the calendar ─────────────────────────────────────────────
  const move = (dir: 1 | -1) => {
    if (view === 'month') {
      const { from } = monthSpanOf(sel);
      const [y, m] = from.split('-').map(Number);
      const to = new Date(Date.UTC(y, m - 1 + dir, 1));
      const first = `${to.getUTCFullYear()}-${String(to.getUTCMonth() + 1).padStart(2, '0')}-01`;
      setSel(today.slice(0, 7) === first.slice(0, 7) ? today : first);
    } else setSel(addDays(sel, 7 * dir));
  };
  // A right-to-left mark first in Hebrew and Arabic: on its own the range of
  // dates is read left to right, and "13.12 – 19.12" came out backwards.
  const navTitle = view === 'month'
    ? `${months[Number(sel.slice(5, 7)) - 1] ?? ''} ${sel.slice(0, 4)}`
    : `${['he', 'ar'].includes(trLang()) ? '\u200F' : ''}${shortDate(span.from)} – ${shortDate(addDays(span.from, 6))}`;
  const showsToday = view === 'month' ? sel.slice(0, 7) === today.slice(0, 7) : (span.from <= today && today <= addDays(span.from, 6));

  // ── What the days on screen hold ────────────────────────────────────────────
  /** What some days hold, in words: jobs, what waits for her, hours blocked. No money: it is added where it is seen. */
  const heldIn = (days: DiaryItem[][]) => {
    const app = days.flat().filter(i => i.kind === 'app');
    const jobs = app.filter(i => i.status !== 'pending');
    const pending = app.length - jobs.length;
    // Per day, overlapping blocks counted once.
    const blocked = days.reduce((h, items) => h + diaryCoveredMinutes(items.filter(i => i.kind === 'private')), 0) / 60;
    const said: { key: string; text: string; bg: string; fg: string }[] = [];
    if (jobs.length) said.push({ key: 'jobs', text: jobs.length === 1 ? (tt.diaryJobsOne ?? 'עבודה אחת') : String(tt.diaryJobsCount ?? '{n} עבודות').replace('{n}', String(jobs.length)), bg: C.blueLight, fg: C.textDark });
    if (pending) said.push({ key: 'pending', text: pending === 1 ? (tt.diaryPendingOne ?? 'אחת ממתינה לאישורך') : String(tt.diaryPendingCount ?? '{n} ממתינות לאישורך').replace('{n}', String(pending)), bg: C.orangeBg, fg: '#92400E' });
    if (blocked) said.push({ key: 'blocked', text: String(tt.diaryBlockedHours ?? '{h} חסומות').replace('{h}', hoursText(blocked)), bg: '#ECEBE6', fg: '#3F3E3A' });
    return { said, money: jobs.reduce((n, i) => n + (i.price ?? 0), 0) };
  };
  const chips = (() => {
    const { said, money } = heldIn(view === 'day' ? [itemsOf(sel)] : agenda.days.map(d => d.items));
    return said.map(c => (c.key === 'jobs' && money > 0 ? { ...c, text: `${c.text} · ₪${Math.round(money).toLocaleString()}` } : c));
  })();
  const dayName = (d: string) => `${d === today ? `${tt.diaryToday ?? 'היום'}, ` : ''}${dayNames[weekdayOf(d)]} ${shortDate(d)}`;
  /** A day to a screen reader: its dots are colours alone (24.12.2026). */
  const dayAria = (d: string) => [dayName(d), ...heldIn([itemsOf(d)]).said.map(c => c.text)].join(', ');

  // From 8 to 20, and as far as what the day holds or her own hours on it reach: of a day
  // of 07:00–22:00 the free time before 8 and after 20 was nowhere (31.12.2026).
  const hoursRange = (items: DiaryItem[]) => {
    const own = normalizeAvailability(me?.availability)[AVAILABILITY_DAY_KEYS[weekdayOf(sel)]];
    const works = own?.active ? own : { start: 8, end: 20 };
    return {
      startH: Math.min(8, Math.floor(works.start), ...items.map(i => Math.floor(minutesOfTime(i.startTime) / 60))),
      endH: Math.min(24, Math.max(20, Math.ceil(works.end), ...items.map(i => Math.ceil((minutesOfTime(i.startTime) + i.hours * 60) / 60)))),
    };
  };

  // The day opened at 08:00 whatever it held: a job at 19:00 was 570 points
  // down, under the fold (21.12.2026). Where the chosen day should be seen
  // from: its first item; today, the first not yet over, or the line of "now"
  // when nothing is left. As a stretch of the day's line, in points from its
  // top: from the hour's label just above to three hours on, so what follows
  // is seen too. Null: a day with nothing in it — stay where we are.
  const dayFocus = (() => {
    if (view !== 'day') return null;
    const items = itemsOf(sel);
    const { startH, endH } = hoursRange(items);
    const ahead = sel === today ? items.filter(i => minutesOfTime(i.startTime) + i.hours * 60 > nowMin) : items;
    const first = ahead.length ? Math.min(...ahead.map(i => minutesOfTime(i.startTime))) : sel === today ? nowMin : null;
    if (first === null) return null;
    const at = ((Math.min(Math.max(first, startH * 60), endH * 60) - startH * 60) / 60) * HOUR_H;
    return { top: Math.max(0, at - 12), bottom: Math.min((endH - startH) * HOUR_H, at + 3 * HOUR_H) };
  })();
  // Where things are, for the scroll: the screen's ScrollView, its height and
  // offset, the calendar card in it and the day's line in the card.
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const viewH = useRef(0);
  const cardY = useRef<number | null>(null);
  const dayY = useRef<number | null>(null);
  const focused = useRef(false);
  const pendingFocus = useRef<{ top: number; bottom: number } | null>(null);
  // Scrolled only if that stretch is off the screen, the least distance that
  // brings it in (the website's scrollIntoView 'nearest'). Waits for the
  // layouts it needs; each onLayout below tries again.
  const applyFocus = useCallback(() => {
    const f = pendingFocus.current;
    if (!f || cardY.current === null || dayY.current === null || !viewH.current) return;
    pendingFocus.current = null;
    const top = cardY.current + dayY.current + f.top;
    const bottom = cardY.current + dayY.current + f.bottom;
    const y = scrollY.current;
    if (top >= y && bottom <= y + viewH.current) return;
    const to = top < y ? top : Math.min(top, bottom - viewH.current);
    scrollRef.current?.scrollTo({ y: Math.max(0, to), animated: true });
  }, []);
  // Once each time the day view opens (on load, or from the week or the
  // month), when her jobs, her blocks and her own document (the free windows)
  // have loaded. Not on moving to the next day with the arrows or the strip:
  // on a phone that scrolled them off the top each time, and the next day was
  // a scroll back up away (review, 21.12.2026). Not again each minute as "now"
  // moves, or a reader scrolling the day is pulled back.
  const loaded = allIn && meIn;
  const focusTop = dayFocus?.top ?? null;
  const focusBottom = dayFocus?.bottom ?? null;
  useEffect(() => {
    if (view !== 'day') { focused.current = false; return; }
    if (!loaded || focused.current) return;
    focused.current = true;
    pendingFocus.current = focusTop === null || focusBottom === null ? null : { top: focusTop, bottom: focusBottom };
    // After this render's layout is on the screen.
    requestAnimationFrame(applyFocus);
  }, [view, sel, loaded, focusTop, focusBottom, applyFocus]);
  const onDayLayout = useCallback((e: LayoutChangeEvent) => { dayY.current = e.nativeEvent.layout.y; applyFocus(); }, [applyFocus]);

  // ── The day: a line of hours ────────────────────────────────────────────────
  const renderDay = () => {
    const items = itemsOf(sel);
    const lanes = diaryLanes(items);
    const { startH, endH } = hoursRange(items);
    const top = (min: number) => ((min - startH * 60) / 60) * HOUR_H;
    // Free time only ahead of now: a gap in the past is no use to block.
    const from = sel === today ? Math.max(startH * 60, Math.ceil(nowMin / 30) * 30) : startH * 60;
    const gaps = sel < today ? [] : diaryGaps(items, from, endH * 60, 60);
    const hours = Array.from({ length: endH - startH + 1 }, (_, i) => startH + i);
    return (
      <View style={{ flexDirection: 'row-reverse' }} onLayout={onDayLayout}>
        <View style={{ width: HOURS_W, height: (endH - startH) * HOUR_H }}>
          {hours.map(h => (
            <T key={h} style={{ position: 'absolute', top: (h - startH) * HOUR_H - 7, right: 0, fontSize: 11, color: C.textSub }}>{timeOfMinutes(h * 60)}</T>
          ))}
        </View>
        <View style={{ flex: 1, height: (endH - startH) * HOUR_H, marginRight: 6 }}>
          {hours.map(h => (
            <View key={h} style={{ position: 'absolute', top: (h - startH) * HOUR_H, left: 0, right: 0, height: 1, backgroundColor: C.grayBorder }} />
          ))}
          {gaps.map(g => (
            <TouchableOpacity
              key={`gap${g.s}`}
              accessibilityRole="button"
              accessibilityLabel={`${String(tt.diaryGapFree ?? 'פנוי · {h}').replace('{h}', hoursText((g.e - g.s) / 60))} — ${tt.diaryAddBlockBtn ?? 'חסימת שעות לעבודה פרטית'}`}
              onPress={() => openNew(sel, { days: [Math.max(0, weekdayOf(sel))], start: timeOfMinutes(g.s), end: timeOfMinutes(Math.min(g.e, g.s + 12 * 60)) })}
              style={{ position: 'absolute', top: top(g.s) + 3, height: Math.max(24, top(g.e) - top(g.s) - 6), left: 2, right: 2, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: C.blueBorder, alignItems: 'center', justifyContent: 'center', flexDirection: 'row-reverse', gap: 6 }}
            >
              <T style={{ fontSize: 12, color: C.textSub, fontWeight: '700' }}>{String(tt.diaryGapFree ?? 'פנוי · {h}').replace('{h}', hoursText((g.e - g.s) / 60))}</T>
              <T style={{ fontSize: 14, color: C.textMid, fontWeight: '900' }}>＋</T>
            </TouchableOpacity>
          ))}
          {items.map((it, i) => {
            const look = kindLook(C, it);
            // Past midnight: the bar stops at the last hour, square at its foot,
            // and the time says the next day's end (lib/workDiary diarySpan).
            const { s, shown, cut, end } = diarySpan(it, endH * 60);
            const h = Math.max(26, top(shown) - top(s) - 4);
            const { lane, lanes: n } = lanes[i];
            const tall = h >= 60;
            // Half an hour holds one line, and the hours took it: what she wrote
            // the block is for was drawn under them, cut off (Ofek, 23.12.2026).
            // There the two share the line.
            const short = h < 40;
            // Beside another one there is no room for both: the hours are on the axis.
            const noHours = short && n > 1 && it.kind === 'private';
            // A block by its own line, or "name · line" from before 9.12 (lib/workDiary).
            const title = it.kind === 'private' ? (it.title || (tt.diaryPrivateTitle ?? 'עבודה פרטית'))
              : it.kind === 'free' ? (tt.diaryFreeTag ?? 'פנוי · פורסם')
              : `${it.title || t.clientWord}${it.place ? ` · ${cityOf(t, it.place)}` : ''}`;
            // What a block is for, on as many lines as it has room for, up to three.
            const titleLines = it.kind === 'private' && tall ? Math.max(1, Math.min(3, Math.floor((h - 12 - 36 * k) / (19 * k)))) : 1;
            const rooms = it.kind === 'app' ? roomsById.get(it.id) : null;
            // A job taken and not yet done says "אושר": it said "דרך האפליקציה",
            // which is no state, and untrue on the website (21.12.2026).
            const sub = it.kind === 'private'
              ? `${it.visit?.repeat === 'biweekly' ? (tt.diaryBiweekly ?? 'כל שבועיים') : it.visit?.repeat === 'weekly' ? (tt.diaryWeekly ?? 'כל שבוע') : (tt.diaryOnce ?? 'חד-פעמי')} · ${tt.diaryOnlyYou ?? 'רק אתה רואה'}`
              : it.kind === 'app' ? `${it.series ? `${tt.serTitle ?? 'ניקיון קבוע'} · ` : ''}${it.status === 'pending' ? (tt.diaryPending ?? 'ממתין לאישורך') : it.status === 'done' ? (tt.diaryDone ?? 'הושלם') : (tt.stConfirmed ?? 'אושר')}${rooms ? ` · ${roomsWords(lang).tag(rooms)}` : ''}` : '';
            return (
              <TouchableOpacity
                key={it.kind + it.id}
                accessibilityRole="button"
                accessibilityLabel={noHours ? `${it.startTime}–${end} ${title}` : undefined}
                disabled={it.kind === 'free'}
                onPress={() => pressItem(it)}
                style={{
                  position: 'absolute', top: top(s) + 2, height: h, right: `${(lane / n) * 100}%` as `${number}%`, width: `${100 / n}%` as `${number}%`, paddingHorizontal: 2,
                }}
              >
                <View style={{ flex: 1, borderRadius: 12, ...(cut ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 } : null), backgroundColor: look.bg, borderWidth: look.dashed ? 1 : 0, borderStyle: look.dashed ? 'dashed' : 'solid', borderColor: '#A3A19A', paddingHorizontal: 10, paddingVertical: tall ? 7 : short ? 0 : 3, justifyContent: short ? 'center' : 'flex-start', gap: 2, overflow: 'hidden' }}>
                  <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <T style={{ fontSize: 11, color: look.fg, fontWeight: '700' }} numberOfLines={1}>
                      {it.kind === 'private' ? '🔒 ' : it.series ? '🔁 ' : ''}{noHours ? '' : `\u202A${it.startTime}–${end}\u202C`}
                    </T>
                    {short && <T style={{ flex: 1, fontSize: 13, color: look.fg, fontWeight: '900', textAlign: 'right' }} numberOfLines={1}>{title}</T>}
                    {it.kind === 'app' && it.price != null && <T style={{ fontSize: 13, color: look.fg, fontWeight: '900' }}>₪{it.price}</T>}
                  </View>
                  {!short && <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <T style={{ flexShrink: 1, fontSize: 14, color: look.fg, fontWeight: '900', textAlign: 'right' }} numberOfLines={titleLines}>{title}</T>
                    {it.kind === 'app' && it.status === 'pending' && (
                      <T style={{ fontSize: 11, color: '#fff', fontWeight: '800', backgroundColor: look.fg, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2, overflow: 'hidden' }}>{tt.diaryToApprove ?? 'לאישור'} ›</T>
                    )}
                  </View>}
                  {tall && !!sub && <T style={{ fontSize: 11, color: look.fg, textAlign: 'right' }} numberOfLines={1}>{sub}</T>}
                </View>
              </TouchableOpacity>
            );
          })}
          {sel === today && nowMin >= startH * 60 && nowMin <= endH * 60 && (
            <>
              {/* The dot is beside the hours: they are at the end in Hebrew, and the row is mirrored in English (31.12.2026). */}
              <View pointerEvents="none" style={{ position: 'absolute', top: top(nowMin), start: 0, end: -6, height: 2, backgroundColor: C.error }} />
              <View pointerEvents="none" style={{ position: 'absolute', top: top(nowMin) - 4, end: -10, width: 10, height: 10, borderRadius: 5, backgroundColor: C.error }} />
            </>
          )}
        </View>
      </View>
    );
  };

  // ── The week: seven columns ─────────────────────────────────────────────────
  const renderWeek = () => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(span.from, i));
    const all = days.flatMap(d => itemsOf(d));
    const startH = Math.min(8, ...all.map(i => Math.floor(minutesOfTime(i.startTime) / 60)));
    const endH = Math.min(24, Math.max(20, ...all.map(i => Math.ceil((minutesOfTime(i.startTime) + i.hours * 60) / 60))));
    const top = (min: number) => ((min - startH * 60) / 60) * WEEK_HOUR_H;
    const hours = Array.from({ length: endH - startH + 1 }, (_, i) => startH + i);
    return (
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row-reverse' }}>
          <View style={{ width: HOURS_W }} />
          {days.map(d => {
            const isToday = d === today;
            return (
              <TouchableOpacity key={d} accessibilityRole="button" accessibilityLabel={dayName(d)} onPress={() => { setSel(d); setView('day'); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
                <T style={{ fontSize: 11, color: C.textSub }}>{dayShort[weekdayOf(d)]}</T>
                <View style={{ minWidth: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: isToday ? C.blue : 'transparent' }}>
                  <T style={{ fontSize: 14, fontWeight: '900', color: isToday ? '#fff' : C.textDark }}>{Number(d.slice(8))}</T>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row-reverse' }}>
          <View style={{ width: HOURS_W, height: (endH - startH) * WEEK_HOUR_H }}>
            {hours.map(h => (
              <T key={h} style={{ position: 'absolute', top: (h - startH) * WEEK_HOUR_H - 7, right: 0, fontSize: 10, color: C.textSub }}>{timeOfMinutes(h * 60)}</T>
            ))}
          </View>
          <View style={{ flex: 1, flexDirection: 'row-reverse', height: (endH - startH) * WEEK_HOUR_H }}>
            {hours.map(h => (
              <View key={h} pointerEvents="none" style={{ position: 'absolute', top: (h - startH) * WEEK_HOUR_H, left: 0, right: 0, height: 1, backgroundColor: C.grayBorder }} />
            ))}
            {days.map(d => {
              const items = itemsOf(d);
              const lanes = diaryLanes(items);
              return (
                <TouchableOpacity key={d} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={dayAria(d)} onPress={() => { setSel(d); setView('day'); }}
                  style={{ flex: 1, borderRightWidth: 1, borderRightColor: C.grayBorder, backgroundColor: d === today ? 'rgba(24,95,165,0.05)' : 'transparent' }}>
                  {items.map((it, i) => {
                    const look = kindLook(C, it);
                    // To the grid's last hour at most (diarySpan), as in the day.
                    const { s, shown, cut } = diarySpan(it, endH * 60);
                    const { lane, lanes: n } = lanes[i];
                    // A block by its own line (21.12.2026), "חסום" when it has none.
                    const label = it.kind === 'private' ? (it.title || (tt.diaryBlockLabel ?? 'חסום')) : it.kind === 'free' ? (tt.diaryWeekFree ?? 'פנוי')
                      : it.status === 'pending' ? (tt.diaryToApprove ?? 'לאישור') : (it.title || t.clientWord);
                    const text = { fontSize: 9, color: look.fg, fontWeight: '800', textAlign: 'right' } as const;
                    // A name keeps its words whole, in its own direction: the rest of it beside the first or under it,
                    // and one too long for the column loses its end. On two lines it broke in the middle (1.1.2027).
                    const name = it.kind !== 'free' && it.status !== 'pending' && it.title ? it.title.split(/\s+/) : null;
                    const ownWay = !!name && pinDirection(it.title) === it.title;
                    return (
                      <View key={it.kind + it.id} pointerEvents="none" style={{
                        position: 'absolute', top: top(s) + 1, height: Math.max(14, top(shown) - top(s) - 2),
                        right: `${(lane / n) * 100}%` as `${number}%`, width: `${100 / n}%` as `${number}%`, padding: 1,
                      }}>
                        <View style={{ flex: 1, borderRadius: 5, ...(cut ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 } : null), backgroundColor: look.bg, borderWidth: look.dashed ? 1 : 0, borderStyle: 'dashed', borderColor: '#A3A19A', paddingHorizontal: 2, overflow: 'hidden' }}>
                          {name ? (
                            <View style={{ flexDirection: ownWay ? 'row-reverse' : 'row', justifyContent: ownWay ? 'flex-start' : 'flex-end', flexWrap: 'wrap', columnGap: 2 }}>
                              {[name[0], name.slice(1).join(' ')].filter(Boolean).map((part, k) => <T key={k} style={{ ...text, maxWidth: '100%' }} numberOfLines={1}>{part}</T>)}
                            </View>
                          ) : <T style={text} numberOfLines={2}>{label}</T>}
                        </View>
                      </View>
                    );
                  })}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    );
  };

  // ── The month: its days, with a dot for each kind they hold ─────────────────
  const renderMonth = () => (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row-reverse' }}>
        {dayShort.map((d, i) => <T key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11, color: C.textSub }}>{d}</T>)}
      </View>
      {monthGridOf(sel).map((week, wi) => (
        <View key={wi} style={{ flexDirection: 'row-reverse' }}>
          {week.map((d, di) => {
            if (!d) return <View key={di} style={{ flex: 1 }} />;
            const items = itemsOf(d);
            const dots = [...new Set(items.map(it => kindLook(C, it).dot))].slice(0, 3);
            const isToday = d === today;
            return (
              <TouchableOpacity key={d} accessibilityRole="button" accessibilityLabel={dayAria(d)} onPress={() => { setSel(d); setView('day'); }}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 6, margin: 1, borderRadius: 10, backgroundColor: isToday ? C.blue : 'transparent', opacity: d < today ? 0.7 : 1 }}>
                <T style={{ fontSize: 14, fontWeight: isToday ? '900' : '700', color: isToday ? '#fff' : C.textDark }}>{Number(d.slice(8))}</T>
                <View style={{ flexDirection: 'row', gap: 2, height: 6, marginTop: 3 }}>
                  {dots.map(c => <View key={c} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: isToday ? '#fff' : c }} />)}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );

  // The week strip over the day: seven days, the chosen one filled.
  const renderStrip = () => (
    <View style={{ flexDirection: 'row-reverse', gap: 4 }}>
      {Array.from({ length: 7 }, (_, i) => addDays(span.from, i)).map(d => {
        const on = d === sel;
        const dots = [...new Set(itemsOf(d).map(it => kindLook(C, it).dot))].slice(0, 3);
        return (
          <TouchableOpacity key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={dayAria(d)} onPress={() => setSel(d)}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 12, backgroundColor: on ? C.blueDark : C.white, borderWidth: on ? 0 : 1, borderColor: d === today ? C.blue : C.grayBorder }}>
            <T style={{ fontSize: 11, color: on ? '#fff' : C.textSub }}>{dayShort[weekdayOf(d)]}</T>
            <T style={{ fontSize: 16, fontWeight: '900', color: on ? '#fff' : C.textDark }}>{Number(d.slice(8))}</T>
            <View style={{ flexDirection: 'row', gap: 2, height: 5, marginTop: 2 }}>
              {dots.map(c => <View key={c} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: on ? '#fff' : c }} />)}
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const viewLabel = (v: CalView) => (v === 'day' ? (tt.diaryViewDay ?? 'יום') : v === 'week' ? (tt.diaryViewWeek ?? 'שבוע') : (tt.diaryViewMonth ?? 'חודש'));
  const navBtn = (dir: 1 | -1) => (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={dir < 0 ? (tt.diaryPrev ?? 'הקודם') : (tt.diaryNext ?? 'הבא')} onPress={() => move(dir)}
      style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: C.blueLight }}>
      {/* The earlier days lie to the right in Hebrew and Arabic, to the left in
          the other languages: the row is mirrored there, the arrow itself is
          not. Between left-to-right marks, or right to left it is drawn mirrored. */}
      <T style={{ fontSize: 20, fontWeight: '900', color: C.blue, textAlign: 'center' }}>{(dir < 0) === rtl ? '\u200E›\u200E' : '\u200E‹\u200E'}</T>
    </TouchableOpacity>
  );

  // ── The form ────────────────────────────────────────────────────────────────
  const setRow = (i: number, patch: Partial<DiaryBlockRow>) =>
    setForm(f => f && { ...f, rows: f.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const noteLabel: string = tt.diaryNoteLabel ?? 'מה יש לך בחסימה הזאת?';
  const onlyYou: string = tt.diaryOnlyYou ?? 'רק אתה רואה';
  // A line, DIARY_NOTE_MAX long. Notes from before 9.12 may be longer: the field
  // takes them whole, or a cap below their length cuts them on opening (Android).
  const noteCap = Math.max(DIARY_NOTE_MAX, form?.noteWas.length ?? 0);
  // Each range held left to right (U+202A…U+202C): in a Hebrew line "08:00–11:00" came out "11:00–08:00".
  const plannedLine = (() => {
    if (!planned || planned.problem !== null || !planned.entries.length) return '';
    const parts = planned.entries.map(e => `${dayShort[weekdayOf(e.date)]} ${shortDate(e.date)} \u202A${e.startTime}–${timeOfMinutes(minutesOfTime(e.startTime) + e.hours * 60)}\u202C`);
    const shown = parts.slice(0, 6).join(' · ');
    return parts.length > 6 ? `${shown} · ${String(tt.diaryMore ?? 'ועוד {n}').replace('{n}', String(parts.length - 6))}` : shown;
  })();
  const saveLabel = (() => {
    if (!form || form.id) return tt.diarySave ?? 'שמירה';
    const n = planned && planned.problem === null ? planned.entries.length : 0;
    if (n === 1) return tt.diarySaveOneBlock ?? 'שמירה · חסימה אחת';
    if (n > 1) return String(tt.diarySaveCount ?? 'שמירה · {n} חסימות').replace('{n}', String(n));
    return tt.diarySave ?? 'שמירה';
  })();

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <HeaderClock color={C.blueDark} />
      {/* The strip under the clock in the header's blue: on the page's light
          background the white clock and battery were invisible (25.11.2026). */}
      <View style={{ height: topInset(insets), backgroundColor: C.blueDark }} />
      <View style={{ backgroundColor: C.blueDark, flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12, gap: 8 }}>
        <HeaderButton label={trNow('wordBack')} accessibilityLabel={tt.diaryBack ?? 'חזרה'} onPress={() => router.back()} />
        <T style={{ flex: 1, fontSize: 18, fontWeight: '900', color: '#fff', textAlign: 'right' }}>{tt.diaryTitle ?? 'יומן עבודה'}</T>
      </View>

      <ScrollView
        ref={scrollRef}
        onLayout={e => { viewH.current = e.nativeEvent.layout.height; applyFocus(); }}
        onScroll={e => { scrollY.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={32}
      >
        {/* The column on a view of its own (lib/wide, PAGE_COL). It starts where the scroll does: applyFocus counts from there. */}
        <View style={{ ...PAGE_COL, padding: 16, gap: 14, paddingBottom: insets.bottom + 40 }}>
        {/* Her level — earned by rated jobs through the app only. */}
        <View style={card}>
          <View style={row}>
            <T style={{ fontSize: 13, color: C.textSub, fontWeight: '700' }}>{tt.levelYours ?? 'הדרגה שלך'}</T>
            <T style={{ fontSize: 16, fontWeight: '900', color: C.textDark }}>{levelName(progress.level)}</T>
          </View>
          {/* What the next level still needs, one line each (Ofek, 28.11.2026). */}
          <T style={{ fontSize: 13, color: C.textDark, textAlign: 'right', lineHeight: 20, fontWeight: '700' }}>{needs.head}</T>
          {needs.lines.map((line) => (
            <T key={line} style={{ fontSize: 13, color: C.textDark, textAlign: 'right', lineHeight: 20 }}>· {line}</T>
          ))}
          {!!progress.next && (
            <T style={{ fontSize: 12, color: C.textSub, textAlign: 'right', lineHeight: 18 }}>{levelExplain(progress.next, trLang())}</T>
          )}
          <T style={{ fontSize: 12, color: C.textSub, textAlign: 'right', lineHeight: 18 }}>
            {tt.levelExplain ?? 'הדרגה נבנית רק מעבודות שבוצעו ודורגו דרך האפליקציה. לקוחות רואים אותה בכרטיס שלך.'}
          </T>
        </View>

        {/* Blocking hours, said plainly: hers alone, and closed to clients (Ofek, 12.12.2026). */}
        <View style={{ gap: 6 }}>
          <TouchableOpacity accessibilityRole="button" onPress={() => openNew()} style={{ ...BTN, backgroundColor: C.blue }}>
            <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>＋ {tt.diaryAddBlockBtn ?? 'חסימת שעות לעבודה פרטית'}</T>
          </TouchableOpacity>
          <T style={{ fontSize: 12, color: C.textSub, textAlign: 'center', lineHeight: 18 }}>{tt.diaryAddHint ?? 'רק אתה רואה את החסימות. בשעות האלה לקוחות לא יוכלו להזמין אותך.'}</T>
        </View>

        {(jobsLoad === 'failed' || entriesLoad === 'failed') && (
          <ListNotLoaded text={jobsLoad === 'failed' ? undefined : tt.diaryLoadError ?? 'לא הצלחנו לטעון את השעות החסומות. בדקו את החיבור ונסו שוב.'}
            onAgain={() => setTries(n => n + 1)} />
        )}

        <View style={[card, { gap: 12 }]} onLayout={e => { cardY.current = e.nativeEvent.layout.y; applyFocus(); }}>
          {/* Day, week or month. */}
          <View accessibilityRole="tablist" style={{ flexDirection: 'row-reverse', backgroundColor: C.blueLight, borderRadius: 12, padding: 3 }}>
            {(['day', 'week', 'month'] as CalView[]).map(v => (
              <TouchableOpacity key={v} accessibilityRole="tab" accessibilityState={{ selected: view === v }} onPress={() => setView(v)}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, backgroundColor: view === v ? C.white : 'transparent' }}>
                <T style={{ fontSize: 14, fontWeight: view === v ? '900' : '700', color: view === v ? C.blueDark : C.textSub, textAlign: 'center' }}>{viewLabel(v)}</T>
              </TouchableOpacity>
            ))}
          </View>

          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8 }}>
            {navBtn(-1)}
            <T style={{ flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '900', color: C.textDark }}>{navTitle}</T>
            {!showsToday && (
              <TouchableOpacity accessibilityRole="button" onPress={() => setSel(today)} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: C.blueBorder }}>
                <T style={{ fontSize: 12, fontWeight: '800', color: C.blue, textAlign: 'center' }}>{tt.diaryToday ?? 'היום'}</T>
              </TouchableOpacity>
            )}
            {navBtn(1)}
          </View>

          {view === 'day' && renderStrip()}

          {view === 'day' && (
            <T style={{ fontSize: 17, fontWeight: '900', color: C.textDark, textAlign: 'right' }}>
              {`${sel === today ? `${tt.diaryToday ?? 'היום'} · ` : ''}${dayNames[weekdayOf(sel)] ?? ''}, ${formatJobDate(sel)}`}
            </T>
          )}

          <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
            {chips.length ? chips.map(c => (
              <T key={c.key} style={{ backgroundColor: c.bg, color: c.fg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, fontSize: 12, fontWeight: '800', overflow: 'hidden' }}>{c.text}</T>
            )) : allIn && (
              <T style={{ fontSize: 13, color: C.textSub }}>{view === 'day' ? (tt.diaryNothingDay ?? 'אין עבודות ביום הזה') : (tt.diaryNothingRange ?? 'אין עבודות בתקופה הזו')}</T>
            )}
          </View>

          {/* Each view drawn afresh: from the week, the day took over the week's
              views in place and its line came out wider than the card, the
              left third of every job off the screen (verify, 22.12.2026). */}
          <React.Fragment key={view}>
            {view === 'day' ? renderDay() : view === 'week' ? renderWeek() : renderMonth()}
          </React.Fragment>
        </View>
        </View>
      </ScrollView>

      {/* Block hours — several at once — or change one block. */}
      <Modal visible={!!form} transparent animationType="slide" onRequestClose={() => setForm(null)}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', ...sheetHost(winW) }}>
          <View style={[{ backgroundColor: C.white, borderTopStartRadius: 24, borderTopEndRadius: 24, maxHeight: '92%' }, sheetBox(winW)]}>
            <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, gap: 10 }} keyboardShouldPersistTaps="handled">
              {form && (
                <>
                  <T style={{ fontSize: 18, fontWeight: '900', color: C.textDark, textAlign: 'center' }}>
                    {form.id ? (tt.diaryFormEdit ?? 'עריכת שעות חסומות') : (tt.diaryAddBlockBtn ?? 'חסימת שעות לעבודה פרטית')}
                  </T>
                  <View style={{ backgroundColor: C.blueLight, borderRadius: 12, padding: 10 }}>
                    <T style={{ fontSize: 13, color: C.textDark, textAlign: 'right', lineHeight: 20 }}>
                      {tt.diaryFormExplain ?? 'רק אתה רואה את החסימות. בשעות האלה לקוחות לא יוכלו להזמין אותך, והכל נרשם לך ביומן.'}
                    </T>
                  </View>

                  <View>
                    <Label C={C}>{form.id && form.repeat === 'once' ? (tt.diaryDateLabel ?? 'תאריך') : (tt.diaryFirstDate ?? 'החל מתאריך')}</Label>
                    <View style={{ marginTop: 6 }}>
                      <Stepper C={C} value={`${dayNames[weekdayOf(form.date)] ?? ''} ${formatJobDate(form.date)}`}
                        onMinus={() => setForm(f => f && moveDate(f, f.date > today || f.id ? addDays(f.date, -1) : f.date))}
                        onPlus={() => setForm(f => f && moveDate(f, addDays(f.date, 1)))} />
                    </View>
                  </View>

                  {form.rows.map((r, i) => (
                    <View key={i} style={{ borderWidth: 1, borderColor: C.blueBorder, borderRadius: 14, padding: 12, gap: 10 }}>
                      {!form.id && (
                        <View style={row}>
                          <T style={{ fontSize: 14, fontWeight: '900', color: C.textDark }}>{String(tt.diaryBlockN ?? 'חסימה {n}').replace('{n}', String(i + 1))}</T>
                          {form.rows.length > 1 && (
                            <TouchableOpacity accessibilityRole="button" accessibilityLabel={tt.diaryRemoveBlock ?? 'הסרת החסימה'} hitSlop={10}
                              onPress={() => setForm(f => f && { ...f, rows: f.rows.filter((_, j) => j !== i) })}>
                              <T style={{ fontSize: 18, color: C.textSub, fontWeight: '800', textAlign: 'center' }}>✕</T>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                      {!form.id && (
                        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }} accessibilityLabel={tt.diaryDaysLabel ?? 'באילו ימים'}>
                          {dayShort.map((d, wd) => {
                            const on = r.days.includes(wd);
                            return (
                              <TouchableOpacity key={wd} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={dayNames[wd]}
                                onPress={() => setRow(i, { days: on ? r.days.filter(x => x !== wd) : [...r.days, wd] })}
                                style={{ minWidth: 38, height: 38, paddingHorizontal: 4, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? C.blueDark : C.blueBorder, backgroundColor: on ? C.blueDark : C.white }}>
                                <T style={{ fontSize: 13, fontWeight: '800', color: on ? '#fff' : C.textDark, textAlign: 'center' }}>{d}</T>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                      {/* From on the reading side: right in Hebrew and Arabic, left in the rest, where
                          the whole tree is mirrored (LayoutDirection). Turning the row as well put
                          it back to "12:00 until 09:00". */}
                      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6 }}>
                        <Stepper C={C} compact value={r.start}
                          onMinus={() => setRow(i, { start: step30(r.start, -30, 0, 23 * 60 + 30) })}
                          onPlus={() => setRow(i, { start: step30(r.start, 30, 0, 23 * 60 + 30) })} />
                        <T style={{ fontSize: 13, color: C.textSub, fontWeight: '700' }}>{tt.diaryUntil ?? 'עד'}</T>
                        <Stepper C={C} compact value={r.end}
                          onMinus={() => setRow(i, { end: step30(r.end, -30, 30, 24 * 60) })}
                          onPlus={() => setRow(i, { end: step30(r.end, 30, 30, 24 * 60) })} />
                      </View>
                      {/* What she has in this block (Ofek, 21.12.2026): one optional line,
                          hers alone. The label is read out on the field itself. */}
                      <View style={{ gap: 6 }}>
                        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                          style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 }}>
                          <T style={{ fontSize: 13, fontWeight: '800', color: C.textDark }}>{`🔒 ${noteLabel}`}</T>
                          <T style={{ fontSize: 11, fontWeight: '600', color: C.textSub }}>{onlyYou}</T>
                        </View>
                        <TextInput
                          value={r.note ?? ''}
                          onChangeText={v => setRow(i, { note: v })}
                          maxLength={noteCap}
                          placeholder={tt.diaryNotePlaceholder ?? 'לדוגמה: ניקיון אצל משפחת כהן, נתניה'}
                          placeholderTextColor={C.textSub}
                          accessibilityLabel={`${noteLabel} · ${onlyYou}`}
                          returnKeyType="done"
                          style={{ minHeight: 44, borderWidth: 1, borderColor: C.blueBorder, borderRadius: 12, backgroundColor: C.white, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: C.textDark, textAlign: 'right' }}
                        />
                      </View>
                    </View>
                  ))}

                  {/* The last row's hours again, with no days and no line of its own. */}
                  {!form.id && (
                    <TouchableOpacity accessibilityRole="button"
                      onPress={() => setForm(f => f && { ...f, rows: [...f.rows, { ...f.rows[f.rows.length - 1], days: [], note: '' }] })}
                      style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.blueBorder, borderRadius: 14, paddingVertical: 12, alignItems: 'center' }}>
                      <T style={{ fontSize: 14, fontWeight: '800', color: C.blue, textAlign: 'center' }}>＋ {tt.diaryAddAnother ?? 'הוספת חסימה נוספת'}</T>
                    </TouchableOpacity>
                  )}

                  <View style={{ gap: 6 }}>
                    <Label C={C}>{tt.diaryRepeat ?? 'תדירות'}</Label>
                    <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
                      {(['once', 'weekly', 'biweekly'] as DiaryRepeat[]).map(rp => (
                        <TouchableOpacity key={rp} accessibilityRole="button" accessibilityState={{ selected: form.repeat === rp }} onPress={() => setForm(f => f && { ...f, repeat: rp })}
                          style={{ flex: 1, borderRadius: 999, borderWidth: 1.5, borderColor: form.repeat === rp ? C.blue : C.blueBorder, backgroundColor: form.repeat === rp ? C.blueLight : C.white, paddingVertical: 9, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }}>
                          <T style={{ fontSize: 13, fontWeight: '800', color: form.repeat === rp ? C.blue : C.textDark, textAlign: 'center' }}>
                            {rp === 'once' ? (tt.diaryOnce ?? 'חד-פעמי') : rp === 'weekly' ? (tt.diaryWeekly ?? 'כל שבוע') : (tt.diaryBiweekly ?? 'כל שבועיים')}
                          </T>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {!!formError && <T style={{ fontSize: 13, color: C.error, textAlign: 'right' }} accessibilityLiveRegion="polite">{formError}</T>}
                  <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={save} style={{ ...BTN, backgroundColor: saving ? C.textSub : C.blue, marginTop: 4 }}>
                    <T style={{ fontSize: 15, fontWeight: '800', color: '#fff', textAlign: 'center' }}>{saving ? '…' : saveLabel}</T>
                  </TouchableOpacity>
                  {!!plannedLine && <T style={{ fontSize: 12, color: C.textSub, textAlign: 'center', lineHeight: 18 }}>{plannedLine}</T>}
                  {!!form.id && form.repeat !== 'once' && !!form.occurrence && (
                    <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={skipOne} style={{ ...BTN, opacity: saving ? 0.5 : 1, borderWidth: 1.5, borderColor: C.blueBorder }}>
                      <T style={{ fontSize: 15, fontWeight: '800', color: C.textDark, textAlign: 'center' }}>
                        {String(tt.diarySkipOne ?? 'לשחרר רק את {date}').replace('{date}', formatJobDate(form.occurrence))}
                      </T>
                    </TouchableOpacity>
                  )}
                  {!!form.id && (
                    <TouchableOpacity accessibilityRole="button" disabled={saving} onPress={remove} style={{ opacity: saving ? 0.5 : 1, paddingVertical: 12, alignItems: 'center' }}>
                      <T style={{ fontSize: 14, fontWeight: '800', color: C.error, textAlign: 'center' }}>{tt.diaryDelete ?? 'מחיקה'}</T>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity accessibilityRole="button" onPress={() => setForm(null)} style={{ paddingVertical: 10, alignItems: 'center' }}>
                    <T style={{ fontSize: 14, color: C.textSub, fontWeight: '700', textAlign: 'center' }}>{t.cancel}</T>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
