import { addressWhole, type AddressParts } from './addressLine';
import { townNamed } from './cityNames';
import { serviceNow } from './cleanerTraits';
import { ROOMS_SERVICE } from './rooms';
import { sameTown } from './townName';

/**
 * What an order remembers of the one before it (30.12.2026, Ofek: "when a client
 * orders, what he presses on how many rooms, and the address, will already be
 * marked, to save him time and presses, unless he changes it"; and the same day,
 * the kind of cleaning too, and in every way of ordering again).
 *
 * SHARED: byte-identical in the app (lib/orderMemory.ts) and on the website
 * (src/lib/orderMemory.ts). Pure: each product reads and writes the fields in its
 * own lib/homeRooms, beside the rooms.
 *
 * They are kept with the private half of the profile (users/{uid}/private/profile),
 * so both products and every device have them, and nobody else reads them. The rooms
 * are there too and have rules of their own (lib/rooms homeRoomsOf); the way to pay
 * stays on the device. An edit opens on its own values and asks nothing here. A
 * repeat and "again" open on theirs, and ask only for what theirs did not have.
 */
export interface OrderMemory {
  orderAddress?: unknown;
  /** House (true) or flat (false), as he said it for `orderAddress`. Read only with it. */
  orderHouse?: unknown;
  orderPrice?: unknown;
  orderServices?: unknown;
}

const text = (x: unknown): string => (typeof x === 'string' ? x.trim() : '');

// ── The address ──────────────────────────────────────────────────────────────

/** An address longer than this is not remembered: cut, it would be nobody's. */
export const ORDER_ADDRESS_MAX = 300;

/** The address of his last order, or '' when there is none. */
export function orderAddressOf(p: OrderMemory | null | undefined): string {
  const a = text(p?.orderAddress);
  return a.length <= ORDER_ADDRESS_MAX ? a : '';
}

/** A saved address: a line (the website's list), or a row with its parts (the app's). */
type SavedRow = { address?: unknown; isPrimary?: unknown; lastUsed?: unknown };

/**
 * His saved addresses as an order form offers them, and it opens on the first:
 * the one he ordered to last, then the one marked as the primary, then by last
 * use. Lines are in that order already (the website's lib/addressOrder).
 *
 * The remembered one leads only while it is one of them: an address he deleted is
 * not brought back, and the form opens on the primary, as before.
 */
export function addressesForOrder<T extends string | SavedRow>(saved: readonly T[], remembered: string): T[] {
  const row = (x: T): SavedRow => (typeof x === 'string' ? {} : x);
  const line = (x: T) => text(typeof x === 'string' ? x : x.address);
  const place = (x: T) => (remembered && line(x) === remembered ? 0 : row(x).isPrimary === true ? 1 : 2);
  return [...saved].sort((a, b) => place(a) - place(b) || text(row(b).lastUsed).localeCompare(text(row(a).lastUsed)));
}

/**
 * …and as they are kept: `places` of them, in the order they stand in. The last of the list
 * makes room for a new one, but never the primary, nor one of `keep`: the one he ordered to
 * last, and the one being saved. With five saved, a sixth took the place of whichever stood
 * last, and with it his primary was gone (30.12.2026).
 */
export function addressesToKeep<T extends SavedRow>(saved: readonly T[], keep: readonly string[], places: number): T[] {
  const over = saved.length - places;
  if (over <= 0) return [...saved];
  const kept = keep.filter(Boolean);
  const gone = new Set(saved.filter((a) => a.isPrimary !== true && !kept.includes(text(a.address))).slice(-over));
  return saved.filter((a) => !gone.has(a));
}

/**
 * House or flat, as he said it when he ordered to this very address; undefined when
 * he did not. The form for another date asks it, and its address is one line that
 * says neither: at the next order it was asked again, and stood on "house".
 */
export function orderHouseAt(line: unknown, p: OrderMemory | null | undefined): boolean | undefined {
  const last = orderAddressOf(p);
  return last && text(line) === last && typeof p?.orderHouse === 'boolean' ? p.orderHouse : undefined;
}

