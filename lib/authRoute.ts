/**
 * Where a signed-in or signed-out user may stand (app/_layout's auth routing),
 * and what '/' draws (app/index). Since 22.12.2026 (Ofek: "it should look the
 * same as the website") '/' is the visitor's home — the client home, signed
 * out — and the sign-in form is '/login'.
 *
 * No Firebase, no React Native — test/guestHome.test.mjs runs it in node.
 */

/** Routes a signed-out user may stand on. '/' (index) is the visitor's home. */
export const AUTH_SEGMENTS: readonly string[] = ['index', 'login', 'register', 'providers'];

export function isAuthSegment(seg0: string | undefined): boolean {
  return seg0 === undefined || AUTH_SEGMENTS.includes(seg0);
}

/** How long a gate's "back to sign-in" waits for its sign-out (lib/signOutDevice takes up to ~12 s). */
export const SIGNED_OUT_TO_MS = 60_000;

// The one sign-out that lands on the sign-in form instead of the visitor's
// home: "חזרה להתחברות" on a gate that covers every screen (lib/EmailVerifyGate,
// lib/LocationGate) — as the website's gates do (navigate('/login')). Set just
// before the sign-out and read by the layout's own redirect, so the two never
// race. One shot, and short-lived: a sign-out that failed must not send a later
// one there.
let signedOutTo: { to: '/login'; at: number } | null = null;

/** The next sign-out lands on `to` (null: forget it). */
export function setSignedOutTo(to: '/login' | null, now: number = Date.now()): void {
  signedOutTo = to ? { to, at: now } : null;
}

// חייב להיות זהה ל-isAdmin() ב-firestore.rules ולרשימות בווב ובפונקציות.
const ADMIN_EMAILS = ['cleantouchapp@gmail.com', 'itzikofek669@gmail.com'];
export const isAdminEmail = (email: string | null | undefined): boolean => !!email && ADMIN_EMAILS.includes(email.toLowerCase());

/** Where the layout sends this user from this screen; null = stay. */
export function authRedirect(
  seg0: string | undefined, signedIn: boolean, isAdmin: boolean, now: number = Date.now(),
): '/' | '/login' | '/home' | '/admin' | null {
  // A provider's personal link (app/n/[id]): it hands the id to the home and takes itself
  // away, for whoever it is (lib/linkAsk leaveLink, 1.1.2027).
  if (seg0 === 'n') return null;
  const inAuth = isAuthSegment(seg0);
  if (!signedIn) {
    const age = signedOutTo ? now - signedOutTo.at : -1;
    const toForm = age >= 0 && age < SIGNED_OUT_TO_MS;
    signedOutTo = null; // read once, whatever it said
    if (toForm) return seg0 === 'login' ? null : '/login';
    return inAuth ? null : '/';
  }
  if (inAuth) return isAdmin ? '/admin' : '/home';
  return null;
}

/** What '/' draws: never the visitor's home for someone signed in. */
export function frontView(signedIn: boolean): 'wait' | 'visitor' {
  return signedIn ? 'wait' : 'visitor';
}

/**
 * To '/', with nothing left under it: a signed-in screen kept mounted under the
 * visitor's home could be swiped back to on iOS.
 */
export function toFront(r: { canDismiss(): boolean; dismissAll(): void; replace(href: any): void }): void {
  if (r.canDismiss()) r.dismissAll();
  r.replace('/');
}
