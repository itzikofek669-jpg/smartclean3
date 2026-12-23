/**
 * What the client of one job needs to pay its provider: her ways, her Bit or
 * PayBox link, her number, her bank account (23.12.2026).
 *
 * They are in the private half of her profile, which only she may read, so the
 * notification server hands them over: to the client of that job, from the
 * moment it begins and until she has the money (worker/notify.js
 * handlePayDetails). Asked for each time the payment sheet opens and kept in
 * its state only — NEVER stored on the phone and never logged: an account
 * number is nobody's else.
 */
import { auth } from './firebase';
import { NOTIFY_URL } from './notify';
import { PAY_WAYS, payWaysOf, type PayDetails, type PayWay } from './payWays';

const text = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** The server's answer as the sheet reads it: every field there, and only as text. */
export function payDetailsOf(data: unknown): PayDetails | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  const ways = Array.isArray(d.ways) ? PAY_WAYS.filter((w) => (d.ways as unknown[]).includes(w)) : [];
  if (!ways.length) return null;
  return {
    // The server's order: the booked way first.
    ways: payWaysOf(ways, (d.ways as unknown[]).find((w) => (ways as unknown[]).includes(w)) as PayWay),
    bitLink: text(d.bitLink), payboxLink: text(d.payboxLink),
    phone: text(d.phone), phoneFromProfile: d.phoneFromProfile === true,
    bankName: text(d.bankName), bankNum: text(d.bankNum), bankBranch: text(d.bankBranch), bankAccount: text(d.bankAccount),
  };
}

/** Throws when they did not come; the sheet says so and offers another try. Its message carries the status alone. */
export async function loadPayDetails(bookingId: string): Promise<PayDetails> {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error('payDetails: signed out');
  // Ten seconds at most: a connection that hangs must not leave the sheet waiting.
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch(`${NOTIFY_URL}/pay-details`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ bookingId }),
      signal: ctl.signal,
    });
    if (!res.ok) throw new Error(`payDetails ${res.status}`);
    const details = payDetailsOf(await res.json().catch(() => null));
    if (!details) throw new Error('payDetails: no answer');
    return details;
  } finally {
    clearTimeout(timer);
  }
}