/**
 * Is it a private house, for a form that asks only that (a job for another date)?
 * What the address itself says comes first: with the profile's answer first, a job
 * at his mother's flat went up as his own house. undefined: neither says.
 */
export function houseAt(
  a: { isPrivate?: unknown; floor?: unknown; apt?: unknown } | null | undefined,
  own?: unknown,
): boolean | undefined {
  if (a?.isPrivate === true) return true;
  if (text(a?.floor) || text(a?.apt)) return false;
  return typeof own === 'boolean' ? own : undefined;
}

/**
 * House or flat as a booking says it itself; undefined when all it has is what the form
 * lights by itself. A job for another date goes up as "private house" before anything
 * is said of it: read as an answer, the next booking was sent to a block of flats with
 * no floor and no flat (30.12.2026). Said there, it has `addrPrivate` too.
 */
export function houseSaidIn(b: { addrPrivate?: unknown; isPrivateHouse?: unknown } | null | undefined): boolean | undefined {
  if (typeof b?.addrPrivate === 'boolean') return b.addrPrivate;
  return b?.isPrivateHouse === false ? false : undefined;
}

type Home = Record<string, unknown> | null | undefined;

/**
 * A client's home address as his profile holds it, both halves of it together. `address`
 * is the whole of it, written by both products' profile edit; an account saved before
 * that has the parts (city, street, floor, apt, isPrivate), put together the way the
 * profile's preview does. The town alone as a last resort: at the older sign-ups the
 * whole line was kept there.
 */
export function homeLineOf(p: Home): string {
  // An old build kept the floor and the flat as numbers.
  const of = (k: string) => (homeIsHouse(p) || p?.[k] == null ? '' : String(p[k]).trim());
  const whole = text(p?.address);
  if (whole) return whole;
  const street = text(p?.street), city = text(p?.city);
  if (!street) return city;
  const floor = of('floor'), apt = of('apt') || of('apartment');
  return [street, city, floor && `קומה ${floor}`, apt && `דירה ${apt}`].filter(Boolean).join(', ');
}

/** …and is it a private house? Of that address alone, and of no other. */
export function homeIsHouse(p: Home): boolean {
  return (p?.isPrivate ?? p?.isPrivateHouse) === true;
}

/** A client's home, in every field a profile keeps it in (lib/profileEdit editFields). */
const HOME_FIELDS = ['address', 'street', 'city', 'floor', 'apt', 'apartment', 'isPrivate', 'isPrivateHouse'];

/**
 * Does this save of a profile change the client's home? Then the address of his
 * last order is forgotten, and the next form opens on what he has just set. So
 * does marking another address as the primary (each product's lib/privateProfile
 * forgetOrderAddress).
 */
export function changesHome(data: Record<string, unknown>, role: string | null | undefined): boolean {
  return role !== 'cleaner' && HOME_FIELDS.some((k) => k in data);
}

/**
 * The home he has just saved, for his next order to open on; '' when it is a town with
 * no street and number, which no form can be sent with. The line itself says whether
 * it is a private house (lib/profileEdit clientAddressLine).
 */
export function homeForOrder(data: Record<string, unknown>): string {
  const line = orderAddressOf({ orderAddress: data.address });
  return /\d/.test(line) ? line : '';
}

// ── The kinds of cleaning ────────────────────────────────────────────────────

/** The one chosen on a first order (Ofek, 30.12.2026): most orders are for it, and with it the number of rooms is asked. */
export const FIRST_ORDER_SERVICE = ROOMS_SERVICE;

/**
 * What he sent last, one kind or several, or []. `known`: the kinds there are
 * (lib/serviceDescriptions), in both products' own list. One taken off it since is
 * left out, as is anything that is no kind at all.
 */
export function orderServicesOf(p: OrderMemory | null | undefined, known: readonly string[]): string[] {
  const kept: readonly unknown[] = Array.isArray(p?.orderServices) ? p.orderServices : [];
  return known.filter((k) => kept.includes(k));
}

