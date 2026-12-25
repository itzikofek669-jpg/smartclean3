/**
 * "שינוי מועד" on a one-off booking (Ofek, 23.12.2026): either side picks
 * another day and hour, the other side approves or declines. Until now only a
 * visit of a regular cleaning had it (reschedulePick, 17.12.2026).
 *
 * And another hour for a request she has not answered yet (Ofek, 24.12.2026):
 * the provider offers one, and the client's yes moves the booking and closes it
 * in one. Until then the request stands as it was sent (requestMovable).
 *
 * One answer to "which booking may be asked about", for the button and the
 * request box of both products and for the notify server, which checks again
 * before it writes anything (worker/notify.js reschedule_ask /
 * reschedule_answer): a button the server refuses, or a booking the server
 * would move with no button on it, cannot come of two copies drifting apart.
 *
 * Shared byte for byte (scripts/shared-hash.mjs). No imports, so the server can
 * bundle it and its tests can run it under plain Node.
 */

/** What is read of a booking: loose, so a typed booking and a decoded document both pass. */
export interface OneOffLike {
  status?: unknown; seriesId?: unknown; recurring?: unknown; cleanerId?: unknown; clientUid?: unknown;
  bookingDate?: unknown; startTime?: unknown; extRequest?: unknown; reschedule?: unknown;
  open?: unknown; urgent?: unknown; urgentRequestId?: unknown; origin?: unknown; repostedFrom?: unknown;
}

/** The open request on a booking, as the server writes it. */
export interface OneOffRequest {
  key: string; by?: string; scope?: string; date?: string; time?: string; oldDate?: string; oldTime?: string;
  counter?: boolean; askedDate?: string; askedTime?: string;
  /** Asked about a request nobody had approved yet. */
  offer?: boolean;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const isText = (v: unknown): v is string => typeof v === 'string' && v !== '';

/** The booking's day and hour as numbers; null when either cannot be read. */
function slotOf(b: OneOffLike): [number, number, number, number, number] | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(b.bookingDate ?? ''));
  const t = /^(\d{1,2}):(\d{2})$/.exec(String(b.startTime ?? '').trim());
  if (!d || !t || Number(t[1]) > 23 || Number(t[2]) > 59) return null;
  return [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2])];
}

/**
 * No series behind it, and not a regular booking of any kind. One made before
 * series existed (17.12.2026) says 'weekly' and has no seriesId: its next visit
 * is counted from its own date (lib/endJob), so moving one visit would move
 * every one after it.
 */
export function isOneOff(b: OneOffLike | null | undefined): boolean {
  if (!b || b.seriesId) return false;
  return b.recurring === undefined || b.recurring === null || b.recurring === '' || b.recurring === 'once';
}

/**
 * May its time be changed at all? Agreed by both sides (`confirmed`) — not a
 * request she has yet to answer, nor a job already under way — with somebody on
 * each side, and no "more time" waiting on it: its length is about to change,
 * and the move would be checked against the wrong one.
 *
 * The clock is not asked here, but in canAskOneOffMove and oneOffOpenRequest:
 * `nowMs` there is Israel's clock as this device counts it, lib/urgentRequest
 * israelNow().getTime(), and not Date.now() (25.12.2026).
 */
export function oneOffMovable(b: OneOffLike | null | undefined): boolean {
  return !!b && isOneOff(b) && b.status === 'confirmed' && isText(b.cleanerId) && isText(b.clientUid)
    && !!slotOf(b) && !isObject(b.extRequest);
}

/**
 * A request one client sent to one provider, which she has not answered: she may
 * offer another hour for it. Not a job of the board nor an urgent one, whose hour
 * is everybody's (bookingOrigin 'direct', read here because this file imports
 * nothing; a test holds the two alike). A weekly or monthly one too: nothing is
 * booked yet, so its first visit sets the days of the rest.
 */
export function requestMovable(b: OneOffLike | null | undefined): boolean {
  if (!b || b.status !== 'pending' || b.open === true || b.seriesId || b.urgentRequestId) return false;
  const direct = b.origin === 'direct' || (b.origin !== 'open' && b.origin !== 'urgent' && b.urgent !== true && !b.repostedFrom);
  return direct && isText(b.cleanerId) && isText(b.clientUid) && !!slotOf(b) && !isObject(b.extRequest);
}

/** The two together: whose hour a yes of the other side may change. */
export function hourMovable(b: OneOffLike | null | undefined): boolean {
  return oneOffMovable(b) || requestMovable(b);
}

/** When it starts, as this device counts Israel's clock (israelNow); null when that cannot be read. */
export function oneOffStartMs(b: OneOffLike | null | undefined): number | null {
  const s = b ? slotOf(b) : null;
  return s ? new Date(s[0], s[1] - 1, s[2], s[3], s[4]).getTime() : null;
}

function ahead(b: OneOffLike | null | undefined, nowMs: number): boolean {
  const start = oneOffStartMs(b);
  return start !== null && start > nowMs;
}

/** Is the button on it? Its hour still ahead, and nothing asked about it yet. */
export function canAskOneOffMove(b: OneOffLike | null | undefined, nowMs: number): boolean {
  return ahead(b, nowMs) && oneOffMovable(b) && !isObject(b?.reschedule);
}

/** "להציע מועד אחר" beside approve and turn down. The provider's alone: the client asked for the hour it is at. */
export function canOfferHour(b: OneOffLike | null | undefined, nowMs: number): boolean {
  return ahead(b, nowMs) && requestMovable(b) && !isObject(b?.reschedule);
}

/**
 * The request waiting on it, shown in place of the button; null when there is
 * none to answer. It lapses by itself when the booking's own hour comes: the
 * cleaning goes on as booked, and nothing is written. (A request that was never
 * answered is over with that hour, and the offer on it too.)
 */
export function oneOffOpenRequest(b: OneOffLike | null | undefined, nowMs: number): OneOffRequest | null {
  const r = b?.reschedule;
  if (!isObject(r) || Array.isArray(r) || !isText(r.key)) return null;
  return ahead(b, nowMs) && hourMovable(b) ? (r as unknown as OneOffRequest) : null;
}
