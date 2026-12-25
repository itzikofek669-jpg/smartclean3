/**
 * What an admin is told before blocking an account (24.12.2026): how many
 * cleanings it still has ahead, on either side. A blocked provider was gone
 * from the lists while the cleanings already booked with him stood as they were,
 * and nobody told the clients.
 *
 * Pure: the caller passes the rows (lib/adminActions readComing).
 */
export const COMING_STATUSES = ['pending', 'confirmed', 'onway'] as const;

/**
 * What came of an admin's deletion of an account (worker/notify.js admin_delete):
 *   'wiped'    all of it is gone;
 *   'closing'  closed, and what was ahead called off: the details go at the next
 *              quarter-hour runs, after the messages to the other side;
 *   'working'  a cleaning of theirs is going on, 'admin' it is an admin's: refused;
 *   'failed'   no answer that it was done. Safe to ask again.
 */
export type Deleted = { state: 'wiped' | 'closing' | 'working' | 'admin' | 'failed'; cancelled: number };

export function deletedOf(r: { ok?: boolean; status?: number; why?: string; cancelled?: number; wiped?: boolean } | null): Deleted {
  if (r?.ok && typeof r.cancelled === 'number') return { state: r.wiped === true ? 'wiped' : 'closing', cancelled: r.cancelled };
  return { state: r?.status === 409 && (r.why === 'working' || r.why === 'admin') ? r.why : 'failed', cancelled: 0 };
}

/** The question before it, with how many cleanings are still ahead, and the answer after it. */
export function deleteAskText(name: string, n: number): string {
  return n === 0 ? `למחוק את ${name}? הפרטים האישיים יימחקו, ואי אפשר יהיה להיכנס לחשבון. אי אפשר לבטל.`
    : n === 1 ? `ל-${name} יש ניקיון קרוב אחד. הוא יבוטל, והצד השני יקבל הודעה. למחוק? אי אפשר לבטל.`
    : `ל-${name} יש ${n} ניקיונות קרובים. הם יבוטלו, והצד השני יקבל הודעה. למחוק? אי אפשר לבטל.`;
}

export function deletedText({ state, cancelled }: Deleted): string {
  if (state === 'wiped') return 'החשבון נמחק.';
  if (state === 'working') return 'יש עכשיו ניקיון שמתקיים. אפשר למחוק אחרי שיסתיים.';
  if (state === 'admin') return 'אי אפשר למחוק חשבון ניהול.';
  if (state === 'failed') return 'המחיקה לא הושלמה. אפשר ללחוץ שוב.';
  const off = cancelled === 0 ? '' : cancelled === 1 ? ', וניקיון אחד בוטל' : `, ו-${cancelled} ניקיונות בוטלו`;
  return `החשבון נסגר${off}. הפרטים האישיים יימחקו תוך חצי שעה.`;
}

/**
 * The bookings of today or later that a block would call off: the same the
 * server cancels (worker/notify.js admin_block). By the day and not the hour, and
 * each booking once, whichever query brought it.
 */
export function comingBookings<B extends { id?: string; status?: unknown; bookingDate?: unknown }>(rows: readonly B[], today: string): B[] {
  const seen = new Set<string>();
  return rows.filter((b) => {
    const id = String(b.id ?? '');
    if (!id || seen.has(id) || !(COMING_STATUSES as readonly string[]).includes(String(b.status)) || String(b.bookingDate ?? '') < today) return false;
    seen.add(id);
    return true;
  });
}

/**
 * Whether a row of the admin's lists answers what was typed in the search box
 * (24.12.2026). Spaces around it and capital letters do not matter. A phone goes
 * by its digits, however either was written, and only for a typed number of three
 * digits or more: no digits at all are "in" every phone, and a search by name
 * listed everybody.
 */
export function adminFinds(typed: string, words: readonly unknown[], phone?: unknown): boolean {
  const q = typed.trim().toLowerCase();
  if (!q) return true;
  // String(): an older document's phone or name can be a number.
  if (words.some((w) => w != null && String(w).toLowerCase().includes(q))) return true;
  if (!/^[\d\s()+.-]+$/.test(q)) return false;
  const digits = phoneDigits(q);
  return digits.length >= 3 && phoneDigits(phone).includes(digits);
}
function phoneDigits(v: unknown): string {
  const s = String(v ?? '').trim();
  const d = s.replace(/\D/g, '');
  return s.startsWith('+') || d.length > 10 ? d.replace(/^(00)?9720?/, '0') : d;
}