/**
 * The kinds a form stands on. `picked`: what was said in this form, [] when he took
 * the last one off; undefined is nothing yet, and the remembered ones stand.
 * `offered`: a booking of one provider, and what she does. Of the remembered, those
 * she does; none of them, a regular cleaning if she does it, else her first.
 */
export function formServices(
  picked: readonly string[] | undefined,
  remembered: readonly string[],
  offered?: readonly string[],
): string[] {
  if (picked) return [...picked];
  if (!offered) return remembered.length ? [...remembered] : [FIRST_ORDER_SERVICE];
  const hers = remembered.filter((k) => offered.includes(k));
  if (hers.length) return hers;
  return offered.includes(FIRST_ORDER_SERVICE) ? [FIRST_ORDER_SERVICE] : offered.slice(0, 1);
}

// ── The price an hour he offers ──────────────────────────────────────────────

/** The amounts to choose from, in the urgent form and in the one for another date. */
export const ORDER_PRICES: readonly number[] = [60, 70, 80, 90, 100, 120, 150];

/** The one chosen on a first order. */
export const FIRST_ORDER_PRICE = 80;

/** What he offered last, or null. Only one of the amounts: any other would open the form on a price he cannot see chosen. */
export function orderPriceOf(p: OrderMemory | null | undefined): number | null {
  const n = p?.orderPrice;
  return typeof n === 'number' && ORDER_PRICES.includes(n) ? n : null;
}

/**
 * The price a form stands on. `picked`: what was said in this form. undefined is
 * nothing yet (the remembered one, else the first), 0 a job being edited that was
 * posted with no price (none is chosen).
 */
export function formPrice(picked: number | undefined, remembered: number | null): number {
  return picked === undefined ? remembered ?? FIRST_ORDER_PRICE : picked;
}

/** The amounts, and an older order's own when it is none of them. */
export function priceChips(chosen: number): number[] {
  return chosen > 0 && !ORDER_PRICES.includes(chosen) ? [...ORDER_PRICES, chosen] : [...ORDER_PRICES];
}

// ── Ordering again ───────────────────────────────────────────────────────────
// "Show that it is in repeat orders too" (Ofek, 30.12.2026). A repeat opens on what
// that booking had. What it did not have, or what cannot be used any more, is filled
// from what is remembered, and only then from a first order's own.

/**
 * The kinds a repeat opens on: that booking's, of those that can still be ordered
 * (`offered`: what the provider does; without one, every kind there is); with none
 * left, as in a new order.
 */
export function repeatServices(own: readonly string[], remembered: readonly string[], known: readonly string[], offered?: readonly string[]): string[] {
  const still = [...new Set(own.map(serviceNow))].filter((k) => (offered ?? known).includes(k));
  return still.length ? still : formServices(undefined, remembered, offered);
}

/**
 * The address a repeat opens on. Whole, it is that booking's and nothing else.
 * `whole`: has it all this form asks for? A booking of one provider asks for the
 * floor and the flat too, the board for the street, its number and the town.
 *
 * `saved`: his saved ones, in the order an order form offers them. One that is not
 * whole ("הרצל 5, חיפה", from the board) is completed only by the same door saved
 * whole; two flats of that building are two doors, and it is for him to say which.
 * With no street at all it is the first whole one of the same town, or of any town
 * when the booking names none. Never another door in place of one the booking names:
 * a repeat of his mother's flat, sent to his own home, is a provider at the wrong
 * door. What is still missing, the form asks.
 */
export function repeatAddress(own: AddressParts, saved: readonly AddressParts[], whole: (a: AddressParts) => boolean): AddressParts {
  if (whole(own)) return own;
  const street = townNamed(own.street) ? '' : text(own.street);
  const town = text(own.city) || (street ? '' : text(own.street));
  const says = (x: unknown, y: unknown) => !text(x) || text(x) === text(y);
  const fits = saved.filter((a) => whole(a) && says(street, a.street) && (!town || sameTown(a.city, town))
    && says(own.floor, a.floor) && says(own.apt, a.apt));
  if (street) return new Set(fits.map(addressWhole)).size === 1 ? fits[0] : own;
  return fits[0] ?? (addressWhole(own) ? own : saved[0] ?? own);
}

