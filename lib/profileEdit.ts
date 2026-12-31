import { addressParts, addressTidy, addressWhole } from './addressLine';
import { cityFromAddress } from './cityFromAddress';
import { townInHebrew } from './cityNames';
import { normalizePhone } from './validate';

/**
 * What the profile's edit form saves: only what was changed in it (24.12.2026).
 *
 * The form wrote every field on every save, with the days of the week taken
 * from the screen behind it. Opened with no connection that screen held no days,
 * and a save of a phone number wrote "works on no day" over seven days of hours.
 * Now the form is turned into fields twice, as it opened and as it is now, and
 * the difference is saved. A field emptied on purpose differs, and is saved
 * empty.
 *
 * Age and citizenship are not asked any more (25.12.2026) and are not in it: what a
 * provider gave before stays where it is kept, and no save touches it.
 *
 * The position, the prices and the payment details have rules of their own
 * (lib/townLookup placeOnSave, lib/providerPrice priceEdit, lib/payForm).
 */
export interface EditForm {
  name: string; phone: string;
  /** The town as it is stored, in Hebrew. A client's; a provider's comes from the address. */
  city: string;
  street: string; floor: string; apt: string; isPrivate: boolean;
  bio: string; types: string[]; payment: string[]; workAreas: string[]; languages: string[];
  bringSupplies: boolean; isMobile: boolean;
  experience: string; maxDistance: string;
  cleanerAddress: string;
}

/**
 * A client's home as the form opens on it. Sign-up keeps the whole line as the
 * town, and an old profile has the floor and the flat in the address line alone:
 * read from their own fields only, the first change of the street dropped them,
 * and on the website made a flat a private house (24.12.2026).
 */
export function clientHome(p: Record<string, any>, known: Record<string, unknown>): Pick<EditForm, 'street' | 'city' | 'floor' | 'apt' | 'isPrivate'> {
  const saved = String(p.city ?? '').trim();
  const line = String(p.address ?? '').trim() || saved;
  const was = addressParts(line, known);
  // A number in the town: the street is there with it.
  const whole = /\d/.test(saved);
  const from = whole ? addressParts(saved, known) : was;
  const city = whole ? cityFromAddress(saved, known) || from.city : saved;
  // "רקפת 27 חריש", with no comma: the town is at the end of the street still.
  const inLine = !from.city && !!city && from.street.endsWith(city);
  return addressTidy({
    street: String(p.street || '') || (inLine ? from.street.slice(0, -city.length).trim() : from.street),
    city,
    floor: String(p.floor || was.floor),
    apt: String(p.apt || p.apartment || was.apt),
    // A line that says which flat is not a private house's, whatever an old form marked.
    isPrivate: (p.isPrivate ?? p.isPrivateHouse ?? was.isPrivate) === true && !was.floor && !was.apt,
  });
}

/** A client's address on one line, as every screen prints it. */
export function clientAddressLine(f: Pick<EditForm, 'street' | 'city' | 'floor' | 'apt' | 'isPrivate'>): string {
  return addressWhole(f);
}

/** The fields of the document this form holds, for that role. */
export function editFields(f: EditForm, isCleaner: boolean): Record<string, unknown> {
  const both = {
    name: f.name.trim(),
    // Normalised, as sign-up saves it: the raw text stopped matching the
    // website's check and the admin's search.
    phone: normalizePhone(f.phone),
  };
  if (!isCleaner) {
    // The floor and the flat written in the street are kept in their own fields (31.12.2026).
    const at = addressTidy({ street: f.street, city: f.city, floor: f.floor, apt: f.apt, isPrivate: f.isPrivate });
    // Read off the end of the street, where no town was written: stored in Hebrew, as any other.
    if (!f.city.trim()) at.city = townInHebrew(at.city);
    return {
      ...both,
      city: at.city.trim(),
      address: clientAddressLine(at),
      street: at.street.trim(),
      floor: at.floor.trim(),
      apt: at.apt.trim(),
      // Both spellings: sign-up writes the second pair.
      apartment: at.isPrivate ? '' : at.apt.trim(),
      isPrivate: at.isPrivate,
      isPrivateHouse: at.isPrivate,
    };
  }
  return {
    ...both,
    bio: f.bio.trim(),
    types: f.types,
    payment: f.payment,
    workAreas: f.workAreas,
    languages: f.languages,
    bringSupplies: f.bringSupplies,
    isMobile: f.isMobile,
    experience: Number(f.experience) || 0,
    // Unset reads as 30 km everywhere else (the urgent alert, the board).
    maxDistance: Number(f.maxDistance) > 0 ? Number(f.maxDistance) : 30,
    cleanerAddress: f.cleanerAddress.trim(),
  };
}

const same = (a: unknown, b: unknown): boolean =>
  (Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((x) => b.includes(x))
    : a === b);

/**
 * Was this list emptied in the form: her services, or her ways of payment? Saved
 * so, no client could book her, and nobody said why (24.12.2026). One that opened
 * empty is no bar to saving another field.
 */
export function emptied(opened: unknown, now: readonly unknown[]): boolean {
  return Array.isArray(opened) && opened.length > 0 && now.length === 0;
}

/** What to save: the fields that differ from the form as it opened. Nothing was loaded: nothing to save. */
export function editPatch(opened: Record<string, unknown> | null | undefined, now: Record<string, unknown>): Record<string, unknown> {
  if (!opened) return {};
  return Object.fromEntries(Object.entries(now).filter(([k, v]) => !same(opened[k], v)));
}
