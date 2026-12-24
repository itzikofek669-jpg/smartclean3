/**
 * Before and after photos: how many, and how much they may weigh together
 * (24.12.2026). They are kept on the booking itself, which holds 1 MiB with
 * everything on it, the client's own three photos included. Straight from the
 * camera two of them filled it, and the save failed with a database error in
 * English.
 *
 * Shared with the other product byte for byte (scripts/shared-hash.mjs).
 */

/** Up to this many for each side. */
export const SIDE_PHOTOS_MAX = 3;
/** One photo: 800 px and about 60 KB, as in the gallery of past work. */
export const SIDE_PHOTO_CHARS = 84_000;
/** All the photos of one booking together. */
export const BOOKING_PHOTOS_CHARS = 900_000;

const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/**
 * The photos of one side that a card draws: pictures kept on the booking, never an
 * address. The other side writes the field, and a picture at an address of theirs
 * told their server who opened the card, when, and from where (24.12.2026). As
 * lib/jobPhotos does for the client's own.
 */
export const sidePhotosOf = (b: { beforePhotos?: unknown; afterPhotos?: unknown } | null | undefined, side: 'beforePhotos' | 'afterPhotos'): string[] =>
  list(b?.[side]).filter((x) => /^data:image\//.test(x));

/** Is there room for one more on this side? 'many': the side is full; 'heavy': the booking is. */
export function photoRoom(
  b: { photos?: unknown; beforePhotos?: unknown; afterPhotos?: unknown } | null | undefined,
  side: 'beforePhotos' | 'afterPhotos',
  photo: string,
): 'ok' | 'many' | 'heavy' {
  if (list(b?.[side]).length >= SIDE_PHOTOS_MAX) return 'many';
  const held = [...list(b?.photos), ...list(b?.beforePhotos), ...list(b?.afterPhotos)].reduce((n, x) => n + x.length, 0);
  return held + photo.length > BOOKING_PHOTOS_CHARS ? 'heavy' : 'ok';
}

/** The side with the new photo on it. */
export const withPhoto = (b: Record<string, unknown> | null | undefined, side: 'beforePhotos' | 'afterPhotos', photo: string): string[] =>
  [...list(b?.[side]), photo];
