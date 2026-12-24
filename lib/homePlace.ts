import { addressParts } from './addressLine';
import { townOf } from './townName';

/**
 * What is asked of the map to find someone's own home (24.12.2026): the street
 * and the town of the profile's address — never its floor or flat — and the
 * towns table's point for that town. The home screen took the first answer for
 * the bare text, and "הרצל 5" is in every town. null: the profile has no address.
 *
 * Pure: no Firebase, no DOM — test/clientForms.test.mjs runs it in plain node.
 */
export function homeAsk(
  profile: { cleanerAddress?: unknown; address?: unknown; street?: unknown; city?: unknown; lat?: unknown; lng?: unknown } | null | undefined,
  known: Record<string, { lat: number; lng: number }>,
): { address: string; town: string; listed: { lat: number; lng: number } | null; saved: { lat?: unknown; lng?: unknown } } | null {
  const text = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
  const city = text(profile?.city);
  const line = text(profile?.cleanerAddress) || text(profile?.address) || [text(profile?.street), city].filter(Boolean).join(', ');
  if (!line && !city) return null;
  const parts = addressParts(line, known);
  // The town of the address itself; the profile's own town when the line names none.
  const town = townOf(parts.city) || townOf(line) || townOf(city) || parts.city || city;
  const street = townOf(parts.street) === town && !/\d/.test(parts.street) ? '' : parts.street;
  return {
    address: [street, town].filter(Boolean).join(', '), town,
    listed: Object.prototype.hasOwnProperty.call(known, town) ? known[town] : null,
    saved: { lat: profile?.lat, lng: profile?.lng },
  };
}
