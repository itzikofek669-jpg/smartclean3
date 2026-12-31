// Saved addresses for a client, stored with the private half of their profile
// (users/{uid}/private/profile — see lib/privateProfile). They sat on the user
// document itself, which any signed-in account can read.
//
// There used to be two implementations of this, both writing to the same
// SecureStore key with different shapes:
//
//   home.tsx     {id, address, city, street, floor, apt, isPrivate, lat, lng}
//   profile.tsx  {id, address, isPrimary, lastUsed}
//
// So an address added on the profile screen came back to the booking form with
// no city and no street, and the booking form's structured fields came back to
// the profile screen as an opaque string. Whichever screen wrote last decided
// the shape. One module now, one shape.
//
// On Firestore rather than the device, because SecureStore dies with the
// install: changing the release signing key meant uninstalling, and every saved
// address on the device went with it. These are typed by hand, they are the
// same on every device a person signs in from, and they belong with the account.

import { deleteField, doc, getDoc, writeBatch } from 'firebase/firestore';
import * as SecureStore from 'expo-secure-store';
import { auth, db } from './firebase';
import { addressWhole } from './addressLine';
import { CITY_COORDS } from './jobUtils';
import { logError } from './logError';
import { addressesForOrder, addressesToKeep, homeIsHouse, homeLineOf, orderAddressOf, orderHouseAt, type OrderMemory } from './orderMemory';
import { forgetOrderAddress, privateProfileRef } from './privateProfile';
import { reconcile } from './profileFields';
import { rowParts } from './rebookList';
import { within } from './within';
import { SAVE_WAIT_MS } from './statusChange';

export const MAX_ADDRESSES = 5;

export type SavedAddress = {
  id: string;
  address: string;      // full formatted string (computed)
  city: string;
  street: string;       // רחוב + מספר בית
  floor: string;
  apt: string;
  isPrivate: boolean;   // בית פרטי
  isPrimary: boolean;
  lastUsed: string;
  lat?: number;
  lng?: number;
};

/** Where this account's addresses used to live on the device. */
const legacyKey = (uid: string) => `saved_addresses_${uid}`;

/**
 * An older key still, with no owner in its name: on a shared phone, whoever
 * signed in next was given the addresses of the one before, saved onto his own
 * account (24.12.2026). Never read, and taken off the device.
 */
let ownerlessGone = false;
async function dropOwnerless(): Promise<void> {
  if (ownerlessGone) return;
  ownerlessGone = true;
  try { await SecureStore.deleteItemAsync('saved_addresses'); } catch { /* the next start of the app tries again */ }
}

/** Fill in the fields an older or flatter record is missing. */
function normalise(raw: any, i: number): SavedAddress {
  const address = String(raw?.address ?? raw ?? '').trim();
  return {
    id: String(raw?.id ?? `${Date.now()}_${i}`),
    address,
    // A flat record has no city/street. Putting the whole string in `street`
    // keeps it visible and editable rather than silently blanking the field —
    // the same choice the old upsertAddress() compatibility shim made.
    city: String(raw?.city ?? ''),
    street: String(raw?.street ?? (raw?.city ? '' : address)),
    floor: String(raw?.floor ?? ''),
    apt: String(raw?.apt ?? ''),
    isPrivate: Boolean(raw?.isPrivate ?? false),
    isPrimary: Boolean(raw?.isPrimary ?? false),
    lastUsed: String(raw?.lastUsed ?? new Date().toISOString()),
    ...(typeof raw?.lat === 'number' ? { lat: raw.lat } : {}),
    ...(typeof raw?.lng === 'number' ? { lng: raw.lng } : {}),
  };
}

/** Exactly one entry may be primary; default to the first. */
function withOnePrimary(list: SavedAddress[]): SavedAddress[] {
  if (list.length === 0) return list;
  const idx = list.findIndex(a => a.isPrimary);
  return list.map((a, i) => ({ ...a, isPrimary: i === (idx >= 0 ? idx : 0) }));
}

