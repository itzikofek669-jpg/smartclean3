/**
 * What an order remembers of the one before it (30.12.2026, Ofek: "when a client
 * orders, what he presses on how many rooms, and the address, will already be
 * marked, to save him time and presses, unless he changes it").
 *
 * SHARED: byte-identical in the app (lib/orderMemory.ts) and on the website
 * (src/lib/orderMemory.ts). Pure, and imports nothing: each product reads and
 * writes the two fields in its own lib/homeRooms, beside the rooms.
 *
 * `orderAddress` and `orderPrice` are kept with the private half of the profile
 * (users/{uid}/private/profile), so both products and every device have them, and
 * nobody else reads them. The rooms are there too and have rules of their own
 * (lib/rooms homeRoomsOf); the way to pay stays on the device. An edit, a repeat
 * and "again" open on their own values and ask nothing here.
 */
export interface OrderMemory { orderAddress?: unknown; orderPrice?: unknown }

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

/** A client's home, in every field a profile keeps it in (lib/profileEdit editFields). */
const HOME_FIELDS = ['address', 'street', 'city', 'floor', 'apt', 'apartment', 'isPrivate', 'isPrivateHouse'];

/**
 * Does this save of a profile change the client's home? Then the address of his
 * last order is forgotten, and the next form opens on what he has just set. So
 * does marking another address as the primary (each product's saved addresses).
 */
export function changesHome(data: Record<string, unknown>, role: string | null | undefined): boolean {
  return role !== 'cleaner' && HOME_FIELDS.some((k) => k in data);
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

// ── What is kept of an order that was sent ───────────────────────────────────

/** `address`: the whole line, as it goes to his saved addresses. `price`: only from the two forms that ask for one. */
export interface OrderSent { address?: string; price?: number }

/** The fields to write, given what is remembered now. Empty: nothing changed, and nothing is written. */
export function orderToKeep(sent: OrderSent, was: OrderMemory | null | undefined): { orderAddress?: string; orderPrice?: number } {
  const orderAddress = orderAddressOf({ orderAddress: sent.address });
  const orderPrice = orderPriceOf({ orderPrice: sent.price });
  return {
    ...(orderAddress && orderAddress !== orderAddressOf(was) ? { orderAddress } : {}),
    ...(orderPrice !== null && orderPrice !== orderPriceOf(was) ? { orderPrice } : {}),
  };
}
