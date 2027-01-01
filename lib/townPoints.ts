/**
 * Where a town is that the towns table does not list (24.12.2026): the table has
 * some two hundred, and there are a thousand and more. Two screens ask here.
 *
 *   The job boards: a job posted in such a town carries its name and no point, so
 *   it had no distance, and every provider in the country was shown it.
 *
 *   The client's list: a town typed in the search or in the filter that found
 *   nobody at all, because the list goes by the table alone.
 *
 * Only a settlement of that very name is taken (sameName). The map services answer
 * a name they do not know with the nearest one they do, and a job put in another
 * town, or a list of providers from there, is worse than none. They answer in
 * Hebrew, so a small place written in another language mostly finds nothing, as
 * before.
 *
 * One request at a time, each name once: what was found, and what neither service
 * knows, is remembered until the app or the page is closed. No answer is
 * remembered as nothing, and is asked for again the next time.
 *
 * Shared, byte-identical, by the app and the website. `headers`: as in
 * lib/townLookup, the app names itself and a browser is given none.
 */
import { foldText } from './cityNames';
import { publicCoord } from './profileSplit';
import { asTyped } from './search';
import { askTown, inIsrael, lookUpStreet, type Place } from './townLookup';

/** What kind of place it is, before its name: people write it, and the map does not. */
const KIND = /^(?:ה?מושבה?|קיבוץ|קבוץ|יי?שוב|moshava?|kibbutz|kibutz|мошав|кибб?уц|кібуц)\s+(?=\S)/i;
const bare = (name: string): string => name.replace(/\s+/g, ' ').trim().replace(KIND, '');

/** Is a place the map calls `found` the one written as `typed`? One of two joined names counts ("קדימה - צורן"). */
export function sameName(found: string, typed: string): boolean {
  const asked = bare(typed);
  if (!asked) return false;
  return [found, ...found.split(/\s-\s|[/(),–]/)].map(bare)
    .some((name) => !!name && foldText(name) === foldText(asked) && asTyped(name, asked));
}

const known = new Map<string, Place | null>();
const asking = new Map<string, Promise<Place | null>>();
let line: Promise<unknown> = Promise.resolve();
const keyOf = (name: unknown): string => foldText(bare(typeof name === 'string' ? name : ''));

/** The point of a town that was already asked for; null when it was not, or was not found. */
export function townPoint(name: unknown): Place | null {
  return known.get(keyOf(name)) ?? null;
}

/** Asks for it, after whatever is being asked now. Never throws; null when it is not found, or nobody answered. */
export function findTownPoint(name: string, headers?: Record<string, string>): Promise<Place | null> {
  const key = keyOf(name);
  // Two letters begin hundreds of names, and a number is an address.
  if (key.length < 3 || /\d/.test(key)) return Promise.resolve(null);
  if (known.has(key)) return Promise.resolve(known.get(key) ?? null);
  const now = asking.get(key);
  if (now) return now;
  const ask = line
    .then(() => askTown(bare(name), headers, undefined, (found) => sameName(found, name)))
    .then(({ at, answered }) => { if (at || answered) known.set(key, at); return at; })
    .catch(() => null)
    .finally(() => { asking.delete(key); });
  asking.set(key, ask);
  line = ask;
  return ask;
}

interface Posted { addrCity?: string | null; city?: string | null }

/** Where a posted job is: its own point or the table's (`listed`, each product's getJobCoords), else its town's once it was found. */
export function jobPoint<J extends Posted>(job: J, listed: (job: J) => Place | null): Place | null {
  return listed(job) ?? townPoint(job.addrCity || job.city);
}

/** The towns of these jobs that `listed` has no point for, a line each: a board asks for them, and again only when they change. */
export function townsToFind<J extends Posted>(jobs: readonly J[], listed: (job: J) => Place | null): string {
  return [...new Set(jobs.filter((j) => !listed(j)).map((j) => String(j.addrCity || j.city || '').trim()))]
    .filter(Boolean).sort().join('\n');
}

/** How long an answer about a job's address is used again, in ms. */
const ASKED_MS = 60000;
const askedJobs = new Map<string, { at: Promise<Place | null>; till: number }>();
const oneLine = (x: unknown): string => String(x ?? '').replace(/\s+/g, ' ').trim();
const roundPlace = (p: Place): Place => ({ lat: publicCoord(p.lat), lng: publicCoord(p.lng) });

/**
 * Where a job is as it goes on the board (1.1.2027): what an urgent request has
 * stored since 22.12.2026 (Ofek: "למדוד מהכתובת המלאה") — its street when that is
 * found in time, else its town, rounded like every public position. Until then a
 * job for another date was measured from the middle of its town: a provider in
 * Jaffa who travels 5 km was neither rung for one in the next street nor shown it.
 *
 * `from`: the job or booking this one is made of — the one edited, called off, or
 * ordered again. Its point stays while the address is the same, and never goes on
 * with another.
 *
 * `listed` is the towns table's point. A town it does not have is taken by its very
 * name, as the boards take it: a point of another town would stay on the job for
 * good. Null when it is not found: the boards then look for the town, as before.
 *
 * It waits no longer than an urgent request does (lib/townLookup), and one answer
 * serves for a minute: a second press, and every visit of a regular cleaning put up
 * together, do not wait again. Never throws.
 */
export function placeOfJob(
  address: unknown, town: unknown, listed: Place | null | undefined,
  from?: { address?: unknown; lat?: unknown; lng?: unknown } | null, headers?: Record<string, string>,
): Promise<Place | null> {
  const street = oneLine(address);
  if (inIsrael(from) && oneLine((from as { address?: unknown }).address) === street) return Promise.resolve(roundPlace(from));
  const name = oneLine(town);
  const key = `${street}\n${name}`;
  const was = askedJobs.get(key);
  if (was && Date.now() < was.till) return was.at;
  const ask = async (): Promise<Place | null> => {
    const near = inIsrael(listed) ? listed : townPoint(name)
      // Two letters begin hundreds of names, and a number is an address.
      ?? (bare(name).length < 3 || /\d/.test(name) ? null : (await askTown(bare(name), headers, undefined, (found) => sameName(found, name))).at);
    return near && roundPlace(await lookUpStreet(street, name, near, headers) ?? near);
  };
  const at = ask().catch(() => null);
  askedJobs.set(key, { at, till: Date.now() + ASKED_MS });
  return at;
}