/** "09:15" as the clocks of the forms count, in half hours (9.5); null when it is no hour. */
function halfHour(startTime: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text(startTime));
  return m ? Math.round((Number(m[1]) + Number(m[2]) / 60) * 2) / 2 : null;
}

/**
 * The hour a repeat opens on, on a day of hers: that booking's own, while she still
 * works then and is free for the whole of it. null: the first free one, as always.
 * `day`: her starts that day (lib/cleanerTraits bookableStarts); `busy` in minutes.
 */
export function repeatStart(
  startTime: unknown,
  day: { min: number; max: number; allBusy?: boolean } | null | undefined,
  busy: readonly { s: number; e: number }[],
  hours: number,
): number | null {
  const at = halfHour(startTime);
  if (at === null || !day || day.allBusy || at < day.min || at > day.max) return null;
  return busy.some((b) => at * 60 < b.e && (at + hours) * 60 > b.s) ? null : at;
}

/**
 * The day and hour the same job goes to the board for again: its own hour, today
 * while there is half an hour to it, else tomorrow. null: an hour the board does not
 * have (`first` to `last`), an urgent one at 21:00, say. `now`: Israel's.
 */
export function sameHourNext(startTime: unknown, now: Date, first: number, last: number): { ymd: string; h: number } | null {
  const h = halfHour(startTime);
  if (h === null || h < first || h > last) return null;
  const soonest = Math.ceil((now.getHours() * 60 + now.getMinutes() + 30) / 30) / 2;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (h >= soonest ? 0 : 1));
  return { ymd: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, h };
}

// ── What is kept of an order that was sent ───────────────────────────────────

/**
 * `address`: the whole line, as it goes to his saved addresses. `house`: only where
 * the form knows it, true or false. `price`: only from the two forms that ask for one.
 */
export interface OrderSent { address?: string; house?: boolean; price?: number; services?: readonly string[] }

/**
 * Of an order that was corrected, only what the correction changed: he chose that now.
 * What it left alone may be older than his last order, and is not brought back over it.
 */
export function changedInEdit(now: OrderSent, was: OrderSent): OrderSent {
  const kinds = (x: OrderSent) => [...(x.services ?? [])].sort().join();
  return {
    ...(text(now.address) !== text(was.address) || now.house !== was.house ? { address: now.address, house: now.house } : {}),
    ...(now.price !== was.price ? { price: now.price } : {}),
    ...(kinds(now) !== kinds(was) ? { services: now.services } : {}),
  };
}

/** What is written: null takes off the answer that was another address's. */
export interface OrderKept { orderAddress?: string; orderHouse?: boolean | null; orderPrice?: number; orderServices?: string[] }

/** The fields to write, given what is remembered now. Empty: nothing changed, and nothing is written. */
export function orderToKeep(sent: OrderSent, was: OrderMemory | null | undefined, known: readonly string[]): OrderKept {
  const orderAddress = orderAddressOf({ orderAddress: sent.address });
  const orderPrice = orderPriceOf({ orderPrice: sent.price });
  const orderServices = orderServicesOf({ orderServices: sent.services }, known);
  const moved = !!orderAddress && orderAddress !== orderAddressOf(was);
  const said = orderAddress && typeof sent.house === 'boolean' ? sent.house : undefined;
  const kept = typeof was?.orderHouse === 'boolean' ? was.orderHouse : undefined;
  return {
    ...(moved ? { orderAddress } : {}),
    ...(said !== undefined && said !== kept ? { orderHouse: said } : {}),
    ...(moved && said === undefined && kept !== undefined ? { orderHouse: null } : {}),
    ...(orderPrice !== null && orderPrice !== orderPriceOf(was) ? { orderPrice } : {}),
    // In the list's own order on both sides, so the same kinds are the same.
    ...(orderServices.length && orderServices.join() !== orderServicesOf(was, known).join() ? { orderServices } : {}),
  };
}
