import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from './firebase';

/**
 * The mail with the link to choose a new password (Ofek, 24.12.2026): "forgot
 * password" on the sign-in form, and "change password" on the profile. Mirrors the
 * website's src/lib/resetMail.ts.
 *
 *  'unknown'  no account has this address (a project that hides it never says so).
 */
export type ResetMail = 'sent' | 'offline' | 'tooMany' | 'invalid' | 'unknown' | 'failed';

export async function sendResetMail(email: string, lang: string): Promise<ResetMail> {
  try {
    // In the language of the screen (audit 22.11.2026).
    auth.languageCode = lang;
    await sendPasswordResetEmail(auth, email.trim());
    return 'sent';
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    return code === 'auth/network-request-failed' ? 'offline'
      // Too many from here, or the project's mails for today are used up.
      : code === 'auth/too-many-requests' || code === 'auth/quota-exceeded' ? 'tooMany'
      : code === 'auth/invalid-email' ? 'invalid'
      : code === 'auth/user-not-found' ? 'unknown'
      : 'failed';
  }
}
