/**
 * The provider's phone, for the client of one approved booking (24.12.2026).
 *
 * It is in the private half of her profile, which only she may read, so the
 * notification server hands it over on the terms the booking's card offers it
 * (lib/jobBanner phoneOffered, worker/notify.js handleContact). Asked for at
 * the press and kept in the card's state only: never stored on the phone,
 * never logged. The website's lib/contact.ts does the same.
 */
import { auth } from './firebase';
import { NOTIFY_URL } from './notify';

/** Her number, or '' when none is saved. Throws when no answer came: its message carries the status alone. */
export async function loadProviderPhone(bookingId: string): Promise<string> {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error('contact: signed out');
  // Ten seconds at most, as the payment details (lib/payDetails).
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch(`${NOTIFY_URL}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ bookingId }),
      signal: ctl.signal,
    });
    if (!res.ok) throw new Error(`contact ${res.status}`);
    const phone: unknown = (await res.json().catch(() => null))?.phone;
    if (typeof phone !== 'string') throw new Error('contact: no answer');
    return phone.trim();
  } finally {
    clearTimeout(timer);
  }
}
