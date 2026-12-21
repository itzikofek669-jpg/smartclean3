/**
 * Where a booking came from: 'direct' — a client choosing one specific
 * cleaner; 'open' — a job posted on the board; 'urgent' — an urgent request.
 *
 * Mirrored in A-M-Clean-web/src/lib/bookingOrigin.ts, where the type lives in
 * types/models.ts. Declared inline here because the app has no shared model file.
 */
export type BookingOrigin = 'direct' | 'open' | 'urgent';

/** Just the fields this module reads. */
interface BookingLike {
  origin?: string;
  urgent?: boolean;
  open?: boolean;
  repostedFrom?: string;
}


/**
 * Work out where a booking came from, tolerating documents written before
 * `origin` existed.
 *
 * The stored field wins when present. Otherwise we infer, and the inference has
 * to be conservative in one specific direction: a booking we cannot classify is
 * treated as `direct`. Guessing wrong the other way would tell the client a job
 * "was advertised" that never was; a direct booking goes on the board only when
 * its client presses for it, under words that say so (see canRepost).
 *
 * Note what is deliberately NOT used as a signal: `open`. Claiming a posted job
 * sets it false (see claimOpenJob), so by the time a cancelled booking is being
 * examined it says nothing about how the booking started.
 */
export function bookingOrigin(b: BookingLike | null | undefined): BookingOrigin {
  const stored = b?.origin;
  if (stored === 'direct' || stored === 'open' || stored === 'urgent') return stored;

  // ── Legacy documents ──────────────────────────────────────────────────────
  if (b?.urgent === true) return 'urgent';
  // Still unclaimed, so it is provably an advert rather than a direct booking.
  if (b?.open === true) return 'open';
  // Only re-posting writes this, and only ever from an advert.
  if (b?.repostedFrom) return 'open';
  return 'direct';
}

/**
 * May the client be offered to put this cancelled booking on the board, so
 * another cleaner can take the same hour?
 *
 * A board job: yes — it goes back up as the advert it was.
 *
 * A direct booking too, since 18.11.2026 (Ofek). Before, a client whose chosen
 * cleaner pulled out was left with nothing to press, and that is the moment a
 * client goes looking outside the app. It goes up only when the client presses
 * for it, and the words above the button say what happens: the board shows the
 * town, never the street (lib/bookingDetails), so nothing private is published.
 *
 * Not an urgent one. Its request goes back out to cleaners by itself when the
 * cleaner walks away (releaseUrgentRequest), so reposting it always collided
 * with that request: the client pressed "post again" and was told they had
 * already booked that hour.
 */
export function canRepost(b: BookingLike | null | undefined): boolean {
  const origin = bookingOrigin(b);
  return origin === 'open' || origin === 'direct';
}

/**
 * Is this the old copy of a job its client edited?
 *
 * Editing a posted job replaces it: the old one is cancelled with `replacedBy`
 * naming the new one. It is not a cancellation, and no list should show or
 * count it as one — not the client's, not the admin's.
 *
 * `replacedBy` alone does not say so. The rules do not freeze the field, so a
 * cleaner holding a job could write it and make a live booking vanish from its
 * client's list. Only a cancelled job that nobody had taken is an edit.
 */
export function replacedByEdit(
  b: { replacedBy?: unknown; status?: string; cleanerId?: string } | null | undefined,
): boolean {
  return !!b?.replacedBy && b.status === 'cancelled' && !b.cleanerId;
}

/**
 * What a client is told after the cleaner pulled out of a booking.
 *
 * The notice used to say "you can post it again" whatever the booking was —
 * also under an urgent booking, which has no such button because its request
 * has already gone back out by itself, and under a direct one, which has
 * nothing to post.
 *
 *   'repost'   — a board job not (yet) back on the board: it can be posted
 *                again, and the button is there.
 *   'replace'  — a direct booking: never advertised, but the client may put it
 *                on the board for another cleaner (canRepost), and is told that
 *                only the town shows there.
 *   'reposted' — out again by itself: an urgent booking whose request is out
 *                again, or a board job the server put back (`boardBack`, Ofek,
 *                16.12.2026). Other cleaners can take it; nothing to do.
 *   'plain'    — nothing went back out: an urgent booking whose request is
 *                over. The client books somebody else.
 *   'pending'  — an urgent booking whose request has not been seen out again
 *                (yet): only that the booking was cancelled.
 *
 * `requestOut` is urgentBackOut() of the request the booking came from;
 * undefined while that has not been read. `boardBack`: a job the server put
 * back on the board for it is there (autoReposted, repostedFrom this one).
 */
