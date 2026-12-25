/**
 * Which half of a profile each field belongs in, and what a move between the
 * two does to it.
 *
 * SHARED: byte-identical in the app (lib/profileSplit.ts) and on the website
 * (src/lib/profileSplit.ts), and loaded by the notification server under plain
 * Node, which moves what an older build left public (24.12.2026). Pure, and with
 * no imports: whoever calls brings the two short forms (`Forms`).
 * lib/profileFields is the products' own door to it.
 *
 * `users/{uid}` is readable by any signed-in account one document at a time —
 * chat names, cleaner cards and push tokens depend on that — and rules cannot
 * hide one field of a document. A client's uid is on every job they post, so
 * any account could read their email, phone, saved home addresses with floor
 * and flat, and GPS position; a cleaner's street address, bank account and ID
 * photo sat on the same public document.
 *
 * Stays public on purpose: a cleaner's name, a client's first name, role, city,
 * and a cleaner's position, rounded to about a kilometre, which discovery
 * measures from. Not her phone (Ofek, 24.12.2026): the server gives it to the
 * client of an approved booking (worker/notify.js handleContact).
 */
export const ALWAYS_PRIVATE = [
  'email', 'phone', 'address', 'street', 'floor', 'apt', 'apartment', 'addresses', 'savedAddresses',
  'cleanerAddress', 'cleanerFloor', 'cleanerApt',
  'bitPhone', 'bitLink', 'payboxLink', 'bankName', 'bankNum', 'bankBranch', 'bankAccount', 'idPhotoB64',
  // Asked at a provider's sign-up and shown to nobody: hers and the management's (24.12.2026).
  'age', 'citizenship',
  // The place saved was never checked against her address (lib/townLookup PlaceUnsure, 24.12.2026).
  'placeUnsure',
];

/** A client's position. A cleaner's stays, rounded. */
export const CLIENT_PRIVATE = ['lat', 'lng'];

export function privateKeysFor(role?: string | null): string[] {
  return role === 'cleaner' ? ALWAYS_PRIVATE : [...ALWAYS_PRIVATE, ...CLIENT_PRIVATE];
}

/** A cleaner's public position, to about a kilometre. */
export function publicCoord(x: number): number {
  return Math.round(x * 100) / 100;
}

/** What of a client's text is public: the city of an address, the first name of a name (lib/firstName). */
export interface Forms {
  city: (raw: string) => string;
  name: (raw: string) => string;
}

type Fields = Record<string, unknown>;

/**
 * Split a profile write into what may be public and what may not.
 *
 * `clearPrivate` names the private keys the same write must remove — the
 * caller turns those into deleteField(), which this module cannot produce
 * without importing Firestore.
 */
export function splitWith(forms: Forms, data: Fields, role?: string | null): { pub: Fields; priv: Fields; clearPrivate: string[] } {
  const keys = privateKeysFor(role);
  const pub: Fields = {};
  const priv: Fields = {};
  const clearPrivate: string[] = [];
  for (const [k, v] of Object.entries(data)) {
    if (keys.includes(k)) priv[k] = v;
    else pub[k] = v;
  }
  if (role === 'cleaner') {
    if (typeof pub.lat === 'number') pub.lat = publicCoord(pub.lat);
    if (typeof pub.lng === 'number') pub.lng = publicCoord(pub.lng);
    return { pub, priv, clearPrivate };
  }
  for (const k of ['city', 'name'] as const) {
    const raw = pub[k];
    // The name of somebody known to be a client: a provider's is on her card, and a role not read yet is no answer.
    if (typeof raw !== 'string' || (k === 'name' && role !== 'client')) continue;
    pub[k] = forms[k](raw);
    // A private copy only when it says more than the public one — and cleared
    // when it does not, or an old full address would keep winning the merge.
    if (pub[k] === raw.trim()) clearPrivate.push(k);
    else priv[k] = raw;
  }
  return { pub, priv, clearPrivate };
}

export const isBlank = (v: unknown) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/**
 * Keys an older build rebuilds from what it can still see on the public
 * document — by then only the city — rather than from anything the person
 * typed. Build 200's profile form writes `address` as street + city + floor +
 * flat, so with the street gone it saves "תל אביב" over a full home address,
 * even when only the name was changed.
 */
