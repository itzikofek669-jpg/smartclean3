import { collection, doc, getDoc, writeBatch } from 'firebase/firestore';
import { Alert } from 'react-native';
import { auth, db } from './firebase';
import { boardJobOf } from './boardJob';
import { boardPlace } from './boardPlace';
import { readBookingDetails } from './bookingDetails';
import { repostCopyId, repostSlot, serverRepostWait } from './bookingOrigin';
import { startDateOf } from './bookingSlot';
import { clashingRequests, type HeldRequest } from './clientClash';
import { notify } from './notify';
import { ownPhone } from './privateProfile';
import { writeRepostCopy } from './repostCopy';
import { withSlowNotice } from './slowAnswer';
import { SAVE_WAIT_MS } from './statusChange';
import { trNow } from './trNow';
import { dropUnsent, keepUnsent } from './unsentBooking';
import { within } from './within';

type Row = Record<string, any>;

/**
 * A cancelled booking back on the board as a new job, its address in the private
 * half — written together, so the two land together or not at all. The home
 * screen's window posts it, and since 31.12.2026 the booking's own card in the
 * profile does too, as on the website (lib/postJob repostCancelledBooking): one
 * writing for the two.
 *
 * At the id the server writes its own copy at (lib/repostCopy, 21.12.2026), so the
 * job is never on the board twice: 'write' when it went up, 'server' when the
 * server's copy is there, 'duplicate' when the client's own is — by the press before
 * this one, whose answer never came (24.12.2026). Throws when it is not known, no
 * later than SAVE_WAIT_MS.
 */
export async function writeRepost(b: Row, uid: string): Promise<'write' | 'server' | 'duplicate'> {
  // One visit, also of a regular cleaning: her others are cards of their own.
  // Its point with it, or its street's when it had none (1.1.2027).
  const job = { ...boardJobOf(b, {}, uid), ...(await boardPlace(b, b)), recurring: 'once' };
  const details = {
    address: b.address || '',
    addrStreet: b.addrStreet || '',
    addrFloor: b.addrFloor || '',
    addrApt: b.addrApt || '',
    notes: b.notes || '',
    // The client's own, when the job reposted never carried one.
    phone: b.phone || await ownPhone(uid),
  };
  const slot = b.id ? await within(SAVE_WAIT_MS, writeRepostCopy(String(b.id), uid, job, details)) : 'elsewhere';
  // Up on the board: the providers it suits are rung (open_job, 30.12.2026).
  if (slot === 'write' || slot === 'duplicate') void notify({ event: 'open_job', bookingId: repostCopyId(String(b.id)) });
  if (slot !== 'elsewhere') return slot;
  // That id is taken by a copy cancelled since: under a new one, as before.
  const ref = doc(collection(db, 'bookings'));
  const batch = writeBatch(db);
  batch.set(ref, job);
  batch.set(doc(db, 'bookings', ref.id, 'private', 'details'), details);
  // Said when it waits for a connection; the button stays shut till the answer, as a posting's form.
  await keepUnsent({ uid, path: 'bookings', id: ref.id, name: '', date: String(b.bookingDate || ''), time: String(b.startTime || '') });
  await withSlowNotice(SAVE_WAIT_MS, batch.commit(), () => Alert.alert('', trNow('bookNoNet')))
    .finally(() => dropUnsent(ref.id));
  void notify({ event: 'open_job', bookingId: ref.id });
  return 'write';
}

/**
 * "Post it again" / "find me somebody else for that hour" of a booking that was
 * called off, whole: 'posted'; 'server' — the server had put it back a moment
 * before, which is what he asked for; 'passed' — its hour is behind him, nothing was
 * read or written; or what he has at that hour already (lib/clientClash). Throws when
 * it is not saved, or not known to be.
 */
export async function repostJob(b: Row): Promise<'posted' | 'server' | 'passed' | HeldRequest[]> {
  const uid = auth.currentUser?.uid || '';
  const id = String(b?.id || '');
  const bookingDate = String(b?.bookingDate || '');
  const startTime = String(b?.startTime || '');
  // Before anything is read: the form for another hour was kept waiting for it.
  const when = startDateOf({ bookingDate, startTime });
  if (!when || when.getTime() <= Date.now()) return 'passed';
  // הפופאפ מוזן מ-snapshot גולמי שלא עבר מיזוג, אז אין בו כתובת. פרסום מחדש
  // כמו שהוא כתב פרטים ריקים, ומי שתפסה את העבודה החדשה קיבלה בלי רחוב.
  const whole = !b.address && id ? { ...b, ...(await readBookingDetails(id)) } : b;
  // Pressed in the first seconds after the cancellation: the server is
  // putting the job back itself — let it, and the check below finds its copy
  // (lib/bookingOrigin serverRepostWait).
  const serverWait = serverRepostWait(whole);
  if (serverWait > 0) await new Promise((r) => setTimeout(r, serverWait));
  // It did: "posted again" is the answer, not "you already posted for this hour"
  // (review, 17.12.2026). Before the clash check, which would find that copy too. A
  // copy not there yet is read as refused under rules from before 21.12.2026: nothing found.
  if (id) {
    const copy = await getDoc(doc(db, 'bookings', repostCopyId(id))).then((x) => x.data() as Row | undefined).catch(() => undefined);
    if (repostSlot(id, copy, uid) === 'server') return 'server';
  }
  // Not his own copy of this very job: up by the press before this one, whose
  // answer never came, it was read as another cleaning at that hour (24.12.2026).
  const clash = await clashingRequests(uid, bookingDate, startTime, Number(whole.hours) || 2, [repostCopyId(id)]);
  if (clash.length) return clash;
  return await writeRepost(whole, uid) === 'server' ? 'server' : 'posted';
}
