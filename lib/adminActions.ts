import { collection, deleteField, doc, getDoc, getDocsFromServer, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { idPhotoRef } from './privateProfile';
import { notify } from './notify';
import { COMING_STATUSES, comingBookings, deletedOf, type Deleted } from './adminBlock';
import { reviewGoneOf, type ReviewGone } from './reportKinds';
import { israelWall } from './bookingSlot';
import { SAVE_WAIT_MS } from './statusChange';
import { within } from './within';

/**
 * Block or unblock a user (toggles `users/{uid}.blocked`) — the admin screen's
 * "לחסום" and "לשחרר". The same as the website's lib/adminActions setUserBlocked.
 *
 * A block is also reported to the server (23.12.2026): signed-in clients read
 * her profile and lose her at once, but the visitors' list is a snapshot the
 * server rebuilds on a schedule, and it kept showing a blocked provider for
 * hours (the website's worker/notify.js admin_block). After the write, never
 * instead of it — the caller reports it, with what is to become of the
 * cleanings still ahead (cancelComing or tellBlocked, 24.12.2026). An unblock
 * reports nothing: she is back at the next build.
 *
 * Throws when the write is refused or the phone is offline, so the screen can
 * say so; nothing is reported then. Waited for no longer than SAVE_WAIT_MS:
 * with no connection the write neither succeeds nor fails.
 */
export async function setUserBlocked(uid: string, blocked: boolean): Promise<void> {
  await within(SAVE_WAIT_MS, updateDoc(doc(db, 'users', uid), { blocked }));
}

/**
 * Approve or turn down a provider's ID photo, as on the website: the badge is the
 * admin's to give, and turning one down clears it so that a new one can be sent.
 * The server tells the provider which; `submittedAt`: the photo that was looked at.
 */
export async function reviewIdentity(uid: string, approve: boolean, submittedAt: string): Promise<void> {
  const batch = writeBatch(db);
  if (approve) {
    batch.update(doc(db, 'users', uid), { identityVerified: true });
  } else {
    batch.update(doc(db, 'users', uid), { identityVerified: false, idSubmittedAt: deleteField() });
    batch.delete(idPhotoRef(uid));
  }
  await within(SAVE_WAIT_MS, batch.commit());
  void notify({ event: 'id_reviewed', cleanerId: uid, submittedAt }).catch(() => {});
}

/** The ID photo, fetched only when an admin asks to see it. */
export async function fetchIdPhoto(uid: string): Promise<string | null> {
  const url = (await within(SAVE_WAIT_MS, getDoc(idPhotoRef(uid)))).data()?.dataUrl;
  return typeof url === 'string' && url.startsWith('data:image/') ? url : null;
}

/** Tell the server of a block that calls nothing off: only the visitors' list changes. Best effort. */
export function tellBlocked(uid: string): void {
  void notify({ event: 'admin_block', uid, cancelBookings: false }).catch(() => {});
}

/**
 * The cleanings a block would call off (24.12.2026): every booking of theirs
 * still ahead, as the client or as the provider. Asked of the server and never of
 * this phone's own copy, which with no connection answers "none"; a failure
 * throws, and is said. Equality filters only, so it needs no index of its own.
 */
export async function countComing(uid: string): Promise<number> {
  const side = (field: string) => getDocsFromServer(query(
    collection(db, 'bookings'), where(field, '==', uid), where('status', 'in', [...COMING_STATUSES])));
  const [his, hers] = await within(SAVE_WAIT_MS, Promise.all([side('cleanerId'), side('clientUid')]));
  const rows = [...his.docs, ...hers.docs].map((d) => ({ ...(d.data() as { status?: unknown; bookingDate?: unknown }), id: d.id }));
  return comingBookings(rows, israelWall(new Date()).date).length;
}

/**
 * Call off what a blocked account still has ahead: the server does it, frees the
 * hours, ends the series and tells each other side once. How many it cancelled,
 * or null when it did not answer that it did.
 */
export async function cancelComing(uid: string): Promise<number | null> {
  const r = await notify({ event: 'admin_block', uid, cancelBookings: true }).catch(() => null);
  return r?.ok && typeof r.cancelled === 'number' ? r.cancelled : null;
}

/** Delete an account: the server does all of it, and says what came of it (lib/adminBlock Deleted). */
export async function deleteUser(uid: string): Promise<Deleted> {
  return deletedOf(await notify({ event: 'admin_delete', uid }).catch(() => null));
}

/** Delete a review: the server does it, and answers with the rating and the count that are left (lib/reportKinds ReviewGone). */
export async function deleteReview(r: { cleanerId: string; reviewId: string; reportId?: string }): Promise<ReviewGone> {
  return reviewGoneOf(await notify({ event: 'admin_review_delete', cleanerId: r.cleanerId, bookingId: r.reviewId, ...(r.reportId ? { reportId: r.reportId } : {}) }).catch(() => null));
}
