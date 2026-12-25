/**
 * What a provider charges, asked in one place (24.12.2026).
 *
 * SHARED: byte-identical in the app (lib/providerPrice.ts) and on the website
 * (src/lib/providerPrice.ts). Pure, and imports nothing.
 *
 * One provider had three prices. The website's card took the lowest of her
 * prices by service, its profile window and the app's card the general one, and
 * with none stored both showed ₪0: she passed every "up to ₪…" filter, and a
 * booking with her came to ₪0. Now the card, the profile, the map, the filter,
 * the order by price and the booking form all ask here, and a provider with no
 * price has none — a dash, never a cheap one, and no booking until she sets it.
 */

export interface PricedProvider {
  price?: unknown;
  servicePricing?: unknown;
}

/**
 * The hourly prices a provider may write (25.12.2026: 36 and not 30, since an hour
 * at the minimum wage is ₪35.40). Held where a price is typed and nowhere else: one
 * stored before is shown and booked as it stands, and the database takes what the
 * older builds still send.
 */
export const PRICE_MIN = 36;
export const PRICE_MAX = 500;

/** The service whose price is a provider's general one, when it is offered. */
export const MAIN_SERVICE = 'ניקיון רגיל';

const rate = (v: unknown): number => {
  const n = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const pricesOf = (map: unknown): Record<string, unknown> =>
  (map && typeof map === 'object' && !Array.isArray(map) ? map as Record<string, unknown> : {});
const priceOf = (map: unknown, service: string): number => {
  const m = pricesOf(map);
  return Object.prototype.hasOwnProperty.call(m, service) ? rate(m[service]) : 0;
};

/** A price from before the lowest one was raised. Asked for again the next time she saves her prices. */
export function belowMin(v: unknown): boolean {
  const n = rate(v);
  return n > 0 && n < PRICE_MIN;
}

/** The price an hour to show for her: the general one, else the lowest of her services. null: she has set none, and a dash is shown. */
export function shownPrice(p: PricedProvider | null | undefined): number | null {
  const flat = rate(p?.price);
  if (flat) return flat;
  const all = Object.values(pricesOf(p?.servicePricing)).map(rate).filter((n) => n > 0);
  return all.length ? Math.min(...all) : null;
}

/** Is she within "up to ₪max an hour"? No limit: everyone. A provider with no price is within none. */
export function withinMaxPrice(p: PricedProvider | null | undefined, max: unknown): boolean {
  const top = rate(max);
  if (!top) return true;
  const shown = shownPrice(p);
  return shown !== null && shown <= top;
}

/** Cheapest first, for a list ordered by price; one with no price comes last. */
export function cheaperFirst(a: PricedProvider | null | undefined, b: PricedProvider | null | undefined): number {
  const x = shownPrice(a);
  const y = shownPrice(b);
  return x === y ? 0 : x === null ? 1 : y === null ? -1 : x - y;
}

/**
 * What an hour of these services costs with her: each at its own price, else at
 * her general one, and the dearest of them when several are chosen — as both
 * booking forms worked it out. null: none of them has a price, so the booking
 * is not sent.
 */
export function bookingRate(p: PricedProvider | null | undefined, services: readonly string[]): number | null {
  const flat = rate(p?.price);
  const all = services.map((s) => priceOf(p?.servicePricing, s) || flat).filter((n) => n > 0);
  return all.length ? Math.max(...all) : null;
}

/**
 * The first service she chose and gave no price to, or ''. At sign-up, where the
 * form asked for the price of a regular cleaning from one who only does windows,
 * and did not say whose price was missing. And in the edit form, when prices or
 * services were changed there (priceEdit): one left empty would be booked at the
 * price of another.
 */
export function unpricedService(chosen: readonly string[], prices: unknown): string {
  return chosen.find((s) => !priceOf(prices, s)) ?? '';
}

/**
 * The prices an edit form opens with: each service she offers that has none of
 * its own stands at her general price, which is what a client pays for it today
 * (bookingRate). The old sign-up asked everybody for the price of a regular
 * cleaning: one who does only windows was stored with ₪80 beside a service she
 * does not offer, and an empty field for windows. She added another service at
 * ₪200, and her windows were booked at ₪200 without a word (24.12.2026).
 *
 * These are the opened values too, so a form nobody touched writes nothing. With
 * no service chosen (an old profile) the general price stands at the regular
 * cleaning, as before.
 */
export function openedPrices(p: PricedProvider | null | undefined, chosen: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(pricesOf(p?.servicePricing))) if (v != null) out[k] = String(v);
  const flat = rate(p?.price);
  if (flat) for (const s of chosen.length ? chosen : [MAIN_SERVICE]) if (!priceOf(out, s)) out[s] = String(flat);
  return out;
}

/**
 * What is stored: the prices of the services she offers and of no other, and
 * the general price — the regular cleaning's when she offers it, else that of
 * the first service she chose. A price left behind by a service taken off
 * (₪70, for one who only does windows at ₪150) stood on her card.
 *
 * With no service chosen at all (an old profile) every price typed is kept.
 */
export function pricesToSave(chosen: readonly string[], prices: unknown): { price: number; servicePricing: Record<string, number> } {
  const servicePricing: Record<string, number> = {};
  for (const s of chosen.length ? chosen : Object.keys(pricesOf(prices))) {
    const n = priceOf(prices, s);
    if (n) servicePricing[s] = n;
  }
  return { price: servicePricing[MAIN_SERVICE] || Object.values(servicePricing)[0] || 0, servicePricing };
}

/**
 * Editing a profile. `touched`: she changed her prices or her services, so they
 * are checked and written; else neither is written at all, and a provider of
 * the old days with a price of 0 can still save a new phone number. `gap`: what
 * is left holds no price for anything she offers, and the save stops there.
 */
export function priceEdit(
  now: { chosen: readonly string[]; prices: unknown },
  opened: { chosen: readonly string[]; prices: unknown },
): { touched: boolean; gap: boolean } {
  const sameList = now.chosen.length === opened.chosen.length && now.chosen.every((s) => opened.chosen.includes(s));
  const keys = new Set([...Object.keys(pricesOf(now.prices)), ...Object.keys(pricesOf(opened.prices))]);
  const text = (map: unknown, k: string) => String(pricesOf(map)[k] ?? '').trim();
  const touched = !sameList || [...keys].some((k) => text(now.prices, k) !== text(opened.prices, k));
  return { touched, gap: touched && !pricesToSave(now.chosen, now.prices).price };
}
