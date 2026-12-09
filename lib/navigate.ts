/**
 * Turn-by-turn to a booking's address, in Waze or Google Maps (9.12.2026).
 *
 * The cleaner's card showed the street and nothing to do with it: she copied
 * it into her navigation app by hand. These are the two apps' own universal
 * links — each opens the app when it is installed and its website when not, so
 * there is nothing to detect and no permission to ask for.
 */

/**
 * The part of a saved address a navigation app can find.
 *
 * A saved address carries what the cleaner needs at the door — "קומה 3",
 * "דירה 12", "(בית פרטי)" — and a navigation search for all of it finds
 * nothing, or a different street. Only the street, number and town are sent.
 */
export function navigationQuery(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  return s
    .split(/\s*,\s*/)
    .map((p) => p.replace(/\(\s*בית פרטי\s*\)/g, '').trim())
    .filter((p) => p && !/^(קומה|דירה|כניסה)(\s|$)/.test(p) && p !== 'בית פרטי')
    .join(', ');
}

/** Waze's universal link: opens navigation straight to the address. */
export function wazeUrl(raw: unknown): string {
  return `https://waze.com/ul?q=${encodeURIComponent(navigationQuery(raw))}&navigate=yes`;
}

/** Google Maps' universal link: directions to the address. */
export function googleMapsUrl(raw: unknown): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(navigationQuery(raw))}`;
}
