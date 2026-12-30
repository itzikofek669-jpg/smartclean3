import { termsBeforeExtension } from './bookingAmount';
import { cityFromAddress } from './cityFromAddress';
import { firstNameOf } from './firstName';
import { jobPhotosOf } from './JobPhotos';
import { CITY_COORDS } from './jobUtils';
import { awaitingState } from './payWays';
import { roomsField, roomsOf } from './rooms';

type Row = Record<string, any>;

/** The same cleaning as a job for the board, field for field as home.tsx writeRepost writes one: the town, never the street. */
export function boardJobOf(b: Row, details: Row, uid: string, now: Date = new Date()): Row {
  const types: string[] = Array.isArray(b.serviceTypes) && b.serviceTypes.length
    ? b.serviceTypes
    : (b.serviceType ? String(b.serviceType).split(' + ') : []);
  const terms = termsBeforeExtension(b);
  return {
    open: true, cleanerId: '', cleanerName: '',
    // An approved booking holds the whole name; every provider reads the board (lib/firstName, 24.12.2026).
    clientUid: uid, clientName: firstNameOf(b.clientName) || 'לקוח',   // stored so for no name; lib/docShape reads it as none
    serviceTypes: types, serviceType: types.join(' + '),
    bookingDate: String(b.bookingDate || ''), startTime: String(b.startTime || ''), hours: Number(terms.hours) || 2,
    ...roomsField(roomsOf(b.rooms), types),
    isPrivateHouse: !!(b.isPrivateHouse ?? b.addrPrivate),
    // …and that a house was said, when it was (lib/orderMemory houseSaidIn).
    ...(b.addrPrivate === true ? { addrPrivate: true } : {}),
    addrCity: cityFromAddress(details.address || b.address || '', CITY_COORDS) || cityFromAddress(b.addrCity || '', CITY_COORDS),
    payment: b.payment || 'cash', paymentStatus: awaitingState(b.payment),
    total: (terms.total as number | null | undefined) ?? null, pricePerHour: b.pricePerHour ?? null,
    photos: jobPhotosOf(b.photos),
    origin: 'open',
    status: 'pending', createdAt: now.toISOString(),
    // A regular cleaning stays one: whoever takes it gets the series. One visit
    // of a series that goes on is one date.
    recurring: !b.seriesId && (b.recurring === 'weekly' || b.recurring === 'monthly') ? b.recurring : 'once', recurringDates: [],
    repostedFrom: b.id || '',
    // Only notes the client already made public.
    ...(b.publicNotes ? { publicNotes: b.publicNotes } : {}),
  };
}
