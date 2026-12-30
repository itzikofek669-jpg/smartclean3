/**
 * The photos an open report keeps, for the management to look at (24.12.2026):
 * kept and seen by nobody, they help no complaint. Of the booking the report names,
 * or of those between the two, as the server holds them (worker/notify.js
 * heldByReports). Read at the press: a booking with photos is heavy.
 * The website's lib/reportPhotos.ts does the same.
 */
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { jobPhotosOf } from './JobPhotos';
import { sidePhotosOf } from './jobPhotoRoom';
import { reportPair } from './reportKinds';

export async function reportPhotos(report: { reportedBy?: string; targetUid?: string; cleanerId?: string; bookingId?: string }): Promise<string[]> {
  const pair = reportPair(report);
  const bookings = collection(db, 'bookings');
  const between = (client: string, provider: string) => getDocs(query(bookings, where('clientUid', '==', client), where('cleanerId', '==', provider)));
  const rows = report.bookingId
    ? [(await getDoc(doc(db, 'bookings', report.bookingId))).data()]
    : !pair ? []
      : (await Promise.all([between(pair[0], pair[1]), between(pair[1], pair[0])])).flatMap((s) => s.docs.map((d) => d.data()));
  const out = await Promise.all(rows.map(async (r: any) => {
    if (!r) return [];
    const own = [...jobPhotosOf(r.photos), ...sidePhotosOf(r, 'beforePhotos'), ...sidePhotosOf(r, 'afterPhotos')];
    // The client's photos of an urgent job stay on its request, whatever the provider added since.
    const asked = jobPhotosOf(r.photos).length || typeof r.urgentRequestId !== 'string' || !r.urgentRequestId ? []
      : jobPhotosOf((await getDoc(doc(db, 'urgentRequests', r.urgentRequestId))).data()?.photos);
    return [...own, ...asked];
  }));
  return out.flat();
}
