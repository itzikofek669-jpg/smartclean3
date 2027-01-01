/**
 * A provider's personal link (Ofek, 1.1.2027): https://<the site>/n/<her uid>. She sends it
 * from her own profile, the row under "הדירוג והביקורות שלי", to clients she has already;
 * whoever opens it gets her profile as the home shows it, and its "order" opens the one order
 * form. No page and no form of its own, no new field in Firestore: the link carries the id and
 * nothing else, and all that is said about her is read when it is opened.
 *
 * SHARED: byte-identical in the app (lib/personalLink.ts) and on the website
 * (src/lib/personalLink.ts). Pure, and imports nothing.
 *
 * What each product does with the id:
 *  a. Signed out: the visitor's home with her profile open on it. Nobody else is seen behind it
 *     (site, on a computer: an opaque ground while it was opened by the link); closed, the home.
 *  b. A client: the signed-in home with her profile, and all that it has for a client.
 *  c. "Order": the order form that exists, on her. Signed out: the sign-up question, and after
 *     sign-up, mail and sign-in the same form, by lib/guestIntent ('book' and her id).
 *  d. A provider, she herself too, and the management: the profile as clients see it, without
 *     "order" and "chat". Nothing is said.
 *  e. Blocked between the two, blocked by the management, deleted, no such provider, or '' from
 *     here: t.cleanerNotFound, then the home. A read that FAILED is not that: t.listNotLoaded
 *     with "try again" (ListNotLoaded) or t.stNoNet, and the id is kept for the next press.
 *     Signed out she may be missing for a minute only: ask the server once more, `?with=<uid>`,
 *     before "not found".
 *  f. Not in the list (it stops at 500): signed in, her own document by id, by the rule of the
 *     list (role, openToClients, no block).
 *  g. Back closes the profile and does not leave the product. Once closed, it does not open
 *     again by itself: not on a refresh, and not when the home comes back to the front.
 *  h. Not available, or busy now: what her profile shows today.
 * The site has it from its address, signed in or not. The app's route n/[id] only hands it over
 * to the home, behind the gates and in the queue of windows, and leaves no screen under it.
 *
 * The words: t.myLinkTitle, t.myLinkSub, t.myLinkSend, t.myLinkMsg; "copied", for a computer
 * that has no share sheet, is settleWords(lang).copied.
 */

/**
 * Where the link leads. The FIRST is the one written; all of them are read, for a link sent
 * once is pressed a year later: a domain of our own goes in front, and none is taken off.
 * (The app's own copy of it, for Android to open the app, is intentFilters in app.json.)
 */
export const LINK_HOSTS: readonly string[] = ['smartclean1-db1fb.web.app', 'smartclean1-db1fb.firebaseapp.com'];
/** What stands before the id: the site's route, the app's, and Android's pathPrefix. */
export const LINK_PATH = '/n/';

// A document id, as lib/guestIntent reads one; and not __x__, which Firestore keeps for itself
// and answers with an error, so a link to it would say "no connection" for ever.
const ID = /^(?!__.*__$)[A-Za-z0-9_-]{1,128}$/;
// An address, the app's own (cleantouch://n/…, with two slashes or three), or a path. Written
// out: only what these three are is read, and anything before or after them is no link of ours.
const LINK = /^(?:https?:\/\/([^/?#]+)\/|cleantouch:\/\/\/?|\/?)n\/([^/?#]+)\/?(?:[?#].*)?$/i;

/** The id as a route hands it over, or '' when it is none. */
export function linkId(id: unknown): string {
  return typeof id === 'string' && ID.test(id) ? id : '';
}

/** Whose link this is: an id from a path, a full address or an app address; '' when it is no link of ours. */
export function readPersonalLink(from: unknown): string {
  const m = typeof from === 'string' ? LINK.exec(from.trim()) : null;
  if (!m || (m[1] !== undefined && !LINK_HOSTS.includes(m[1].toLowerCase()))) return '';
  return linkId(m[2]);
}

/** Her link, or '' for what is no id. */
export function personalLink(uid: unknown): string {
  const id = linkId(uid);
  return id && `https://${LINK_HOSTS[0]}${LINK_PATH}${id}`;
}

/**
 * What she sends: the words (t.myLinkMsg), and the link on a line of its own, where a Hebrew
 * sentence cannot turn it around. All of it is the message: the sheet gets no `url` beside it,
 * or an iPhone sends the link twice. '' when there is no link to send.
 */
export function personalLinkMessage(text: string, uid: unknown): string {
  const link = personalLink(uid);
  return link && `${text}\n${link}`;
}
