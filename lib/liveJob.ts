/**
 * The booking a window was opened on, as it is now (24.12.2026). The payment
 * sheet and the rating window are given this one: paid, rated or called off
 * elsewhere while they are open, they close by themselves, and an amount that
 * changed is the new one. Shared: lib/liveJob.ts in the app, src/lib/liveJob.ts
 * on the website. Pure: no Firebase, no React.
 *
 * `list`: that person's live bookings; null while they have not arrived. One
 * that is gone from them reads as called off (lib/bookingSlot jobGone).
 */
export function liveJob(opened: any, list: readonly any[] | null): any {
  if (!opened || !list) return opened;
  return list.find((b) => b.id === opened.id) ?? { ...opened, status: 'cancelled' };
}
