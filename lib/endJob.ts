import { arrayRemove, deleteField, doc, getDocFromServer, runTransaction, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { notify } from './notify';
import { readBookingDetails } from './bookingDetails';
import { workingHoursVerdict } from './cleanerTraits';
import { termsBeforeExtension } from './bookingAmount';
import { roomsField, roomsOf } from './rooms';
import { dayNotYet, stampEarly } from './bookingSlot';
import { logError } from './logError';
import { isOwnMark, markSent, ownSave } from './ownSave';
import { whyNotSaved } from './statusChange';

/** The cleaner ending the job: who she is and the hours she works. */
export type EndJobCleaner = { uid: string; name: string; availability: unknown; availabilitySet: boolean };

/** Closed by this press; `cur`: the booking it was closed on. */
type Closed = { mark: string; actualHours: number; actualTotal: number; now: string; cur: any };

/** A second press while the first is on its way does nothing. */
const under = new Set<string>();

/**
 * End a job: mark it done at the agreed amount, book the next visit of a
 * recurring one, free the cleaner's slot and tell the client ("done — rate").
 *
 * Lifted out of the profile's "סיום" so the home screen's "סיימת עבודה?" popup
 * (Ofek, 7.11.2026) closes a job exactly the same way. What follows the end on
 * the profile — the payment sheet — stays there. The same file on the website,
 * where `me` is read only when there is a next visit to book (lib/cleanerActions).
 */
export async function endJob(b: any, me: EndJobCleaner | (() => Promise<EndJobCleaner>)): Promise<{ actualHours: number; actualTotal: number; now: string } | null> {
  // Already closed — from the website, the other phone, an earlier answer to a
  // question still on screen: null, and nothing is written. Ending it again
  // rewrote its end time, asked the client for a review already given, and
  // sent the client "done" a second time.
  //
  // Read and written in one transaction, from the booking as it is now: the
  // card that called this can be a snapshot behind an extension the client
  // approved a moment ago, and the job is billed at the extended total.
  const now = new Date().toISOString();
  const ref = doc(db, 'bookings', b.id);
  // Saved and its answer lost, the run after it, or the next press, finds the job
  // "already closed" — by this very end: the client was not told, and the next
  // visit of a regular cleaning was never booked (24.12.2026). Its own end time
  // tells it apart (lib/ownSave).
  const mark = (at: unknown) => `end|${b.id}|${at}`;
  if (under.has(b.id)) return null;
  under.add(b.id);
  let closed: Closed | null = null;
  const work = runTransaction(db, async (tx): Promise<Closed | null> => {
    const cur = (await tx.get(ref)).data();
    if (cur?.status === 'done' && isOwnMark(mark(cur.finishedAt))) {
      closed = { mark: mark(cur.finishedAt), actualHours: Number(cur.actualHours) || 0, actualTotal: Number(cur.actualTotal) || 0, now: cur.finishedAt, cur };
      return closed;
    }
    if (!cur || !['active', 'confirmed', 'onway'].includes(String(cur.status))) return null;
    // Not before its day, whatever the screen that asked still showed (23.12.2026).
    if (dayNotYet(cur)) throw new Error('day_not_yet');

    // השעות — הזמן שעבר בפועל, לידיעה בלבד (הכרטיס מראה התחלה/סיום/משך).
    // הסכום — מה שסוכם, גם כשהעבודה הסתיימה מוקדם (אופק, 7.11.2026): חיוב לפי
    // הדקות שעברו נתן "₪1" למנקה שסיימה אחרי כמה דקות. זמן נוסף לא נגבה מעצמו:
    // הוא בא כהארכה שהלקוח אישר, שכבר העלתה את `total` (lib/bookingAmount).
    let actualHours = Number(cur.hours) || 0;
    const startedAt = cur.startedAt || b.startedAt;
    // לא מלחיצת "התחל" שנעשתה לפני יום העבודה (גרסה ישנה): אז נרשמות השעות שהוזמנו.
    if (startedAt && !stampEarly(cur, startedAt)) {
      const diffHours = (new Date(now).getTime() - new Date(startedAt).getTime()) / 3600000;
      actualHours = Math.max(0, Math.round(diffHours * 10) / 10); // עיגול לעשירית
    }
    const actualTotal = Number(cur.total) || 0;
    tx.update(ref, {
      status: 'done', finishedAt: now, actualHours, actualTotal,
      // Not when the client has rated already: the rules freeze the prompt
      // once a rating is in, so writing it again refused her "סיום" for good
      // (review 20.12.2026).
      ...(cur.cleanerRating ? {} : {
        reviewRequired: true,
        reviewDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      }),
      // A request for more time nobody answered ends with the job: it can no
      // longer be approved, and a finished record keeps no open question.
      ...(cur.extRequest ? { extRequest: deleteField() } : {}),
    });
    markSent(mark(now));
    closed = { mark: mark(now), actualHours, actualTotal, now, cur };
    return closed;
  });
  try {
    // What follows is not waited for: the job is closed, and a line that fell just
    // then left the button on "…".
    const done = await ownSave(mark(now), work, () => { void afterEnd(b, me, closed!); },
      async () => (await getDocFromServer(ref)).data()?.finishedAt === now);
    return done && { actualHours: done.actualHours, actualTotal: done.actualTotal, now: done.now };
  } finally {
    under.delete(b.id);
  }
}

/**
 * What the next visit is booked from, asked until there is an answer. The line can
 * fall the moment the end was saved, and what was not read was written as empty: a
 * visit with no street and no phone, on a day she may be off (24.12.2026).
 */
const READ_AGAIN_MS = [5_000, 30_000, 120_000];
async function answered<T>(read: () => Promise<T>): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await read();
    } catch (err) {
      if (whyNotSaved(err) !== 'offline') throw err;
      await new Promise((r) => setTimeout(r, READ_AGAIN_MS[Math.min(n, READ_AGAIN_MS.length - 1)]));
    }
  }
}

