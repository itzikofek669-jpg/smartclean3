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
