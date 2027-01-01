import { collection, getDocs, query, where, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { daysAround } from './workDiary';

/**
 * Her own bookings that can hold hours on `date`, read now: that day's and the
 * day either side (lib/workDiary daysAround).
 *
 * The approval, claim and extension checks read `bookingDate == date` alone. A
 * job is stored under the day it starts, so a 20:00 job of twelve hours the
 * evening before (a board post, an urgent request, or a provider with no hours
 * set allows one) was never read, and a 07:00 request the next morning was
 * approved on top of it; the same the other way round (21.12.2026). The callers
 * compare on one line of minutes across the days (windowsOverlap), so a job of
 * another day counts only when it really runs into this one.
 *
 * The same query as before, once per day: two equality filters need no
 * composite index, where an `in` on the date might, and the emulator does not
 * enforce indexes, so a missing one would show only in production. Throws when
 * any read fails, as the one read did. `read`: getDocsFromServer, for an answer
 * that must not come from this device's own copy (lib/herHours).
 *
 * The same file in the app (lib/) and on the website (src/lib/).
 */
export async function myBookingsAround(uid: string | undefined, date: string, read: typeof getDocs = getDocs): Promise<QueryDocumentSnapshot[]> {
  const days = await Promise.all(daysAround(date).map((day) => read(query(
    collection(db, 'bookings'),
    where('cleanerId', '==', uid),
    where('bookingDate', '==', day),
  ))));
  return days.flatMap((snap) => snap.docs);
}