/** What follows a job that was closed: the client is told, the next visit is booked, the hour is freed. */
async function afterEnd(b: any, who: EndJobCleaner | (() => Promise<EndJobCleaner>), { cur, now }: Closed): Promise<void> {
  // שליחה ללקוח — "הניקיון הסתיים", עם הבקשה לדרג באותה התראה. קודם:
  // הכתיבות שאחריה מחכות לקליטה.
  void notify({ event: 'ended', bookingId: b.id });
  // הסר את חלון הזמן מ-busySlots של המנקה. לא מחכים לזה: בלי קליטה הכתיבה עומדת, והביקור הבא היה נתקע אחריה.
  if (b.busyFrom && b.busyUntil) {
    void updateDoc(doc(db, 'users', cur.cleanerId || b.cleanerId), {
      busySlots: arrayRemove({ from: b.busyFrom, until: b.busyUntil }),
    }).catch(() => {});
  }
  // The next visit is booked at the first agreed terms: an extension the
  // client approved was for this visit only.
  const terms = termsBeforeExtension(cur);
  const nextHours = Number(terms.hours) || Number(b.hours) || 2;
  // Auto-create next recurring booking
  // A visit of a series (lib/recurringSeries): the server books the next ones
  // ahead, one more after each visit — nothing to create from here.
  const daysToAdd = { weekly: 7, biweekly: 14, monthly: 30 }[String(b.recurring)];
  if (daysToAdd && !b.seriesId) {
    try {
      const me = typeof who === 'function' ? await answered(who) : who;
      // The address and phone may not have been folded into this row yet.
      const det: any = (b.address && b.phone) ? {} : await answered(() => readBookingDetails(b.id));
      const currentDate = new Date(b.bookingDate || now);
      let nextDate = new Date(currentDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
      // Closed late: the next visit is the first one still ahead. Born in the
      // past, the sweep expired it in silence and the series ended there.
      while (nextDate.getTime() < Date.now()) nextDate = new Date(nextDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
      // On a day she works. Thirty days on is two weekdays on, so a monthly
      // visit came back on a day she may have off; a weekly one only moves
      // if she has changed her days since. Her next working day within the
      // week, or the plain date if none fits. (UTC day: the date string is
      // read and written as UTC here.)
      {
        const [sh = 8, sm = 0] = String(b.startTime || '08:00').split(':').map(Number);
        for (let i = 0; i < 7; i++) {
          const tryDate = new Date(nextDate.getTime() + i * 24 * 60 * 60 * 1000);
          const v = workingHoursVerdict(me.availability, tryDate.getUTCDay(), sh + sm / 60, nextHours, me.availabilitySet);
          if (v.verdict === 'ok' || v.verdict === 'unset') { nextDate = tryDate; break; }
        }
      }
      const nextDateStr = nextDate.toISOString().split('T')[0];
      const src: any = { ...det };
      for (const [k, v] of Object.entries(b)) if (v !== '' && v != null) src[k] = v;
      // A fixed id — one next visit per finished visit. Ending the same job
      // twice made two; the rules key the create on this id.
      const nextRef = doc(db, 'bookings', `${b.id}-next`);
      const nextBatch = writeBatch(db);
      nextBatch.set(nextRef, {
        cleanerId: me.uid,
        cleanerName: me.name || b.cleanerName || 'נותן שירות',   // so are both names, for none; docShape reads them as none
        clientUid: b.clientUid,
        clientName: b.clientName || 'לקוח',
        hours: terms.hours ?? b.hours ?? 0,
        payment: b.payment || 'cash',
        paymentStatus: `awaiting_${b.payment || 'cash'}`,
        addrCity: b.addrCity || '',
        addrPrivate: b.addrPrivate || false,
        // The parent's total as first agreed, null included — the rules
        // compare it with the parent's `origTotal`, or its `total`.
        total: terms.total ?? null,
        status: 'pending',
        createdAt: new Date().toISOString(),
        bookingDate: nextDateStr,
        startTime: b.startTime || '08:00',
        busyFrom: (() => { const [h=8,m=0] = (b.startTime||'08:00').split(':').map(Number); const d=new Date(nextDate); d.setHours(h,m,0,0); return d.toISOString(); })(),
        // In minutes: setHours dropped the half of a 2.5-hour visit.
        busyUntil: (() => { const [h=8,m=0] = (b.startTime||'08:00').split(':').map(Number); const d=new Date(nextDate); d.setHours(h, m + Math.round(nextHours * 60), 0, 0); return d.toISOString(); })(),
        recurring: b.recurring,
        recurringDates: [],
        // החזרה יורשת את מקור ההזמנה המקורית. בלי זה נוצר מסמך בלי origin,
        // ו-occupiesCleanerTime קרא אותו כעבודה שהמנקה תפסה: השעה ננעלה
        // ליומן שלה, והסוויפ ביטל אותה בשם המנקה.
        // 'direct' תמיד: ביקור חוזר הוא בין הלקוח למנקה הזו. בירושה מעבודת לוח
        // (origin 'open') דחייה שלו שחררה אותו ללוח הציבורי (סקירה 20.12.2026).
        origin: 'direct',
        serviceType: b.serviceType || '',
        // The same home: how many rooms it has goes on with the hours (21.12.2026).
        ...roomsField(roomsOf(b.rooms), Array.isArray(b.serviceTypes) && b.serviceTypes.length
          ? b.serviceTypes.map(String) : String(b.serviceType || '').split(' + ').filter(Boolean)),
        pricePerHour: b.pricePerHour || (typeof terms.total === 'number' ? terms.total / nextHours : 0),
        source: 'auto_recurring',
        parentBookingId: b.id,
      });
      // הכתובת בפרטים הפרטיים, באותה כתיבה.
      nextBatch.set(doc(db, 'bookings', nextRef.id, 'private', 'details'), {
        address: src.address || '', addrStreet: src.addrStreet || '', addrFloor: src.addrFloor || '', addrApt: src.addrApt || '',
        phone: src.phone || '',
      });
      await nextBatch.commit();
      // Notify client about next booking
      void notify({ event: 'recurring_created', bookingId: nextRef.id });
    } catch (err) { logError('endJob/next', err); }
  }
}