/**
 * Anything still on the device, so nobody loses a list on the way over.
 * Read only — the local copies are left alone rather than deleted, in case a
 * second account on the same device has yet to migrate.
 */
async function readLegacyLocal(uid: string): Promise<SavedAddress[]> {
  try {
    const parsed = JSON.parse((await SecureStore.getItemAsync(legacyKey(uid))) || '[]');
    if (Array.isArray(parsed)) return parsed.map(normalise);
  } catch { /* a corrupt or unreadable key is not worth failing over */ }
  return [];
}

/** The saved list could not be read, so nothing may be written over it. */
export class AddressesUnreadError extends Error {
  constructor() { super('saved addresses: no answer'); this.name = 'AddressesUnreadError'; }
}

/**
 * The signed-in client's addresses as they are stored, or an error: never an
 * empty list that is only a failed read. Every change goes through here, since
 * each one writes the whole list back. Read softly, one address added with no
 * reception replaced the five that were there, on every device (24.12.2026).
 *
 * Migrates on first read: an account with nothing stored yet adopts whatever
 * the device or the web's flat `addresses` list holds, and writes it back in
 * the new shape.
 */
async function readStrict(uid: string): Promise<SavedAddress[]> {
  return (await readWithLast(uid)).list;
}

/** `all`: before the list is cut to its places (lib/orderMemory addressesToKeep). */
export interface AddressRead { list: SavedAddress[]; all: SavedAddress[]; last: OrderMemory; home: { line: string; house: boolean } }
const NO_HOME = { line: '', house: false };

/** …and what is remembered of his last order (lib/orderMemory), and his home as the profile has it, of the same read. */
async function readWithLast(uid: string): Promise<AddressRead> {
  // The private half first; the public document only for an account whose
  // addresses have not moved yet.
  const [privSnap, pubSnap] = await Promise.all([
    getDoc(privateProfileRef(uid)),
    getDoc(doc(db, 'users', uid)),
  ]);
  // Not there, by the phone's own copy: no answer. By the server's: none saved.
  if ([privSnap, pubSnap].some((s) => !s.exists() && s.metadata.fromCache)) throw new AddressesUnreadError();
  const priv = privSnap.data() as any;
  const pub = pubSnap.data() as any;
  const last: OrderMemory = priv ?? {};
  // Of both halves together, as the website reads his profile: the line is in the private
  // one and "private house" in the public, and one half alone never had them both (30.12.2026).
  const own = { ...pub, ...priv };
  const home = { line: homeLineOf(own), house: homeIsHouse(own) };
  // Merged, not one or the other: an older build may have saved an address
  // to the public copy since the move, and persist() below deletes it.
  const data = {
    savedAddresses: reconcile(pub?.savedAddresses, priv?.savedAddresses, 'savedAddresses'),
    addresses: reconcile(pub?.addresses, priv?.addresses, 'addresses'),
  };

  const structured = data?.savedAddresses;
  if (Array.isArray(structured) && structured.length) {
    // Plus what the website booked at since: it writes the flat list only
    // (src/lib/addresses rememberAddress). Read here as structured alone,
    // those never showed in the app — and the app's next write rebuilt the
    // flat list from this one and erased them (audit 22.11.2026). The same
    // merge the website's loadSavedAddresses does.
    const list = structured.map(normalise);
    const flatList: string[] = Array.isArray(data?.addresses) ? data.addresses : [];
    const extra = flatList.map((a) => String(a || '').trim())
      .filter((a) => a && !list.some((x: SavedAddress) => x.address === a));
    // A stable id from the address itself: delete and "set as primary" look
    // an entry up by id after reading the list again, and an id made new on
    // every read matched nothing (review 22.11.2026).
    // What is written back is the list: cut from its end, a change of any kind on it lost
    // the address he had just ordered to on the website (30.12.2026).
    const all = withOnePrimary([...list, ...extra.map((a, i) => normalise({ address: a, id: `flat_${a}` }, i))]);
    return { last, home, all, list: addressesToKeep(all, [orderAddressOf(last)], MAX_ADDRESSES) };
  }

  // Nothing structured yet. The web has been writing plain strings to
  // `addresses` for a while, and the device may still hold a list.
  const flat: string[] = Array.isArray(data?.addresses) ? data.addresses : [];
  const merged = [...(await readLegacyLocal(uid)), ...flat.map(normalise)];
  const deduped = addressesToKeep(
    withOnePrimary(merged.filter((a, i, all) => a.address && all.findIndex(b => b.address === a.address) === i)),
    [orderAddressOf(last)], MAX_ADDRESSES,
  );
  if (deduped.length) await persist(uid, deduped);
  return { last, home, all: deduped, list: deduped };
}

