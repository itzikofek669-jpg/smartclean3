/**
 * What the "past bookings" banner on the home screen opens, and whether a
 * client has ever booked. Pure, so it can be tested; the write is in
 * lib/firstBooking. Since 22.12.2026 the banner itself shows only when
 * rebookableBookings has something in it, once the bookings have loaded
 * (app/home.tsx, hasRebookable) — not on hasBookedACleaner — and since
 * 2.1.2027 only once a cleaning has taken place (hadACleaning).
 */
import { addressGap, addressParts, addressTidy, addressWhole, type AddressParts } from './addressLine';
import { bookingOrigin } from './bookingOrigin';
import { jobOver } from './bookingSlot';
import { townNamed } from './cityNames';
import { repeatAddress } from './orderMemory';
import { seriesIdOf } from './recurringSeries';
import { sameTown } from './townName';
import { israelNow } from './urgentRequest';

type PastBooking = {
  id?: string; status?: string; cleanerId?: string; hiddenFromRebook?: boolean;
  origin?: string; urgent?: boolean; open?: boolean; repostedFrom?: string;
  seriesId?: unknown; recurring?: unknown; bookingDate?: string;
  startTime?: string; hours?: number; startedAt?: string | null; finishedAt?: string | null; clientNoShowAt?: unknown;
};

/**
 * Whether this client has ever booked a cleaner.
 *
 * It was `myBookings.length > 0`, which answered two other questions: a client
 * who had only posted a job, with nobody on it yet, counted as having booked,
 * and the banner went with the list. The flag on the profile cannot stop being
 * true. The list still counts, for a client who booked before the flag existed
 * and until their profile has been marked.
 *
 * Since 22.12.2026 this no longer decides the banner: it kept it up for a
 * client whose only requests were declined or cancelled, and it opened on an
 * empty list. It is what marks the flag, the record of a first booking.
 */
export function hasBookedACleaner(flag: unknown, bookings: readonly PastBooking[]): boolean {
  // Not a board job a cleaner has only just claimed: she can still turn it down,
  // which clears her name, and nobody has been booked until she has approved.
  return flag === true || bookings.some((b) => !!b.cleanerId
    && !(bookingOrigin(b) === 'open' && b.status === 'pending'));
}

/**
 * Has one cleaning of this client's taken place? Until then "הזמנות קודמות" is not
 * on the home screen (Ofek, 2.1.2027: "it should not appear until the client has had one
 * cleaning"): one only ordered, waiting for an answer or ahead, is not a past one.
 * Closed by her, or its hours are over (lib/bookingSlot jobOver); not one he said never
 * took place. The same on the website and in the app.
 */
export function hadACleaning(bookings: readonly PastBooking[], now: Date = new Date()): boolean {
  return bookings.some((b) => !!b.cleanerId && !b.clientNoShowAt && jobOver(b, now));
}

const REBOOKABLE = ['done', 'confirmed', 'active', 'pending'];

/**
 * The bookings worth repeating, newest first as they arrive. A job still on the
 * board is left out: nobody has taken it, so there is no "same service provider"
 * to book again, and pressing the button only said the provider was not found.
 *
 * A weekly cleaning is many bookings, one a visit. It is listed once: its visits
 * filled all ten places with the same card and pushed every other booking off
 * the list (20.12.2026). The card is the latest visit that has been, or the
 * first one ahead; removing it removes the whole series from the list.
 */
export function rebookableBookings<T extends PastBooking>(
  bookings: readonly T[], hidden: ReadonlySet<string>, today: string = localYmd(),
): T[] {
  const isHidden = (b: T) => !!b.hiddenFromRebook || hidden.has(String(b.id));
  const hiddenSeries = new Set(bookings.filter(isHidden).map((b) => seriesIdOf(b)).filter(Boolean));
  const better = (a: T, b: T) => {
    const x = String(a.bookingDate || ''), y = String(b.bookingDate || '');
    const ax = x <= today, by = y <= today;
    return ax !== by ? ax : ax ? x > y : x < y;
  };
  const out: T[] = [];
  const at = new Map<string, number>();
  for (const b of bookings) {
    if (!REBOOKABLE.includes(String(b.status)) || !b.cleanerId || isHidden(b)) continue;
    // Nor one a cleaner has only just claimed (22.12.2026): she can still turn
    // it down, which clears her name, and nobody has been booked until she has
    // approved — hasBookedACleaner's rule. Now that the banner stands on this
    // list, it put the banner up for a client who never booked. The website's
    // lib/rebookList rebookable skips it too: KEEP THE TWO LISTS THE SAME.
    if (bookingOrigin(b) === 'open' && b.status === 'pending') continue;
    const sid = seriesIdOf(b);
    if (!sid) { out.push(b); continue; }
    if (hiddenSeries.has(sid)) continue;
    const i = at.get(sid);
    if (i === undefined) { at.set(sid, out.length); out.push(b); }
    else if (better(b, out[i])) out[i] = b;
  }
  return out.slice(0, 10);
}

