import { deleteField, doc, getDocFromServer, getDocsFromServer, runTransaction, type Transaction } from 'firebase/firestore';
import { myBookingsAround } from './bookingsAround';
import { clashOfMoreTime, HoursHeldError } from './clientClash';
import { whenCrossed } from './crossing';
import { auth, db } from './firebase';
import { occupiesCleanerTime } from './bookingActions';
import { bookingBusyWindow, extensionBlockedAt, extensionRunsInto, type DayWindow } from './bookingSlot';
import { notify } from './notify';
import { isOwnMark, markSent, ownSave } from './ownSave';
import { SAVE_WAIT_MS } from './statusChange';
import { within } from './within';
import {
  extensionApproval, extensionDecline, extensionRequestOf, pendingExtension, sameExtension,
  type ExtensionRequest,
} from './bookingAmount';

/**
 * More time, with the client's approval — where the writes are sent from.
 * What they contain is the shared lib/bookingAmount, and firestore.rules
 * checks exactly that. Each one reads the booking afresh in a transaction: the
 * card on screen can be a snapshot behind (an extension approved a moment ago
 * changes the hours and the rate the next one is priced at). The same file in
 * both products.
 *
 * Each knows its own write by the time on it (lib/ownSave): saved and the answer
 * lost, "more time" read as failed with the request on the booking, and the
 * other side was not told (24.12.2026).
 */

/** The request changed or went while the client was looking at it. */
export class ExtensionChangedError extends Error {
  constructor() {
    super('extension-changed');
    this.name = 'ExtensionChangedError';
  }
}

/** More time would run into the next job she has approved that day. `at` is its hour. */
export class ExtensionOverlapError extends Error {
  readonly at: string;
  constructor(at: string) {
    super('extension-overlap');
    this.name = 'ExtensionOverlapError';
    this.at = at;
  }
}

/**
 * The hour of an approved job of hers that this one, `extra` hours longer,
 * would run into. Nothing looked: the client of the longer job agreed, and the
 * next client was left waiting (simulation, 20.12.2026). Hours she blocked
 * herself are hers to give up, so they are not looked at. Only the hours the
 * extension adds, and only jobs from this one's start on (lib/bookingSlot
 * extensionRunsInto): a job the evening before that ran into this one's first
 * hour refused every extension (review 21.12.2026).
 *
 * `b`: the job as the transaction that writes the request has it, and her
 * bookings from the server, read after her own document (2.1.2027, below).
 */
async function nextJobInTheWay(uid: string | undefined, bookingId: string, b: any, extra: number): Promise<string | null> {
  const job = b ? bookingBusyWindow(b) : null;
  if (!uid || !job) return null;
  // The day either side too: a job tonight can run into tomorrow morning.
  const mine = await myBookingsAround(uid, b.bookingDate, getDocsFromServer);
  const others: (DayWindow & { at: string })[] = [];
  for (const d of mine) {
    const x: any = { ...d.data(), id: d.id };
    if (d.id === bookingId || x.status === 'done' || !occupiesCleanerTime(x)) continue;
    const w = bookingBusyWindow(x);
    if (w) others.push({ ...w, at: String(x.startTime) });
  }
  return extensionRunsInto(job, extra, others)?.at ?? null;
}

/**
 * The same question when the client approves (21.12.2026): a job she approved
 * while the request waited ran into the hours the client then approved, and
 * nothing looked again (verify, 21.12.2026). The client cannot read her
 * bookings, so this reads the hours she publishes on her profile (busySlots,
 * which every client already reads when booking her): her approved work, not
 * the hours she blocked herself (lib/bookingSlot extensionBlockedAt). The hour
 * of the first in the way, or null. Read in the transaction that approves, so a
 * job that reaches her hours before it is written has it asked again (2.1.2027).
 */
async function nextJobAtApproval(tx: Transaction, b: any, extra: number): Promise<string | null> {
  const job = b ? bookingBusyWindow(b) : null;
  if (!job || typeof b?.cleanerId !== 'string' || !b.cleanerId) return null;
  // Not readable: approved as before, not refused over a read.
  const her = await tx.get(doc(db, 'users', b.cleanerId)).then((x) => x.data(), () => undefined);
  return extensionBlockedAt(job, extra, her?.busySlots);
}

type Asked = { mark: string; asked: boolean };
/** Asked for, and no answer came yet: when, for how long, and the client's last answer before it. */
const unsureAsk = new Map<string, { at: string; hours: number; answered: string }>();
/** Pressed again within this long, it is the same question. */
const SAME_ASK_MS = 3 * 60_000;

/**
 * The provider asks for `extra` more hours. Throws ExtensionOverlapError when her
 * next job is in the way. False when it may not be asked (any more).
 *
 * The hours she asks for are hers from here on (lib/bookingAmount
 * windowWithAskedHours), so this is a taking of hours like an approval, and is
 * tied to her own document the same way (lib/herHours takeHours): it reads the
 * document, then her bookings, and writes on it. Asked on the site in the instant
 * her next job was approved on her phone, neither saw the other, the client said
 * yes, and she was due in two homes at one hour (9 of 183 in the check of
 * 2.1.2027). Now the database runs the later of the two again, and it finds out.
 */
