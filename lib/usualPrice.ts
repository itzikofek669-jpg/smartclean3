import { isDemoId } from './chatName';
import { bookingRate, type PricedProvider } from './providerPrice';
import { DEFAULT_MAX_KM } from './urgentReach';

/**
 * What is usual to pay for an hour, said beside the amounts in the urgent form and
 * in the one for another date (30.12.2026). A client on his first order chose from
 * ₪60 to ₪150 with nothing to go by.
 *
 * SHARED: byte-identical in the app (lib/usualPrice.ts) and on the website
 * (src/lib/usualPrice.ts). Pure.
 *
 * Only said: the price he chose does not change by itself.
 */
export interface UsualPrice { lo: number; hi: number }

/** Fewer than this say nothing of what is usual. */
const USUAL_FEWEST = 3;
/** From this many on, the middle half of them; fewer, from the lowest to the highest. */
const USUAL_MIDDLE = 5;

/**
 * What these prices come to, or null when there are too few. The middle half is
 * rounded to ₪5 and never past a price somebody asks: five at ₪37 are not ₪35.
 */
export function usualPrice(prices: readonly (number | null | undefined)[]): UsualPrice | null {
  const p = prices.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (p.length < USUAL_FEWEST) return null;
  const least = Math.round(p[0]);
  const most = Math.round(p[p.length - 1]);
  if (p.length < USUAL_MIDDLE) return { lo: least, hi: most };
  const at = (part: number) => {
    const i = (p.length - 1) * part;
    const under = Math.floor(i);
    const value = p[under] + (i - under) * ((p[under + 1] ?? p[under]) - p[under]);
    return Math.min(most, Math.max(least, Math.round(value / 5) * 5));
  };
  return { lo: at(0.25), hi: at(0.75) };
}

/** A provider as the client's list holds her: `types` in the app, `services` on the website. */
export interface UsualProvider extends PricedProvider {
  id?: unknown;
  isBot?: unknown;
  types?: unknown;
  services?: unknown;
  maxDistance?: unknown;
}

/** `near`: from those whose range the address is in; otherwise from the whole list. */
export type UsualSaid = UsualPrice & { near: boolean };

/**
 * From the providers on his list: those who offer every service chosen, each at
 * her price for them (lib/providerPrice bookingRate). Never a demonstration one.
 *
 * `km`: how far she is from the address, null when her place is not known; null
 * instead of a function when the address cannot be placed. With too few in range
 * the whole list answers, and is said to be that.
 */
export function usualPriceFor<T extends UsualProvider>(
  list: readonly T[],
  services: readonly string[],
  km: ((p: T) => number | null) | null,
): UsualSaid | null {
  const offers = (p: T) => {
    const hers = Array.isArray(p.types) ? p.types : Array.isArray(p.services) ? p.services : [];
    // An old profile with no list at all is booked for anything, at her one price.
    return hers.length === 0 || services.every((s) => hers.includes(s));
  };
  const real = list.filter((p) => p.isBot !== true && !isDemoId(p.id) && offers(p));
  const of = (some: readonly T[]) => usualPrice(some.map((p) => bookingRate(p, services)));
  const near = km && of(real.filter((p) => {
    const far = km(p);
    return far !== null && far <= (Number(p.maxDistance) > 0 ? Number(p.maxDistance) : DEFAULT_MAX_KM);
  }));
  if (near) return { ...near, near: true };
  const all = of(real);
  return all && { ...all, near: false };
}

/** The four texts (lib/translations), in Hebrew, for a language that lacks one. */
const HEBREW = {
  usualPriceNear: 'באזור שלך מבקשים בדרך כלל ₪{lo}–₪{hi} לשעה',
  usualPriceNearOne: 'באזור שלך מבקשים בדרך כלל ₪{p} לשעה',
  usualPriceAll: 'נותני השירות כאן מבקשים בדרך כלל ₪{lo}–₪{hi} לשעה',
  usualPriceAllOne: 'נותני השירות כאן מבקשים בדרך כלל ₪{p} לשעה',
};

/**
 * The line itself, in the words of `t`. The amounts are held left to right inside a
 * right-to-left line, as in lib/rooms: alone, the dash turns "₪60–₪80" around.
 */
export function usualPriceLine(t: object, said: UsualSaid): string {
  const key = (said.near ? 'usualPriceNear' : 'usualPriceAll') + (said.lo === said.hi ? 'One' : '') as keyof typeof HEBREW;
  const words = String((t as Record<string, unknown>)[key] ?? HEBREW[key]);
  const held = (amount: string) => `\u2066${amount}\u2069`;
  return words.replace('₪{lo}–₪{hi}', held(`₪${said.lo}–₪${said.hi}`)).replace('₪{p}', held(`₪${said.lo}`));
}