export type CancelledNotice = 'repost' | 'replace' | 'reposted' | 'plain' | 'pending';

export function cancelledNotice(
  b: BookingLike | null | undefined,
  requestOut?: boolean | null,
  boardBack?: boolean,
): CancelledNotice {
  const origin = bookingOrigin(b);
  if (origin === 'open') return boardBack ? 'reposted' : 'repost';
  if (origin === 'direct') return 'replace';
  if (requestOut === true) return 'reposted';
  return requestOut === false ? 'plain' : 'pending';
}

/**
 * How long (ms) a client's own "post again" waits for the server first.
 *
 * A board job its provider gave up after approving it goes back on the board by
 * itself (the notify Worker, Ofek 16.12.2026). The client sees the cancellation
 * at the same moment and may press "post again" before that copy exists: both
 * sides checked, neither saw the other, and the job was on the board twice
 * (review, 16.12.2026). Pressed in the first seconds, the client's repost waits
 * out the rest of this window; its clash check then finds the server's copy.
 * 0 for anything the server does not put back.
 */
export const SERVER_REPOST_GRACE_MS = 15000;

export function serverRepostWait(
  b: (BookingLike & { cancelledBy?: string; cancelledFrom?: string; cancelledAt?: unknown }) | null | undefined,
  now: number = Date.now(),
): number {
  if (!b || bookingOrigin(b) !== 'open' || b.cancelledBy !== 'cleaner' || b.cancelledFrom === 'pending') return 0;
  const at = Date.parse(String(b.cancelledAt ?? ''));
  if (!Number.isFinite(at)) return 0;
  const left = at + SERVER_REPOST_GRACE_MS - now;
  return left > 0 ? Math.min(left, SERVER_REPOST_GRACE_MS) : 0;
}

/**
 * Where a job put back on the board after `origId` was cancelled is written:
 * the same id by both hands (21.12.2026). The notify Worker always wrote its
 * copy here, created only if nothing was there. The client's own "post again"
 * wrote under a new id after looking for the Worker's, and when the Worker's
 * push came in between the look and the write, the job was on the board twice
 * and two providers could take one home (simulation, 21.12.2026). Now the
 * client writes here too, in a transaction (lib/repostCopy): whichever comes
 * second finds the other.
 */
export function repostCopyId(origId: string): string {
  return `${origId}-r`;
}

/**
 * What the client's "post again" of `origId` does, given what it finds at
 * repostCopyId(origId) (null: nothing there), the client being `uid`:
 *
 *   'write'     — nothing there: the copy is written there.
 *   'server'    — the server's copy of this job, live: it is back on the board
 *                 already, and the client is told so (ServerRepostedError).
 *   'duplicate' — another live copy of theirs (a second device, a second
 *                 press): "you already posted for this hour" (DuplicateJobError).
 *   'elsewhere' — the id is taken by a copy that was cancelled since (put back
 *                 and taken down again), or by a booking that is not theirs:
 *                 written under a new id, as before. The Worker writes nothing
 *                 once the id is taken, so nothing races that copy.
 */
export type RepostSlot = 'write' | 'server' | 'duplicate' | 'elsewhere';

export function repostSlot(
  origId: string,
  existing: (BookingLike & { clientUid?: unknown; status?: unknown; autoReposted?: unknown }) | null | undefined,
  uid: string,
): RepostSlot {
  if (!existing) return 'write';
  if (!uid || existing.clientUid !== uid || existing.status === 'cancelled') return 'elsewhere';
  if (existing.autoReposted === true && existing.repostedFrom === origId) return 'server';
  return 'duplicate';
}
