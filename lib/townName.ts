import { cityFromAddress, readTownsWith } from './cityFromAddress';
import { CITY_NAMES, townNamed } from './cityNames';

/**
 * One town, one name (24.12.2026): the Hebrew name a text's town is stored,
 * compared and shown by, whatever spelling and whatever language it was written
 * in — "פתח תקווה", "Петах-Тиква", "Herzl 5, Petach Tikva" are all פתח תקוה.
 *
 * Shared, byte-identical, by the app and the website. The spellings are in
 * lib/cityNames, and an address is read by lib/cityFromAddress; these are for
 * comparing two towns, and for showing one that was saved before every form
 * stored the Hebrew name.
 */
readTownsWith(CITY_NAMES, townNamed);

const listed = (town: string) => (Object.prototype.hasOwnProperty.call(CITY_NAMES, town) ? town : '');

/** The town this text names, or the town of this address, by its one Hebrew name; '' when it is not one of ours. */
export function townOf(text: unknown): string {
  const s = typeof text === 'string' ? text : '';
  return townNamed(s) || listed(cityFromAddress(s, CITY_NAMES));
}

/** Are these two the same town? A town nobody lists is the same only as itself. */
export function sameTown(a: unknown, b: unknown): boolean {
  const x = townOf(a);
  if (x) return x === townOf(b);
  const plain = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  return !!plain(a) && !townOf(b) && plain(a) === plain(b);
}

/**
 * A saved town as its reader sees it: `cities` is the dictionary's own map
 * (t.cities). A town saved as "Haifa" or "פתח תקווה" had no entry in it, and was
 * shown to everyone as it was typed.
 */
export function townShown(saved: unknown, cities?: Record<string, string> | null): string {
  const s = typeof saved === 'string' ? saved.trim() : '';
  const town = townNamed(s);
  return (town && (cities?.[town] || town)) || cities?.[s] || s;
}
