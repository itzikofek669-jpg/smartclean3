import { EmailAuthProvider, reauthenticateWithCredential, signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from './firebase';
import { NOTIFY_URL } from './notify';
import { validateEmail } from './validate';
import { within } from './within';

/**
 * An address typed wrong at sign-up, put right on the screen that waits for the
 * confirmation mail (Ofek, 24.12.2026: "הכתובת שגויה? תיקון"). On the same account:
 * the profile, the phone number, the role and the photo stay where they are, because
 * the notify server changes the address alone (worker/notify.js, /fix-email). A
 * client cannot: Auth refuses it, or ends the session in the middle.
 *
 * The change ends every session of the account, so the password is asked first and
 * the same sign-in follows with the new address. Mirrors the website's src/lib/fixEmail.ts.
 *
 *  'done'         changed, and signed in with it: auth.currentUser is a NEW object of
 *                 the same uid, and onAuthStateChanged does not say so.
 *  'same'         it is the address the account already has.
 *  'verified'     the present one is confirmed by now: there is nothing to fix.
 *  'invalid', 'taken', 'password'   nothing has changed.
 *  'offline', 'failed'   nothing is known to have changed; the next press finds out.
 *  'tooMany'      changed five times today. 'tooManyTries': wrong passwords.
 *  'signIn'       changed, and the sign-in after it did not go through.
 */
export type FixEmailResult = 'done' | 'same' | 'verified' | 'invalid' | 'taken' | 'password' | 'tooMany' | 'tooManyTries' | 'signIn' | 'offline' | 'failed';

const WAIT_MS = 10000;
/** The last change that was sent and whose answer is not known: it may have landed. */
let sent: { uid: string; email: string } | null = null;

const codeOf = (err: unknown): string => String((err as { code?: unknown } | null)?.code ?? (err as Error | null)?.message ?? '');
const noLine = (err: unknown): boolean => /network-request-failed|no answer/.test(codeOf(err));
/** What Auth says of an address and a password that do not go together, by its settings. */
const wrongPair = (err: unknown): boolean => /wrong-password|invalid-credential|invalid-login-credentials|user-mismatch|user-not-found/.test(codeOf(err));

/** Signs in with the new address. 'other': it is another account of his, and he is put back. */
async function signInAs(email: string, password: string, uid: string, was: string): Promise<'in' | 'other' | 'no' | 'offline'> {
  try {
    const { user } = await within(WAIT_MS, signInWithEmailAndPassword(auth, email, password));
    if (user.uid === uid) { sent = null; return 'in'; }
    await within(WAIT_MS, signInWithEmailAndPassword(auth, was, password)).catch(() => {});
    return 'other';
  } catch (err) {
    return noLine(err) ? 'offline' : 'no';
  }
}

export async function fixEmail(typed: string, password: string): Promise<FixEmailResult> {
  const user = auth.currentUser;
  const email = typed.trim().toLowerCase();
  if (validateEmail(email)) return 'invalid';
  if (!user || !NOTIFY_URL) return 'failed';
  const { uid } = user;
  const was = user.email ?? '';
  if (email === was.toLowerCase()) return 'same';

  // His password first: until here nothing has changed.
  try {
    await within(WAIT_MS, reauthenticateWithCredential(user, EmailAuthProvider.credential(was, password)));
  } catch (err) {
    if (noLine(err)) return 'offline';
    if (/too-many-requests/.test(codeOf(err))) return 'tooManyTries';
    // The press before this one may have landed after "no connection" was said: the old
    // address is then nobody's, and the one that was sent signs in.
    const landed = sent?.uid === uid ? sent.email : '';
    if (landed) {
      const now = await signInAs(landed, password, uid, was);
      if (now === 'in') return landed === email ? 'done' : fixEmail(typed, password);
      if (now === 'offline') return 'offline';
    }
    return wrongPair(err) ? 'password' : 'failed';
  }

  let status = 0;
  let why = '';
  try {
    const idToken = await within(WAIT_MS, user.getIdToken());
    sent = { uid, email };
    const res = await within(WAIT_MS, fetch(`${NOTIFY_URL}/fix-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ email }),
    }));
    status = res.status;
    why = String(((await within(WAIT_MS, res.json()).catch(() => null)) as { error?: unknown } | null)?.error ?? '');
  } catch {
    if (sent?.uid !== uid || sent.email !== email) return 'offline';
  }

  if (status === 200) {
    // Once more if the line fell just then.
    for (let i = 0; i < 2; i++) if ((await signInAs(email, password, uid, was)) === 'in') return 'done';
    return 'signIn';
  }
  if (status >= 400 && status < 500 && status !== 401) {
    sent = null;
    return status === 409 ? (why === 'verified' ? 'verified' : 'taken') : status === 429 ? 'tooMany' : why === 'email' ? 'invalid' : 'failed';
  }
  // No answer, or one that does not say whether it was changed: the new address does.
  const now = await signInAs(email, password, uid, was);
  return now === 'in' ? 'done' : now === 'other' ? 'taken' : now === 'offline' ? 'offline' : 'failed';
}
