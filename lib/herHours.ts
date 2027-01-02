import { collection, doc, getDocsFromServer, type Transaction, type WriteBatch } from 'firebase/firestore';
import { bookingWallWindow, busySlotOf, occupiesCleanerTime } from './bookingActions';
import { windowWithAskedHours } from './bookingAmount';
import type { DayWindow } from './bookingSlot';
import { myBookingsAround } from './bookingsAround';
import { db } from './firebase';
import { logError } from './logError';
import { seriesClashes } from './recurringSeries';
import { whyNotSaved } from './statusChange';
import { addDays, diaryVisits, slotsThatFit, type DiaryEntry } from './workDiary';

/**
 * Two jobs are never approved over the same hours, whatever they are approved
 * from (1.1.2027).
 *
 * Every approval looked at her bookings and then wrote, and nothing tied the
 * two: pressed on the site and on her phone in the same second, or in two tabs,
 * both looked, neither saw the other, and both stood confirmed. The queue
 * (lib/crossing) is one page's own. So whatever makes a job hers reads her own
 * document in the same transaction that writes the job, and writes the job's
 * hours on it: of two at once, the database lets one through and runs the other
 * again, and then it finds the hours taken.
 *
 * SHARED: the same file in the app (lib/) and on the website (src/lib/).
 */
export type HoursTaken = 'booked' | 'blocked' | 'unknown';

/** 'booked': she has work then. 'blocked': she closed those hours in her diary. 'unknown': it could not be asked, so nothing is approved. */
export class HoursTakenError extends Error {
  constructor(readonly why: HoursTaken) { super(`hours ${why}`); this.name = 'HoursTakenError'; }
}

type Row = Record<string, any>;
type Slot = NonNullable<ReturnType<typeof busySlotOf>>;

const sameHours = (a: DayWindow, b: DayWindow) => a.date === b.date && a.s === b.s && a.e === b.e;
const sameSlot = (x: any, slot: Slot) => !!x && !x.p && sameHours(x, slot) && x.from === slot.from && x.until === slot.until;
const inOrder = (x: any) => `${x?.date}${String(x?.s).padStart(4, '0')}`;

/**
 * `rows`: her bookings around the day. `blocks`: the hours she closed herself. Not the
 * hours her document publishes: one of a cleaning just called off may stand there still,
 * and refused her the hour that had come free.
 */
export function whyTaken(job: Row, rows: Row[], blocks: DayWindow[]): 'booked' | 'blocked' | null {
  const own = bookingWallWindow(job);
  if (!own) return null;
  const shares = (w: DayWindow[]) => seriesClashes([own.date], job.startTime, (own.e - own.s) / 60, w).size > 0;
  // With the hours she has asked a job's client to add (23.12.2026): held until the client answers.
  const held = rows.filter((x) => x.id !== job.id && occupiesCleanerTime(x))
    .map((x) => { const w = bookingWallWindow(x); return w && windowWithAskedHours(w, x); })
    .filter((w): w is DayWindow => !!w);
  return shares(held) ? 'booked' : shares(blocks) ? 'blocked' : null;
}

/**
 * What her document says once `job` is approved, exactly as her own page works
 * it out (useCleanerBookings; the app's syncBusySlots), which then finds nothing
 * to correct. Everything else in the lists stays as it is. null: nothing to write.
 */
export function slotsWithJob(her: Row, job: Row): Row | null {
  const slot = busySlotOf(job);
  if (!slot) return null;
  const busy: any[] = Array.isArray(her.busySlots) ? [...her.busySlots] : [];
  const waiting: any[] = Array.isArray(her.pendingSlots) ? her.pendingSlots : [];
  if (!busy.some((x) => sameSlot(x, slot))) {
    const at = busy.findIndex((x) => inOrder(x) > inOrder(slot));
    busy.splice(at < 0 ? busy.length : at, 0, slot);
  }
  const at = waiting.findIndex((x) => sameSlot(x, slot));
  return { busySlots: slotsThatFit(busy), ...(at < 0 ? {} : { pendingSlots: waiting.filter((_, i) => i !== at) }) };
}

/**
 * Inside the transaction that makes `job` hers, before it writes anything.
 * Throws HoursTakenError; else answers with the write that goes with the job's own.
 *
 * Her document first, and only then her bookings, from the server: what was
 * approved before that read is in the list, and what is approved after it
 * touches the document, and this is run again. So not even a page that
 * published an older list in between lets a second one through.
 */
export async function takeHours(tx: Transaction, uid: string, job: Row & { id: string }): Promise<() => void> {
  const own = bookingWallWindow(job);
  if (!uid || !own) return () => {};
  const ref = doc(db, 'users', uid);
  const her = (await tx.get(ref)).data() as Row | undefined;
  const [rows, blocks] = await Promise.all([
    myBookingsAround(uid, own.date, getDocsFromServer).then((docs) => docs.map((d) => ({ ...d.data(), id: d.id }) as Row)),
    // Her diary itself: her document has the blocks only as far as they are published.
    getDocsFromServer(collection(db, 'users', uid, 'diary')).then((snap) => diaryVisits(snap.docs.map((d) => d.data() as DiaryEntry), addDays(own.date, -1), 3)
      .map((v) => bookingWallWindow({ bookingDate: v.date, startTime: v.startTime, hours: v.hours })).filter((w): w is DayWindow => !!w)),
  ]).catch((err) => {
    if (whyNotSaved(err) === 'offline') throw err;
    logError('herHours/read', err);
    throw new HoursTakenError('unknown');
  });
  const why = whyTaken(job, rows, blocks);
  if (why) throw new HoursTakenError(why);
  const write = her && slotsWithJob(her, job);
  // `hoursAt`: a write that changes nothing does not move the document's version, and where this very
  // hour still stood there (a cleaning just called off) a second job of it went through (1.1.2027).
  return () => { if (write) tx.update(ref, { ...write, hoursAt: Date.now() }); };
}

/**
 * In the same write as hours she closes in her diary. An approval reads the diary
 * and then writes: a block saved from her other device in between was not seen, and
 * the cleaning was approved over it (2.1.2027). Her document changing with the block
 * has the approval under way run again, and it finds the hours closed.
 */
export function closingHours(batch: WriteBatch, uid: string): void {
  batch.update(doc(db, 'users', uid), { hoursAt: Date.now() });
}