/** The list for a screen. */
export async function getSavedAddresses(): Promise<SavedAddress[]> {
  return (await readAddresses()).list;
}

/** `house`: house or flat, as he said it when he ordered there last; undefined when he did not. */
export type OrderAddress = SavedAddress & { house?: boolean };

/**
 * …and for an order form, which opens on the first of them: the one ordered to last
 * while it is still saved, then the primary, then the last ones used (lib/orderMemory,
 * 30.12.2026). As the website's savedAddresses.
 *
 * The form for another date asks house or flat, and saves one line that does not say:
 * a house of his came to the booking form as a flat, asking for its floor. A row that
 * says which flat is one, whatever was said.
 *
 * With none saved yet, his home from the profile, as on the website: whoever signed up
 * there and orders here opened on an empty address. Shown only; it is saved with the order.
 * A profile with a town and no street gives the town: the rest is left to type (30.12.2026).
 * And his home is a house where the profile says so, as there.
 *
 * Put in order first and cut to its places after, as there: the website adds what he
 * ordered to at the end of this list, and with five of his own the last order's address
 * was the one cut off, and the form opened on the primary.
 *
 * `last`: what is remembered by now, when it is known (lib/homeRooms). An order he has just
 * sent is in it at once, and the list read before it stood on the address of the one before.
 */
export function orderRows({ all, home, last: read }: AddressRead, last: OrderMemory = read): OrderAddress[] {
  const rows = all.length || !home.line ? all : [normalise({ address: home.line, id: 'home', isPrimary: true }, 0)];
  return addressesForOrder(rows, orderAddressOf(last)).slice(0, MAX_ADDRESSES).map((a) => {
    const house = orderHouseAt(a.address, last) ?? (home.house && a.address === home.line && !a.floor && !a.apt ? true : undefined);
    return house === undefined ? a : { ...a, house, isPrivate: house && !a.floor && !a.apt };
  });
}

/** …with what an order form needs beside the list (orderRows). */
export async function readAddresses(): Promise<AddressRead> {
  const uid = auth.currentUser?.uid;
  if (!uid) return { list: [], all: [], last: {}, home: NO_HOME };
  void dropOwnerless();
  try {
    return await readWithLast(uid);
  } catch (err) {
    logError('savedAddresses:get', err);
    // Falling back to the device beats showing an empty list when the network
    // is the only thing that failed. To show only: a change reads again.
    const list = withOnePrimary(await readLegacyLocal(uid));
    return { list, all: list, last: {}, home: NO_HOME };
  }
}

/**
 * Write the list, and mirror the plain strings to `addresses`.
 *
 * The web reads that flat field (src/lib/addresses.ts), so keeping it in step
 * is what lets an address saved in the app show up there. Any copy still on the
 * public document goes in the same write.
 */
async function persist(uid: string, list: SavedAddress[], also: Record<string, unknown> = {}): Promise<void> {
  const batch = writeBatch(db);
  batch.set(privateProfileRef(uid), {
    savedAddresses: list,
    addresses: list.map(a => a.address).filter(Boolean),
    ...also,
  }, { merge: true });
  batch.update(doc(db, 'users', uid), { savedAddresses: deleteField(), addresses: deleteField() });
  // With no answer it is not waited for without end. It stays in the queue and
  // may still land; it is the whole list, so sending it again does no harm.
  await within(SAVE_WAIT_MS, batch.commit());
}

