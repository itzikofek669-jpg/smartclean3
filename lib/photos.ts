import { trNow } from './trNow';
import { doc, getDoc, setDoc, deleteDoc, type WriteBatch } from 'firebase/firestore';
import * as FileSystem from 'expo-file-system/legacy';
import { db } from './firebase';
import { avatarUri } from './docShape';

/**
 * Profile photo storage — mobile side. Mirrors A-M-Clean-web/src/lib/photos.ts;
 * the two apps share one Firebase project, so the collection name, field name
 * and size cap must match exactly.
 *
 * ── Why photos are not in the user document ─────────────────────────────────
 * They used to be, as base64 under `photoB64`. The cleaner list reads every
 * cleaner document, and Firestore's client SDKs cannot fetch a subset of fields
 * — so every photo of every cleaner was downloaded just to draw a list of
 * names. A document is also capped at 1 MiB, which the photo shared with every
 * other profile field.
 *
 * ── Why not Cloud Storage ───────────────────────────────────────────────────
 * That was the first fix and it was reverted. Firebase Storage was never
 * enabled on `smartclean1-db1fb`: the bucket does not exist, and creating one
 * has required the Blaze plan since October 2024. Uploads failed — including,
 * for months, every voice note this app sent (see lib/voiceNotes.ts).
 *
 * ── What happens instead ────────────────────────────────────────────────────
 * The photo lives alone in `userPhotos/{uid}`. The list stays light, the photo
 * gets its own 1 MiB budget, and a screen pays one read for a face it actually
 * shows. `hasPhoto: true` on the user document lets a list skip even that read
 * for the profiles that have none.
 */

const PHOTOS = 'userPhotos';

/**
 * Character cap on the stored data URI, matching `firestore.rules`.
 *
 * Keep the two in step: a photo over this is rejected by the rules with a
 * permission error, which reads like a login problem rather than a big file.
 */
export const MAX_AVATAR_CHARS = 250_000;

export class AvatarTooLargeError extends Error {
  constructor() {
    super(trNow('photoTooLarge'));
    this.name = 'AvatarTooLargeError';
  }
}

/** Session cache, shared by every screen that draws the same face. */
const cache = new Map<string, Promise<string>>();

/** `file://…` → `data:image/jpeg;base64,…`. Already-data URIs pass through. */
async function toDataUri(image: string): Promise<string> {
  if (image.startsWith('data:')) return image;
  const b64 = await FileSystem.readAsStringAsync(image, { encoding: 'base64' as any });
  return `data:image/jpeg;base64,${b64}`;
}

/**
 * Save a photo as the user's avatar. Accepts a compressed data URI or a local
 * file URI; resize before calling, or the full camera capture goes in.
 *
 * Throws `AvatarTooLargeError` rather than letting the rules reject the write —
 * a permission error here would send the user hunting for the wrong problem.
 */
export async function saveAvatar(uid: string, image: string): Promise<void> {
  if (!uid) throw new Error('saveAvatar: missing uid');
  const dataUrl = await toDataUri(image);
  if (dataUrl.length > MAX_AVATAR_CHARS) throw new AvatarTooLargeError();
  await setDoc(doc(db, PHOTOS, uid), {
    dataUrl,
    updatedAt: new Date().toISOString(),
  });
  cache.set(uid, Promise.resolve(dataUrl));
}

/**
 * The avatar as part of a larger write. At sign-up the photo goes in the same
 * batch as the profile, so a provider is never left registered without one: it
 * was a write of its own, and when that failed the sign-up went on
 * (23.12.2026). Same document and fields as saveAvatar.
 */
export function batchAvatar(batch: WriteBatch, uid: string, dataUrl: string): void {
  batch.set(doc(db, PHOTOS, uid), { dataUrl, updatedAt: new Date().toISOString() });
}

/** Remove a user's avatar. Best-effort: a missing document is not an error. */
export async function deleteAvatar(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, PHOTOS, uid));
  } catch (_) {
    /* already gone */
  } finally {
    cache.delete(uid);
  }
}

/**
 * Read a user's avatar, or '' when there is none. Never throws — a missing
 * photo must not break the screen that wanted to draw it.
 */
export function fetchAvatar(uid: string): Promise<string> {
  if (!uid) return Promise.resolve('');
  const hit = cache.get(uid);
  if (hit) return hit;

  const pending: Promise<string> = getDoc(doc(db, PHOTOS, uid))
    .then((snap) => (snap.exists() ? String((snap.data() as any)?.dataUrl || '') : ''))
    // Not reached, and not "has no photo": asked again the next time it is drawn. One
    // moment without a connection left her initials until the app was closed (24.12.2026).
    .catch(() => { if (cache.get(uid) === pending) cache.delete(uid); return ''; });
  cache.set(uid, pending);
  return pending;
}

/**
 * Resolve whichever inline photo field a *legacy* user document carries.
 * Returns '' for documents written by the current build — those callers fall
 * through to `fetchAvatar()`.
 *
 * `photoUrl` was the short-lived Cloud Storage URL, `photo` an intermediate
 * spelling, `photoB64` the original inline blob.
 *
 * Only an inline image or a known host (lib/docShape avatarUri): the owner
 * writes these fields, and an address on her own server was loaded by every
 * client who saw the cleaner list (security review, 21.12.2026).
 */
export function resolvePhoto(d: any): string {
  return avatarUri(d?.photoUrl) || avatarUri(d?.photo) || avatarUri(d?.photoB64);
}

/**
 * What a chat message may show and open (audit 22.11.2026). The rules only
 * checked who sent a message, so either side could write a "pay with Bit"
 * card pointing anywhere, or an image or voice URL on any host — a phishing
 * page dressed as a payment request, or a tracking pixel. Only an inline
 * data: image and a bitpay.co.il link are shown; Storage URLs from before the
 * inline notes no longer resolve anyway.
 */
export function chatImageUri(m: { imageBase64?: unknown } | null | undefined): string | undefined {
  const v = typeof m?.imageBase64 === 'string' ? m.imageBase64 : '';
  return v.startsWith('data:image/') ? v : undefined;
}
export function isBitLink(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/(www\.)?bitpay\.co\.il\//.test(url);
}
