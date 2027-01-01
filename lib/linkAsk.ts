/**
 * "Open this provider": from her personal link (lib/personalLink, 1.1.2027) to the home
 * screen, as lib/rateAsk. The route n/[id] has no screen of its own: it leaves the id here
 * and goes away, and the home that comes to the front, a visitor's or not, takes it once no
 * gate covers it (lib/LinkOpening useLinkAsk). `onLinkAsk` tells one that is in front already.
 *
 * Pure: no Firebase, no React (test/linkAsk.test.mjs).
 */

/** Long enough for a mail to confirm on the way, as lib/rateAsk. */
export const LINK_ASK_MS = 30 * 60000;
/** The server looks again for who is not in its copy of the list every 20 seconds at most (`?with=`), and she may have sent her link a minute ago. */
export const LINK_AGAIN_MS = 21_000;

/** `id` is '' for an address that names nobody: it is said, and the home stays. */
export interface LinkAsk { id: string; at: number }

let asked: LinkAsk | null = null;
const listeners = new Set<() => void>();

export function askLink(id: string, nowMs: number): void {
  asked = { id, at: nowMs };
  listeners.forEach((fn) => fn());
}

/** The link that was pressed, handed over once: the last one, and not an old one. */
export function takeLinkAsk(nowMs: number): LinkAsk | null {
  const a = asked;
  asked = null;
  return a && nowMs >= a.at && nowMs - a.at < LINK_ASK_MS ? a : null;
}

/** Hear of a link while already in front. Returns the way to stop. */
export function onLinkAsk(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Whose home it opens on; '' while the sign-up form holds the account it has just made. */
export function linkHome(signedIn: boolean, isAdmin: boolean, signingUp: boolean): '/' | '/home' | '/admin' | '' {
  if (signingUp) return '';
  if (!signedIn) return '/';
  return isAdmin ? '/admin' : '/home';
}

/**
 * The route takes itself away, and home comes to the front. First back to the screen it
 * covered: one that guards what is typed in it (the sign-up form) then asks of itself, and
 * for one that only says so (`unsaved`, lib/unsaved) `ask` does. Whoever stays there finds
 * the link waiting on the home. The app was closed: there is nothing under it, and home
 * takes its place.
 */
export function leaveLink(
  r: { canGoBack(): boolean; back(): void; dismissTo(href: any): void },
  home: string, unsaved: boolean, ask: (leave: () => void) => void,
): void {
  const go = () => { if (home) r.dismissTo(home); };
  if (r.canGoBack()) r.back();
  if (unsaved) ask(go); else go();
}

/**
 * For a visitor, to whom nothing but the server's list is open: from the list that is here,
 * from one read with her id, and once more after LINK_AGAIN_MS, before she is said not to be
 * there. `still`: is anybody waiting for it yet? A read that failed throws.
 */
export async function findPublic<C extends { id: string }>(
  id: string, here: () => Promise<readonly C[]>, anew: () => Promise<readonly C[]>,
  still: () => boolean, pause: () => Promise<void>,
): Promise<C | null> {
  const her = (list: readonly C[]) => list.find((c) => c.id === id) ?? null;
  const hit = her(await here()) ?? her(await anew());
  if (hit) return hit;
  await pause();
  return still() ? her(await anew()) : null;
}

/**
 * Is she one that a client is shown: a provider whose mail is confirmed, whom the management
 * has not blocked (as the home's list), and with no block between her and the reader.
 */
export function linkShows(her: Record<string, unknown> | null | undefined, pair: { blockedBy?: unknown } | null | undefined): boolean {
  if (!her || her.role !== 'cleaner' || her.emailVerified === false || her.blocked === true) return false;
  return !(Array.isArray(pair?.blockedBy) && pair.blockedBy.length > 0);
}