/** The list as it is written with `saved` in it: the oldest makes room, never that one, the primary or the one ordered to last. */
const toKeep = (rows: SavedAddress[], last: OrderMemory, saved: string): SavedAddress[] => (
  addressesToKeep(withOnePrimary(rows), [orderAddressOf(last), saved.trim()], MAX_ADDRESSES));

/**
 * Add or update an address, most-recently-used first. Like every change below,
 * says whether it was saved: a screen where it was asked for by hand tells the
 * client when it was not.
 */
export async function upsertStructuredAddress(
  fields: Omit<SavedAddress, 'id' | 'isPrimary' | 'lastUsed'>,
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || !fields.address.trim()) return false;
  try {
    const { all, last } = await readWithLast(uid);
    // Or the very same door in other words: "floor 3" for "קומה 3", or the floor and the flat
    // said twice. Beside it, it stood in the list as one more address (31.12.2026).
    const door = addressWhole(fields);
    const existing = all.find(a => a.address === fields.address) ?? all.find(a => addressWhole(rowParts(a, CITY_COORDS)) === door);
    let next: SavedAddress[];
    if (existing) {
      next = all.map(a => (a.id === existing.id
        ? { ...a, ...fields, lastUsed: new Date().toISOString() }
        : a));
    } else {
      next = [
        { ...fields, id: Date.now().toString(), isPrimary: all.length === 0, lastUsed: new Date().toISOString() },
        ...all,
      ];
    }
    await persist(uid, toKeep(next, last, fields.address));
    return true;
  } catch (err) {
    logError('savedAddresses:upsert', err);
    return false;
  }
}

/** Compatibility shim for callers holding only a formatted string. */
export async function upsertAddress(address: string): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid || !address.trim()) return false;
  try {
    // Of all there are: one the list has no place for has its parts as well.
    const { all, last } = await readWithLast(uid);
    const existing = all.find(a => a.address === address);
    if (existing) {
      // Only the string to go by, for an address already saved with its parts:
      // keep them and mark it used. Merging the blanks below over it wiped its
      // city, street, floor, flat and house-or-flat on every job she posted,
      // and the next form read a house as a flat (review 25.11.2026).
      await persist(uid, toKeep(all.map(a => (a.id === existing.id
        ? { ...a, lastUsed: new Date().toISOString() }
        : a)), last, address));
      return true;
    }
  } catch (err) {
    logError('savedAddresses:upsert', err);
    return false;
  }
  return upsertStructuredAddress({
    address, city: '', street: address, floor: '', apt: '', isPrivate: false,
  });
}

export async function setPrimaryAddress(id: string): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  try {
    const list = await readStrict(uid);
    // The next order opens on it, whatever the last one went to.
    await persist(uid, list.map(a => ({ ...a, isPrimary: a.id === id })), forgetOrderAddress());
    return true;
  } catch (err) {
    logError('savedAddresses:setPrimary', err);
    return false;
  }
}

export async function deleteAddressById(id: string): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  try {
    const list = await readStrict(uid);
    await persist(uid, withOnePrimary(list.filter(a => a.id !== id)));
    return true;
  } catch (err) {
    logError('savedAddresses:delete', err);
    return false;
  }
}

/**
 * Write the places found for saved addresses back onto them, all at once —
 * going through upsert one at a time would re-read and re-write the document
 * for every entry.
 *
 * Onto the list as it is stored, never in its place: what the caller holds may
 * be the phone's old copy, read with no reception.
 */
export async function placeSavedAddresses(found: readonly SavedAddress[]): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  try {
    const list = await readStrict(uid);
    const next = list.map((a) => {
      const at = found.find((x) => x.address === a.address && typeof x.lat === 'number' && typeof x.lng === 'number');
      return at && (a.lat !== at.lat || a.lng !== at.lng) ? { ...a, lat: at.lat, lng: at.lng } : a;
    });
    if (next.every((a, i) => a === list[i])) return true;
    await persist(uid, withOnePrimary(next));
    return true;
  } catch (err) {
    logError('savedAddresses:place', err);
    return false;
  }
}