const REBUILT_BY_OLD_BUILDS = ['address', 'street', 'floor', 'apt', 'apartment', 'addresses', 'savedAddresses', 'city'];

function mergeLists(first: unknown[], second: unknown[]): unknown[] {
  const keyOf = (x: unknown) => (typeof x === 'string' ? x : String((x as { address?: string })?.address ?? JSON.stringify(x)));
  const seen = new Set<string>();
  return [...first, ...second].filter((x) => {
    const k = keyOf(x);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 5);
}

/**
 * Which value the private half keeps when both halves hold the key.
 *
 * The public copy can only have come from an older build writing after the
 * move, and such a build fills its edit form from the public document, where
 * the field is now gone. So a blank there is the form's emptiness, not the
 * person clearing it, and loses; anything they actually typed — a phone, a
 * bank account — wins. Address fields are the exception (see
 * REBUILT_BY_OLD_BUILDS): there the private value wins, and address lists are
 * merged with the private entries first, since the old web client re-saved the
 * list as the one address it had just used.
 */
export function reconcile(pubVal: unknown, privVal: unknown, key?: string): unknown {
  if (privVal === undefined || isBlank(privVal)) return pubVal;
  if (isBlank(pubVal)) return privVal;
  const rebuilt = !!key && REBUILT_BY_OLD_BUILDS.includes(key);
  if (Array.isArray(pubVal) && Array.isArray(privVal)) {
    return rebuilt ? mergeLists(privVal, pubVal) : mergeLists(pubVal, privVal);
  }
  return rebuilt ? privVal : pubVal;
}

/**
 * A phone or a flat that an old build stored as a number, as the text the private
 * half takes (firestore.rules privateProfileSane); a phone with the 0 it lost.
 */
const asText = (k: string, v: unknown) => (typeof v !== 'number' || k === 'age' || !ALWAYS_PRIVATE.includes(k) ? v
  : /phone/i.test(k) && /^[2-9]\d{7,8}$/.test(String(v)) ? `0${v}` : String(v));

/** What a public profile document still has to give up, if anything. */
export function pendingWith(forms: Forms, data: Fields) {
  const role = typeof data.role === 'string' ? data.role : null;
  const keys = privateKeysFor(role).filter((k) => data[k] !== undefined);
  const roundLat = role === 'cleaner' && typeof data.lat === 'number' && publicCoord(data.lat) !== data.lat;
  const roundLng = role === 'cleaner' && typeof data.lng === 'number' && publicCoord(data.lng) !== data.lng;
  const rawCity = role !== 'cleaner' && typeof data.city === 'string' ? data.city : null;
  const cityMoves = rawCity !== null && forms.city(rawCity) !== rawCity.trim();
  // A client's alone, said to be one: a provider's name is on her card.
  const rawName = role === 'client' && typeof data.name === 'string' ? data.name : null;
  const nameMoves = rawName !== null && forms.name(rawName) !== rawName.trim();
  const any = keys.length > 0 || roundLat || roundLng || cityMoves || nameMoves;
  return { keys, roundLat, roundLng, rawCity, cityMoves, rawName, nameMoves, any };
}

/**
 * The move itself, of a public profile whose private half is `held`: `priv`, to
 * be added to the private half, and first; `pub`, to be written over on the
 * public one; `off`, to come off it. null: nothing has to move.
 */
export function moveWith(forms: Forms, data: Fields, held: Fields): { priv: Fields; pub: Fields; off: string[] } | null {
  const { keys, roundLat, roundLng, rawCity, cityMoves, rawName, nameMoves, any } = pendingWith(forms, data);
  if (!any) return null;
  const priv: Fields = {};
  const pub: Fields = {};
  for (const k of keys) {
    const keep = asText(k, reconcile(data[k], held[k], k));
    if (keep !== held[k]) priv[k] = keep;
  }
  if (roundLat) pub.lat = publicCoord(data.lat as number);
  if (roundLng) pub.lng = publicCoord(data.lng as number);
  if (cityMoves) {
    const keep = reconcile(rawCity, held.city, 'city');
    if (keep !== held.city) priv.city = keep;
    pub.city = forms.city(rawCity!);
  }
  if (nameMoves) {
    // More than a first name was typed there, in an older build: that is the name now.
    if (rawName !== held.name) priv.name = rawName;
    pub.name = forms.name(rawName!);
  }
  return { priv, pub, off: keys };
}
