import { doc, getDoc, runTransaction } from 'firebase/firestore';
import { whenCrossed } from './crossing';
import { notify } from './notify';
import { auth, db } from './firebase';
import { ratePopupJob, type BannerFields } from './jobBanner';
import { logError } from './logError';

/** Thrown for a star value outside 1–5; the rules refuse those too. */
export class InvalidRatingError extends Error {
  constructor() { super('errRatingRange'); this.name = 'InvalidRatingError'; }
}

/** The job has its score already — given here, in another window, or on another device. Nothing was written. */
export class AlreadyRatedError extends Error {
  constructor() { super('errAlreadyRated'); this.name = 'AlreadyRatedError'; }
}

/**
 * The jobs not to open the rating window on by itself any more, since the app
 * was opened. By account: another person signing in on the same phone starts
 * anew. In memory only — a restart asks again.
 */
const putOff = new Map<string, Set<string>>();

/**
 * The job the rating window opens on by itself now, or null (lib/jobBanner
 * ratePopupJob: the latest one over and not rated). One for each entry and not
 * a queue: with it, every other job waiting now is put off too — those are on
 * their cards in the history — so only a job that ends later is asked about again. Also
 * called, for that alone, when the window is opened from the banner or a push.
 */
export function takeRatingAsk<B extends BannerFields>(uid: string, bookings: readonly B[], now: Date): B | null {
  let later = putOff.get(uid);
  if (!later) putOff.set(uid, later = new Set());
  const first = ratePopupJob(bookings, later, now);
  for (let b = first; b; b = ratePopupJob(bookings, later, now)) later.add(String(b.id ?? ''));
  return first;
}

/**
 * The one save of a client's rating: the banner, the history card, the popup
 * and the push all come here (23.12.2026). The same code as the website's
 * src/lib/reviews.ts — KEEP THE TWO IN STEP.
 *
 * One transaction: the job's own score, the review and the provider's average
 * land together or not at all. The job is read FIRST: a score that is there
 * already ends it, so a rating given twice (two devices, the banner and the
 * popup) can neither count twice nor change the first one.
 *
 * There is no second try that writes part of it. The home screen and the
 * profile each had one ("the score still stands on the job"), and it is what
 * lost averages for good: the score marks the job rated, so the refused average
 * was never retried. A failure is thrown, and the window stays with what was
 * typed.
 */
export async function submitReview(params: {
  cleanerId: string;
  bookingId?: string;
  rating: number;
  text?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid ?? '';
  if (!uid) throw new Error('errMustSignInToRate');

  const stars = Math.round(Number(params.rating));
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) throw new InvalidRatingError();
  const { cleanerId, bookingId } = params;
  if (!bookingId || !cleanerId) throw new Error('submitReview needs the booking being reviewed');

  let authorName = 'לקוח';
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    const name = snap.data()?.name;
    if (typeof name === 'string' && name.trim()) authorName = name;
  } catch (err) {
    logError('submitReview/authorName', err);   // falls back to 'לקוח'
  }

  const text = (params.text ?? '').trim().slice(0, 2000);
  const bookingRef = doc(db, 'bookings', bookingId);
  const cleanerRef = doc(db, 'users', cleanerId);
  // The review's id is the booking's: one review per job.
  const reviewRef = doc(db, 'users', cleanerId, 'reviews', bookingId);
  const now = new Date().toISOString();

  // Again when another client's rating of her landed in between (lib/crossing).
  await whenCrossed(() => runTransaction(db, async (tx) => {
    const job = await tx.get(bookingRef);
    if (!job.exists()) throw new Error('submitReview: no such booking');
    if (Number(job.data().cleanerRating) > 0) {
      // This very send, whose answer was lost on the way: the SDK tries again,
      // and finds what it wrote.
      if (job.data().reviewedAt === now) return;
      throw new AlreadyRatedError();
    }
    const snap = await tx.get(cleanerRef);
    tx.update(bookingRef, {
      cleanerRating: stars,
      cleanerReviewText: text,
      reviewedAt: now,
      // Only on a closed job: on one still open it would stop the provider's own
      // "end", which older builds write with reviewRequired: true.
      ...(job.data().status === 'done' ? { reviewRequired: false } : {}),
    });
    tx.set(reviewRef, {
      authorId: uid,
      authorName,
      clientName: authorName,
      stars,
      rating: stars,
      text,
      createdAt: now,
    });
    if (!snap.exists()) return;
    const d = snap.data();
    // All three spellings, in the same order as priorReviewCount in the rules: a
    // different order gives a different count where reviews and reviewsCount
    // disagree, and then every rating there is refused.
    const oldCount = Number(d.reviewCount ?? d.reviewsCount ?? d.reviews ?? 0) || 0;
    const oldRating = Number(d.rating ?? 0) || 0;
    const newCount = oldCount + 1;
    const newRating = Math.round(((oldRating * oldCount) + stars) / newCount * 10) / 10;
    tx.update(cleanerRef, {
      // The job this rating is for: the rules read its own score to know.
      ratedBooking: bookingId,
      rating: newRating,
      reviewCount: newCount,
      reviews: newCount,
      reviewsCount: newCount,
    });
  }));
  // The server counts her low reviews and tells the admins at 3 and 5 (worker/notify.js).
  void notify({ event: 'review_posted', cleanerId, bookingId });
}