function localYmd(d = israelNow()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type BookedAddress = {
  address?: string; addrCity?: string; addrStreet?: string; addrFloor?: string; addrApt?: string; addrPrivate?: boolean;
};

/**
 * The address a repeated booking opens on, as the form's fields.
 *
 * Every field is set, because the form stays mounted: a field left alone keeps
 * the client's primary address, and the two then combine into a place that does
 * not exist ("Rakefet 27 Harish, floor 5, Haifa, floor 3, flat 12").
 *
 * A website booking has one free-text `address` and no street fields, and its
 * `addrCity` can be the cleaner's town. So that text is kept whole, in `street`:
 * the form composes street, floor, flat and city, and with the rest empty it
 * comes out word for word. The city is split off only when the text really ends
 * in it, and never guessed from the last comma, which is as often a flat number.
 */
export function prefillFromBooking(b: BookedAddress) {
  // Not `isPrivateHouse`, of a job from the board: it may be nobody's answer (lib/orderMemory houseSaidIn).
  const isPrivate = !!b.addrPrivate;
  if (b.addrStreet) {
    // A saved address of one line keeps its town inside the street
    // ("הרצל 5, תל אביב") with the form's town empty, and the booking's
    // addrCity is the town read from it. Both went back into the form, and
    // "book again" wrote "הרצל 5, תל אביב, תל אביב" (16.12.2026).
    const city = b.addrCity || '';
    const inStreet = !!city && b.addrStreet.split(/\s*,\s*/).some((part) => sameTown(part, city));
    return { city: inStreet ? '' : city, street: b.addrStreet, floor: b.addrFloor || '', apt: b.addrApt || '', isPrivate };
  }
  const full = b.address || '';
  const parts = full.split(', ');
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  // By any of the town's names: "Герцля 5, Хайфа" is a job in חיפה (24.12.2026).
  const endsInCity = !!last && !/\d/.test(last) && sameTown(last, b.addrCity);
  return {
    city: endsInCity ? String(b.addrCity) : (full ? '' : b.addrCity || ''),
    street: endsInCity ? parts.slice(0, -1).join(', ') : full,
    floor: '', apt: '', isPrivate,
  };
}

/** A saved address as it is kept: with its fields, or the whole line in `street` (lib/savedAddresses normalise). */
type SavedRow = { address: string; street: string; city: string; floor: string; apt: string; isPrivate: boolean };

/** …as the form's fields, a line read into them, to tell one door from another. */
export function rowParts(a: SavedRow, known: Record<string, unknown>): AddressParts {
  if (a.city) return addressTidy({ street: a.street, city: a.city, floor: a.floor, apt: a.apt, isPrivate: a.isPrivate });
  const p = addressParts(a.address || a.street, known);
  // "רמת גן" alone is a town, not a street (the website's savedAsParts).
  if (!p.city && townNamed(p.street)) { p.city = p.street; p.street = ''; }
  return { ...p, floor: p.floor || a.floor, apt: p.apt || a.apt, isPrivate: p.isPrivate || (a.isPrivate && !p.floor && !p.apt) };
}

/**
 * The address a repeated booking opens on, and what it did not have filled in from his
 * saved ones (lib/orderMemory repeatAddress, 30.12.2026): a job from the board says no
 * floor and no flat, and an urgent one that was never taken may have no address at all.
 * One that is whole is that booking's, word for word. As the website's BookingModal.
 */
export function repeatPlace(b: BookedAddress, saved: readonly SavedRow[], known: Record<string, unknown>): AddressParts {
  const was = addressTidy(prefillFromBooking(b));
  const whole = (a: AddressParts) => !addressGap(a, known);
  if (whole(was)) return was;
  if (!was.street) {
    // Only a town: `addrCity`, and on an older booking the provider's own.
    return repeatAddress({ street: '', city: '', floor: '', apt: '', isPrivate: was.isPrivate }, saved.map((a) => rowParts(a, known)), whole);
  }
  const read = addressParts(addressWhole(was), known);
  const own = { ...read, floor: read.floor || was.floor, apt: read.apt || was.apt, isPrivate: read.isPrivate || was.isPrivate };
  const found = repeatAddress(own, saved.map((a) => rowParts(a, known)), whole);
  // Nothing that completes it: as it was, for him to fill in the rest.
  return found === own ? was : found;
}