export async function requestExtension(bookingId: string, extra: number): Promise<boolean> {
  const ref = doc(db, 'bookings', bookingId);
  const uid = auth.currentUser?.uid;
  const hers = uid ? doc(db, 'users', uid) : null;
  const now = new Date();
  const mark = (at: unknown) => `more|${bookingId}|${at}`;
  const work = whenCrossed(() => runTransaction(db, async (tx): Promise<Asked | null> => {
    const cur = (await tx.get(ref)).data();
    // Asked by this press, or by the one before it that no answer came to. For
    // other hours than these: that one stands, and these were not asked for.
    const own = cur?.extRequest && isOwnMark(mark(cur.extRequest.at)) ? cur.extRequest : null;
    if (own) return { mark: mark(own.at), asked: own.hours === extra };
    // That one the client has answered already: not asked for a second time.
    const last = unsureAsk.get(bookingId);
    if (last && now.getTime() - Date.parse(last.at) < SAME_ASK_MS && !cur?.extRequest && cur?.extResult && cur.extResult.at !== last.answered) return { mark: mark(last.at), asked: last.hours === extra };
    const req = cur ? extensionRequestOf(cur, extra, now) : null;
    if (!req) return null;
    const her = hers && (await tx.get(hers)).data();
    const next = await nextJobInTheWay(uid, bookingId, cur, extra);
    if (next) throw new ExtensionOverlapError(next);
    // The last answer goes with a new request: a "declined" left under a fresh
    // question would read as the answer to it.
    tx.update(ref, { extRequest: req, ...(cur?.extResult ? { extResult: deleteField() } : {}) });
    if (her) tx.update(hers, { hoursAt: Date.now() });
    markSent(mark(req.at));
    unsureAsk.set(bookingId, { at: req.at, hours: extra, answered: String(cur?.extResult?.at ?? '') });
    return { mark: mark(req.at), asked: true };
  }));
  const r = await ownSave(mark(now.toISOString()), work, () => { void notify({ event: 'extension_requested', bookingId }); },
    async () => (await getDocFromServer(ref)).data()?.extRequest?.at === now.toISOString());
  unsureAsk.delete(bookingId);
  return !!r?.asked;
}

/** The provider takes her request back. False when there was none left to take. */
export async function withdrawExtension(bookingId: string): Promise<boolean> {
  const ref = doc(db, 'bookings', bookingId);
  return within(SAVE_WAIT_MS, whenCrossed(() => runTransaction(db, async (tx) => {
    const cur = (await tx.get(ref)).data();
    if (!cur?.extRequest) return false;
    tx.update(ref, { extRequest: deleteField() });
    return true;
  })));
}

/**
 * The client approves or declines the request she was shown. Throws
 * ExtensionChangedError when it is no longer the one standing — withdrawn,
 * or withdrawn and asked again for other hours, which is a new question —
 * and ExtensionOverlapError when approving would run into her next job, or
 * HoursHeldError into another cleaning of the client's own (Ofek, 2.1.2027).
 */
export async function answerExtension(bookingId: string, shown: ExtensionRequest, approve: boolean): Promise<void> {
  const ref = doc(db, 'bookings', bookingId);
  const now = new Date();
  const mark = (at: unknown) => `answer|${bookingId}|${at}`;
  // Again when the job changed in between: then it reads that the question is
  // gone and says so, where a refusal read as a fault.
  const work = whenCrossed(() => runTransaction(db, async (tx) => {
    const cur = (await tx.get(ref)).data();
    // Answered by this press, or by the one before it that no answer came to.
    if (cur?.extResult && isOwnMark(mark(cur.extResult.at))) return { mark: mark(cur.extResult.at), status: cur.extResult.status };
    if (!cur || !sameExtension(pendingExtension(cur), shown)) throw new ExtensionChangedError();
    // Her next job may have come in since she asked: then the extra hours are
    // refused here too, as when she asked (ExtensionOverlapError).
    const next = approve ? await nextJobAtApproval(tx, cur, shown.hours) : null;
    if (next) throw new ExtensionOverlapError(next);
    const his = approve ? await clashOfMoreTime({ ...cur, id: bookingId }, shown.hours) : [];
    if (his.length) throw new HoursHeldError(his);
    const write = approve ? extensionApproval(cur, now) : extensionDecline(cur, now);
    if (!write) throw new ExtensionChangedError();
    tx.update(ref, { ...write, extRequest: deleteField() });
    markSent(mark(write.extResult.at));
    return { mark: mark(write.extResult.at), status: write.extResult.status };
  }));
  const r = await ownSave(mark(now.toISOString()), work, () => { void notify({ event: 'extension_answered', bookingId }); },
    async () => (await getDocFromServer(ref)).data()?.extResult?.at === now.toISOString());
  // Approved by the press before, and declined by this one: the approval stands.
  if (r.status !== (approve ? 'approved' : 'declined')) throw new ExtensionChangedError();
}
