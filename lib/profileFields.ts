import { CITY_COORDS } from './jobUtils';
import { cityFromAddress } from './cityFromAddress';
import { firstNameOf } from './firstName';
import { moveWith, pendingWith, splitWith, type Forms } from './profileSplit';

/**
 * Which half of a profile each field belongs in, and what a move does to it:
 * lib/profileSplit, with this product's own reading of a town.
 *
 * Pure: no Firestore, so it can be tested directly. lib/privateProfile.ts is
 * the half that writes. Mirrored in the website's src/lib/profileFields.ts.
 */
export { ALWAYS_PRIVATE, CLIENT_PRIVATE, isBlank, privateKeysFor, publicCoord, reconcile } from './profileSplit';

/**
 * The city alone, for a client's public `city`.
 *
 * Registration asks a client for their home address and stored the whole of it
 * in `city` — street, number, floor, flat — on the public document. The full
 * text stays in the private half, where the owner's own screens read it back.
 */
export function publicCity(raw: string): string {
  return cityFromAddress(raw, CITY_COORDS);
}

/** The first name alone, for a client's public `name`: the whole of it is in the private half (24.12.2026). */
const forms: Forms = { city: publicCity, name: firstNameOf };

/** Split a profile write into what may be public and what may not (lib/profileSplit splitWith). */
export const splitFields = (data: Record<string, any>, role?: string | null) => splitWith(forms, data, role);

/** What a public profile document still has to give up, if anything. */
export const pendingMove = (data: Record<string, any>) => pendingWith(forms, data);

/** The move itself, with what the private half holds now. */
export const profileMove = (data: Record<string, any>, held: Record<string, any>) => moveWith(forms, data, held);

/** Does this public profile still carry something that belongs in the private half? */
export function needsProfileMigration(data: Record<string, any> | null | undefined): boolean {
  return !!data && pendingMove(data).any;
}
