import { cityFromAddress } from './cityFromAddress';

/**
 * The booking form's address as one line, the way the urgent form takes it
 * (9.12.2026). The booking form asked for the town and the street in two
 * fields of their own, the urgent form for one line with suggestions — two
 * ways to type the same thing, a tap apart. Both are one line now. The booking
 * form still keeps the street and the town apart behind it: the town is what
 * the provider sees before she approves, and the saved address keeps both.
 */

/**
 * A line such as "הרצל 5, רמת גן" as its street and town.
 *
 * The town is the last comma-separated part that is a known town on its own
 * and carries no house number. Failing that, a last part without a number is
 * taken as the town as typed — a misspelt town was kept just the same in the
 * old town field. With no comma at all the whole line is the street, and the
 * town, if it is in there, is still read off the full address when booking.
 * The country is not part of the address here ("…, רמת גן, ישראל"): it is
 * dropped, or it would be read as the town.
 */
const COUNTRY = /^(ישראל|israel)$/i;

export function splitAddressLine(line: unknown, known: Record<string, unknown>): { street: string; city: string } {
  const text = String(line ?? '').trim();
  const parts = text.split(',').map((p) => p.trim()).filter((p) => !COUNTRY.test(p));
  if (parts.length < 2) return { street: parts.join(', '), city: '' };
  const without = (i: number) => parts.filter((_, j) => j !== i).filter(Boolean).join(', ');
  // cityFromAddress hands back any place-like text as it is ("ישראל", "נווה
  // צדק"); only a name from the list of towns counts as a known one.
  const isKnownTown = (p: string) => {
    const hit = cityFromAddress(p, known);
    return !!hit && Object.prototype.hasOwnProperty.call(known, hit);
  };
  for (let i = parts.length - 1; i > 0; i--) {
    const p = parts[i];
    if (p && !/\d/.test(p) && isKnownTown(p)) return { street: without(i), city: p };
  }
  const last = parts.length - 1;
  if (parts[last] && !/\d/.test(parts[last])) return { street: without(last), city: parts[last] };
  return { street: parts.filter(Boolean).join(', '), city: '' };
}

/** The street and town back as one line, for the field. */
export function joinAddressLine(street: unknown, city: unknown): string {
  return [street, city].map((x) => String(x ?? '').trim()).filter(Boolean).join(', ');
}
