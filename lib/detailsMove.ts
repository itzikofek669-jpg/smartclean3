/**
 * What comes off an old booking's own document and into its private half
 * (lib/bookingDetails moveDetailsOffBooking), and what stays as it is.
 *
 * Pure: no Firestore, so it is tested directly. The move ran on real old
 * bookings with only the text values copied and all six keys then deleted, so a
 * phone or a floor stored as a number was gone from both places, and it wrote
 * over what the private half already held (24.12.2026). Now:
 *
 *   a number is moved, as text
 *   what the private half holds with a value is never written over
 *   a key leaves the booking only when its value was moved, or is held there
 *   what is neither text nor a number is not touched at all
 */
export const DETAIL_KEYS = ['address', 'addrStreet', 'addrFloor', 'addrApt', 'notes', 'phone'] as const;
export type DetailKey = typeof DETAIL_KEYS[number];

/** The parts of an address: they belong to the address they were written with. */
const ADDRESS_PARTS: readonly DetailKey[] = ['addrStreet', 'addrFloor', 'addrApt'];

type Doc = Record<string, unknown> | null | undefined;

/** A detail as text, '' when there is none: an old booking holds a phone or a floor as a number. */
export function detailText(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
}

/** Does this booking still carry any of them itself? Numbers too: one with only a numeric phone was never moved. */
export function carriesDetails(pub: Doc): boolean {
  return !!pub && DETAIL_KEYS.some((k) => detailText(pub[k]).trim() !== '');
}

/**
 * `move`: what to add to the private half. `off`: the keys to remove from the
 * booking. `address`: the address as it stands after the move, for the town.
 * null: nothing to do.
 *
 * With another address in the private half already, the booking's street, floor
 * and flat are those of the old one: they come off with it and are not put
 * beside the new address, where they would send her to a floor that is not there.
 */
export function detailsMove(pub: Doc, priv: Doc): { move: Partial<Record<DetailKey, string>>; off: DetailKey[]; address: string } | null {
  if (!pub || !carriesDetails(pub)) return null;
  const held = (k: DetailKey) => detailText(priv?.[k]).trim() !== '';
  const oldAddress = held('address') && detailText(pub.address).trim() !== detailText(priv?.address).trim();
  const move: Partial<Record<DetailKey, string>> = {};
  const off: DetailKey[] = [];
  for (const k of DETAIL_KEYS) {
    const v = detailText(pub[k]);
    if (v.trim() === '') {
      // An empty one holds nothing, and goes with the rest; a value of another
      // kind is left where it is, for a person to look at.
      if (pub[k] === '' || pub[k] === null) off.push(k);
      continue;
    }
    off.push(k);
    if (!held(k) && !(oldAddress && ADDRESS_PARTS.includes(k))) move[k] = v;
  }
  return { move, off, address: move.address ?? detailText(priv?.address) };
}
