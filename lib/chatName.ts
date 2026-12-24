/**
 * The name of the other side of a chat, as every screen shows it (24.12.2026).
 *
 * SHARED: byte-identical in the app (lib/chatName.ts) and on the website
 * (src/lib/chatName.ts). Pure.
 *
 * From their own profile, always. The name kept in the thread, and the one in a
 * link that opens a chat, can be written by either side or by anybody: a person
 * could write to a client as "the support of A&M Clean".
 *
 * With no profile at all the thread's name is shown in two cases only: the sign
 * a deleted account leaves, and a demonstration provider, whose id no account
 * can have. Anybody else is unnamed ('': the screens print the general word).
 */
import { GONE_NAME } from './bookingSlot';

const DEMO_ID = /^(bot[-_]|\d{1,2}$)/;
/** A demonstration provider: no account is behind it, so nothing is sent to it. */
export const isDemoId = (uid: unknown): boolean => typeof uid === 'string' && DEMO_ID.test(uid);

/** `profile`: the data of users/{uid}, or null when there is no such document. */
export function chatNameOf(uid: string, profile: unknown, stored?: unknown): string {
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  if (profile) {
    const p = profile as Record<string, unknown>;
    return text(p.name) || text(p.fullName) || text(p.displayName);
  }
  const kept = text(stored);
  return kept === GONE_NAME || DEMO_ID.test(uid) ? kept : '';
}
