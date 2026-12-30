import { deleteField, doc, getDoc, writeBatch, type WriteBatch } from 'firebase/firestore';
import { db } from './firebase';
import { logError } from './logError';
import { changesHome, homeForOrder } from './orderMemory';
import { pendingMove, privateKeysFor, profileMove, splitFields } from './profileFields';
import { shapeOwnProfile } from './docShape';

/**
 * The half of a profile only its owner (and an admin) may read:
 * `users/{uid}/private/profile`.
 *
 * Which fields, and why, is lib/profileFields.ts — this is the half that reads
 * and writes. Mirrored in the website's src/lib/privateProfile.ts.
 */
export { needsProfileMigration, publicCoord } from './profileFields';

export const privateProfileRef = (uid: string) => doc(db, 'users', uid, 'private', 'profile');

/**
 * A cleaner's ID photo, in a document of its own beside the private profile.
 * Hundreds of kilobytes that only an admin reviewing it needs — on the profile
 * it rode along with every read of the owner's own details.
 */
export const idPhotoRef = (uid: string) => doc(db, 'users', uid, 'private', 'idPhoto');

/**
 * Takes the address of his last order off the private half (lib/orderMemory), in the
 * same write as another address marked as the primary: the next order opens on that one.
 *
 * `home`: a new home address, saved from the profile, and the next order opens on it.
 * Taking the other off was not enough: the forms open on the address marked as the
 * primary, and that was the home he had just moved from (30.12.2026).
 */
export const forgetOrderAddress = (home = '') => ({ orderAddress: home || deleteField(), orderHouse: deleteField() });

/** Add both halves of a profile write to a batch. */
export function batchProfile(
  batch: WriteBatch,
  uid: string,
  data: Record<string, any>,
  role: string | null | undefined,
  mode: 'set' | 'update',
): void {
  const { pub, priv, clearPrivate } = splitFields(data, role);
  for (const k of clearPrivate) priv[k] = deleteField();
  // Any copy an older build left on the public document goes in the same
  // write. Left there it stays readable by everyone, and at the next sign-in
  // it would be reconciled against — and could undo — what was just saved.
  if (mode === 'update') {
    for (const k of Object.keys(priv)) if (privateKeysFor(role).includes(k)) pub[k] = deleteField();
    if (changesHome(data, role)) Object.assign(priv, forgetOrderAddress(homeForOrder(data)));
  }
  if (mode === 'set') batch.set(doc(db, 'users', uid), pub);
  else if (Object.keys(pub).length) batch.update(doc(db, 'users', uid), pub);
  if (Object.keys(priv).length) batch.set(privateProfileRef(uid), priv, { merge: true });
}

export async function fetchPrivateProfile(uid: string): Promise<Record<string, any>> {
  if (!uid) return {};
  try {
    const snap = await getDoc(privateProfileRef(uid));
    return snap.exists() ? (snap.data() as Record<string, any>) : {};
  } catch (err) {
    logError('privateProfile/fetch', err);
    return {};
  }
}

/**
 * Your own profile, both halves. The private half wins where both hold a key.
 *
 * Throws when either read fails. An edit form filled from the public half
 * alone opens with the phone, addresses and bank details blank, and saving it
 * writes those blanks over the real values — offline, the public half still
 * answers from the cache while the private one does not.
 *
 * As text where text is shown (lib/docShape shapeOwnProfile): a map for the
 * email or the phone took the owner's own profile screen down (21.12.2026).
 */
export async function fetchOwnProfile(uid: string): Promise<Record<string, any> | null> {
  if (!uid) return null;
  const [snap, privSnap] = await Promise.all([getDoc(doc(db, 'users', uid)), getDoc(privateProfileRef(uid))]);
  if (!snap.exists()) return null;
  return shapeOwnProfile(snap.data(), privSnap.exists() ? privSnap.data() : {}) as Record<string, any>;
}

/**
 * A client's phone, for the private half of a booking they create.
 *
 * The cleaner of a job used to read it off the client's profile, which is what
 * let everyone else read it too. It travels with the booking now.
 */
export async function ownPhone(uid: string): Promise<string> {
  try {
    const me = await fetchOwnProfile(uid);
    return typeof me?.phone === 'string' ? me.phone : '';
  } catch (err) {
    logError('privateProfile/ownPhone', err);
    return '';
  }
}

const migrated = new Set<string>();

/**
 * Move whatever private field is still on the public document — the owner's own
 * on sign-in, or anyone's from an admin. Where both halves hold a key, see
 * reconcile() in lib/profileSplit.
 */
export async function migrateProfile(uid: string, data: Record<string, any> | null | undefined): Promise<boolean> {
  if (!uid || !data || migrated.has(uid)) return false;
  if (!pendingMove(data).any) return false;
  migrated.add(uid);
  try {
    // Read strictly: a failed read taken as "nothing there yet" would write the
    // public blanks over the real values.
    const privSnap = await getDoc(privateProfileRef(uid));
    const move = profileMove(data, (privSnap.exists() ? privSnap.data() : {}) as Record<string, any>);
    if (!move) return false;
    const batch = writeBatch(db);
    if (Object.keys(move.priv).length) batch.set(privateProfileRef(uid), move.priv, { merge: true });
    batch.update(doc(db, 'users', uid), { ...move.pub, ...Object.fromEntries(move.off.map((k) => [k, deleteField()])) });
    await batch.commit();
    return true;
  } catch (err) {
    migrated.delete(uid);
    logError('privateProfile/migrate', err);
    return false;
  }
}
